(function (L, chapters) {
  'use strict';
  const $=id=>document.getElementById(id);
  const pad=i=>String(i).padStart(2,'0');
  const offline=document.body.dataset.offline==='locks';
  const list=chapters.map((c,i)=>{
    const a=document.createElement('a');
    a.href='#'+pad(i+1);
    a.innerHTML='<b>'+pad(i+1)+'</b><small>'+c.era+'</small><strong>'+c.name+'</strong>';
    $('toc').append(a);
    $('chapters').add(new Option(pad(i+1)+'　'+c.name,i+1));
    return a;
  });
  const defs = Object.entries(L.palette).map(([key,[,hex]])=>{
    const rgb=parseInt(hex.slice(1),16);
    function tint(k){
      return 'rgb('+[16,8,0].map(shift=>{
        const v=(rgb>>shift)&255;
        return Math.round(k>0?v+(255-v)*k:v*(1+k));
      }).join(',')+')';
    }
    return '<linearGradient id="m-'+key+'" x1="0" x2="0" y1="0" y2="1">'+
      [ [0,.43],[.055,.18],[.39,0],[.88,-.16],[.96,-.26],[1,-.08] ].map(([x,f])=>
        '<stop offset="'+x+'" stop-color="'+tint(f)+'"/>').join('')+'</linearGradient>';
  }).join('');
  $('defs').innerHTML=defs+
    '<pattern id="grain" width="138" height="48" patternUnits="userSpaceOnUse">'+
    '<path d="M0 5 Q42 8 78 4 T138 5 M0 14 Q20 14 47 17 T89 15 T138 14 M0 27 C46 21 80 35 138 27 M0 36 Q14 36 23 33 T52 33 T138 36 M0 41 L59 42 M93 8 l22 1" fill="none" stroke="#5d300d" stroke-width="1.4" opacity=".27"/>'+
    '<ellipse cx="37" cy="36" rx="12" ry="2" fill="none" stroke="#5d300d" opacity=".2"/></pattern>'+
    '<marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L10 5 0 10Z" fill="#ffeac1"/></marker>';
  const text=(x,y,s,color='#edf8fa',size=20)=>
    '<text x="'+x+'" y="'+y+'" font-size="'+size+'" text-anchor="middle" font-weight="600" fill="'+color+'" stroke="#153241" stroke-width="5" paint-order="stroke" stroke-linejoin="round" dominant-baseline="central">'+s+'</text>';
  function diagram(m){
    let svg='';
    for(const p of m.parts){
      const path='M'+p.points.map(([x,y])=>x.toFixed(2)+' '+y.toFixed(2)).join('L')+'Z';
      const shape='<path d="'+path+'" ';
      svg+='<g stroke-linejoin="round"><title>'+p.name+'</title>';
      if(p.depth>15) svg+=shape+'transform="translate(1 3)" fill="#081e29" opacity=".57"/>';
      const spring=p.name.startsWith('板ばね')&&p.points.length>5;
      const edge=spring?'stroke="#80ebd8" stroke-width="1.1" vector-effect="non-scaling-stroke"':'stroke="#0f2a35" stroke-width="1.7"';
      svg+=shape+'fill="url(#m-'+p.kind+')" '+edge+'/>';
      if(p.material==='木材'||['timber','oak'].includes(p.kind)) svg+=shape+'fill="url(#grain)"/>';
      svg+='</g>';
    }
    if(m.point && blocked()){
      svg+='<circle cx="'+m.point[0]+'" cy="'+m.point[1]+'" r="24" fill="none" stroke="#ffac91" stroke-width="3.5" stroke-dasharray="8 4"/>';
    }
    for(const [x,y,X,Y] of m.arrows){
      svg+='<path d="M'+x+' '+y+'L'+X+' '+Y+'" stroke="#ffeac1" stroke-width="4.5" marker-end="url(#tip)"/>';
    }
    for(const {text:s,x,y,px,py} of m.labels){
      svg+='<path d="M'+x+' '+y+' L'+px+' '+py+'" stroke="#e2f3f5" fill="none" stroke-width="1.6"/>'+
        '<circle cx="'+px+'" cy="'+py+'" r="4.1" stroke="#153241" stroke-width="1.8" fill="#fff"/>'+text(x,y,s);
    }
    return svg;
  }
  // Abstract signs only. No solid or drawing data for recent systems.
  function concept(n,c,bad){
    const gold='#f4c575', teal=bad?'#ff9472':'#68daca';
    const line=(d,color=gold,w=7)=>'<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';
    const circle=(x,y,r,stroke,w,fill='none')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" stroke="'+stroke+'" stroke-width="'+w+'" fill="'+fill+'"/>';
    const box=(x,y,w,h,rx,color=gold)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="none" stroke="'+color+'" stroke-width="6"/>';
    const step=bad?'M375 129l50 50m0-50-50 50':'M365 154l25 23 42-49';
    let svg='';
    if(n<=8){
      svg+='<g transform="rotate(-30 133 155)">'+circle(74,155,36,gold,10)+
        line(n===7?'M111 142H219V168H201L191 158 179 168H160L150 157 138 168H111':'M111 138H219V172H111');
      if(n===8)for(const x of [135,165,195])svg+=circle(x,155,6,gold,2,gold);
      svg+='</g>';
    } else if(n===9){
      svg+=box(57,102,164,106,11)+line('M60 130H218',gold,14)+line('M83 183h44')+line('M180 153q13 12 0 24 M191 145q24 20 0 40',gold,4);
    } else {
      svg+=box(95,80,88,149,13)+line('M128 94h21 M129 215h19',gold,4)+circle(126,152,11,gold,6)+line('M139 152h25m-5 0v9',gold,6);
    }
    svg+=line('M245 154H303m-12-12 13 12-13 12','#abc4cf',4);
    svg+=circle(400,154,66,teal,6)+line(step,teal,9);
    if(!bad)svg+=line('M495 154H551m-12-12 13 12-13 12','#abc4cf',4);
    else svg+=line('M495 154h16 m20 0h16','#7893a0',4);
    const last=bad?'#b9c9ce':'#e6f6f4';
    if(n<=8){
      svg+=circle(659,154,62,last,6)+circle(659,154,43,last,5)+line(bad?'M659 128v52':'M633 154h52',last,12);
      if(!bad)svg+=line('M605 94a81 81 0 0 1 127 27l-4-22m4 22-22-6',teal,4);
    }else{
      svg+=box(607,142,104,78,9,last)+line(bad?'M626 140v-25a33 33 0 0 1 66 0v25':'M626 140v-25a33 33 0 0 1 66 0',last,9)+circle(659,176,7,last,4,last)+line('M659 176v14',last,7);
    }
    [c.flow[0],bad?c.stop:c.flow[1],bad?(n<=8?'回転できない':'施錠を保つ'):c.flow[2]].forEach((s,i)=>svg+=text(139+260*i,277,s,[gold,teal,last][i],23));
    return svg;
  }

  let n=1, t=0, bad=false, spatial=false, view, frame=0, lastTime=0, lastDraw=-1;
  const duration=5200;
  if(offline){
    for(const mode of ['cad','solid']){
      const a=$(mode);
      a.textContent=mode==='cad'?'製図 JSON を保存':'3D JSON を保存';
      a.removeAttribute('target');
      a.addEventListener('click',e=>{
        e.preventDefault();
        const data=L[mode]({n,t,bad});
        const file=document.createElement('a');
        file.download='AltSpice-Lock-'+pad(n)+'-'+mode+'.json';
        file.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
        file.click();
        setTimeout(()=>URL.revokeObjectURL(file.href),30000);
      });
    }
  }
  const blocked=()=>bad && t >= (n===5 ? .28 : .62);
  function caption(c,m){
    if(c.flow) return bad?c.stop+'のため、'+(n<9?'内筒は回りません。':'解錠を許可しません。'):
      c.flow[0]+'　→　'+c.flow[1]+'　→　'+c.flow[2];
    if(blocked())return c.fail;
    return c.stages[m.open?4:t>.66?3:t>=.32?2:t>0?1:0];
  }
  function camera(){
    view.orient(.26,.18);
    view.fit();
    view.scale(Math.min(2.08, .89*$('scene').clientWidth/$('scene').clientHeight));
  }
  function render(force=false){
    const c=chapters[n-1], modern=!!c.flow;
    const m=modern?null:L.plate(n,t,bad);
    const summary=caption(c,m);
    if($('result').textContent!==summary) $('result').textContent=summary;
    $('desc').textContent=c.name+'　'+summary;
    $('phase').value=Math.round(t*1000);
    $('phase').setAttribute('aria-valuetext',Math.round(t*100)+'%　'+summary);
    $('progress').textContent=Math.round(t*100)+'%';
    $('play').textContent=frame?'Ⅱ 停止':(t>=1 || blocked())?'▶ もう一度':t>0?'▶ 続き':'▶ 再生';
    const failed=bad&&(modern||blocked());
    $('state').className=failed?'no':modern||m.open?'ok':'';
    $('state').textContent=modern ?
      (bad ? (n<9?'不一致':'許可なし') : (n<9?'一致':'許可')) :
      (failed?'動作停止':m.open?'解錠':m.ready?'動かせます':'施錠中');
    $('good').setAttribute('aria-pressed',String(!bad));
    $('bad').setAttribute('aria-pressed',String(bad));
    if(!modern){
      for(const mode of ['solid','cad']){
        $(mode).href=offline?'#'+pad(n):'index.html#'+mode+'-lock'+n+'-'+Math.round(t*1000)+'-'+Number(bad);
      }
    }
    if(spatial){
      if(force || !frame || Math.abs(t-lastDraw)>.008){
        if(!view) view=AltSolid.view($('viewport'),()=>{},new THREE.Box3(
          new THREE.Vector3(-120,-60,-12),new THREE.Vector3(120,60,12)));
        view.update(AltSolid.build(L.solid({n,t,bad})),null);
        lastDraw=t;
      }
    } else $('image').innerHTML=modern?concept(n,c,bad):diagram(m);
  }
  function stop(){
    cancelAnimationFrame(frame);
    frame=0;
    lastTime=0;
  }
  function tick(now){
    if(lastTime)t=Math.min(1,t+Math.min(now-lastTime,100)/duration);
    lastTime=now;
    if(t>=1 || blocked())stop();
    else frame=requestAnimationFrame(tick);
    render();
  }
  function play(){
    if(frame)stop();
    else {
      if(t===1 || blocked())t=0;
      frame=requestAnimationFrame(tick);
    }
    render(true);
  }
  function showView(on){
    spatial=on;
    $('sheet').style.visibility=on?'hidden':'visible';
    $('viewport').hidden=$('camera').hidden=!on;
    $('flat').setAttribute('aria-pressed',String(!on));
    $('space').setAttribute('aria-pressed',String(on));
    render(true);
    if(on)camera();
  }
  function choose(no){
    stop();
    bad=no;
    t=0;
    if(n<=6){
      if(matchMedia('(prefers-reduced-motion: reduce)').matches){t=1;render(true);}
      else play();
    }else render(true);
  }
  function link(el,i){
    el.hidden=i<1||i>chapters.length;
    if(el.hidden)return;
    el.href='#'+pageId(i);
    el.textContent=(el.id==='back'?'← ':'')+pad(i)+'　'+chapters[i-1].name+(el.id==='back'?'':' →');
  }
  const lab=LockLab.mount(diagram);
  let testing=false;
  const pageId=id=> (testing && +id<=8?'test':'')+pad(id);
  function load(){
    stop();
    const hash=location.hash.slice(1) || (document.body.dataset.start==='lock-test'?'test01':'01');
    testing=/^test0[1-8]$/.test(hash);
    const id=Number(testing?hash.slice(4):hash);
    n=Number.isInteger(id)&&id>=1&&id<=chapters.length?id:1;
    const c=chapters[n-1], modern=!!c.flow;
    t=0;bad=false;
    $('modes').hidden=n>8;
    $('demoLink').textContent=modern?'歴史と原理':'歴史と想定動作';
    $('trialLink').textContent=modern?'図面・3D・動力学':'動力学で検証';
    $('demoLink').href='#'+pad(n);
    $('trialLink').href='#test'+pad(n);
    $('demoLink').setAttribute('aria-pressed',String(!testing));
    $('trialLink').setAttribute('aria-pressed',String(testing));
    $('exhibit').hidden=$('guide').hidden=testing;
    $('lab').hidden=!testing;
    list.forEach((a,i)=>{a.href='#'+pageId(i+1);});
    list.forEach((a,i)=>{if(n===i+1)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
    $('chapters').value=n;
    $('prev').disabled=n===1;
    $('next').disabled=n===chapters.length;
    $('number').textContent=pad(n)+' / '+chapters.length;
    $('place').textContent=c.era+'　'+c.place;
    $('chapter').textContent=c.name;
    $('theme').textContent=c.title;
    document.title=c.name+'｜鍵と錠の歴史 · AltSpice';
    for(const k of ['heading','history','detail','compare','intro']) $(k).textContent=c[k];
    $('intro').hidden=testing;
    if(testing){
      document.title=c.name+'｜施錠と解錠の動力学 · AltSpice';
    }
    $('good').textContent=c.choices[0];
    $('bad').textContent=c.choices[1];
    $('views').hidden=$('anim').hidden=$('edit').hidden=modern;
    $('concept').hidden=!modern;
    $('guide').textContent=modern?'二つの条件を選んで、判定の違いを比べられます。図は仕組みを示す記号です。':
      'ここは想定した動きです。実際の接触判定は「動力学で検証」で確認できます。'+(offline?
        '保存した静止模型は、AltSpiceの「製図」または「3D設計」の「開く」で読み込めます。':
        '製図と3D設計には、今の姿勢を静止模型として渡します。');
    $('sources').replaceChildren(...c.sources.map(([name,url])=>{
      const a=document.createElement('a');
      a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=name+' ↗';
      return a;
    }));
    link($('related'),c.related);link($('back'),n-1);link($('forward'),n+1);
    showView(false);
    lab.select(testing?n:0);
    window.scrollTo(0,0);
    if($('toc').offsetWidth){
      const a=list[n-1], s=document.querySelector('aside');
      if(a.offsetTop<s.scrollTop || a.offsetTop+a.offsetHeight>s.scrollTop+s.clientHeight)
        s.scrollTop=a.offsetTop-s.clientHeight/2;
    }
  }
  $('read').onclick=()=>{lab.pause();stop();render(true);$('reading').focus({preventScroll:true});$('reading').scrollIntoView();};
  $('watch').onclick=()=>{$('read').focus({preventScroll:true});window.scrollTo(0,0);};
  $('next').onclick=()=>location.hash=pageId(n+1);
  $('prev').onclick=()=>location.hash=pageId(n-1);
  $('chapters').onchange=e=>location.hash=pageId(e.target.value);
  $('play').onclick=play;
  $('phase').oninput=e=>{stop();t=e.target.valueAsNumber/1000;render(true);};
  $('reset').onclick=()=>{stop();t=0;render(true);};
  $('flat').onclick=()=>showView(false);
  $('space').onclick=()=>showView(true);
  $('resetView').onclick=camera;
  $('good').onclick=()=>choose(false);
  $('bad').onclick=()=>choose(true);
  for(const el of [$('cad'),$('solid')])el.addEventListener('click',()=>{stop();render(true);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&frame){stop();render(true);}});
  window.addEventListener('resize',()=>{if(spatial)camera();});
  window.addEventListener('hashchange',load);
  load();
})(AltLocks,LockHistory);
