'use strict'
const store=[AltSpringData.main,AltSpringData.hair]
const query=new URLSearchParams(location.search)
let law
const $=id=>document.getElementById(id),cl=(v,a=0,b=88)=>Math.max(a,Math.min(b,v)),rnd=(v,n=3)=>Math.abs(v)<.5*10**-n?(0).toFixed(n):v.toFixed(n),PI=Math.PI
let h=0,m,zero,sel=44,at=44,ener=false,raf=0,q=2.2,v=0,historyQ=[],idx=0,first=75,playStart=0
const sample=(a,s)=>{let i=Math.floor(cl(s,0,87)),r=cl(s)-i;return a[i]*(1-r)+a[i+1]*r}
const torque=x=>law.torque(h?x:Math.max(0,x)) // final RK stage may cross the zero-angle stop
function calc(){
 let x=(sel-zero)*.05,w=0,t=0;historyQ=[[0,x,0]];let dt=h?.0001:.000001,max=h?10000:25000
 if(!x)return
 let g=(x,v)=>-(.001*torque(x)+m.C*v)/m.J
 for(let i=1;i<=max;i++){
  let a=g(x,w),b=g(x+w*dt/2,w+a*dt/2),c=g(x+(w+a*dt/2)*dt/2,w+b*dt/2),d=g(x+(w+b*dt/2)*dt,w+c*dt)
  let u=x+dt*(w+dt*(a+b+c)/6),z=w+dt*(a+2*b+2*c+d)/6
  if(!h&&u<=0){let r=x/(x-u);historyQ.push([t+dt*r,0,w+r*(z-w)]);return}
  t=i*dt;w=z;x=u;if(i%5===0)historyQ.push([t,x,w])
 }
}
function surface(id){
 let el=$(id),W=el.clientWidth,H=el.clientHeight,ratio=cl(window.devicePixelRatio,1.5,3)
 el.width=Math.round(W*ratio);el.height=Math.round(H*ratio)
 const c=el.getContext('2d');c.scale(ratio,ratio);return [c,W,H]
}
function spring(){
 let [c,W,H]=surface('spring'),R=Math.min(W,H)*.455/(h?5.9:5.16)
 c.translate(W/2,H/2);c.scale(R,-R)
 function dot(x,y,r,col,stroke=0){c.beginPath();c.arc(x,y,r,0,PI*2);if(stroke){c.strokeStyle=col;c.lineWidth=stroke;c.stroke()}else{c.fillStyle=col;c.fill()}}
 function line(a,b,col,width){c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke()}
 c.lineCap='round'
 if(!h){dot(0,0,4.855,'#637d8c',.61);dot(0,0,4.55,'#acbdc3',.028)}
 else{dot(0,0,5.8,'#638498',.028)}
 for(let j=0;j<4;j++)dot(0,0,j+1,'#214355',.015)
 let axes=h?5.7:4.5;line([-axes,0],[axes,0],'#325064',.018);line([0,-axes],[0,axes],'#325064',.018)
 if($('ref').checked){c.beginPath();let a=m.pts[zero];for(let j=0;j<a.length;j+=2)c.lineTo(a[j]/1e5,a[j+1]/1e5);c.lineWidth=.049;c.setLineDash([.115,.11]);c.strokeStyle='#91a7b7';c.stroke();c.setLineDash([])}
 let i=cl(Math.floor(at),0,87),r=at-i,pts=law.center((at-zero)/20),get=j=>pts[j].map(x=>x/law.s.scale)
 dot(0,0,.68,'#bfd3de');dot(0,0,.5,'#4e6678')
 line([0,0],get(0),'#e6b773',.19);line(get(400),[h?5.24:4.82,0],'#f8d48d',.2)
 for(let j=0;j<400;j++){
  let k=Math.max(j-1,0),f=cl(Math.abs((1-r)*m.mom[i][k]+r*m.mom[i+1][k])/m.scale,0,1)
  let a=f>.5?[255,213,119]:[110,224,221],b=f>.5?[240,98,61]:[255,213,119]
  line(get(j),get(j+1),'rgb('+a.map((x,l)=>Math.round(x+(b[l]-x)*(f>.5?2*f-1:f*2))).join(',')+')',law.s.t/law.s.scale)
 }
 for(let j of [0,400]){dot(...get(j),.135,'#f7f1d7');dot(...get(j),.067,'#132e3b')}
 if(!h&&at>=first){let el=m.touch[Math.round(at)];for(let j of el){dot(...get(j),.29,'#ffefc3',.055);dot(...get(j),.38,'#f67945',.04)}}
}
function graph(){
 let [c,W,H]=surface('plot'),x0=58,x1=W-16,y0=H-29,y1=12,arr=ener?m.u:m.t,l=Math.min(...arr),u=Math.max(...arr),x=i=>x0+i/88*(x1-x0),y=v=>y0-(v-l)/(u-l)*(y0-y1)
 c.font='12px sans-serif';c.fillStyle='#536f7f';c.textAlign='right'
 for(let i=0;i<5;i++){let v=l+i*(u-l)/4;c.fillText(+v.toPrecision(2),x0-6,y(v)+4);c.fillStyle='#d5e2e0';c.fillRect(x0,y(v),x1-x0,1);c.fillStyle='#536f7f'}
 if(!h){c.fillStyle='#fff0da';c.fillRect(x(first),y1,x1-x(first),y0-y1)}
 c.fillStyle='#536f7f';c.textAlign='center'
 for(let i=0;i<=88;i+=22)c.fillText(+rnd((i-zero)*.05,1),x(i),H-9)
 c.fillRect(x0,y(0),x1-x0,1);c.fillRect(x(zero),y1,1,y0-y1)
 c.strokeStyle='#107165';c.lineWidth=2.3;c.beginPath();arr.forEach((v,i)=>c.lineTo(x(i),y(v)));c.stroke()
 c.fillStyle='#ba5117';c.fillRect(x(at),y1,1.3,y0-y1);c.beginPath();c.arc(x(at),y(sample(arr,at)),4.7,0,PI*2);c.fill()
}
function update(){
 let [t,x,w]=historyQ[idx];q=x;v=w;at=cl(q*20+zero)
 let tm=historyQ.at(-1)[0],g=sample(m.gap,at)
 $('value').textContent=rnd(q,3)+' rad　'+rnd(q*180/PI,1)+'°'
 $('angle').value=at;$('turn').textContent=rnd(q/(2*PI))+' 回転'
 $('torque').textContent=rnd(law.torque(q),h?6:4);$('energy').textContent=rnd(law.energy(q),h?6:4)
 $('stress').textContent=rnd(sample(m.stress,at),0);$('speed').textContent=rnd(v,2)
 $('touch').textContent=!h&&at>=first?'巻き同士が接触':'巻き同士は非接触'
 $('gap').textContent='巻き間の最小すき間　'+rnd(g,4)+' mm'
 $('scrub').value=tm?1000*t/tm:0;$('scrub').disabled=$('play').disabled=!tm
 $('time').textContent=rnd(t*1000,2)+' / '+rnd(tm*1000,2)+' ms'
 $('reset').textContent=rnd((sel-zero)*.05,2)+' rad に戻す'
 $('chartLabel').textContent=ener?'蓄積量（mJ）':'保持トルク（N·mm）'
 $('mu').setAttribute('aria-pressed',String(ener));$('mt').setAttribute('aria-pressed',String(!ener))
 $('play').textContent=raf?'Ⅱ 一時停止':idx===0?'▶ 放す':idx===historyQ.length-1?'▶ 再実行':'▶ 再開'
 spring();graph()
}
function halt(){cancelAnimationFrame(raf);raf=0}
function set(j){halt();sel=cl(j);idx=0;calc();update()}
function animate(t){let f=cl((t-playStart)/(h?6700:4200),0,1);idx=Math.round(f*(historyQ.length-1));raf=f<1?requestAnimationFrame(animate):0;update()}
function start(){if(raf){halt();update();return}if(idx===historyQ.length-1)idx=0;playStart=performance.now()-(h?6700:4200)*idx/(historyQ.length-1);raf=requestAnimationFrame(animate);update()}
function choose(i){
 h=i;zero=h?44:0;const data=store[i], kind=data.kind
 let s=AltSpring.spec(kind)
 const J=+query.get('J'),b=+query.get('b'),t=+query.get('t'),scale=+query.get('s')
 const custom=h && query.get('kind')==='hair' && [1,.75].includes(scale) && b>=.15 && b<=.25 && t>=.01 && t<=.144*scale && J>=1e-10 && J<=1e-6
 if(custom) s=AltSpring.spec(kind,{scale,b,t})
 $('custom').hidden=!custom
 law=AltSpring.bind(s,data)
 m={...data}
 if(custom){
  m.J=J;m.k=law.k;m.C=.04*Math.sqrt(J*law.k*.001)
  m.arc*=scale
  m.t=data.t.map(x=>x*s.factor);m.u=data.u.map(x=>x*s.factor)
  m.stress=data.stress.map(x=>x*t/(scale*.144))
  m.gap=data.gap.map(g=>(g+.144)*scale-t)
 }
 first=data.touch.findIndex(row=>row.length)
 m.scale=Math.max(...m.mom.map(row=>Math.max(...row.map(Math.abs))))
 $('main').setAttribute('aria-pressed',String(!h));$('balance').setAttribute('aria-pressed',String(!!h))
 $('info').textContent=h?'テンプを元へ戻すひげぜんまい。負方向にも巻けます。放すと1秒間の減衰振動を追えます。':'香箱の中の主ぜんまい。巻き角を増やして接触位置を見つけ、放したときの加速を調べます。'
 $('zero').textContent=h?'−2.2 rad':'0 rad';$('contact').textContent=h?'0 rad':'初接触';$('high').textContent=h?'1.1 rad':'4.4 rad'
 $('hint').textContent='横軸は巻き角（rad）。'+(h?'0を境に戻す力の向きが逆になります。':'薄橙の範囲では巻き同士が接触します。')
 $('caption').textContent=h?'同じ大きさの巻き角でも、巻く向きでわずかに違います。外端の位置を固定しているため、巻き締める側と開く側で曲がり方が変わります。':'「初接触」を押すと、帯同士が触れた位置を丸で示します。巻き同士が触れても、滑ることができるためトルクは急増していません。'
 $('mem').innerHTML=h?'<b>4 Hzは設定値。</b> 形状から求めた小振幅のばね定数は '+rnd(m.k,5)+' N·mm/rad。4 Hzになるようテンプの慣性を逆算しました。実物の振動数の予測には独立に求めた慣性が必要です。':'<b>図面から求めた値。</b> 2.2 radでは保持トルクが1.106 N·mmです。標準形状を共通にし、図鑑では接続した輪や歯車に合わせて慣性や負荷を変えています。'
 if(custom)$('mem').textContent='輪の慣性とばねの寸法から求めた小振幅の振動数は '+rnd(Math.sqrt(law.k*.001/m.J)/(2*PI),4)+' Hz。減衰比は0.02とし、枠の回転や電磁力による補給を外しました。'
 $('spec').textContent='幅 '+s.b+' mm、板厚 '+s.t+' mm、中心線半径 '+rnd(s.inner)+'〜'+rnd(s.outer)+' mm、長さ '+rnd(m.arc,2)+' mm、ヤング率190 GPa（仮定）。'+(h?'慣性 '+m.J.toExponential(4)+' kg·m²、減衰比0.02。ひげぜんまいをテンプと同じ高さの接触体としては扱いません。':'香箱の内半径4.55 mm、軸半径0.68 mm。単体実験用の換算慣性6.92×10⁻⁹ kg·m²、換算粘性係数50 nN·m·s/rad。')
 $('status').textContent=h?'初期角から1秒の挙動を約6.7秒で再生します。':'調速機を外した計算です。巻き角が0になる瞬間までを約4.2秒で再生し、その後の運動は省きます。'
 set(zero+44)
}
$('main').onclick=()=>choose(0);$('balance').onclick=()=>choose(1);$('play').onclick=start
$('angle').oninput=e=>set(+e.target.value);$('reset').onclick=()=>set(sel);$('zero').onclick=()=>set(0);$('typ').onclick=()=>set(zero+44)
$('contact').onclick=()=>set(h?44:first);$('high').onclick=()=>set(h?66:88)
$('ref').onchange=spring;$('mt').onclick=()=>{ener=false;update()};$('mu').onclick=()=>{ener=true;update()}
$('scrub').oninput=e=>{halt();idx=Math.round((historyQ.length-1)*e.target.value/1000);update()}
window.addEventListener('resize',update)
choose(query.get('kind')==='hair'?1:0)
