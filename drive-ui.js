(function(){
  'use strict';
  const el=id=>document.getElementById(id), A=AltSpring,D=AltSpringDrive,g=D.defaults;
  const main=A.bind(A.spec('main'),AltSpringData.main),hair=A.bind(A.spec('hair',{t:.043651}),AltSpringData.hair);
  const pi=Math.PI, context=id=>el(id).getContext('2d'), ticks=2400;
  let wind=2.2,ratio=400,i=0,raf=0,sim;
  function group(id,values,label,set) {
    values.forEach(n=>{
      const b=document.createElement('button');
      b.textContent=label(n); b.value=n;
      b.onclick=()=>{set(n);solve()};
      el(id).append(b);
    });
  }
  function wheel(c,s){
    const k=47;
    c.save();c.translate(675,280);c.scale(k,-k);
    function fill(points,color){
      c.fillStyle=color;c.beginPath();for(let p of points)c.lineTo(...p);c.closePath();c.fill();
    }
    const points=[];
    for(let j=0;j<g.teeth;j++){
      for(let [a,r] of [[-.435,g.R-.83],[-.065,g.R-.83],[0,g.R]]){
        const t=s.p+2*pi*j/g.teeth+a;
        points.push([r*Math.sin(t),r*Math.cos(t)]);
      }
    }
    fill(points,'#eab052');
    c.fillStyle='#103344';
    for(let j=0;j<5;j++){
      let a=2*pi*j/5+s.p;c.beginPath();c.arc(1.5*Math.sin(a),1.5*Math.cos(a),.60,0,2*pi);c.fill();
    }
    c.beginPath();c.arc(0,0,.43,0,2*pi);c.fill();
    const y=D.fork(s.q,g)[0],R=g.R,a=g.land;
    c.translate(0,y);
    for(let sign of [-1,1]){
      const head=[[0,R+a],[0,R+.68],[.38,R+.68],[.38,R-a],[2*g.slope*a,R-a]];
      fill(head.map(([x,v])=>[x*sign,v*sign]),s.side===sign&&s.mode!=='flight'?'#ff7157':'#bc594d');
    }
    c.restore();
  }
  function coil(c,law,q,x,rotation,ring){
    c.save();c.translate(x,280);c.scale(31,-31);
    c.strokeStyle=ring?'#eab052':'#89a5b0';c.lineWidth=.56;
    c.beginPath();c.arc(0,0,ring?5.8:4.83,0,2*pi);c.stroke();
    if(ring){
      c.save();c.rotate(-q);c.strokeStyle='#997541';c.lineWidth=.25;c.beginPath();
      c.moveTo(-5.7,0);c.lineTo(5.7,0);c.stroke();c.fillStyle='#ff705b';
      c.beginPath();c.arc(5.8,0,.3,0,2*pi);c.fill();c.restore();
    }
    c.rotate(rotation);
    c.strokeStyle='#61e1d1';c.lineWidth=Math.max(law.s.t,.075);
    c.beginPath();for(const pt of law.center(q))c.lineTo(...pt);c.stroke();
    c.fillStyle='#c3d5e5';c.beginPath();c.arc(0,0,.64,0,2*pi);c.fill();c.restore();
  }
  function chart(){
    const c=context('graph');c.clearRect(0,0,1240,280);
    const X=t=>91+1100*t, Y=q=>139-q*58;
    c.strokeStyle='#d8e0e0';c.lineWidth=2;
    c.fillStyle='#274859';c.font='25px sans-serif';c.textAlign='right';
    for(let d of [-90,0,90]){
      const y=Y(d*pi/180);c.fillText(d,75,y+8);c.fillRect(X(0),y,1100,1);
    }
    c.fillStyle='#d6b480';for(let e of sim.events)c.fillRect(X(e.t),14,3,244);
    c.strokeStyle='#077665';c.lineWidth=5;c.beginPath();
    for(let v of sim.samples)c.lineTo(X(v.t),Y(v.q));c.stroke();
    c.fillStyle='#b34e24';c.fillRect(X(i/ticks),10,4,249);
  }
  function show(n){
    i=Math.max(0,Math.min(ticks,n));
    const s=sim.samples[i],c=context('model');c.clearRect(0,0,1350,610);
    wheel(c,s);coil(c,main,s.left,230,-s.p/ratio,false);coil(c,hair,s.q,1120,0,true);
    c.font='bold 38px sans-serif';c.fillStyle='#f9e9c9';c.textAlign='center';
    ['主ぜんまい','脱進輪と爪','テンプ'].forEach((x,k)=>c.fillText(x,230+445*k,551));
    el('state').textContent=s.mode==='flight'?'歯が移動中':(s.side>0?'上の爪':'下の爪')+(s.mode==='lift'?'で力を伝達':'で停止');
    el('num').textContent='次の爪で止まった回数　'+s.hit;
    el('timeline').value=i;el('time').textContent=(s.t*1000).toFixed(1)+' ms';
    el('next').disabled=!sim.events.some(v=>v.t>s.t+1e-9);
    el('play').textContent=raf?'Ⅱ 停止':i===ticks?'▶ 再実行':'▶ 再生';
    const values=[['残りの巻き角',s.left.toFixed(6)+' rad'],['主ぜんまいのトルク',main.torque(s.left).toFixed(5)+' N·mm'],
      ['脱進輪の角度',(s.p*180/pi).toFixed(1)+'°'],['テンプの振れ角',(s.q*180/pi).toFixed(1)+'°'],
      ['主ぜんまいの仕事',((D.potential(main,wind)-D.potential(main,s.left))*1e6).toFixed(3)+' μJ'],
      ['衝突・粘性の損失',((s.loss+s.collision)*1e6).toFixed(3)+' μJ']];
    el('metrics').innerHTML=values.map(([a,b])=>'<dt>'+a+'</dt><dd>'+b+'</dd>').join('');
    chart();
  }
  function halt(){cancelAnimationFrame(raf);raf=0}
  function solve(){
    halt();
    const pairs=[[56,14],[48,12],[50,10],[ratio/8,10]];
    for(let id of ['winds','ratios'])for(let b of el(id).children)b.setAttribute('aria-pressed',+b.value===(id==='winds'?wind:ratio));
    el('train').textContent=pairs.map(r=>r.join(' / ')).join(' × ')+' = '+ratio;
    sim=D.run({main,hair,I:3.1e-10,J:6.81e-9,ratio:D.train(pairs).at(-1),wind,frames:ticks,substeps:50});
    el('result').textContent='1秒間に '+sim.events.length+' 回、次の爪で停止。最後の0.25秒の最大振れ角は '+(Math.max(...sim.samples.slice(-601).map(s=>Math.abs(s.q)))*180/pi).toFixed(1)+'° です。';
    show(0);
  }
  group('winds',[0,.8,2.2,4],n=>n+' rad',n=>wind=n);
  group('ratios',[320,400,480],n=>n+' 倍',n=>ratio=n);
  el('timeline').oninput=e=>{halt();show(+e.target.value)};
  el('reset').onclick=()=>{halt();show(0)};
  el('next').onclick=()=>{halt();const e=sim.events.find(e=>e.t>i/ticks+1e-9);show(e?Math.ceil(e.t*ticks):ticks)};
  el('play').onclick=()=>{
    if(raf){halt();show(i);return}
    const start=performance.now()-(i===ticks?0:i*8000/ticks);
    function tick(t){let n=Math.floor((t-start)*ticks/8000);raf=n<ticks?requestAnimationFrame(tick):0;show(n)}
    raf=requestAnimationFrame(tick);
  };
  solve();
})();
