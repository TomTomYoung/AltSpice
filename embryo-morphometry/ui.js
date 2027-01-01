'use strict'
const {B,C,R,H,E,refs,comparison}=DATA,M=geometry(C,B.v240),$=id=>document.getElementById(id)
const O='#6960a9',N='#007766',A='#b7491c',INK='#29494c',line='#ccdcd9',gray='#587074'
const {sin,cos,PI,round,abs,min,max,hypot}=Math,seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const f=(n,k=1)=>n.toFixed(k),html=(id,s)=>$(id).innerHTML=s,txt=(id,s)=>$(id).textContent=s
let mode='d',ext=true,angle=0,metric=0,t=1,timer=null
const el=(text,attr='',pressed=false)=>'<button '+attr+' aria-pressed="'+pressed+'">'+text+'</button>'
function pad(id,xspan,center=[0,0,0]){
 const cv=$(id),w=cv.clientWidth,h=cv.clientHeight,dpr=min(devicePixelRatio||1,2)
 cv.width=w*dpr;cv.height=h*dpr
 const ctx=cv.getContext('2d');ctx.scale(dpr,dpr)
 const scale=min(w/xspan,(h-13)/({350:122,585:180,470:147,405:85}[xspan]||100))
 const px=(x,y)=>[w/2+x*scale,h/2-y*scale]
 function path(p,col,lw=1,fill=null,dash=[],closed=false){
  if(!p.length)return
  ctx.beginPath();for(const [x,y] of p)ctx.lineTo(x,y);if(closed)ctx.closePath()
  if(fill){ctx.fillStyle=fill;ctx.fill()}
  if(col){ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle=col;ctx.lineWidth=lw;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([])}
 }
 const label=(s,x,y,col=gray,align='left',size=11)=>{ctx.fillStyle=col;ctx.font='500 '+size+'px system-ui';ctx.textAlign=align;ctx.fillText(s,x,y)}
 function dot([x,y],col,r=3){ctx.beginPath();ctx.arc(x,y,r,0,2*PI);ctx.fillStyle=col;ctx.fill()}
 const unit=xspan>490?100:50,bar=unit*scale
 for(let x=w/2;x<w;x+=bar)for(let y=h/2;y<h;y+=bar/2)for(const a of [x,w-x])for(const b of [y,h-y])dot([a,b],'#c1d1cf',.75)
 function proj(p){
  let [x,y,z]=p.map((v,i)=>v-center[i])
  const u=y*cos(angle)+z*sin(angle),v=z*cos(angle)-y*sin(angle)
  return [...px(x,u),v]
 }
 function ruler(){
  ctx.fillStyle='#f7faf9e6';ctx.fillRect(7,h-21,bar+57,20)
  path([[12,h-10],[12+bar,h-10]],gray,1.5);label(unit+' µm',18+bar,h-7,gray,'left',w<300?9:11)
 }
 function render(m,col,wire=false){
  const pts=seq(m.v.length/3,i=>proj(m.v.slice(3*i,3*i+3))),faces=[]
  const rgb=col===N?[20,143,126]:[113,101,174]
  for(let i=0;i<m.f.length;i+=3){
   const a=pts[m.f[i]],b=pts[m.f[i+1]],c=pts[m.f[i+2]]
   const x=b[0]-a[0],y=b[1]-a[1],z=(b[2]-a[2])*scale,u=c[0]-a[0],v=c[1]-a[1],q=(c[2]-a[2])*scale
   const nx=y*q-z*v,ny=z*u-x*q,nz=x*v-y*u
   if(nz>=0)continue
   const light=max(0,(nx*.24+ny*.60-nz*.76)/(hypot(nx,ny,nz)||1))
   const d=wire?.33+.3*light:.35*light**3
   const color='rgb('+rgb.map(c=>round(c*(.59+.41*light)*(1-d)+255*d)).join(',')+')'
   faces.push([a[2]+b[2]+c[2],a,b,c,color])
  }
  faces.sort((a,b)=>a[0]-b[0])
  for(const [,a,b,c,co] of faces)path([a,b,c],co,.65,co,[],true)
  if(wire){
   for(let i=1;i<m.N;i+=3){
    let e=[];for(let j=0;j<m.K;j++){
     const v=pts[m.rings[i]+j]
     if(v[2]>=0)e.push(v);else {path(e,'#ffffffaa',.7);e=[]}
    }path(e,'#ffffffaa',.7)
   }
  }
 }
 return {ctx,w,h,scale,px,proj,path,dot,label,ruler,render}
}
function dc(id,old){
 const p=pad(id,350),c=old?O:N,obs=ext?R.external[t].p:null
 let contour
 if(ext)contour=old?R.external[t].o:R.external[t].n
 else{
  const v=old?B.d[t]:M.dorsal(t),arr=v.p.map(([x,y,z])=>[x,z])
  const cx=arr.length?(min(...arr.map(a=>a[0]))+max(...arr.map(a=>a[0])))/2:0
  contour=arr.map(([x,z])=>[x-cx,z])
 }
 const x=contour.map(r=>r[0]),w=x.length?max(...x)-min(...x):0
 p.path([[0,p.h/2],[p.w,p.h/2]],'#9fb8b7',1,null,[3,4])
 p.path(contour.map(q=>p.px(...q)),c,2,c+'26',[],true)
 if(!contour.length)p.label('閉鎖',p.w/2,p.h/2-9,INK,'center',13)
 if(obs){const arr=obs.map(q=>p.px(...q));p.path(arr,A,2,A+'12',[],true);for(const q of arr)p.dot(q,A,p.w>300?2.2:1.7)}
 p.ruler()
 txt(old?'a1':'a2',ext?'IoU '+f(R.external[t][old?'old':'model'],3):'前後長 '+f(w)+' µm')
}
function gb(id,old){
 const p=pad(id,585),c=old?O:N
 const v=old?R.oldProxy[t]:M.tip(t)
 if(old){
  const grid=B.grid[round(t/10)]
  for(const a of grid){const u=a.map(p.proj);p.path(u,O+'83',.9,null,[],true)}
  for(let j=0;j<18;j++)p.path(grid.map(a=>p.proj(a[j])),O+'82',.9)
 }else p.render(M.surface(C.g.t0+t),c,true)
 const x=(v-50)*5,px=p.px(x,0)[0]
 p.path([[px,9],[px,p.h-18]],c,1.75)
 p.dot([px,p.h*.48],c,p.w<300?3:5)
 if(t%10===0){
  const ox=p.px(5*(R.g[t/10]-50),0)[0]
  p.path([[ox,10],[ox,p.h-18]],A,2,null,[4,3])
 }
 p.ruler();txt(old?'a1':'a2',f(v)+' % 胚長')
}
function mg(id,old){
 const p=pad(id,470),c=old?O:N
 const l=old?B.m[t+30]:M.lumen(t)
 if(old)for(const path of l.paths){const a=path.map(p.proj);p.path(a,c,l.width*p.scale);p.path(a,'#fff8',l.width*p.scale*.31)}
 else{
  p.render(l.mesh,c)
  p.path(l.P.map(p.proj),'#e1fff4dd',1.4,null,[3,3])
 }
 p.ruler();txt(old?'a1':'a2','長さ '+f(old?l.len/B.m[30].len:l.L,2)+' 倍')
}
function tr(id,old){
 const p=pad(id,old?405:405,[0,old?0:48,0]),o=B.t[t],m=M.trachea(t)
 // One-side comparison. The old path has branch strokes; label interval 6 by its branch origins.
 const arr=old?o.paths[0]:m.P,pts=arr.map(p.proj)
 if(old){
  p.path(pts,O,max(1.2,o.width*p.scale))
  for(const q of o.branches.slice(0,8))p.path(q.map(p.proj),O,1.2)
 }else p.render(m.mesh,N)
 const endPts=old?o.branches.slice(0,8).map(q=>p.proj(q[0])):m.P.filter((_,i)=>i%6===0).map(p.proj)
 for(const [j,q] of endPts.entries()){
  p.dot(q,old?O:N,p.w<300?1.7:2.4)
  if(p.w>300||j===5||j===6)p.label(j+1,q[0],q[1]-9,INK,'center',10)
 }
 const a=endPts[5],b=endPts[6]
 p.path([[a[0],a[1]+5],[a[0],p.h*.74],[b[0],p.h*.74],[b[0],b[1]+5]],A,1.3)
 p.label('第6区間',(a[0]+b[0])/2,p.h*.74+14,A,'center',11)
 p.ruler();txt(old?'a1':'a2',f(old?o.seg[5]:m.seg[5])+' µm')
}
function chart(series,labels,ymax,ticks,unit,axis,active=-1){
 const W=502,L=51,U=469,T=15,B=143,fac=(U-L)/(labels.length-1),x=i=>L+i*fac,y=v=>B-(B-T)*v/ymax
 let s='<svg viewBox="0 0 502 176" role="img" aria-label="'+$('charttitle').textContent+'" style="font:12px system-ui;fill:#496269">'
 const text=(a,b,v,anchor='middle')=>s+='<text x="'+a+'" y="'+b+'" text-anchor="'+anchor+'">'+v+'</text>'
 for(let v of ticks){s+='<path d="M'+L+' '+y(v)+'H'+U+'" stroke="'+line+'"/>';text(L-7,y(v)+4,v,'end')}
 text(4,11,unit,'start')
 for(let i=0;i<labels.length;i++){if(labels[i]!=null)text(x(i),161,labels[i])}
 text(492,174,axis,'end')
 if(active>=0)s+='<path d="M'+x(active)+' '+T+'V'+B+'" stroke="#87aba4" stroke-width="1.5" stroke-dasharray="4 3"/>'
 for(const [i,values] of series.entries())if(values){
  if(i<2){let d='';values.forEach((v,j)=>{if(v!=null)d+=(d?'L':'M')+x(j)+' '+y(v)+' '});s+='<path d="'+d+'" fill="none" stroke="'+(i?N:O)+'" stroke-width="2.7" '+(i?'':'stroke-dasharray="6 4"')+'/>'}
  else values.forEach((v,j)=>{if(v!=null)s+='<circle cx="'+x(j)+'" cy="'+y(v)+'" r="4.3" fill="'+(i===2?A:'#fff')+'" stroke="'+(i===2?'white':A)+'" stroke-width="1.7"><title>'+f(v,3)+' '+unit+'</title></circle>'})
 }
 html('plot',s+'</svg>')
 $('plot').nextElementSibling.firstElementChild.hidden=!series[0]
 $('obslegend').textContent=series[3]?'● 保留点　○ 校正・基準点':'● 実測図から読取'
}
function controls(names){
 $('topmetric').hidden=!names.length
 if($('metrics').dataset.mode!==mode){
  html('metrics',names.map((n,i)=>el(n,'data-m="'+i+'"',i===metric)).join(''))
  $('metrics').dataset.mode=mode
 }
 for(const b of $('metrics').children)b.setAttribute('aria-pressed',+b.dataset.m===metric)
 let v=''
 if(mode==='m'){
  const j=[0,2,1][metric],k=['L','A','V'][metric]
  const ref=R.gut.find(x=>x.t===t)
  v=(ref?'実測図 '+f(ref.obs[j],2)+' 倍　':'')+'改良版 '+f(ref?ref[k]:M.lumen(t)[k],2)+' 倍'
 }else if(mode==='d'){
  const j=metric,k=metric?'h':'w'
  const extVal=ext?R.external[t]:null
  const measured=ext?extVal[metric?'obsH':'obsW']:H.d.WH[j][H.d.times.indexOf(t)]
  const revised=ext?M.dorsal(extVal.tm.model)[k]:M.dorsal(t)[k]
  v=(measured!=null?'実測図 '+f(measured)+' µm　':'')+'改良版 '+f(revised)+' µm'
 }else if(mode==='t'){
  const k=['seg','D','area'][metric],unit=metric?' µm²':' µm'
  v='第6区間　'+([0,120].includes(t)?'実測図 '+f(R.tube[t/120].obs[metric][5])+unit+'　':'')+'改良版 '+f(M.trachea(t)[k][5])+unit
 }
 txt('reading',v)
 if(metric>0){
  if(mode==='m'){
   const value=M.lumen(t)
   txt('a1','線のみ・測定不可')
   txt('a2',(metric===1?'表面積 '+f(value.A,2):'体積 '+f(value.V,2))+' 倍')
  }else if(mode==='t'){
   txt('a1','線のみ・測定不可')
   txt('a2',f(M.trachea(t)[metric===1?'D':'area'][5])+' µm²')
  }else if(mode==='d'&&!ext){
   txt('a1','開口高 '+f(B.d[t].h)+' µm')
   txt('a2','開口高 '+f(M.dorsal(t).h)+' µm')
  }
 }
}
function result(label,val,content,ref){
 html('result','<h3>'+label+'</h3><div class="metric">'+val+'</div>'+content.map(s=>'<p>'+s+'</p>').join('')+'<p class="source"><a href="#refs" data-ref="1">'+ref+'　測定方法と出典 ↗</a></p>')
}
function compare(x,y,u){return '<b class="old">'+x+'</b> → <b class="new">'+y+'</b> '+u}
function plots(){
 const titles={d:['前後長','開口高'],g:['末端の位置'],m:['中心線長','表面積','体積'],t:['区間長','断面積','側面積']}
 controls(titles[mode].length>1?titles[mode]:[])
 txt('charttitle',titles[mode][metric]+'の比較')
 if(mode==='d'){
  const k=metric?'h':'w',j=metric?1:0
  if(ext){
   const e=R.external,span=(p,k)=>max(...p.map(a=>a[k]))-min(...p.map(a=>a[k]))
   const vals=k=>e.map(x=>span(x[k],j))
   chart([vals('o'),vals('n'),vals('p')],['初回','1,700秒後'],j?60:320,j?[0,20,40,60]:[0,100,200,300],'µm','',t)
   txt('context','初回は開口高が約50.9 µmになる時点で合わせました。2枚目で位置だけをそろえ、倍率を保って比較しました。')
   result('1,700秒後の輪郭の重なり率',compare('0.250','0.785','IoU'),['現行版は両端が離れたまま残ります。改良版は両端も中央へ進むため、観察された細長い輪郭に近づきました。','実測図の前後長は86.1 µm。改良版は71.5 µmで、まだ14.6 µm短めです。上下の輪郭を各2 px動かすと改良版のIoUは0.725〜0.842でした。'],'Peralta ほか　図1b・c')
  }else{
   const a=seq(187,i=>{const j=H.d.times.indexOf(i);return j<0?null:H.d.WH[metric][j]})
   chart([B.d.map(x=>x[k]),seq(187,i=>M.dorsal(i)[k]),a],seq(187,i=>i%30?null:i),j?130:320,j?[0,40,80,120]:[0,100,200,300],'µm','分',t)
   txt('context','原図の矢印と開口高を100 µmのスケールバーで換算。153分の像は細い縫合線が残り、長さは欠測です。')
   result('同じ論文の53分・103分の平均絶対誤差',j?compare('14.1','8.5','µm'):compare('123.6','16.8','µm'),['原図では53分で約200 µm、103分で約124 µmの前後長です。改良版は初期0.64 µm/分、190 µmを下回ると1.88 µm/分で短縮します。','改良版の155.8分は前後長225 µmからの計算です。現行版の185.1分は開口を作った時点からの値で、起点が異なります。'],'背側閉鎖の速度　図1')
  }
 }else if(mode==='g'){
  const labels=seq(13,i=>i%2?null:i*10)
  chart([labels.map((_,i)=>R.oldProxy[10*i]),labels.map((_,i)=>M.tip(i*10)),H.g,R.g.map((x,i)=>i%6?null:x)],labels,100,[0,25,50,75,100],'%','分',t/10)
  txt('context','頭端を0、尾端を100とした位置。実測曲線は5胚の時間をそろえた回帰線です。10時点は10個体を意味しません。')
  result('校正から外した10時点の平均絶対誤差',compare('4.37','1.80','ポイント'),['現行版には末端を追跡する変数がないため、短縮率を同じ両端位置に線形換算しました。改良版は0・60・120分の位置で移動の加速を決めました。','現行の短縮時間は173分です。現行版も120分に伸縮して比べると誤差は8.26ポイントです。原図の横2 pxは約2.14ポイントに相当します。'],'胚帯の短縮　図1E')
 }else if(mode==='m'){
  const k=['L','A','V'][metric],j=[0,2,1][metric],g=R.gut
  chart([metric?null:g.map(x=>x.old),g.map(x=>x[k]),H.m[j],g.map((x,i)=>H.m[j][i]==null?x.obs[j]:null)],g.map(x=>x.t),[3,2,1.1][metric],[[0,1,2,3],[0,.5,1,1.5,2],[0,.25,.5,.75,1]][metric],'倍','分',t/15)
  txt('context','中央のくびれが現れた時点を1とした比。図1Eの6胚の平均曲線。現行版の2本の線が離れている箇所は長さに含めていません。')
  result(['未使用4時点の長さ比の平均絶対誤差','90分後の表面積比','90分後に中腸が囲む体積比'][metric],[compare('0.366','0.058','倍'),'<b class="obs">1.31</b> 実測図　<b class="new">1.75</b> 改良版','<b class="new">0.892</b> 倍　校正値'][metric],['現行版は初期の2本の曲線に約65 µmの空白があります。改良版はつながった管を中央・後方・前方の順に絞ります。','90分後の表面積を約33％過大評価しました。縦横の分割数を各2倍にしても比の変化は0.00008未満です。管の折れ方と断面の仮定に検討の余地があります。'],'Mitchell ほか　図1D・E')
 }else{
  const s=t<60?0:1,m=M.trachea(t),key=['seg','D','area'][metric],obs=R.tube[s].obs[metric]
  const show=t===0||t===120
  chart([metric?null:B.t[t].seg,m[key],show?H.t[s][metric]:null,show&&metric!==2?obs.map((v,i)=>i%2?null:v):null],seq(9,i=>i+1),[45,40,650][metric],[[0,10,20,30,40],[0,10,20,30,40],[0,200,400,600]][metric],metric?'µm²':'µm','区間',5)
  txt('context',show?'横軸は前からの区間番号。現行版は枝間7区間、改良版は横連結枝（TC）間の9区間です。':'中間は2段階からの補間です。ステージ14または16を選ぶと測定点を表示します。')
  result('別研究のステージ16初期・第6体節','<b class="new">29.4</b> µm 長さ　<b class="new">5.72</b> µm 内径',['報告値は長さ32.7 ± 1.1 µm（4胚）、内径6.2 ± 0.36 µm（9胚）。改良版はいずれも小さく、現行版の第6枝間は39.9 µmでした。','現行版の線幅は描画用です。内径と側面積は改良版のみを比較しました。第6枝間と第6体節の解剖学的な対応は仮定です。'],'QuBiT 図2・別研究の図1')
 }
}
function redraw(){
 const draw={g:gb,d:dc,m:mg,t:tr}[mode]
 draw('old',true);draw('new',false)
 txt('clock',mode==='d'&&ext?(t?'1,700秒後':'初回'):mode==='t'&&(t===120||!t)?'ステージ'+(t?16:14):'経過 '+t+' 分')
 $('range').value=t
 for(const btn of $('steps').children)btn.setAttribute('aria-pressed',+btn.dataset.t===t)
 plots()
}
function stop(){clearInterval(timer);timer=null;txt('play','再生')}
function init(start){
 stop();t=start;metric=0;angle=0
 for(const b of $('tabs').children)b.setAttribute('aria-pressed',b.dataset.k===mode)
 const dt=mode==='d'&&ext
 const config={
 d:dt?['別研究で照合','背側の開口はどこまで縮むか','橙色は別研究の顕微鏡像で読み取った開口の縁です。着色部と重なる面積を、どちらか一方にでも含まれる面積で割るとIoUになります。','背側から観察　｜　左が頭・右が尾　｜　同じ縮尺で輪郭の中心をそろえて表示',1,[[0,'初回'],[1,'1,700秒後']]]:['校正資料','背側開口の長さと高さ','時間を動かすと、両端が接近する様子と、左右の表皮が背側を覆う様子がわかります。','背側から観察　｜　左が頭・右が尾　｜　投影した開口部だけを表示',186,[[0,'開始'],[53,'53分'],[103,'103分'],[153,'153分']]],
 g:['同一研究内','胚帯の末端が尾側へ移る速さ','縦線が胚帯の末端位置です。橙の破線は10分ごとの読取位置で、改良版は背側の表面格子と一緒に動きます。','側面から観察　｜　現行版の格子は10分ごとの近い時点、位置は1分刻みの換算値',120,[[0,'開始'],[60,'60分'],[100,'100分'],[120,'120分']]],
 m:['同一研究内','中腸のくびれと伸び','3か所のくびれが4つの区画を作ります。改良版の白い点線は内部の中心線です。指標を切り替えると、グラフも連動します。','左が頭・右が尾　｜　長さは投影前の3D曲線で測定。改良版の初期長220 µmは仮定',90,[[0,'開始'],[30,'30分'],[60,'60分'],[90,'90分']]],
 t:['別研究で照合','気管背幹の第6区間','片側の背幹を表示します。数字は現行版では枝の付け根、改良版では横連結枝の位置です。橙の括弧が比較区間です。','左が頭・右が尾　｜　現行版の枝は目印。改良版は背幹の内腔だけを立体化',120,[[0,'ステージ14'],[120,'ステージ16']]]
 }[mode]
 html('title','<span class="status">'+config[0]+'</span>'+config[1])
 txt('method',config[2]);txt('footnote',config[3]);$('range').max=config[4]
 html('steps',config[5].map(([v,n])=>el(n,'data-t="'+v+'"',t===v)).join(''))
 html('switch',mode==='d'?el('別研究の2時点','data-ext="1"',ext)+el('閉鎖の全経過','data-ext="0"',!ext):mode==='m'||mode==='g'?el('側面','data-angle="0"',true)+el('斜め','data-angle="1"')+el('背側','data-angle="2"'):'')
 $('play').hidden=dt;$('range').hidden=dt; $('clock').hidden=dt
 $('steps').style.marginLeft=dt?'auto':''
 if(dt){txt('clock','');$('steps').insertAdjacentHTML('afterbegin','<span class="muted">観察時点</span>')}
 redraw()
}
$('tabs').onclick=e=>{const k=e.target.dataset.k;if(k){mode=k;ext=true;init({d:1,g:100,m:90,t:120}[k])}}
$('switch').onclick=e=>{
 const {ext:ex,angle:ang}=e.target.dataset
 if(ex!=null){ext=ex==='1';init(ext?1:103)}
 if(ang!=null){angle=[0,-.78,-PI/2][+ang];for(const b of $('switch').children)b.setAttribute('aria-pressed',b.dataset.angle===ang);redraw()}
}
$('steps').onclick=e=>{if(e.target.dataset.t!=null){stop();t=+e.target.dataset.t;redraw()}}
$('metrics').onclick=e=>{if(e.target.dataset.m!=null){metric=+e.target.dataset.m;redraw();$('metrics').children[metric]?.focus({preventScroll:true})}}
$('range').oninput=()=>{stop();t=+$('range').value;redraw()}
$('play').onclick=()=>{
 if(timer)return stop()
 const last=+$('range').max
 if(t>=last)t=0
 txt('play','一時停止');redraw()
 timer=setInterval(()=>{t++;redraw();if(t>=last)stop()},105)
}
$('csv').onclick=()=>{const a=document.createElement('a'),url=URL.createObjectURL(new Blob([comparison],{type:'text/csv;charset=utf-8'}));a.href=url;a.download='AltSpice-Embryo-Comparison.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),500)}
html('sources',refs.map(([title,url,body])=>'<h3><a target="_blank" rel="noopener" href="'+url+'">'+title+' ↗</a></h3><p>'+body+'</p>').join(''))
document.addEventListener('click',e=>{if(e.target.closest('a[href="#refs"]')){$('refs').open=true;stop()}})
window.addEventListener('resize',redraw)
function openComparison(){
 const q=new URLSearchParams(location.search),k=q.get('organ')
 mode=['g','d','m','t'].includes(k)?k:'d'
 const cap={g:120,d:186,m:90,t:120}[mode],v=q.get('minute')
 const timed=v!=null&&/^\d{1,3}$/.test(v)&&+v<=cap
 ext=mode==='d'&&!timed
 init(timed?+v:({g:100,d:1,m:90,t:120})[mode])
 if(mode==='m'&&q.get('metric')==='area'){metric=1;redraw()}
 if(location.hash==='#checks'||location.hash==='#refs'){
  const block=$(location.hash.slice(1));block.open=true;block.scrollIntoView()
 }
}
openComparison()
