// Motion previews use joint transformations only. Freeze the chosen frame
// before committing any pose to history or deriving a detailed envelope.
(function(A,T){
  'use strict';
  const P=A.physique,{posed,gesture,modes}=P;
  function workerMain(){
    const a=AltSolid.anatomy;
    self.onmessage=({data})=>{
      try{
        const result=a.physique.envelope.enclose(a.build(data.doc,'skin'),a.physique.settings(data.doc).skin);
        self.postMessage({key:data.key,result},result.pieces.map(g=>g.data.buffer));
      }catch(e){self.postMessage({key:data.key,error:e.message})}
    };
  }
  function envelopeWorker(){
    const tags=[...document.querySelectorAll('script[data-fit]')];
    if(!tags.length||!window.Worker||location.protocol==='file:'&&tags[0].src)return;
    const code=tags.map(t=>t.src?'importScripts('+JSON.stringify(t.src)+');':t.textContent);
    code.push('('+workerMain.toString()+')();');
    const url=URL.createObjectURL(new Blob([code.join('\n;\n')],{type:'text/javascript'}));
    try{return new Worker(url)}finally{URL.revokeObjectURL(url)}
  }
  P.stage=function({state,el,button,apply,scene,renderPanel,view,note,cover}){
    const $=id=>document.getElementById(id);
    const cache=new Map();
    let phase=0,paused=false,slow=false,peak=0;
    let mode='',frame=0,clock=0,last=0,cloth={},pose=null,heat=false,job,timer=0,worker,failed=false;
    let currentKey='',lastUI=0,lastDoc,display,shown,playing=false;
    function keyOf(doc){
      // Fat distribution, clothes and material constants do not affect bones.
      const q=P.settings(doc);
      return JSON.stringify([doc.values,doc.edits,q.regions,q.skin]);
    }
    function accept(key,result){
      cache.set(key,result);
      if(cache.size>5)cache.delete(cache.keys().next().value);
    }
    function request(key,doc,model){
      if(job===key||cache.has(key)||mode)return;
      clearTimeout(timer);
      timer=setTimeout(()=>{
        if(!cover()||mode||currentKey!==key||cache.has(key))return;
        if(job)return;
        function fallback(){
          // Multi-file file:// pages may have no worker import support.
          // Resolve deferred solid meshes incrementally between input events.
          let index=0;
          function chunk(){
            if(!cover()||currentKey!==key||mode||cache.has(key))return;
            const end=performance.now()+12;
            try{
              while(index<model.rows.length&&performance.now()<end){
                const r=model.rows[index++];
                if(!r.p.tooth)void r.mesh;
              }
              if(index<model.rows.length)return setTimeout(chunk,0);
              accept(key,P.envelope.enclose(model,P.settings(doc).skin));scene();
            }catch(e){failed=true;refresh();note('保護面の生成を完了できませんでした。'+e.message,true)}
          }
          chunk();
        }
        try{worker??=envelopeWorker()}catch(e){worker=null}
        if(!worker){fallback();return}
        job=key;
        worker.onmessage=({data})=>{
          job=null;
          if(data.error&&currentKey===data.key){failed=true;refresh();note(data.error,true);return}
          if(!data.error)accept(data.key,data.result);
          if(cover()&&!mode)scene();
        };
        worker.onerror=e=>{
          e.preventDefault();worker.terminate();worker=null;job=null;
          if(currentKey===key&&cover()&&!mode)fallback();
        };
        worker.postMessage({doc,key});
      },650);
    }
    function present(model,doc,editing=false){
      if(editing){
        clearTimeout(timer);
        shown=P.solveSkin(model,doc,{fast:true,heat});
      }else if(mode&&pose){
        const m=posed(model,pose);
        shown=P.solveSkin(m,{...doc,values:pose},{fast:true,heat,cloth,dt:clock});
      }else{
        if(doc!==lastDoc){currentKey=keyOf(doc);lastDoc=doc;failed=false}
        const guard=cache.get(currentKey);
        if(!guard&&!failed)request(currentKey,doc,model);
        if(display?.model!==model||display.guard!==guard||display.heat!==heat){
          display={model,guard,heat,skin:P.solveSkin(model,doc,{guard,heat})};
        }
        shown=display.skin;
      }
      if(mode&&shown.fabric)peak=Math.max(peak,shown.fabric.maxStrain);
      if(!mode||clock===0||performance.now()-lastUI>140){refresh();lastUI=performance.now()}
      return shown;
    }
    function refresh(){
      if(!shown)return;
      if($('skinStats')){
        const {stats,guard}=shown;
        const text=shown.fast?'簡易接触':guard?'保護面 '+guard.parts+' 部品':failed?'精密計算エラー':'保護面を計算中';
        $('skinStats').textContent=text+'　へこみ '+stats.indent.toFixed(1)+' mm　脂肪 −'+stats.fatLoss.toFixed(1)+' mm';
        $('skinStats').dataset.guard=guard?'ready':shown.fast?'preview':'pending';
        $('skinStats').title=(guard?guard.triangles.toLocaleString()+' 三角形　':'')+'接触標本 '+stats.samples+'　脂肪の圧縮量 最大 '+stats.fatLoss.toFixed(1)+' mm';
      }
      if($('motionSeek')){
        $('motionSeek').parentElement.hidden=!mode;
        $('motionSeek').value=Math.round(phase*1000);
        $('motionPlay').textContent=paused?'再生':'一時停止';
        $('motionSpeed').setAttribute('aria-pressed',slow);
        const punch=mode==='power'||mode==='straight';
        $('powerCard').hidden=!punch;
        if(punch){
          const plans=P.punches(state().doc),p=plans[mode];
          $('peakAll').textContent=plans.power.peak.toFixed(1)+' W';
          $('peakLine').textContent=plans.straight.peak.toFixed(1)+' W';
          $('powerFacts').textContent='右拳　'+p.speed.toFixed(2)+' m/s　駆動 '+Math.round(1000*p.duration)+' ms';
          $('powerLegend').textContent=plans.count+' 候補中、ストレート '+plans.lineCount+' 候補。拳の運動エネルギーの増加率を比較。空振りのモデル推定値です。';
          const c=$('powerTrace'),ctx=c.getContext('2d'),w=c.width,h=c.height;
          ctx.clearRect(0,0,w,h);
          for(const [q,col] of [[plans.power,'#087771'],[plans.straight,'#a2571a']]){
            ctx.strokeStyle=col;ctx.lineWidth=q===p?4:2;ctx.beginPath();ctx.moveTo(0,h-4);
            q.curve.forEach((x,i)=>ctx.lineTo(w*(i+1)/32,h-4-(h-8)*x/plans.power.peak));
            ctx.lineTo(w,h-4);ctx.stroke();
          }
          const u=(p.period*phase-.62)/p.duration;
          if(u>=0&&u<=1){ctx.fillStyle='#142c48';ctx.fillRect(w*u-2,0,4,h)}
        }
        const metrics=$('fabricReadout'),g=shown.fabric;
        metrics.hidden=!g||!mode;
        if(!metrics.hidden){
          metrics.classList.toggle('excess',!!(g.inside||g.over));
          metrics.textContent='スカート　伸び '+(100*g.maxStrain).toFixed(1)+'%　再生最大 '+(100*peak).toFixed(1)+'%\n'+
            '12%超 '+g.over+' / '+g.edges+' 辺　体内 '+g.inside+' / '+g.points+' 点\n'+
            '接触補正　同じ布 '+g.self+'　別布 '+g.layers+'　体 '+g.bodyHits;
          metrics.title='現在のフレーム。体内の点は人体の簡略形状で計測。接触の補正回数は貫通の残数と異なります。';
        }
      }
      if($('skinLoad'))$('skinLoad').setAttribute('aria-pressed',heat);
      for(const b of document.querySelectorAll('[data-motion]')){
        b.setAttribute('aria-pressed',mode===b.dataset.motion);
        b.textContent=mode===b.dataset.motion?'ここで停止':modes[b.dataset.motion][0];
      }
    }
    function exact(){
      const {doc,model}=state(),k=keyOf(doc);
      if(!cache.has(k))accept(k,P.envelope.enclose(model,P.settings(doc).skin));
      return present(model,doc);
    }
    function stop(commit=false){
      if(!mode)return;
      const saved=pose;
      mode='';pose=null;playing=false;cancelAnimationFrame(frame);
      view.live(false);cloth={};paused=false;
      if(commit&&saved){
        apply(d=>Object.assign(d.values,saved));
        renderPanel();
      }else refresh();
    }
    function seek(value,dt){
      phase=value;
      if(dt===0)cloth={pattern:cloth.pattern};
      pose=gesture(state().doc,mode,phase);
      clock=dt;
      scene();
    }
    function step(now){
      if(!playing||!cover()||paused)return;
      const dt=Math.min(.1,Math.max(0,(now-last)/1000));last=now;
      const delta=slow?dt*.25:dt;
      seek((phase+delta/P.period(state().doc,mode))%1,Math.min(.067,delta));
      frame=requestAnimationFrame(step);
    }
    function pause(on){
      cancelAnimationFrame(frame);
      paused=on;last=performance.now();
      if(!paused)frame=requestAnimationFrame(step);
      refresh();
    }
    function toggle(next){
      if(mode===next)return stop(true);
      stop();clearTimeout(timer);
      if(!cover())return;
      mode=next;playing=true;peak=0;phase=0;paused=false;last=performance.now();
      view.live(true);
      step(last);
      note('再生中は簡易接触です。位置スライダーで一時停止し、「ここで停止」で姿勢を確定します。');
    }
    function controls(host,compact=false){
      const {doc}=state(),opt=P.tissue(doc);
      if(!compact){
        const nav=el('div',host,null,'seg skinStyles');
        for(const [key,label] of [['form','人形'],['sport','アルちゃん'],['dress','白ワンピ']]){
          const b=button(nav,label,()=>{
            stop();heat=false;
            if(apply(d=>d.tissue={...P.tissue(d),style:key}))renderPanel();
          },'');
          b.dataset.style=key;b.setAttribute('aria-pressed',key===opt.style);
          b.title=key==='form'?'教育用人形':key==='sport'?'アルちゃん・固定スポーツウェア':'アルちゃん・白ワンピース';
        }
      }
      const bar=el('div',host,null,'motionBar');
      for(const [k,[name]] of Object.entries(modes))button(bar,name,()=>toggle(k),'').dataset.motion=k;
      if(opt.style==='form')button(bar,'圧縮色',()=>{heat=!heat;scene()},'').id='skinLoad';
      else button(bar,'顔を拡大',()=>{stop();scene();view.portrait()},'').id='portrait';
      const track=el('div',host,null,'motionTrack');
      track.hidden=!mode;
      const range=el('input',track);
      Object.assign(range,{type:'range',id:'motionSeek',min:0,max:1000,step:1,value:0});
      range.setAttribute('aria-label','動作の位置');
      range.oninput=()=>{
        const t=Number(range.value)/1000;
        if(!paused)pause(true);
        seek(t,0);
      };
      button(track,'一時停止',()=>pause(!paused),'').id='motionPlay';
      button(track,'¼速',()=>{slow=!slow;refresh()},'').id='motionSpeed';
      const card=el('div',host,null,'powerCard');
      card.id='powerCard';card.hidden=true;
      const results=el('div',card,null,'powerCompare');
      for(const [label,id] of [['最大出力','peakAll'],['ストレート','peakLine']]){
        const group=el('div',results,label);
        el('b',group).id=id;
      }
      const trace=el('canvas',card);
      Object.assign(trace,{id:'powerTrace',width:510,height:76});
      trace.setAttribute('aria-label','駆動区間を同じ幅で比較。緑が最大出力、茶がストレート');
      el('div',card).id='powerFacts';
      button(card,'最大出力の瞬間',()=>{
        const p=P.punches(state().doc)[mode];
        pause(true);seek((.62+p.at*p.duration)/p.period,0);
      },'').id='powerPeak';
      el('div',card).id='powerLegend';
      const fabric=el('div',host);fabric.id='fabricReadout';fabric.hidden=true;
      el('div',host,'','skinStats').id='skinStats';
      refresh();
    }
    return {present,stop,exact,controls,refresh,toggle,get displayed(){return shown},get active(){return !!mode}};
  };
  Object.assign(P,{posed,gesture});
})(AltSolid.anatomy,THREE);
