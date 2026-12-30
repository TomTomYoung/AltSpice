(function(root,D,L){
  'use strict';
  const $=id=>document.getElementById(id);
  const pad=n=>String(n).padStart(2,'0');
  // Reference results from docs/lock-trials.csv. The simulation below always
  // integrates the current inputs; the reference table is for comparison only.
  const benchmark=[
    [true,false,true,true],[true,false,true,true],[false,false,true,true],
    [false,true,true,false],[true,false,true,false],[true,true,true,true]
  ];
  // Base-case remaining overlaps, rounded from docs/lock-upgrade-trials.csv.
  const upgraded=[null,null,37.00,24.33,21.33,17.93];
  const descriptions=[
    '木鍵で閂を引き、戻して鍵を抜きます。ピンが案内と閂の両方に残るかを調べます。',
    '六本のピンを持ち上げ、鉄鍵で閂を動かします。鍵を引き抜いた後まで重力を作用させます。',
    '匙を押して牡金具を抜きます。匙を戻してから、ばねが開いた金具を押し込みます。判定は筒とばね軸の掛かりに限ります。',
    '鉤を上げて閂を横に引きます。戻すときは、くぼみの反対側の縁に鉤を当てます。',
    '鍵を回して閂を押し、同じ鍵を逆回転させます。閂には操作力を直接加えません。',
    '元図には鍵がありません。二枚のレバーには外部トルク、閂には別の操作力を与える条件付きの試験です。'
  ];
  function explanation(r){
    if(!r.valid)return '判定保留。貫入または接触速度の残差が許容値を超えました。時間刻みと条件を確認してください。';
    if(r.opts.omitDog&&!r.lock){
      const dx=Math.abs(r.closed.mm-r.frames[0].mm);
      return '送り歯なし。'+(r.reverse?'施錠':'解錠')+'は不成立です。開始時から施錠判定までの閂の変位は '+dx.toFixed(2)+' mm です。';
    }
    if(!r.reverse&&!r.unlock){
      let s='解錠できません。受けとの重なりが '+r.open.overlap.toFixed(2)+' mm 残りました。';
      if(r.n===4&&r.events['鑰 × 閂の案内・下'])s+='鉤先が下側の案内に当たっています。';
      if(r.n===3)s+='ばね軸が筒の出口を通り切っていません。';
      return s+' 施錠だけを試すには「開いた位置から施錠」を選びます。';
    }
    if(!r.lock){
      if(r.n<=2 && r.closed.q.slice(3).some(q=>q>74/3000))return '鍵を抜くとピンが案内の下に落ちました。閂を戻しても、ピンで留めることができません。';
      if(r.n===5&&r.closed.clear)return '戻す操作の後も閂は受けの外にあります。鍵が閂に力を伝える接点を確認してください。';
      return '戻す操作の後も、必要な掛かりがそろいません。';
    }
    const start=r.reverse?'施錠が成立しました。':'解錠から再施錠まで成立しました。';
    if(r.opts.improved&&r.holds){
      const seat=r.seated===null?'':r.seated?'止め具は溝に留まりました。':'止め具は溝から浮いたか、中心を外れました。';
      return start+seat+'保持試験後の重なりは '+r.final.overlap.toFixed(2)+' mm です。';
    }
    return start+(r.holds?'試験終了時も掛かりが残りました。':'その後、出力部を引くと掛かりが外れました。')+
      (r.n===6&&!r.opts.improved?' 閂の駆動は別入力です。':'');
  }
  function annotate(n,r,f){
    const labels=[],xShift=f.mm*3;
    let overlay='';
    if(n===3){
      const tip=560+f.q[1]*3000;
      labels.push({text:'筒口の斜面',x:326,y:328,px:327,py:251},
                  {text:'匙の先',x:tip<325?123:577,y:328,px:tip,py:240});
    }else if(n===4||n===5){
      const {x,y,sign}=D.catchSpec(n);
      const head=y+sign*31+f.q[r.axes.indexOf('止め具 Y')]*3000,end=y+sign*50;
      const path=['M'+x+' '+head];
      for(let j=1;j<8;j++)path.push('L'+(x+(j%2?6:-6))+' '+(head+(end-head)*j/8));
      path.push('L'+x+' '+end);
      overlay='<path d="'+path.join(' ')+'" fill="none" stroke="#fff4d8" stroke-width="1.5" stroke-linejoin="round"/>';
      labels.push({text:'止め具',x:n===4?592:123,y:n===4?58:154,px:x,py:head-sign*9},
                  {text:'止め溝',x:n===4?339:109,y:n===4?36:237,px:x+xShift,py:y});
    }else if(n===6){
      labels.push({text:'押し歯',x:85,y:197,px:252+f.q[1]*3000,py:169+f.q[2]*3000});
      if(!r.opts.omitDog)labels.push({text:'送り歯',x:580,y:191,px:520+f.q[1]*3000,py:147+f.q[2]*3000});
      labels.push({text:'受け爪',x:557,y:28,px:541+xShift,py:109});
    }
    return {labels,overlay};
  }
  function download(data,name,type){
    const file=document.createElement('a');
    file.download=name;
    file.href=URL.createObjectURL(new Blob([data],{type}));
    file.click();setTimeout(()=>URL.revokeObjectURL(file.href),30000);
  }
  function mount(diagram){
    let n=0, rev=false, improved=false, omitDog=false, trial, version=0, frameId=0,index=0,spatial=false,view;
    const memo=new Map(),Y=root.LockCylinder,cy=Y.panel(),oldSteps=$('step').innerHTML;
    let cylinder=false,wrong=false;
    const pressed=(id,bool)=>$(id).setAttribute('aria-pressed',String(bool));
    const set=(id,s)=>$(id).textContent=s;
    const which=()=>$('direction').value==='return';
    const conditions=()=>({mu:$('mu').valueAsNumber,force:$('cap').valueAsNumber,
      load:$('pull').valueAsNumber,hz:+$('step').value,...(cylinder?
        {wrong,reverse:which(),torque:$('torque').valueAsNumber,k:$('stiff').valueAsNumber}:{revised:rev,improved,omitDog})});
    const ids=['opened','closed','held','runMotion','moment','cutfile','partfile','trace','pairs','sheetFile','meshFile','planar','spatial'];
    const title=r=>'Lock-'+pad(r.n)+(r.o?(r.o.wrong?'-comparison':'-standard'):r.opts.improved?(r.opts.omitDog?'-C-no-dog':'-C'):r.opts.revised?'-B':'-A')+(r.reverse?'-return':'-cycle');
    const scaleX=(r,t)=>68+665*(t-r.frames[0].t)/(D.end-r.frames[0].t);
    function graph(r){
      const fs=r.frames,x=t=>scaleX(r,t);
      const span=Math.max(2,...fs.map(f=>Math.abs(f.overlap)));
      const peak=Math.max(.1,...fs.map(f=>Math.max(f.normal,f.friction)));
      const path=(fn,col)=>'<path fill="none" stroke="'+col+'" stroke-width="2.5" d="M'+
        fs.map(f=>x(f.t).toFixed(2)+' '+fn(f).toFixed(2)).join('L')+'"/>';
      const label=(x,y,txt,fill='#315666')=>'<text x="'+x+'" y="'+y+'" font-size="15" fill="'+fill+'">'+txt+'</text>';
      let art=label(8,16,'重なり  mm')+label(4,39,span.toFixed(1))+label(35,68,'0')+label(0,100,'−'+span.toFixed(1))+
        label(68,126,'法線力 N','#086a63')+label(168,126,'摩擦力 N','#a4582e')+label(0,151,peak.toFixed(1))+
        label(35,198,'0')+'<path d="M68 63H733M68 193H733" stroke="#839ba4" stroke-dasharray="3 3"/>';
      for(const t of [fs[0].t, ...(r.reverse?[]:[1.3]),2.3,3.1,3.4]){
        art+='<path d="M'+x(t)+' 24V193" stroke="#ccd7d6"/>'+label(x(t)-13,218,t.toFixed(1)+'s');
      }
      $('plot').innerHTML=art+path(f=>63-f.overlap*37/span,'#174e70')+
        path(f=>193-f.normal*54/peak,'#08786d')+path(f=>193-f.friction*54/peak,'#ce6938')+
        '<line id="hair" y1="20" y2="195" stroke="#c14325" stroke-width="2"/>';
    }
    function show(i){
      if(!trial)return;
      index=i;
      const f=trial.frames[i];
      $('moment').value=i;
      set('time',f.t.toFixed(2)+' s');
      set('instant',f===trial.final?'保持判定':f===trial.closed?'施錠判定':
        f===trial.open?(trial.reverse?'施錠開始':'解錠判定'):
        f.t>D.closeTime?'保持試験':f.t>D.openTime?'施錠操作':'解錠操作');
      set('distance',(f.overlap>=0?'重なり ':'隙間 ')+Math.abs(f.overlap).toFixed(2)+' mm');
      set('touch',(f.pair||'部品間の反力なし')+'　全体の法線力 '+f.normal.toFixed(2)+' N ／ 摩擦 '+f.friction.toFixed(2)+' N');
      $('moment').setAttribute('aria-valuetext',f.t.toFixed(2)+' 秒');
      const cur=scaleX(trial,f.t);
      $('hair').setAttribute('x1',cur);$('hair').setAttribute('x2',cur);
      if(cylinder){
        cy.show(trial,f,spatial);
        if($('cySheet').open)$('cyDrawing').innerHTML=Y.sheet(trial.m,f);
        return;
      }
      const parts=D.pose(trial,i);
      if(spatial){
        if(!view)view=AltSolid.view($('solidView'),()=>{},new THREE.Box3(
          new THREE.Vector3(-128,-99,-14),new THREE.Vector3(128,64,14)));
        view.update(AltSolid.build(L.solid({n,simulation:parts})),null);
      }else{
        const {labels,overlay}=trial.opts.improved?annotate(n,trial,f):{labels:[],overlay:''};
        let content=diagram({parts,arrows:[],labels})+overlay;
        if(f.point){
          const [x,y]=f.point;
          content+='<g transform="translate('+x+','+y+')"><circle r="13" stroke="#fff8dc" stroke-width="2" fill="none"/><circle r="6" fill="#ff593d"/></g>';
        }
        $('simulation').innerHTML=content;
      }
    }
    function resetView(){
      if(cylinder)return cy.reset();
      if(!view)return;
      view.orient(.26,.18);view.fit();
      view.scale(Math.min(2.12,.93*$('solidView').clientWidth/$('solidView').clientHeight));
    }
    function mode(on){
      spatial=on;
      pressed('planar',!on);pressed('spatial',on);
      $('simulation').style.visibility=on?'hidden':'visible';
      $('solidView').hidden=cylinder||!on;
      $('cyView').hidden=!cylinder||!on;
      $('defaultCamera').hidden=!on;
      show(index);
      if(on)resetView();
    }
    function pause(){
      cancelAnimationFrame(frameId);frameId=0;
      set('runMotion',trial&&index===trial.frames.length-1?'▶ もう一度':'▶ 再生');
    }
    function seek(i){
      if(!trial)return;
      show(i);pause();
    }
    function playback(){
      if(!trial)return;
      if(frameId){pause();return;}
      if(index===trial.frames.length-1)show(0);
      set('runMotion','Ⅱ 停止');
      let then=null,position=index;
      function tick(now){
        if(then!==null)position+=Math.max(0,Math.min(now-then,100))/20; // 0.5x playback at 100 samples/s
        then=now;
        const i=Math.min(Math.floor(position),trial.frames.length-1);
        if(i!==index)show(i);
        if(i===trial.frames.length-1)pause();
        else frameId=requestAnimationFrame(tick);
      }
      frameId=requestAnimationFrame(tick);
    }
    function marker(id,title,val,f){
      const e=$(id),label=val===null?'対象外':val?'成立':'不成立';
      e.dataset.value=!trial.valid||val===null?'off':val?'yes':'no';
      e.innerHTML=title+'　<b>'+(trial.valid?label:'保留')+'</b><small>'+f.t.toFixed(2)+' 秒</small>';
      e.onclick=()=>seek(trial.frames.indexOf(f));
    }
    function checkpoints(r){
      const box=$('checkpoints');
      box.replaceChildren();
      if(cylinder)return Y.checkpoints(r,box,seek);
      if(!r.opts.improved||!r.valid){box.hidden=true;return;}
      // Select a sample during actual contact, not a preset time.
      function link(label,part,from,to){
        const hit=Object.entries(r.events).filter(([k,v])=>k.includes(part)&&v.t<to&&v.until>from)
          .sort((a,b)=>b[1].impulse-a[1].impulse)[0];
        if(!hit)return;
        const evt=hit[1];
        const time=(Math.max(from,evt.t)+Math.min(to,evt.until))/2;
        const choices=r.frames.filter(f=>f.t>=from&&f.t<=to&&f.pair.includes(part));
        if(!choices.length)return;
        const f=choices.reduce((p,q)=>Math.abs(p.t-time)<Math.abs(q.t-time)?p:q);
        const button=document.createElement('button');
        button.textContent=label+'　'+f.t.toFixed(2)+' s';
        button.onclick=()=>seek(r.frames.indexOf(f));
        box.append(button);
      }
      if(n===3){
        link('匙で圧縮','匙の先',0,1.2);
        link('筒口を通過','筒口',2,2.95);
      }else if(n===6){
        link('レバーを上げる','鍵の押し歯',.05,.44);
        link('閂を引く','受け爪 1',.46,1.12);
        link('閂を戻す','受け爪 2',1.48,2.16);
      }else{
        const edge='止め溝 '+(n===4?'右':'左');
        link('止め具が動く',edge,.45,1.1);
        link('溝に戻る',edge,1.50,2.15);
      }
      box.hidden=!box.childElementCount;
    }
    function ready(r){
      trial=r;
      if(cylinder){r.opts=r.o;r.reverse=r.o.reverse;}
      $('busy').hidden=true;
      for(const id of ids)$(id).disabled=false;
      $('moment').max=r.frames.length-1;
      $('opened').hidden=r.reverse;
      marker('opened','解錠',r.unlock,r.open);
      marker('closed',r.reverse?'施錠':'再施錠',(cylinder?r.open.overlap<0:r.open.clear)?r.lock:null,r.closed);
      marker('held','保持',r.lock?r.holds:null,r.final);
      set('outcome',cylinder?Y.describe(r):explanation(r));
      checkpoints(r);
      const opt=r.opts;
      set('applied','表示中の計算　μ = '+opt.mu+' ／ 操作力上限 '+opt.force+' N ／ 保持試験 '+opt.load+
        ' N ／ 刻み '+(1000/opt.hz)+' ms'+(cylinder?' ／ ばね '+opt.k+' N/mm ／ トルク上限 '+opt.torque+' N·m':''));
      const values=cylinder?Y.metrics(r):[
        ['出力部の質量',(r.outputMass*1000).toFixed(1)+' g'],
        ['操作力の最大値',r.peakDrive.toFixed(2)+' N'],
        ['摩擦損失',(r.loss*1000).toFixed(2)+' mJ'],
        ['最大貫入',(r.maxPen*1000).toFixed(3)+' μm'],
        ['速度残差',r.residual.toExponential(2)+' m/s'],
        ['接触した組',Object.keys(r.events).length+' 組']
      ];
      if(r.opts.improved)values.push(['操作した軸',r.inputs.join('・')],
        ['保持中の最小の重なり',r.lock?r.minOverlap.toFixed(2)+' mm':'対象外'],
        r.seated===null?['解錠時の移動量',r.reverse?'対象外':Math.abs(r.open.mm).toFixed(2)+' mm']:
          ['保持中の止め具の浮き',r.lock?r.maxRise.toFixed(3)+' mm':'対象外']);
      $('metrics').innerHTML=values.map(([a,b])=>'<div>'+a+'<strong>'+b+'</strong></div>').join('');
      graph(r);
      seek(0);
      if(spatial)resetView();
    }
    function calculate(){
      if(!n || !$('settings').reportValidity())return;
      const opt=conditions(),reverse=which(),tag=JSON.stringify([n,opt,reverse]);
      pause();const token=++version;
      trial=null;
      $('checkpoints').hidden=true;
      pressed('cyGood',!wrong);pressed('cyBad',wrong);
      $('cyBad').disabled=cylinder&&reverse;
      if(cylinder)$('direction').options[1].disabled=wrong;
      const note=cylinder?(n===7?'片縁の切り欠きで 4 組のピンを動かします。':'表裏のくぼみで 6 組のピンを動かします。')+
        (wrong?(n===7?'比較鍵は 2 列目の切り欠きを深くしています。':'比較鍵は表裏とも 2 列目のくぼみを浅くしています。'):'鍵を回すと偏心ピンが長穴を押し、閂を動かします。'):
        omitDog?'対照試験　送り歯を取り外し、残りの鍵を同じように動かします。':
        improved?'改修 C　'+D.improvements[n-1]+'。'+(n===6?'鍵を持ち上げ、左へ引いて右に戻します。':''):
        (rev?'修正案　'+D.revisions[n-1]+'。':'元図　')+
        (rev&&n===6?'連結した押し歯を動かし、閂を別に駆動します。':descriptions[n-1]);
      set('variant',note);
      pressed('original',!rev);pressed('revision',rev&&!improved);pressed('upgrade',improved);
      $('control').hidden=!(n===3||n===6&&improved);
      $('control').dataset.mu=opt.mu===.35?'0.25':'0.35';
      set('control',n===3?(opt.mu===.35?'μ = 0.25 で試す':'μ = 0.35 で試す'):
        omitDog?'送り歯を戻す':'送り歯を外す');
      $('simulation').setAttribute('viewBox',n===1?'0 0 800 490':n===2?'0 0 800 525':n===3&&improved?'-30 0 835 370':'0 0 800 370');
      if(memo.has(tag)){ready(memo.get(tag));return;}
      for(const id of ids)$(id).disabled=true;
      $('busy').hidden=false;
      set('busy','接触と摩擦を計算中…');
      for(const id of ['outcome','touch','plot','metrics','time','instant','distance','applied','simulation','opened','closed','held'])set(id,'');
      if(cylinder)for(const id of ['cyDrawing','pinStates','cyStatus','cySpec','keyPlan'])set(id,'');
      const it=cylinder?Y.integrate(n,opt):D.integrate(n,opt,reverse);
      function batch(){
        if(token!==version)return;
        const now=performance.now();
        try{
          let step;
          do step=it.next();while(!step.done&&performance.now()-now<35);
          if(step.done){
            if(memo.size>=20)memo.delete(memo.keys().next().value);
            memo.set(tag,step.value);ready(step.value);
          }else{
            set('busy','接触と摩擦を計算中　'+Math.floor(step.value*100)+'%');
            setTimeout(batch,0);
          }
        }catch(e){set('busy','計算を中止しました。'+e.message);console.error(e);}
      }
      setTimeout(batch,0);
    }
    function select(chapter){
      pause();version++;trial=null;n=chapter;
      if(!n)return;
      cylinder=n===7||n===8;
      wrong=false;
      for(const id of ['cyKeys','cyPins','cyHint','cyNotes','meshFile','sheetFile'])$(id).hidden=!cylinder;
      for(const id of ['versions','redDot','pastTrials','modelNotes'])$(id).hidden=cylinder;
      for(const id of ['stiff','torque'])$(id).parentElement.hidden=$(id).disabled=!cylinder;
      $('direction').options[1].disabled=false;
      $('lab').classList.toggle('cylinder',cylinder);
      $('step').innerHTML=cylinder?'<option value="5000">0.2 ms</option><option value="10000">0.1 ms</option>':oldSteps;
      $('cap').defaultValue=cylinder?'24':'12';
      set('forceLabel',cylinder?'軸力上限 N':'操作力上限 N');
      mode(false);
      $('settings').reset();omitDog=false;
      $('upgrade').hidden=!D.improvements[n-1];
      rev=improved=!$('upgrade').hidden;
      if(n===3)$('mu').value=.35;
      $('direction').value='cycle';
      calculate();
    }
    for(const id of ['original','revision','upgrade'])$(id).onclick=()=>{
      if(!$('settings').reportValidity())return;
      rev=id!=='original';improved=id==='upgrade';omitDog=false;
      calculate();
    };
    for(const id of ['cyGood','cyBad'])$(id).onclick=()=>{
      if(!$('settings').reportValidity())return;
      wrong=id==='cyBad';
      calculate();
    };
    $('control').onclick=()=>{
      if(!$('settings').reportValidity())return;
      if(n===3)$('mu').value=$('control').dataset.mu;
      else omitDog=!omitDog;
      calculate();
    };
    $('direction').onchange=()=>{
      if(!$('settings').reportValidity())$('direction').value=trial?.reverse?'return':'cycle';
      else calculate();
    };
    $('settings').onsubmit=e=>{e.preventDefault();calculate();};
    $('standard').onclick=()=>{
      $('settings').reset();omitDog=false;
      if(cylinder){wrong=false;$('direction').value='cycle';}
      calculate();
    };
    $('moment').oninput=e=>seek(e.target.valueAsNumber);
    $('runMotion').onclick=playback;
    $('defaultCamera').onclick=resetView;
    window.addEventListener('resize',()=>{if(n&&spatial&&trial)resetView();});
    $('planar').onclick=()=>mode(false);
    $('spatial').onclick=()=>mode(true);
    $('plot').onclick=e=>{
      if(!trial)return;
      const rect=e.currentTarget.getBoundingClientRect();
      const t=((e.clientX-rect.left)*760/rect.width-68)/665;
      seek(Math.round(Math.max(0,Math.min(t,1))*(trial.frames.length-1)));
    };
    document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
    for(const [id,kind] of [['partfile','solid'],['cutfile','cad']])$(id).onclick=()=>{
      if(!trial)return;
      pause();
      const caption=(improved?(omitDog?'改修C 送り歯なし':'改修C'):rev?'修正B':'元図')+' '+trial.frames[index].t.toFixed(2)+' s';
      const data=cylinder?Y[kind](trial.m,trial.frames[index],false):L[kind]({n,simulation:D.pose(trial,index),caption});
      download(JSON.stringify(data),title(trial)+'-'+kind+'-'+index+'.json','application/json');
    };
    $('cySheet').ontoggle=()=>{
      if(trial&&cylinder&&$('cySheet').open)$('cyDrawing').innerHTML=Y.sheet(trial.m,trial.frames[index]);
    };
    $('sheetFile').onclick=()=>{
      if(!trial||!cylinder)return;
      pause();download(Y.sheet(trial.m,trial.frames[index]),title(trial)+'-'+index+'.svg','image/svg+xml');
    };
    $('meshFile').onclick=()=>{
      if(!trial||!cylinder)return;
      pause();
      const rows=AltSolid.build(Y.solid(trial.m,trial.frames[index]));
      download(AltSolid.glb(rows),title(trial)+'-'+index+'.glb','model/gltf-binary');
    };
    function csv(header,data,suffix){
      const text=[header,...data].map(row=>row.join(',')).join('\r\n');
      download('\ufeff'+text,title(trial)+'-'+suffix+'.csv','text/csv;charset=utf-8');
    }
    $('trace').onclick=()=>{
      const r=trial;if(!r)return;
      if(cylinder)return Y.trace(r,csv);
      csv(['time_s','position_mm','velocity_m_s','overlap_mm','retained','contact_N','friction_N',
        'drive_N','dissipation_J','principal_pair','mu','force_limit_N','load_N','dt_s','valid',
        'variant','input_axes','dog_removed',
        ...D.build(n,rev,r.opts.segments,improved,omitDog).axes.map(q=>q.name+'_'+q.unit)],
        r.frames.map(f=>[f.t,f.mm,f.v,f.overlap,f.retained,f.normal,f.friction,f.drive,f.loss,f.pair,
          r.opts.mu,r.opts.force,r.opts.load,1/r.opts.hz,r.valid,improved?'C':rev?'B':'A',r.inputs.join(' / '),omitDog,...f.q]),'trace');
    };
    $('pairs').onclick=()=>{
      if(!trial)return;
      csv(['pair','first_s','last_s','normal_Ns','friction_Ns','peak_step_N'],
        Object.entries(trial.events).map(([name,v])=>[name,v.first??v.t,v.last??v.until,v.normal??v.impulse,v.friction,v.peak]),'contacts');
    };
    $('trials').innerHTML=benchmark.map((r,i)=>'<tr><th><a href="#test'+pad(i+1)+'">'+
      pad(i+1)+' '+L.names[i]+'</a></th>'+[r[0],r[1],r[3]].map(b=>'<td class="'+(b?'yes':'no')+'">'+
      (b?'成立':'不成立')+'</td>').join('')+'<td class="yes">'+
      (upgraded[i]===null?'―':upgraded[i].toFixed(2)+' mm')+'</td></tr>').join('');
    return {select,pause};
  }
  root.LockLab={mount,benchmark,upgraded};
})(globalThis,LockDynamics,AltLocks);
