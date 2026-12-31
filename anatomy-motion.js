// Motion previews use joint transformations only. Freeze the chosen frame
// before committing any pose to history or deriving a detailed envelope.
(function(A,T){
  'use strict';
  const P=A.physique,rad=Math.PI/180;
  function gesture(doc,mode,phase){
    const v={...doc.values},a=2*Math.PI*phase,f=(1-Math.cos(a))*.5;
    if(mode==='bend'){
      v.Lelbow=126*f;v.Relbow=90*f;v.Lraise=18;v.Rraise=18;
      v.Lhip=78*f;v.Lknee=121*f;v.Lankle=15*f;v.turn=-21*f;
    }else{
      for(const s of ['L','R']){
        const angle=a+(s==='L'?0:Math.PI),k=Math.sin(angle);
        v[s+'swing']=-k*21;v[s+'raise']=14;v[s+'elbow']=16-k*6;
        v[s+'hip']=k*19+5;v[s+'knee']=7+39*Math.max(0,Math.cos(angle))**2;
        v[s+'ankle']=Math.min(25,v[s+'knee']*.55-k*13);
      }
      v.twist=8*Math.sin(a);v.turn=-5*Math.sin(a)-8;
    }
    return v;
  }
  function posed(model,v,walking){
    const frames=new Map();
    const rotations={body:[0,v.twist,0],skull:[0,v.turn,0]};
    for(const s of ['L','R']){
      rotations[s+'upper']=[-v[s+'swing'],0,(s==='L'?1:-1)*v[s+'raise']];
      for(const [k,name,sign] of [['lower','elbow',-1],['palm','wrist',-1],['thigh','hip',-1],['shin','knee',1],['sole','ankle',-1]])
        rotations[s+k]=[v[s+name]*sign,0,0];
    }
    for(const f of model.source.frames){
      const r=rotations[f.id]||f.rotation;
      const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(r[0]*rad,r[1]*rad,r[2]*rad,'YXZ')).setPosition(...f.origin);
      if(f.parent)m.premultiply(frames.get(f.parent));
      frames.set(f.id,m);
    }
    if(walking){
      const floor=Math.min(...['L','R'].flatMap(s=>[-44,164].map(z=>
        new T.Vector3(0,-76,z).multiplyScalar(v.foot/100).applyMatrix4(frames.get(s+'sole')).y)));
      for(const m of frames.values())m.elements[13]-=floor;
    }
    return {...model,frames};
  }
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
    let phase=0,paused=false;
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
        const m=posed(model,pose,mode==='walk');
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
      }
      if($('skinLoad'))$('skinLoad').setAttribute('aria-pressed',heat);
      for(const b of document.querySelectorAll('[data-motion]')){
        b.setAttribute('aria-pressed',mode===b.dataset.motion);
        b.textContent=mode===b.dataset.motion?'ここで停止':b.dataset.motion==='walk'?'歩行':'肘・膝の屈伸';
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
      pose=gesture(state().doc,mode,phase);
      clock=dt;
      scene();
    }
    function step(now){
      if(!playing||!cover()||paused)return;
      const dt=Math.min(.1,Math.max(0,(now-last)/1000));last=now;
      seek((phase+dt/(mode==='walk'?1.54:3.25))%1,Math.min(.067,dt));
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
      mode=next;playing=true;phase=0;paused=false;last=performance.now();
      view.live(true);
      step(last);
      note('動作中は簡易接触です。「ここで停止」で姿勢を確定し、骨・筋の保護面を再計算します。');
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
      for(const k of ['walk','bend'])button(bar,k==='walk'?'歩行':'肘・膝の屈伸',()=>toggle(k),'').dataset.motion=k;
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
      el('div',host,'','skinStats').id='skinStats';
      refresh();
    }
    return {present,stop,exact,controls,refresh,get displayed(){return shown},get active(){return !!mode}};
  };
  Object.assign(P,{posed,gesture});
})(AltSolid.anatomy,THREE);
