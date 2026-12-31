// Dental load case. All displayed forces and exported values use the same step.
(function(S){
  'use strict';
  const $=id=>document.getElementById(id),B=S.bite;
  const fmt=(x,d=2)=>(Math.abs(x)<.5*10**-d?0:x).toFixed(d);
  const numbers=[18,17,16,15,14,13,12,11,21,22,23,24,25,26,27,28,
    48,47,46,45,44,43,42,41,31,32,33,34,35,36,37,38];
  const modes=[['root','歯根膜'],['layer','膜単体'],['load','歯別負荷'],['joint','顎と咬筋']];
  S.anatomy.forceUI=function({panel,el,button,control,heading,choose,apply,renderPanel,scene,view,focus,state,save}){
    let mode='root',timed=false,step=20,playing=false,timer,answer,sequence;
    function stop(){
      clearTimeout(timer);playing=false;
      if($('runCycle'))$('runCycle').textContent='再生';
    }
    function selectMode(value){
      mode=value;focus();
      view.orient(mode==='root'||mode==='layer'?7:0,mode==='root'||mode==='layer'?16:mode==='load'?8:0);
    }
    function activate(){selectMode('root')}
    function setStep(value){step=value;scene()}
    function run(){
      if(playing){stop();return}
      playing=true;
      $('runCycle').textContent='停止';
      let i=step>=40?0:step;
      function tick(){
        if(!playing||!$('runCycle'))return stop();
        const start=performance.now();
        setStep(i++);
        if(i>40)return stop();
        timer=setTimeout(tick,Math.max(0,50-(performance.now()-start)));
      }
      tick();
    }
    function build(){
      stop();
      const {model,num}=state(),node=model.ligaments.get(num);
      const views=el('div',panel,null,'seg modes');
      for(const [key,label] of modes){
        const b=button(views,label,()=>{selectMode(key);scene()},'');b.dataset.forceView=key;
      }
      const row=el('div',panel,null,'forceStats');
      for(const [key,title] of [['total','総咬合力'],['load',num+' の荷重'],['sink','沈み込み']]){
        const div=el('div',row);el('span',div,title);el('b',div).id='force-'+key;
      }
      const summary=el('div',panel,null,'forceSummary');
      el('span',summary).id='touchCount';
      button(summary,'分布図・全32本の数値',report,'').id='loadReport';
      const bar=el('div',panel,null,'subhead');
      el('span',bar,'咬筋の活動率');
      button(bar,'顎を閉じる',()=>{
        stop();
        if(apply(d=>{for(const [k,,def] of S.teeth.motion)d.values[k]=def}))renderPanel();
      },'link').id='clenchJaw';
      const muscle=el('div',panel,null,'shapeFields biteForm');
      function driveControl(host,[key,label,,lo,hi,unit,inc]){
        control(host,label,model.drive[key],lo,hi,inc,unit,(d,v)=>{stop();(d.bite??={})[key]=v},'bite-'+key);
      }
      B.drive.slice(0,2).forEach(s=>driveControl(muscle,s));
      el('div',panel,null,'muscleN').id='muscleN';
      $('muscleN').title='咬筋の張力（N）と作用線方向の短縮量（mm）';
      const inputs=el('div',panel,null,'shapeActions biteActions');
      for(const [name,right,left] of [['脱力',0,0],['右だけ',80,0],['左右均等',60,60],['左だけ',0,80]]){
        button(inputs,name,()=>{
          stop();timed=false;
          if(apply(d=>{d.bite={...d.bite,right,left}}))renderPanel();
        },'');
      }
      const steps=el('div',panel,null,'seg modes forceSwitch');
      for(const [key,label] of [['steady','静的つり合い'],['cycle','時間変化　2秒']]){
        const b=button(steps,label,()=>{
          stop();timed=key==='cycle';step=timed?0:20;scene();
        },'');b.dataset.solver=key;
      }
      const playback=el('div',panel,null,'cycleBox');playback.id='cycleBox';
      const chart=el('canvas',playback);chart.width=600;chart.height=154;chart.id='biteHistory';
      chart.setAttribute('aria-label','総咬合力と選択歯の沈み込みの時間変化');
      const scrub=el('div',playback,null,'scrub');
      button(scrub,'再生',run,'').id='runCycle';
      const slider=el('input',scrub);
      Object.assign(slider,{type:'range',min:0,max:40,step:1,id:'cycleTime',value:step});
      slider.setAttribute('aria-label','時刻');
      slider.oninput=()=>{stop();setStep(+slider.value)};
      el('b',scrub).id='timeReading';
      el('small',playback,'0〜0.4 秒で収縮、1 秒まで保持、1.4 秒で解放。再生速度は描画性能に依存します。');
      const title=el('div',panel,null,'archTitle');
      el('span',title,'右');el('span',title,'歯別荷重　上顎 ／ 下顎');el('span',title,'左');
      const grid=el('div',panel,null,'odontogram loadGrid');
      for(const n of numbers){
        const b=button(grid,n,()=>{focus();choose('tooth'+n)},'');b.dataset.loadTooth=n;
        b.setAttribute('aria-pressed',n===num);
        b.setAttribute('aria-label',model.parts.get('tooth'+n).p.name);
      }
      heading(num+' の歯根膜','この膜を戻す',d=>{if(d.edits[node.p.parent])delete d.edits[node.p.parent].pdl});
      el('div',panel,null,'forceProps').id='pdlMetrics';
      const form=el('div',panel,null,'shapeFields biteForm');
      for(const [key,label,,lo,hi,unit,inc] of B.support){
        control(form,label,node.p.params[key],lo,hi,inc,unit,(d,v)=>{
          stop();
          const entry=d.edits[node.p.parent]??={};
          (entry.pdl??={})[key]=v;
        },'pdl-'+key);
      }
      el('p',panel,'厚さは頭部倍率を掛ける前の値です。粘性は時間変化に反映します。歯根形状と植立角は「歯列」で変更できます。');
      const details=el('details',panel);
      el('summary',details,'筋・接触・顎の計算条件');
      const form2=el('div',details,null,'shapeFields biteForm');
      B.drive.slice(2).forEach(s=>driveControl(form2,s));
      button(details,'計算条件を初期化',()=>{if(apply(d=>{delete d.bite}))renderPanel()});
      el('p',details,'咬筋の断面積、筋線維角、作用線から顎を閉じるモーメントを計算します。閉口と左右傾斜を基準半径50 mmでの移動量に換算し、歯冠の接触と歯根膜の支持力がつり合う位置を求めます。');
      el('p',details,'開口角などは「歯列」で指定します。微小変位の範囲に接触がない場合は咬合力がゼロになります。初期干渉は顎を開く方向に補正します。');
      el('p',panel,'膜の色は上下方向の支持応力の絶対値、歯列の色は歯ごとの荷重です。表示の上限は計算ごとに変わります。模式モデルの試算で、臨床計測値ではありません。');
      update(true);
    }
    function plot(num){
      const c=$('biteHistory'),ctx=c.getContext('2d'),w=c.width,h=c.height;
      ctx.clearRect(0,0,w,h);
      ctx.fillStyle='#f2f7f8';ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#dfecec';ctx.fillRect(w*.2,0,w*.3,h);
      for(const [color,values,title,x] of [
        ['#00716b',sequence.map(f=>f.total),'総力 N',12],
        ['#b14f16',sequence.map(f=>f.teeth.get(num).d*1000),'沈下 µm',294]]){
        const max=Math.max(1,...values);
        ctx.fillStyle=color;ctx.font='bold 22px sans-serif';
        ctx.fillText(title+'  0 – '+fmt(max,1),x,27);
        ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=4;
        values.forEach((v,i)=>ctx.lineTo(w*i/40,h-9-107*v/max));ctx.stroke();
      }
      ctx.fillStyle='#1a3548';ctx.fillRect(step*w/40-1.5,33,3,h-33);
      $('cycleTime').value=step;$('timeReading').textContent=fmt(answer.time)+' s';
    }
    function update(readoutOnly=false){
      const {model,num,focused}=state();
      sequence=timed?B.solve(model,true):null;
      answer=timed?sequence[step]:B.solve(model);
      const {teeth,total,pairs,pulls,warnings}=answer,t=teeth.get(num);
      for(const b of panel.querySelectorAll('[data-force-view]'))b.setAttribute('aria-pressed',focused&&b.dataset.forceView===mode);
      for(const b of panel.querySelectorAll('[data-solver]'))b.setAttribute('aria-pressed',timed===(b.dataset.solver==='cycle'));
      $('cycleBox').hidden=!timed;
      if(timed)plot(num);
      $('force-total').textContent=fmt(total)+' N';
      $('force-load').textContent=fmt(t.load)+' N';
      $('force-sink').textContent=fmt(1000*t.d,1)+' µm';
      $('touchCount').textContent='接触 '+pairs.length+' 組';
      $('muscleN').textContent='張力・短縮　'+pulls.map((p,i)=>(i?'左':'右')+' '+fmt(p.f,1)+' N  /  '+fmt(p.shortening,3)+' mm').join('　');
      const max=Math.max(...[...teeth.values()].map(t=>t.load),1);
      for(const b of panel.querySelectorAll('[data-load-tooth]')){
        const entry=teeth.get(+b.dataset.loadTooth);
        b.style.backgroundColor=entry.load<.001?'#e7eef2':'rgb('+B.heat(entry.load/max).join(',')+')';
        b.title=entry.node.tooth.p.name+'　'+fmt(entry.load)+' N　'+fmt(entry.d*1000,1)+' µm';
      }
      $('pdlMetrics').textContent='支持面積 '+fmt(t.area,1)+' mm²　初期剛性 '+fmt(t.node.material.K,1)+' N/mm';
      const label=warnings.join(' ・ ');
      $('status').classList.toggle('error',!!label);
      $('status').textContent=label||('歯 '+num+'　'+fmt(t.load)+' N　沈下 '+fmt(1000*t.d,1)+' µm　総力 '+fmt(total)+' N');
      if(!focused||readoutOnly)return null;
      return {...B.display(model,answer,num,mode),pulls};
    }
    function report(){
      stop();
      const {num}=state(),{teeth,sys,total,patches,peak,area,error}=answer;
      const grid=sys.oc,rows=$('forceTable'),c=$('forceMap'),ctx=c.getContext('2d');
      const headers=['FDI','荷重 N','沈下 µm','負担 %','面積 mm²','最大 MPa'];
      const csv=[['歯番号','歯名','荷重_N','沈下_um','片顎負担率_pct','接触面積_mm2','最大接触圧_MPa','歯根膜面積_mm2','平均支持応力_MPa','初期剛性_N毎mm','対合歯','右咬筋_N','左咬筋_N','総力_N','時間_s',...B.support.map(s=>s[1])]];
      $('forceSummary').textContent='総咬合力 '+fmt(total)+' N　接触面積 '+fmt(area,3)+' mm²　残差 '+error.toExponential(1)+' N　'+answer.warnings.join('・');
      rows.replaceChildren();
      const table=el('table',rows),head=el('tr',el('thead',table)),body=el('tbody',table);
      for(const name of headers)el('th',head,name);
      for(const n of numbers){
        const t=teeth.get(n),tr=el('tr',body),share=total?100*t.load/total:0;
        if(n===num)tr.className='picked';
        const head=el('td',tr);
        button(head,n,()=>{$('forceReport').close();focus();choose('tooth'+n)},'');
        for(const val of [fmt(t.load),fmt(t.d*1000,1),fmt(share,1),fmt(t.contact,3),fmt(t.peak,1)])el('td',tr,val);
        csv.push([n,t.node.tooth.p.name,t.load,t.d*1000,share,t.contact,t.peak,t.area,t.mean,
          t.node.material.K,[...t.opposing.keys()].join(' / '),answer.pulls[0].f,answer.pulls[1].f,total,answer.time??'静的',
          ...B.support.map(([key])=>t.node.p.params[key])]);
      }
      $('forceCSV').onclick=()=>save(new Blob(['\ufeff'+csv.map(row=>row.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'AltSpice-Bite.csv');
      c.width=grid.w;c.height=grid.h;
      const img=ctx.createImageData(c.width,c.height);
      for(let i=0;i<grid.gaps.length;i++){
        const u=grid.top.id[i],l=grid.bottom.id[i];
        if(!u&&!l)continue;
        const rgb=u===num||l===num?[98,131,157]:u&&l?[67,95,119]:[41,67,87];
        img.data.set(rgb,4*i);img.data[4*i+3]=255;
      }
      for(const {j,p} of patches){
        img.data.set(B.heat(p/peak),4*j);
      }
      ctx.putImageData(img,0,0);
      const maxima=new Map();
      for(const patch of patches){
        const key=patch.u*100+patch.l;
        if(!maxima.has(key)||maxima.get(key).p<patch.p)maxima.set(key,patch);
      }
      ctx.lineWidth=2;
      for(const {j,p} of maxima.values()){
        ctx.strokeStyle='rgb('+B.heat(p/peak).join(',')+')';ctx.beginPath();
        ctx.arc(j%grid.w,Math.floor(j/grid.w),10,0,Math.PI*2);ctx.stroke();
      }
      $('maxPressure').textContent=fmt(peak,1)+' MPa';
      const probe=pt=>$('probeForce').textContent=pt?'上 '+pt.u+' × 下 '+pt.l+'　'+fmt(pt.p,1)+' MPa':'接触なし';
      probe(patches.reduce((p,v)=>!p||p.p<v.p?v:p,null));
      c.onpointerdown=c.onpointermove=e=>{
        const box=c.getBoundingClientRect(),x=(e.clientX-box.left)/box.width*grid.w,y=(e.clientY-box.top)/box.height*grid.h;
        let best=Infinity,point;
        for(const patch of patches){
          const d=(x-patch.j%grid.w)**2+(y-Math.floor(patch.j/grid.w))**2;
          if(d<best){best=d;point=patch}
        }
        probe(point);
      };
      $('forceReport').showModal();
    }
    return {build,update,stop,activate};
  };
})(AltSolid);
