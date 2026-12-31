(function(A){
  'use strict';
  const P=A.physique,I=P.impact,$=id=>document.getElementById(id);
  const {min,max,round,abs}=Math,ms=x=>round(1000*x),fmt=(n,k=1)=>n.toFixed(k);
  const joint=['拳','手首','肘','肩'];
  const workerSource='const api=('+I.core.toString()+')();onmessage=({data})=>{try{postMessage({result:api.optimize(data,n=>postMessage({n}))})}catch(e){postMessage({error:e.message})}}';
  function nearest(a,t){
    let i=0,j=a.length-1;
    while(i<j){const k=(i+j)>>1;if(a[k].t<t)i=k+1;else j=k}
    return i&&abs(a[i-1].t-t)<abs(a[i].t-t)?i-1:i;
  }
  function track(m,r,j){
    const samples=r.samples;
    let peak=0,work=0,last=0,mode=0;
    const spans=[],lead=r.plan[j],on=lead[0];
    for(let i=1;i<samples.length&&samples[i].length;i++){
      const a=samples[i-1],b=samples[i],d=a.length[j]-b.length[j];
      const next=d>0?1:-1;
      if(b.tension[j]>samples[peak].tension[j])peak=i;
      work+=d*(b.tension[j]+a.tension[j])*.5;
      if((next!==mode&&mode||!samples[i+1]?.length)&&b.t-samples[last].t>.0005){
        const end=samples[i+1]?.length?i-1:i,start=samples[last],mm=(samples[end].length[j]-start.length[j])*1000;
        if(abs(mm)>.05)spans.push({start:start.t,end:samples[end].t,mm});
        last=end;
      }
      mode=next;
    }
    return {peak,on,lead,work,spans,j,label:m.muscles[j].label};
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
    const cfg={bagMass:32,stiffness:100,friction:.74};
    const wide=matchMedia('(min-width:1101px)');
    let m,r,docKey,task,frame=0,speed=.2,t=0,cloth={},hot=false,close=false,pick=5;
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
      box=group(hub,'bagMain');
      aux=group(hub,'bagAux');
      relocate();
      docKey='';
    }
    function options(){
      aux.replaceChildren();
      const {doc}=state();
      el('h2',aux,'計算条件');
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
      range('質量',cfg.bagMass,15,65,1,' kg',x=>{cfg.bagMass=x;show()});
      range('バッグ剛性',cfg.stiffness,55,180,5,'%',x=>{cfg.stiffness=x;show()});
      range('床の摩擦係数',cfg.friction,.15,1,.01,'',x=>{cfg.friction=x;show()});
      btn(aux,'体型・部位別の筋を編集',()=>switchTab('physique')).className='bagEnter';
      diagnostics=group(aux,'bagStats');
    }
    function show(){
      const {doc}=state(),key=JSON.stringify([doc,cfg]);
      if(key===docKey){if(r)paint(t);return}
      docKey=key;r=null;total=0;cloth={};options();
      m=I.prepare(doc,cfg);
      const cached=cache.get(key);
      if(cached){cancel();r=cached.r;total=cached.total;render();return}
      search();
    }
    function search(){
      cancel();
      const id=runId;
      box.replaceChildren();
      const wait=el('p',box,'筋活動の開始・持続・強さを探索中…');
      const meter=el('progress',box);meter.max=1916;
      note('筋の指令から関節運動とバッグへの伝達パワーを計算中');
      if(!r){
        $('length').textContent=$('width').textContent='—';
        const {model,doc}=state(),{posed,v}=I.rig(model,doc,m.q0);
        const body=P.solveSkin(posed,{...doc,values:v},{fast:true});
        view.update(model,'Rpec','skin',false,false,null,false,false,null,null,body);
      }
      function done({result,error,n}){
        if(id!==runId)return;
        if(n){meter.value=n;wait.textContent=n+' 試行　筋活動のタイミングを探索中…';return}
        task?.terminate();task=null;
        if(!result&&!r){box.replaceChildren();el('p',box,error);note(error,true);return}
        if(result){
          total+=result.count;
          if(!r||result.power>r.power)r=result;
          cache.set(docKey,{r,total});
          if(cache.size>3)cache.delete(cache.keys().next().value);
        }
        render();
        if(error)note(error+' 前の解を保持しています。',true);
      }
      const spec={...m,seed:56329+total};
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
      ['骨盤の前進','骨盤の回旋','体幹の回旋','肩','肘'].forEach((key,j)=>{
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
      seek.min=0;seek.max=1000*r.samples.at(-1).t;seek.setAttribute('aria-label','時刻');
      seek.oninput=()=>jump(seek.value*.001);
      const event=group(box,'bagLine bagEvents');
      for(const [label,time] of [['構え',0],['初接触',r.hit],['最大入力',r.powerT],['最大力',r.peakT],['振れ',r.swingT]]){
        const b=btn(event,label,()=>jump(time));
        b.title=relative(time)+' ms';
      }
      info=group(box,'bagNow');
      const legend=group(box,'bagLegend');
      el('strong',legend,'筋群と指令開始');el('b',legend,'短縮');el('b',legend,'伸長');
      el('small',box,'初接触 0 ms　黒線は指令、色の濃さは張力比');
      scope=group(box,'bagTracks');
      const order=row=>row.lead[2]&&row.on<r.exit?row.on:Infinity;
      rows=m.muscles.map((_,j)=>track(m,r,j)).sort((a,b)=>order(a)-order(b));
      for(const row of rows){
        const {label,j,lead,on,peak}=row;
        const h=group(scope,'bagRow');
        const b=btn(h,label,()=>{pick=j;detail();jump(r.samples[peak].t)});
        b.title=m.muscles[j].members.map(p=>p.name).join('、');
        row.button=b;
        const chart=group(h,'bagTrack');
        plot(chart,r,0,r.exit,(ctx,X,h,a,b)=>{
          for(let i=a;i<b;i++){
            const u=r.samples[i],v=r.samples[i+1];
            if(!v.length)break;
            ctx.globalAlpha=min(1,1.16*u.tension[j]/m.muscles[j].force);
            ctx.fillStyle=u.length[j]>v.length[j]?'#008575':'#cb5b23';
            ctx.fillRect(X(u.t),4,X(v.t)-X(u.t)+.4,h-4);
          }
          ctx.globalAlpha=1;ctx.fillStyle='#213a51';
          if(lead[2]>0)ctx.fillRect(X(on),0,X(lead[1]),4);
        },time=>{pick=j;detail();jump(time)},label+' の張力と筋腱長の変化');
        const onset=btn(h,lead[2]&&on<r.exit?String(ms(on-r.hit)):'—',()=>{pick=j;detail();jump(min(on,r.exit))});
        onset.title='活動指令の開始へ移動（ms）';
      }
      details=group(box,'bagDetail');
      detail();loadPanel();
      const actions=group(box,'bagLine bagActions');
      btn(actions,'追加探索',search).id='bagMore';
      btn(actions,'時系列 CSV',csv);
      btn(actions,'体型を編集',()=>switchTab('physique'));
      const about=el('details',box);
      el('summary',about,'計算法と適用範囲');
      el('p',about,'11筋群の活動指令の開始・持続・振幅を変え、バッグ表面への正の入力 F×v の瞬間最大を探します。追加探索では別の初期集団を試し、最良解を残します。');
      el('p',about,'筋断面から求めた張力を、活動の遅れと等価筋腱長・速度で補正します。低速再生では接触区間を12コマ以上に分け、離脱後の揺れは等速に戻します。黒線は活動指令、筋名を押すとその筋群の最大張力に移動します。色は張力の上限に対する比です。');
      el('p',about,'足を固定し、床摩擦を制約とした水平面5自由度の近似です。右腕は初接触時の姿勢で線形化した12本の梁、バッグは半径方向の三角形1,536要素と振り子で表現します。離れた後はバッグの自由振動を解き、腕は表示用に構えへ戻します。');
      el('p',about,'結果は試した範囲内の最大です。ヒトの実測、医学的な安全限界、全姿勢での大域最大は示しません。');
      note(total.toLocaleString()+' 試行の最良解　／　水平面 5 自由度・11 筋群');
      jump(r.powerT);
    }
    let live;
    function detail(){
      const row=rows.find(a=>a.j===pick),j=row.j,u=m.muscles[j],peak=r.samples[row.peak];
      for(const a of rows)a.button.setAttribute('aria-pressed',a===row);
      details.replaceChildren();
      el('strong',details,u.label+'　／　'+fmt(row.work,2)+' J');
      el('small',details,u.members.map(p=>p.name).join('・'));
      const [on,d,a]=row.lead;
      el('div',details,a&&on<r.exit?'指令 '+relative(on)+' 〜 '+relative(min(on+d,r.exit))+' ms　振幅 '+round(100*a)+'%':'指令なし');
      btn(details,'最大張力 '+round(peak.tension[j])+' N　'+relative(peak.t)+' ms',()=>jump(peak.t));
      live=el('div',details);
      for(const p of row.spans){
        const b=btn(details,(p.mm>0?'伸長':'短縮')+'　'+relative(p.start)+' 〜 '+relative(p.end)+' ms　'+fmt(abs(p.mm),2)+' mm',()=>jump((p.start+p.end)*.5));
        b.className=p.mm>0?'stretch':'shorten';
      }
    }
    function paint(time){
      const {doc,model}=state();
      const i=nearest(r.samples,time),s=r.samples[i];
      const dt=frame?max(.001,min(.042,time-t)):0;t=time;
      if(!frame)cloth={};
      const body=I.surface(model,doc,m,r,s,hot,close,cloth,dt);
      view.update(model,'Rpec','skin',false,false,null,false,false,null,null,body);
      clock.textContent=relative(s.t)+' ms';seek.value=s.t*1000;
      scope.style.setProperty('--cursor',min(100,100*s.t/r.exit)+'%');
      graph.style.setProperty('--cursor',max(0,min(100,100*(s.t-r.hit)/(r.exit-r.hit)))+'%');
      info.textContent=round(s.force)+' N　'+round(s.watts)+' W　へこみ '+fmt(s.dent*1000)+' mm　振れ '+fmt(s.x*100)+' cm';
      for(const a of diagnostics.querySelectorAll('[data-scale]'))a.textContent=fmt(s.force*a.dataset.scale,+a.dataset.digits);
      loadTable.textContent=s.length?'床推力 '+round(s.ground)+' N　回旋 '+round(s.turn)+' N·m':'離脱後　バッグの自由振動';
      live.textContent=s.length?'活動 '+round(100*s.active[pick])+'%　筋腱長 '+fmt(1000*s.length[pick])+' mm　張力 '+round(s.tension[pick])+' N':'離脱後の筋活動は計算対象外です。';
    }
    function jump(time){pause();paint(time)}
    function toggle(){
      if(frame)return pause();
      if(t>=r.samples.at(-1).t||t===r.powerT)t=0;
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
    function csv(){
      const data=[['初接触基準 ms','力 N','入力 W','へこみ mm','振れ mm','骨盤前後 mm','骨盤 °','体幹 °','肩 °','肘 °','床推力 N','床回旋 N·m',
        ...joint.flatMap(k=>['軸力 N','せん断 N','曲げ N·m','垂直応力 MPa'].map(u=>k+u)),
        ...m.muscles.flatMap(a=>['指令','活動','筋腱長 mm','張力 N'].map(k=>a.label+k))]];
      for(const s of r.samples){
        const row=[(s.t-r.hit)*1000,s.force,s.watts,s.dent*1000,s.x*1000,...s.q.map((n,j)=>j?180*n/Math.PI:n*1000),s.ground,s.turn];
        for(const key of joint)for(const k of ['axial','shear','moment','stress'])row.push(s.force*r.frame.loads[key][k]);
        r.plan.forEach(([on,d,a],j)=>row.push(...s.active?[a*max(0,min(1,(s.t-on)/.016,(on+d-s.t)/.016)),s.active[j],1000*s.length[j],s.tension[j]]:['','','','']));
        data.push(row.map(x=>typeof x==='number'?+x.toFixed(6):''));
      }
      save(new Blob(['\ufeff'+data.map(a=>a.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'AltSpice-Impact.csv');
    }
    return {build,show,stop,pause};
  };
})(AltSolid.anatomy);
