(function(A){
  'use strict';
  const P=A.physique,I=P.spatial,$=id=>document.getElementById(id);
  const {min,max,round,abs}=Math,ms=x=>round(1000*x),fmt=(n,k=1)=>n.toFixed(k);
  const joint=['拳','手首','肘','肩'];
  function worker(api){
    onmessage=({data})=>{
      try{
        const result=api.optimize(data,(n,trial,solid,fraction)=>postMessage({n,trial,solid,fraction}));
        const buffers=new Set();
        let last;
        if(data.nodal)for(const s of result.samples){
          for(const v of Object.values(s))if(ArrayBuffer.isView(v))buffers.add(v.buffer);
          for(const a of s.pads)buffers.add(a.buffer);
          if(last!==s.nodes){
            last=s.nodes;
            for(const a of Object.values(last))buffers.add(a.buffer);
          }
        }
        postMessage({result},[...buffers]);
      }catch(e){postMessage({error:e.message})}
    };
  }
  const workerSource='('+worker.toString()+')(('+I.spatial.toString()+')(('+P.impact.core.toString()+')(),('+P.activeSolids.factory.toString()+')(),('+P.nodal.factory.toString()+')(),('+P.dynamic.factory.toString()+')()))';
  function axisName(id){
    const axes={twist:'体幹回旋',lean:'体幹前後屈',roll:'体幹側屈',neckYaw:'頸部回旋',neckRoll:'頸部側屈',nod:'頸部屈伸',jaw:'下顎',
      hipYaw:'股関節回旋',hip:'股関節屈伸',abduct:'股関節外転',knee:'膝',ankle:'足関節屈伸',invert:'足部内反',toe:'足趾',
      scap:'肩甲帯',yaw:'肩水平運動',swing:'肩前後',spread:'肩外転',elbow:'肘',pron:'前腕回旋',wrist:'手首屈伸',deviation:'手首側屈',grasp:'指'};
    return (id[0]==='R'?'右 ':id[0]==='L'?'左 ':'')+(axes[id.replace(/^[RL]/,'')]||id);
  }
  function nearest(a,t){
    let i=0,j=a.length-1;
    while(i<j){const k=(i+j)>>1;if(a[k].t<t)i=k+1;else j=k}
    return i&&abs(a[i-1].t-t)<abs(a[i].t-t)?i-1:i;
  }
  function track(m,r,j){
    const samples=r.samples;
    let peak=0,work=0,last=0,mode=0,change=null;
    const spans=[],lead=r.plan[j],on=lead[0];
    function finish(end){
      const start=samples[last],mm=(end.length[j]-start.length[j])*1000;
      if(abs(mm)>.05)spans.push({start:start.t,end:end.t,mm});
    }
    for(let i=1;i<samples.length&&samples[i].length;i++){
      const a=samples[i-1],b=samples[i],d=a.length[j]-b.length[j];
      const next=abs(d)<1e-12?0:Math.sign(d);
      if(change===null&&abs(b.input[j]-samples[0].input[j])>=.02)change=b.t;
      if(b.tension[j]>samples[peak].tension[j])peak=i;
      work+=d*(b.tension[j]+a.tension[j])*.5;
      if(next!==mode){
        if(mode)finish(a);
        last=i-1;mode=next;
      }
      if(mode&&!samples[i+1]?.length)finish(b);
    }
    return {peak,on,lead,change,work,spans,j,label:m.muscles[j].label};
  }
  // Draw the static signal once, moving a CSS cursor over it on playback.
  function plot(host,r,start,end,fn,seek,description){
    const c=document.createElement('canvas');
    c.width=680;c.height=host.classList.contains('bagTrack')?44:145;
    host.appendChild(c);
    const ctx=c.getContext('2d'),X=t=>c.width*(t-start)/(end-start);
    const a=nearest(r.samples,start),b=nearest(r.samples,end);
    ctx.fillStyle='#d6e3e9';ctx.fillRect(X(r.hit),0,X(r.exit)-X(r.hit),c.height);
    fn(ctx,X,c.height,a,b);
    ctx.fillStyle='#526579';ctx.fillRect(X(r.hit),0,2,c.height);
    c.setAttribute('aria-label',description);c.title=description;
    c.onclick=e=>{
      const box=c.getBoundingClientRect();
      seek(start+(end-start)*(e.clientX-box.left)/box.width);
    };
  }
  A.impactUI=function({el,button,state,view,panel,switchTab,note,apply,save}){
    const cfg={bagMass:32,stiffness:100,friction:.74,straight:false,nonlinear:false,nodal:false,dynamic:false,driveSet:0,fixed:{}};
    let rail,filterArea='',textFilter='',orderBy='work',overlay=true,showPath=true,padReadout,padMap,readout,trackBox;
    let models,material,section,values,status,rotation=.32;
    let layer='stress';
    function mode(straight,elastic=cfg.nonlinear,nodal=cfg.nodal,dynamic=cfg.dynamic){
      cfg.dynamic=dynamic;cfg.nodal=nodal||dynamic;cfg.nonlinear=elastic||cfg.nodal;
      if(cfg.straight!==straight){cfg.straight=straight;cfg.fixed={}}
    }
    const wide=matchMedia('(min-width:1101px)');
    let m,r,docKey,task,frame=0,speed=.2,t=0,cloth={},hot=false,close=false,pick=7;
    let hub,aux,side,box,play,seek,clock,info,details,diagnostics,graph,rows,scope,loadTable;
    let runId=0,clock0=0,total=0,active=false;
    const cache=new Map();
    const btn=(h,label,fn)=>button(h,label,fn,'');
    const group=(h,cls='bagLine')=>el('div',h,null,cls);
    function pause(){
      if(frame){cancelAnimationFrame(frame);frame=0;view.live(false)}
      if(play)play.textContent='再生';
    }
    function cancel(){
      pause();runId++;
      task?.terminate();task=null;
    }
    function stop(){
      cancel();active=false;
      document.body.classList.remove('bagMode');side?.remove();
    }
    function relocate(){
      if(active&&aux)(wide.matches?side:hub).append(aux);
    }
    wide.addEventListener('change',relocate);
    function build(){
      cancel();active=true;
      document.body.classList.add('bagMode');
      side?.remove();side=document.createElement('aside');side.id='impactSide';
      $('stage').before(side);
      $('drawing').replaceChildren();$('drawing').classList.remove('open');
      $('title').textContent='最大パンチ探索';$('tag').textContent='サンドバッグ FEM';
      $('length').previousElementSibling.textContent='最大入力';
      $('width').previousElementSibling.textContent='最大衝撃力';
      hub=group(panel,'bagHub');
      rail=group(hub,'bagLine motionChoice');
      for(const [label,straight] of [['自由打ち',false],['ストレート',true]]){
        const b=btn(rail,label,()=>{mode(straight);show()});
        b.dataset.strike=straight?'straight':'free';
      }
      models=group(hub,'bagLine motionChoice');
      for(const [name,on] of [['筋腱モデル',false],['非線形 3D 筋 FEM',true],['全節点 FEM','nodal'],['動的 FEM','dynamic']]){
        const b=btn(models,name,()=>{mode(cfg.straight,on===true,on==='nodal',on==='dynamic');show()});
        b.dataset.elastic=String(on);
      }
      box=group(hub,'bagMain');
      aux=group(hub,'bagAux');
      relocate();
      docKey='';
    }
    function options(){
      aux.replaceChildren();
      const {doc}=state();
      el('h2',aux,'全身 3D　／　104 筋');
      if(cfg.dynamic){
        const controls=group(aux,'bagSettings');
        el('strong',controls,'筋指令と更新間隔');
        for(const [k,title] of ['最大入力候補　4 ms','両刻みで復帰した候補　4 ms','両刻みで復帰した候補　2 ms'].entries()){
          const button=btn(controls,title,()=>{cfg.driveSet=k;show()});
          button.setAttribute('aria-pressed',cfg.driveSet===k);
        }
        el('small',controls,'初期体型での結果です。最大入力候補は 2 ms で復帰条件を外れました。下の2つは同じ指令を異なる刻みで再計算します。');
      }
      if(Object.keys(cfg.fixed).length)btn(aux,'筋の指定を全解除（'+Object.keys(cfg.fixed).length+'）',()=>{cfg.fixed={};show()});
      const settings=group(aux,'bagSettings');
      function range(label,value,lo,hi,step,unit,onchange){
        const line=el('label',settings,null,'bagSetting');
        el('span',line,label);
        const output=el('b',line,value+unit);
        const slide=el('input',line);
        Object.assign(slide,{type:'range',min:lo,max:hi,step,value});
        slide.setAttribute('aria-label',label);
        slide.oninput=()=>output.textContent=slide.value+unit;
        slide.onchange=()=>onchange(+slide.value);
      }
      range('全身の筋',doc.values.muscle,55,150,1,'%',x=>apply(d=>d.values.muscle=x));
      range('バッグ質量',cfg.bagMass,15,65,1,' kg',x=>{cfg.bagMass=x;show()});
      range('バッグ剛性',cfg.stiffness,55,180,5,'%',x=>{cfg.stiffness=x;show()});
      range('床の摩擦係数',cfg.friction,.15,1,.01,'',x=>{cfg.friction=x;show()});
      btn(aux,'体型・部位別の筋を編集',()=>switchTab('physique')).className='bagEnter';
      diagnostics=group(aux,'bagStats');
    }
    function show(){
      const {doc}=state(),key=JSON.stringify([doc,cfg]);
      if(key===docKey){if(r)paint(t);return}
      docKey=key;r=null;total=0;cloth={};options();
      for(const b of rail.children)b.setAttribute('aria-pressed',(b.dataset.strike==='straight')===cfg.straight);
      for(const b of models.children)b.setAttribute('aria-pressed',b.dataset.elastic===(cfg.dynamic?'dynamic':cfg.nodal?'nodal':String(cfg.nonlinear)));
      $('tag').textContent=cfg.dynamic?'動的 3D 筋 FEM':cfg.nodal?'全節点・筋膜 FEM':cfg.nonlinear?'筋・サンドバッグ FEM':'サンドバッグ FEM';
      m=I.prepare(doc,cfg,state().model);
      const cached=cache.get(key);
      if(cached){cancel();r=cached.r;total=cached.total;render();return}
      // A dense replay can exceed 150 MiB. Drop an old dynamic trajectory
      // before allocating its replacement, including during a failed retry.
      if(cfg.dynamic)for(const [k,item] of cache)if(item.r.solid?.dynamic)cache.delete(k);
      search();
    }
    function search(){
      cancel();
      const id=runId;
      box.replaceChildren();
      const wait=el('p',box,'筋活動の開始・持続・強さを探索中…');
      const meter=el('progress',box);meter.max=222;
      note('筋の指令から関節運動とバッグへの伝達パワーを計算中');
      if(!r){
        $('length').textContent=$('width').textContent='—';
        const {model,doc}=state(),{posed,v}=I.rig(model,doc,m,m.q0);
        const body=P.solveSkin(posed,{...doc,values:v},{fast:true});
        view.update(model,'Rpec','skin',false,false,null,false,false,null,null,body);
      }
      function done({result,error,n,trial,solid,fraction}){
        if(id!==runId)return;
        if(n){
          if(solid){
            meter.removeAttribute('value');
            if(fraction!=null){meter.max=1;meter.value=fraction}
            wait.textContent=(cfg.dynamic?'12,168 節点・104筋':cfg.nodal?'6,552 節点・104筋':'104筋')+'　候補 '+solid+' の再計算'+(fraction!=null?'　'+round(fraction*100)+'%':'');
            return;
          }
          meter.value=n;
          wait.textContent=n+' 試行　'+(trial?'構えへの復帰を検証中　'+trial+' 件目':'筋活動のタイミングを探索中…');
          return;
        }
        task?.terminate();task=null;
        if(!result&&!r){box.replaceChildren();el('p',box,error);note(error,true);return}
        if(result){
          total+=result.count;
          if(!r||result.power>r.power)r=result;
          cache.set(docKey,{r,total});
          while(cache.size>(cfg.dynamic?2:3))cache.delete(cache.keys().next().value);
        }
        render();
        if(error)note(error+' 前の解を保持しています。',true);
      }
      const spec={...m,seed:56329+total,prior:r?{plan:r.plan,goal:r.goal}:null};
      function fallback(){
        task?.terminate();task=null;
        setTimeout(()=>{
          if(id!==runId)return;
          try{done({result:I.optimize(spec)})}catch(e){done({error:e.message})}
        },16);
      }
      try{
        const url=URL.createObjectURL(new Blob([workerSource],{type:'text/javascript'}));
        try{task=new Worker(url)}finally{URL.revokeObjectURL(url)}
        task.onmessage=e=>done(e.data);
        task.onerror=e=>{e.preventDefault();fallback()};
        task.postMessage(spec);
      }catch(e){fallback()}
    }
    function loadPanel(){
      diagnostics.replaceChildren();
      const accounting=el('details',diagnostics);
      accounting.id='jointAudit';
      el('summary',accounting,'関節の粘性損失　'+fmt(r.joints.pre,2)+' J');
      el('small',accounting,'始動から初接触まで。荷重を支える関節中心のずれ '+fmt(r.joints.gap*1000,6)+' mm。全行程の粘性損失 '+fmt(r.joints.all,2)+' J。');
      const axes=m.nodes.map((x,i)=>[axisName(x.key),r.joints.loss[i],r.joints.total[i]]).slice(6).sort((a,b)=>b[1]-a[1]);
      for(const [name,value] of axes){
        const line=el('div',accounting,name,'bagMetric');el('b',line,fmt(value,4)+' J');
      }
      btn(accounting,'関節の仕事 CSV',()=>download([['軸','初接触前の粘性損失 J','全行程の粘性損失 J'],...axes],'Joints'));
      el('h3',diagnostics,'床反力と接触点');
      padMap=el('canvas',diagnostics);padMap.id='footLoad';padMap.width=536;padMap.height=226;
      padMap.setAttribute('aria-label','真上から見た両足。円の面積は鉛直床反力、白い十字は圧力中心');
      padReadout=group(diagnostics,'loadFeet');
      el('small',diagnostics,'上が前方。円は鉛直荷重、十字は圧力中心。赤い輪は滑り。矢印は反力の方向です。');
      el('h3',diagnostics,'接触中の力とパワー');
      const legend=group(diagnostics,'bagLegend');
      el('b',legend,'衝撃力  N');el('b',legend,'入力  W');
      graph=group(diagnostics,'bagGraph');
      plot(graph,r,r.hit,r.exit,(ctx,X,h,a,b)=>{
        let floor=-.1;
        for(let i=a;i<=b;i++)floor=min(floor,r.samples[i].watts/r.power);
        const scale=.91*h/(1-floor),zero=scale+.045*h;
        ctx.fillStyle='#9aafb6';ctx.fillRect(0,zero,680,2);
        for(const [key,peak,color] of [['force',r.peak,'#147c8a'],['watts',r.power,'#b35927']]){
          ctx.strokeStyle=color;ctx.lineWidth=4;ctx.beginPath();
          for(let i=a;i<=b;i++){
            const s=r.samples[i];ctx.lineTo(X(s.t),zero-scale*s[key]/peak);
          }
          ctx.stroke();
        }
      },jump,'初接触から離れるまで。各曲線をそれぞれの最大値で正規化。クリックで移動');
      const caption=group(diagnostics,'bagLine');
      el('span',caption,'初接触　0 ms');el('span',caption,'離れる　+'+fmt(1000*(r.exit-r.hit))+' ms');
      loadTable=group(diagnostics,'bagLoads');
      const data=[
        ['接触直前',fmt(r.approach,2)+' m/s'],['力積',fmt(r.impulse,2)+' N·s'],['伝達仕事',fmt(r.work,2)+' J'],
        ['最大へこみ',fmt(r.maxDent*1000)+' mm',r.dentT],['最大振れ',fmt(r.maxSwing*100)+' cm',r.swingT]];
      for(const [key,val,time] of data){
        const line=time?btn(diagnostics,key,()=>jump(time)):el('div',diagnostics,key);
        line.className='bagMetric';el('b',line,val);
      }
      el('h3',diagnostics,'構えへの復帰');
      el('small',diagnostics,'最後の120 msでの最大誤差');
      for(const [title,value] of [['拳の位置',fmt(r.returnHand*1000,1)+' mm'],['骨盤の位置',fmt(r.returnBase*1000,1)+' mm'],
        ['全関節の角度',fmt(r.returnAngle*180/Math.PI,2)+'°'],['関節角速度',fmt(r.returnSpeed*180/Math.PI,2)+'°/s']]){
        el('b',el('div',diagnostics,title,'bagMetric'),value);
      }
      el('h3',diagnostics,'上肢 FEM　現在の負荷');
      const grid=group(diagnostics,'bagGrid');
      for(const name of ['部位','軸力 N','曲げ N·m','応力 MPa'])el('b',grid,name);
      for(const key of joint){
        el('strong',grid,key);
        for(const k of ['axial','moment','stress']){
          const out=el('span',grid);
          out.dataset.scale=r.frame.loads[key][k];out.dataset.digits=k==='axial'?0:2;
        }
      }
      const controls=group(diagnostics);
      const heat=btn(controls,'応力・へこみ',()=>{hot=!hot;heat.setAttribute('aria-pressed',hot);paint(t)});
      heat.setAttribute('aria-pressed',hot);
      const zoom=btn(controls,'接触部を拡大',()=>{close=!close;zoom.setAttribute('aria-pressed',close);view.fit();paint(t)});
      zoom.setAttribute('aria-pressed',close);
      el('small',diagnostics,'青 → 黄 → 赤で増加。腕は梁の最大垂直応力、バッグは内向き変位。各々の全時刻・全要素の最大値を基準に表示。');
      el('h3',diagnostics,'接触直前の拳速度への寄与');
      ['骨盤の並進','骨盤の回転','体幹の回転','肩甲帯・肩','肘','前腕・手首'].forEach((key,j)=>{
        const line=el('div',diagnostics,key,'bagMetric');
        el('b',line,fmt(r.contributions[j],2)+' m/s');
      });
      el('small',diagnostics,'関節速度を接触法線に投影した値。負は減速方向です。');
    }

    const relative=x=>((x-r.hit)*1000>0?'+':'')+fmt((x-r.hit)*1000,1);
    function render(){
      box.replaceChildren();
      $('length').textContent=round(r.power)+' W';$('width').textContent=round(r.peak)+' N';
      const bar=group(box);
      play=btn(bar,'再生',toggle);play.id='bagPlay';
      const rate=btn(bar,'×'+speed,()=>{
        speed=speed===1?.2:speed===.2?.05:1;rate.textContent='×'+speed;
      });
      rate.title='接触中は低速で細分化、離脱後の揺れは等速';
      clock=el('b',bar,null,'bagClock');
      seek=el('input',box);seek.type='range';seek.id='bagSeek';seek.step=.05;
      seek.min=-1000*r.guard;seek.max=1000*r.samples.at(-1).t;seek.setAttribute('aria-label','時刻');
      seek.oninput=()=>jump(seek.value*.001);
      const event=group(box,'bagLine bagEvents');
      for(const [label,time] of [['構え',-r.guard],['初接触',r.hit],['最大入力',r.powerT],['最大力',r.peakT],['振れ',r.swingT],['復帰',r.samples.at(-1).t]]){
        const b=btn(event,label,()=>jump(time));
        b.title=relative(time)+' ms';
      }
      info=group(box,'bagNow');
      readout=group(box,'spatialReadout');phase=group(box,'musclePhase');
      const line=group(box,'bagLine');
      const mark=btn(line,'筋の走行',()=>{overlay=!overlay;mark.setAttribute('aria-pressed',overlay);paint(t)});
      mark.setAttribute('aria-pressed',overlay);
      const path=btn(line,'拳の軌跡',()=>{showPath=!showPath;path.setAttribute('aria-pressed',showPath);paint(t)});
      path.setAttribute('aria-pressed',showPath);
      btn(line,'追加探索',search).id='bagMore';
      if(r.solid)solidPanel();
      const filters=group(box,'driveFilters');
      const searchField=el('input',filters);searchField.type='search';searchField.placeholder='筋名で検索';searchField.value=textFilter;
      searchField.setAttribute('aria-label','104筋の検索');
      const select=(title,options,value,fn)=>{
        const menu=el('select',filters);menu.setAttribute('aria-label',title);
        for(const [id,name] of options)el('option',menu,name).value=id;
        menu.value=value;menu.onchange=()=>{fn(menu.value);list()};return menu;
      };
      select('部位',[['','全104筋'],['R','右側'],['L','左側'],...P.areas],filterArea,x=>filterArea=x);
      select('並べ替え',[['work','仕事量順'],['time','指令変化順'],['force','最大張力順'],['id','部品順']],orderBy,x=>orderBy=x);
      searchField.oninput=()=>{textFilter=searchField.value;list()};
      const legend=group(box,'bagLegend');
      el('strong',legend,'筋名と指令変化（ms）');el('b',legend,'短縮');el('b',legend,'伸長');
      el('small',box,'初接触 0 ms　黒線は指令量、色の濃さは張力比。時刻は構えから指令が2ポイント変わった瞬間。');
      scope=group(box,'bagTracks spatialTracks');
      trackBox=group(scope,'trackList');
      const order=row=>row.change??Infinity;
      rows=m.muscles.map((_,j)=>track(m,r,j)).sort((a,b)=>order(a)-order(b));
      function list(){
        trackBox.replaceChildren();
        const tests=rows.filter(x=>{
          const u=m.muscles[x.j];
          return (!filterArea||filterArea===u.area||filterArea===u.id[0])&&
            (x.label.replace(/\s/g,'')+u.id).toLowerCase().includes(textFilter.trim().replace(/\s/g,'').toLowerCase());
        });
        tests.sort((a,b)=>orderBy==='work'?Math.abs(b.work)-Math.abs(a.work):orderBy==='time'?order(a)-order(b):
          orderBy==='force'?r.samples[b.peak].tension[b.j]-r.samples[a.peak].tension[a.j]:a.j-b.j);
        for(const row of tests)trackBox.append(row.host);
        if(!tests.length)el('p',trackBox,'該当する筋がありません。');
        scope.scrollTop=0;
      }
      for(const row of rows){
        const {label,j,lead,on,peak}=row;
        const h=row.host=group(trackBox,'bagRow');
        const b=btn(h,(cfg.fixed[j]?'● ':'')+label,()=>{pick=j;detail();jump(r.samples[peak].t)});
        b.title=label+'　'+m.muscles[j].attachments.join(' → ');
        row.button=b;
        const chart=group(h,'bagTrack');
        plot(chart,r,-r.guard,r.samples.at(-1).t,(ctx,X,h,a,b)=>{
          for(let i=a;i<b;i++){
            const u=r.samples[i],v=r.samples[i+1];
            if(!v.length)break;
            ctx.globalAlpha=min(1,1.16*u.tension[j]/m.muscles[j].force);
            ctx.fillStyle=u.length[j]>v.length[j]?'#008575':'#cb5b23';
            ctx.fillRect(X(u.t),4,X(v.t)-X(u.t)+.4,h-4);
          }
          ctx.globalAlpha=1;ctx.strokeStyle='#162942';ctx.lineWidth=2.4;ctx.beginPath();
          for(let i=a;i<=b;i++){
            const sample=r.samples[i];ctx.lineTo(X(sample.t),h-2-(h-5)*sample.input[j]);
          }
          ctx.stroke();
        },time=>{pick=j;detail();jump(time)},label+' の張力と筋腱長の変化');
        const onset=btn(h,row.change!=null?String(ms(row.change-r.hit)):'—',()=>{pick=j;detail();jump(row.change??-r.guard)});
        onset.title='構えからの指令変化に移動（ms）';
      }
      list();
      details=group(box,'bagDetail');
      detail();loadPanel();
      const actions=group(box,'bagLine bagActions');
      btn(actions,'104筋一覧 CSV',summary);
      btn(actions,'時系列 CSV',csv);
      btn(actions,'腕長 CSV',()=>{
        const columns=r.columns.map(key=>m.muscles[Math.floor(key/45)].label+' / '+axisName(m.nodes[key%45].key)+' mm');
        download([['初接触基準 ms',...columns],...r.samples.map(s=>[+((s.t-r.hit)*1000).toFixed(6),...Array.from(s.arms,x=>+(1000*x).toFixed(6))])],'MomentArms');
      }).title='全104筋のモーメントアームを時刻・関節軸ごとに保存';
      btn(actions,'体型を編集',()=>switchTab('physique'));
      const about=el('details',box);
      el('summary',about,'計算法と適用範囲');
      if(r.solid){
        if(!r.solid.dynamic)el('p',about,'従来の筋腱モデルで候補を絞り、筋 FEM の張力と反力で全身運動を解き直します。今回の再計算は '+r.solid.runs+' 件、条件を満たしたのは '+r.solid.passed+' 件です。');
        if(r.solid.dynamic){
          const a=r.solid;
          el('p',about,'1筋117節点。筋・腱14,976四面体と厚み0.38 mmの筋膜29,952四面体を、慣性を含めて陰的に積分します。自由変位32,136成分。筋経路に対する相対運動です。');
          el('p',about,'隣り合う断面の凸包を使い、更新時点とその間の直線補間で異なる筋の間に0.015 mm以上の分離を要求します。断面ガイドは移動可能で、初期補正は最大 '+fmt(a.fit,1)+' mm。接触圧はガイドの反力からの推定です。');
          el('p',about,'最小体積比 '+fmt(a.minJ,4)+'　節点残差の最大 RMS '+fmt(a.error,4)+' N　相対運動エネルギーの最大値 '+fmt(a.peakE*1000,2)+' mJ');
          el('p',about,'初回は探索済みの指令を使って現在の条件で再計算します。追加探索では開始時刻・持続・強さを差分進化で探索し、各候補を動的 FEM で評価します。有限回の探索で大域最大の保証はありません。');
        }else if(r.solid.nodal){
          el('p',about,'全節点版は各筋の両端を骨に固定し、残りの49節点を3方向に解きます。断面の変形を共有せず、筋線維は節点に埋め込んだ曲線です。');
          el('p',about,'全11,232表面三角形の各3点で近接圧を評価します。面の交差を完全に排除する拘束ではありません。筋膜は表面に接着した膜と筋間の膜帯で近似します。');
          el('p',about,'四面体 '+r.solid.elements.toLocaleString()+'　膜 '+r.solid.membranes.toLocaleString()+'　三次元変位 '+r.solid.free.toLocaleString()+'　最小体積比 '+fmt(r.solid.minJ,3)+'　節点残差の最大 RMS '+fmt(r.solid.error,4)+' N');
        }else{
        el('p',about,'各筋の経路を展開した四面体メッシュに、筋腹の幅・厚みと両腱の合計伸びの3自由度を用います。筋腹3点の圧迫と近傍の引張連結で接触・筋膜を近似します。付着応力は固定端に接する腱要素の最大相当応力です。');
        el('p',about,r.solid.elements.toLocaleString()+' 要素　筋膜 '+r.solid.bridges+' 本　筋 FEM '+r.solid.steps.toLocaleString()+' 回更新　筋腹の最小体積比 '+fmt(r.solid.minJ,3));
        }
      }
      el('p',about,'各筋の指令開始・持続時間・振幅の計312変数を探索し、バッグ表面の瞬間入力 F×v を最大化します。関節角度と速度の誤差から筋への指令を約4 msごとに解き直し、構えに戻れた解を残します。');
      el('p',about,'初期集団に標準のアルちゃんで事前探索した指令を1組含め、体型と床・バッグ条件に合わせて毎回運動方程式を解きます。両動作は同じ構えとバッグ位置です。');
      el('p',about,'骨盤は空間内を自由に動き、足裏の左右各6点に圧縮・減衰・摩擦を計算します。構えは重力と床反力につり合う104筋の張力で支えます。反力矢印の根元は圧力中心です。');
      el('p',about,'ストレートは構えと初接触を結ぶ線分からの最大偏差10 mm以内、後退6 mm以内、両端の横・高さ方向のずれ55 mm以内の解に限定します。');
      el('p',about,'筋名で張力ピーク、数値で指令の変化へ移動します。骨上の付着点と経由点の折れ線を使い、関節軸ごとに経路長の角度微分の符号を反転して腕長を求めます。色は各筋の基準張力に対する割合です。');
      el('p',about,'右腕は初接触時の姿勢で線形化した空間梁、バッグは半径方向の膜要素と振り子です。離脱後も同じ運動方程式を積分します。結果は試行中の最良値で、人体の実測値や安全限界を表しません。');
      if(r.solid?.dynamic){
        note('動的 FEM　'+r.solid.steps+' 回更新　／　最小体積比 '+fmt(r.solid.minJ,3)+'　／　'+(r.solid.precomputed?'探索済み指令を再積分':total+' 回積分'));
      }else note((r.solid?'筋 FEM '+r.solid.runs+' 件再計算　／　予備探索 ':'')+total.toLocaleString()+' 試行の最良解　／　45 自由度・104 筋　'+(cfg.straight?'ストレート':'自由打ち'));
      jump(r.powerT);
    }
    let live,levers,phase;
    function detail(){
      const row=rows.find(a=>a.j===pick),j=row.j,u=m.muscles[j],peak=r.samples[row.peak];
      for(const a of rows)a.button.setAttribute('aria-pressed',a===row);
      details.replaceChildren();
      if(r.solid){
        material=r.solid.nodal?P.nodalView.material(m,r,j):P.activeSolids.build(u,r.solid.stations[j][8][0]);
        status.textContent=u.label+(r.solid.dynamic?'　／　117節点':r.solid.nodal?'　／　63節点':'　／　144 要素');
        for(const b of box.querySelectorAll('[data-channel]')){
          const i=P.activeSolids.stride*j+Number(b.dataset.channel);
          b.disabled=!r.samples.some(s=>s.solidFrame[i]>1e-6);
          b.title=b.disabled?'この筋には該当する荷重がありません':'ピークへ移動';
        }
      }
      el('strong',details,u.label+'　／　'+fmt(row.work,2)+' J');
      el('small',details,u.attachments.join(' → '));
      const [on,d,a]=row.lead;
      el('div',details,'保持時の活動 '+fmt(100*r.samples[0].active[j],1)+'%');
      if(a&&on<r.exit)el('div',details,'追加指令 '+relative(on)+' 〜 '+relative(min(on+d,r.exit))+' ms　振幅 '+round(100*a)+'%');
      btn(details,'最大張力 '+round(peak.tension[j])+' N　'+relative(peak.t)+' ms',()=>jump(peak.t));
      live=el('div',details);
      el('strong',details,'モーメントアーム　mm');
      levers=[];
      r.columns.forEach((key,n)=>{
        if(Math.floor(key/45)!==j)return;
        const id=m.nodes[key%45].key;
        const a=el('b',el('div',details,axisName(id),'leverField'));
        levers.push([n,a]);
      });
      for(const p of row.spans){
        const b=btn(details,(p.mm>0?'伸長':'短縮')+'　'+relative(p.start)+' 〜 '+relative(p.end)+' ms　'+fmt(abs(p.mm),2)+' mm',()=>jump((p.start+p.end)*.5));
        b.className=p.mm>0?'stretch':'shorten';
      }
      const spec=el('details',details);
      el('summary',spec,'この筋の追加指令を指定して再探索');
      const inputs=[];
      for(const [label,n,lo,hi] of [['始動からの開始 ms',ms(on),0,320],['持続 ms',ms(d),40,355],['振幅 %',round(a*100),0,100]]){
        const line=el('label',spec,label,'driveParam');
        const field=el('input',line);Object.assign(field,{type:'number',min:lo,max:hi,value:n});
        inputs.push(field);
      }
      btn(spec,'指定して再探索',()=>{
        if(inputs.some(b=>!b.value||!b.reportValidity()))return;
        cfg.fixed={...cfg.fixed,[j]:inputs.map((b,i)=>+b.value/(i===2?100:1000))};show();
      });
    }
    function paint(time){
      const {doc,model}=state();
      const i=nearest(r.samples,time),s=r.samples[i];
      const dt=frame?max(.001,min(.042,time-t)):0;t=time;
      if(!frame)cloth={};
      const body=I.surface(model,doc,m,r,s,hot,close,cloth,dt,overlay?pick:null,showPath);
      view.update(model,'Rpec','skin',false,false,null,false,false,null,null,body);
      clock.textContent=relative(s.t)+' ms';seek.value=s.t*1000;
      scope.style.setProperty('--cursor',100*(s.t+r.guard)/(r.samples.at(-1).t+r.guard)+'%');
      const name=s.t<0?'保持':s.t<r.hit?'始動・加速':s.t<r.exit?'接触':s.t<r.settled?'引き戻し':'構えに復帰';
      phase.textContent=name+'　骨盤 '+fmt(s.q[3]*180/Math.PI,1)+'°　胸郭の相対回旋 '+fmt(s.q[6]*180/Math.PI,1)+'°';
      graph.style.setProperty('--cursor',max(0,min(100,100*(s.t-r.hit)/(r.exit-r.hit)))+'%');
      info.textContent=round(s.force)+' N　'+round(s.watts)+' W　へこみ '+fmt(s.dent*1000)+' mm　振れ '+fmt(s.x*100)+' cm';
      for(const a of diagnostics.querySelectorAll('[data-scale]'))a.textContent=fmt(s.force*a.dataset.scale,+a.dataset.digits);
      loadTable.textContent=s.length?'床反力　合計 '+round(s.ground[1]+s.ground[4])+' N（鉛直）':'離脱後　バッグの自由振動';
      floorMap(s);
      readout.textContent='拳の最大偏差 '+fmt(1000*r.deviation)+' mm　'+(s.ground?'鉛直　右 '+round(s.ground[1])+' N　左 '+round(s.ground[4])+' N':'離脱後');

      live.textContent='指令 '+round(100*s.input[pick])+'%　活動 '+round(100*s.active[pick])+'%　長さ '+fmt(1000*s.length[pick])+' mm　張力 '+round(s.tension[pick])+' N';
      for(const [n,out] of levers)out.textContent=fmt(1000*s.arms[n],2);
      if(r.solid)paintSolid(s);

    }
    function jump(time){pause();paint(time)}
    function toggle(){
      if(frame)return pause();
      if(t>=r.samples.at(-1).t||t===r.powerT)t=-r.guard;
      view.live(true);play.textContent='一時停止';clock0=performance.now();cloth={};
      function step(now){
        const delta=max(0,min(.075,(now-clock0)*.001));clock0=now;
        const near=t>=r.hit&&t<r.exit;
        let next=min(r.samples.at(-1).t,t+delta*(t>r.exit+.04?1:speed));
        if(speed<1){
          if(t<r.hit)next=min(next,r.hit);
          else if(near)next=min(next,t+(r.exit-r.hit)/12);
        }
        if(next>=r.samples.at(-1).t){pause();paint(next);return}
        paint(next);frame=requestAnimationFrame(step);
      }
      frame=requestAnimationFrame(step);
    }
    function floorMap(s){
      const ctx=padMap.getContext('2d');
      ctx.fillStyle='#142c41';ctx.fillRect(0,0,536,226);
      ctx.lineWidth=1;ctx.strokeStyle='#375267';
      for(let j=0;j<13;j++){
        ctx.beginPath();ctx.moveTo(j*44,0);ctx.lineTo(j*44,226);
        ctx.moveTo(0,j*44);ctx.lineTo(536,j*44);ctx.stroke();
      }
      padReadout.replaceChildren();
      if(!s.pads){el('div',padReadout,'離脱後の接地は計算対象外');return}
      const center=m.leg*.045;
      const project=(x,z)=>[268+370*x/m.leg,113-314*(z-center)/m.leg];
      const circle=(x,y,r,color)=>{
        ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
      };
      for(let side=0;side<2;side++){
        const name=side?'左':'右',color=side?'#ffbd78':'#78f4db',p=I.pressure(s,side);
        const [fx,fy,fz]=s.ground.slice(side*3,side*3+3);
        const col=group(padReadout,'footSide');
        el('b',col,name+'　'+p.count+'/6 点　'+(p.slide?'滑り':p.count?'接地':'浮き'));
        el('div',col,'鉛直 '+round(fy)+' N');
        el('div',col,'横 '+round(fx)+'　前 '+round(fz)+' N');
        for(let i=6*side;i<6*side+6;i++){
          const [x,,z,,load,,slip]=s.pads[i], [a,b]=project(x,z);
          const radius=max(3,Math.sqrt(load)*1.28);
          circle(a,b,radius+2,slip?'#ff5151':'#162c3b');
          circle(a,b,radius,load?color:'#677888');
        }
        if(!p.count)continue;
        const [x,y]=project(p.x,p.z);
        ctx.lineWidth=3;ctx.strokeStyle='white';ctx.beginPath();
        ctx.moveTo(x-9,y);ctx.lineTo(x+9,y);ctx.moveTo(x,y-9);ctx.lineTo(x,y+9);ctx.stroke();
        ctx.fillStyle=color;ctx.font='bold 20px sans-serif';
        ctx.fillText(name+' '+round(p.y)+' N',side?393:22,side?42:197);
      }
    }
    // Encode numerical time series in bounded chunks. Avoid retaining tens
    // of thousands of rows plus a second UTF-16 copy during a model switch.
    function stream(header){
      const parts=['\ufeff'];let lines=[];
      function flush(){
        if(lines.length){parts.push(new Blob([lines.join('\r\n')]));lines=[]}
      }
      function push(row){
        if(lines.length===0&&parts.length>1)parts.push('\r\n');
        lines.push(row.join(','));
        if(lines.length>=256)flush();
      }
      push(header);
      return {push,blob(){flush();return new Blob(parts,{type:'text/csv;charset=utf-8'})}};
    }
    function download(data,key){
      const name='AltSpice-3D-'+(r.solid?.dynamic?'Dynamic-':r.solid?.nodal?'Nodal-':r.solid?'FEM-':'')+(cfg.straight?'Straight':'Free')+'-'+key+'.csv';
      save(data.blob?data.blob():new Blob(['\ufeff'+data.map(a=>a.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),name);
    }
    function solidPanel(){
      const area=group(box,'solidPanel');
      status=el('strong',area);
      section=el('canvas',area);
      section.width=620;section.height=260;section.id='solidSection';
      section.setAttribute('aria-label','経路を展開した筋と腱の変形・相当応力。左右にドラッグして回転');
      let drag;
      section.onpointerdown=e=>{drag=[e.clientX,rotation];section.setPointerCapture(e.pointerId)};
      section.onpointermove=e=>{
        if(section.hasPointerCapture(e.pointerId)){
          rotation=drag[1]+(e.clientX-drag[0])*.03;
          paintSolid(r.samples[nearest(r.samples,t)]);
        }
      };
      if(r.solid.nodal){
        const controls=group(area);
        for(const [id,label] of [['stress','基質・腱'],['fascia','筋膜']]){
          const b=btn(controls,label,()=>{
            layer=id;
            for(const el of controls.children)el.setAttribute('aria-pressed',el===b);
            paintSolid(r.samples[nearest(r.samples,t)]);
          });b.setAttribute('aria-pressed',id===layer);
        }
        el('small',area,'白い点は独立節点、橙は骨に固定。左右にドラッグで回転');
      }else el('small',area,'展開図・横断面を強調　白線は線維方向。左右にドラッグで回転');
      values=group(area,'solidValues');
      for(let i=0;i<(r.solid.nodal?12:8);i++)el('span',values);
      const jumps=group(area);
      for(const [label,col] of [['最大圧迫',3],['最大筋膜力',4],['起始ピーク',5],['停止ピーク',6]]){
        btn(jumps,label,()=>{
          const off=P.activeSolids.stride*pick+col;
          jump(r.samples.reduce((a,b)=>a.solidFrame[off]>=b.solidFrame[off]?a:b).t);
        }).dataset.channel=col;
      }
      if(r.solid.dynamic){
        el('small',area,'厚さ0.38 mmの立体筋膜。筋膜表示は外層を含む四面体の相当応力です。');
        btn(group(area),'動的 FEM CSV',()=>{
          const rows=stream(['初接触基準 ms','筋ID','相対運動エネルギー mJ','筋膜相当応力 kPa','接触拘束','残差 RMS N']);
          let previous;
          for(const s of r.samples)if(s.nodes!==previous){
            previous=s.nodes;
            for(let j=0;j<104;j++)rows.push([+((s.t-r.hit)*1000).toFixed(6),m.muscles[j].id,1000*s.nodes.kinetic[j],1000*s.nodes.extra[3*j],s.nodes.extra[3*j+1],s.nodes.extra[3*j+2]]);
          }
          download(rows,'Inertia');
        });
      }
      if(r.solid.nodal)btn(group(area),'選択筋の節点 CSV',()=>{
        const rows=stream(['初接触基準 ms','ID','節点','骨固定','基準横 mm','基準厚 mm','基準長 mm','変位横 mm','変位厚 mm','変位長 mm']);
        let previous;
        for(const s of r.samples)if(s.nodes!==previous){
          previous=s.nodes;
          for(let j=0;j<(s.nodes.outer?117:63);j++){
            const off=j<63?189*pick+3*j:162*pick+3*(j-63),arr=j<63?s.nodes.u:s.nodes.outer;
            const pos=j<63?material.ref[j]:material.X3.subarray(3*j,3*j+3);
            rows.push([+((s.t-r.hit)*1000).toFixed(6),m.muscles[pick].id,j,+(j<7||j>=56&&j<63),...pos,...arr.subarray(off,off+3)]);
          }
        }
        download(rows,'Nodes-'+m.muscles[pick].id);
      });
      btn(group(area),'104筋 FEM 時系列 CSV',()=>{
        const fields=['幅変化率','厚み変化率','腱伸び mm','筋間圧 kPa','筋膜力 N','起始 MPa','停止 MPa','線維長比','平均体積比','要素最小体積比','能動入力 N','FEM 更新時筋腱長 mm'];
        const data=stream(['初接触基準 ms',...m.muscles.flatMap(u=>fields.map(label=>u.label+' / '+label))]);
        for(const s of r.samples)data.push([+((s.t-r.hit)*1000).toFixed(6),...Array.from(s.solidFrame,v=>+v.toFixed(6))]);
        download(data,'Solid');
      });
    }
    function paintSolid(s){
      const a=s.solidFrame,i=P.activeSolids.stride*pick;
      if(r.solid.nodal)P.nodalView.draw(section,material,s,pick,rotation,layer);
      else P.activeView.draw(section,material,a,i,rotation);
      const items=['幅 '+fmt(a[i]*100)+'%','厚み '+fmt(a[i+1]*100)+'%',
        '線維長比 '+fmt(a[i+7],3),'腱伸び '+fmt(a[i+2],2)+' mm',
        '筋間圧 '+fmt(a[i+3],2)+' kPa','筋膜力 '+fmt(a[i+4],2)+' N',
        '起始 '+fmt(a[i+5],2)+' MPa','停止 '+fmt(a[i+6],2)+' MPa'];
      if(s.nodes){
        const e=s.nodes.extra,k=3*pick;
        items.push('膜 '+fmt(e[k]*1000,2)+' kPa',(s.nodes.outer?'接触拘束 ':'接触積分点 ')+e[k+1],'残差 '+fmt(e[k+2],4)+' N','体積比 '+fmt(a[i+8],4));
      }
      items.forEach((v,k)=>values.children[k].textContent=v);
    }

    function summary(){
      const data=[['ID','筋','初接触基準・追加指令開始 ms','指令持続 ms','指令追加振幅 %','張力最大 ms','最大張力 N','仕事 J','初期長 mm','最短 mm','最長 mm','短縮区間 ms / 変化 mm','伸長区間 ms / 変化 mm','保持活動 %','指令変化 ms','復帰活動 %']];
      for(const row of rows){
        const {j,label,work,spans,on,peak,lead}=row,u=m.muscles[j],best=r.samples[peak];
        const lengths=r.samples.filter(s=>s.length).map(s=>s.length[j]*1000);
        const periods=sign=>spans.filter(p=>sign*p.mm>0).map(p=>'［'+relative(p.start)+' ～ '+relative(p.end)+'］ '+fmt(p.mm,3)).join('　');
        const live=lead[2]>0&&on<r.exit;
        data.push([u.id,label,live?relative(on):'',live?fmt(lead[1]*1000):'',live?fmt(lead[2]*100,2):0,
          best.tension[j]>0?relative(best.t):'',fmt(best.tension[j]),fmt(work,4),fmt(lengths[0],2),fmt(min(...lengths),2),fmt(max(...lengths),2),periods(-1),periods(1),fmt(100*r.samples[0].active[j],2),row.change!=null?relative(row.change):'',fmt(100*r.samples.at(-1).active[j],2)]);
      }
      download(data,'104');
    }
    function csv(){
      const data=[['初接触基準 ms','力 N','入力 W','へこみ mm','振れ mm',
        ...m.nodes.map((n,i)=>n.key+(i<3?' mm':' deg')),
        ...['右','左'].flatMap(k=>['横','鉛直','前'].map(u=>k+'床反力'+u+' N')),
        ...['拳','重心'].flatMap(k=>['X','Y','Z'].map(u=>k+u+' mm')),
        ...m.pads.flatMap((p,i)=>['X mm','Y mm','Z mm','Fx N','Fy N','Fz N','滑り'].map(u=>p.s+(i%6+1)+u)),
        ...joint.flatMap(k=>['軸力 N','せん断 N','曲げ N·m','ねじり N·m','垂直応力 MPa'].map(u=>k+u)),
        ...m.muscles.flatMap(a=>['指令','活動','筋腱長 mm','張力 N'].map(k=>a.label+k))]];
      for(const s of r.samples){
        const row=[(s.t-r.hit)*1000,s.force,s.watts,s.dent*1000,s.x*1000,...s.q.map((n,j)=>j<3?1000*n:180*n/Math.PI),
          ...(s.ground||Array(6)),...s.hand.slice(0,3).map(x=>1000*x),...(s.com?s.com.map(x=>1000*x):Array(3))];
        if(s.pads)for(const p of s.pads)row.push(...p.map((x,i)=>i<3?x*1000:x));
        else row.push(...Array(m.pads.length*7));
        for(const key of joint)for(const k of ['axial','shear','moment','torsion','stress'])row.push(s.force*r.frame.loads[key][k]);
        r.plan.forEach((_,j)=>row.push(s.input[j],s.active[j],1000*s.length[j],s.tension[j]));
        data.push(row.map(x=>typeof x==='number'?+x.toFixed(6):''));
      }
      download(data,'Series');
    }
    return {build,show,stop,pause,mode};
  };
})(AltSolid.anatomy);
