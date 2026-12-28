// A release section of a symmetric verge. Positive local q is the direction driven by
// the current pallet. Rotor coordinates advance by one half pitch on changing sides.
// Lengths are mm in this contact kernel; normal multipliers use N m/mm.
(function(S){
'use strict';
const {sin,cos,asin,acos,atan2,PI,hypot,abs,sqrt,sign}=Math,D=PI/180
function check(b,s){if(!b)throw new Error(s)}
function setup(model,opts={}){
 const m={...model,...opts},R=86.5*m.scale,r=80.5*m.scale,a=m.thickness/2,
 h=m.tipgap+(m.offset||0),L=m.L,F=m.F,k=m.k,G=m.gravity,J=m.J,I=m.I,mu=m.mu,T=m.T,
 beta=m.half*D,pitch=PI/15,low=atan2(a,L)-acos(h/hypot(L,a))-beta,
 release=atan2(a,L)+acos(h/hypot(L,a))-beta,corner=asin(a/h)-beta,flat=-beta,
 base=[0,0,0,3.7,1,.4][m.n],dt=base/(m.steps||480)
 check(mu>=0&&mu<=.8&&J>0&&I>0&&T>0&&dt>0&&L>0&&h>4.3*m.scale,'物性または軸位置が範囲外です')
 check(release>0&&flat<corner&&corner<0,'中央で歯先に爪が届きません')
 function face(q,branch=q<flat?0:q<corner?1:2){
  const u=q+beta,c=cos(u),s=sin(u),vertical=branch===0,
   x=vertical?L*s-a*c:(h*s-a)/c,z=vertical?L*c+a*s:h,
   d=vertical?z:(h-a*s)/(c*c),dd=vertical?-x:(2*d*s-a)/c,
   radius=branch===2?R:r,y=sqrt(radius*radius-x*x),slope=d/y,
   curv=(dd+x*slope*slope)/y
  return {x,y,z,b:asin(x/radius),s:slope,ds:curv,A:-y*(vertical?1:c),B:z*(vertical?1:c)+x*(vertical?0:s)}
 }
 const edge=face(release)
 check(edge.b+face(-release).b<pitch,'離脱時に反対の爪が干渉します')
 function arms(g,dir){
  const {x,y,z,s,A,B}=g,ux=z-y*s,uy=x*s,uz=x,sl=dir*mu/(hypot(ux,uy,uz)||1)
  return [A-sl*(-y*ux+x*uy),B-sl*(z*ux+x*uz)]
 }
 function impact(g,v,w){
  const {A,B}=g,vn=A*w+B*v
  if(vn>=0)return [v,w]
  {
   // The relative velocity perpendicular to these two Jacobian columns is zero.
   // The only slip direction after an inelastic impact is V + g.s * U.
   const {x,y,z,s}=g,ux=z-y*s,uy=x*s,sl=hypot(ux,uy,x)
   const tangent=sl>1e-10?[(-y*ux+x*uy)/sl,(z*ux+x*x)/sl]:null
   return S.contact.step({mass:[J,I],v:[w,v],force:[0,0],dt:1,
    contacts:[{N:[A,B],T:tangent,mu}]}).v.reverse()
  }
 }
 const drive=(q,v,dir)=>(-G*sin(q)-k*q-m.drag*v-F*dir)/I
 function acc(q,v,dir,branch){
  let g=face(q,branch),[C,E]=arms(g,dir),u=drive(q,v,dir),den=g.s*E/I-C/J
  check(den>0,'接触拘束が特異です')
  const p=(T/J-g.s*u-g.ds*v*v)/den
  check(p>=-1e-9,'面の途中で離脱。単一接触の解析範囲外です')
  return u+p*E/I
 }
 function advance(q,v,h0,dir,branch){
  const f=branch<0?drive:acc
  const a=f(q,v,dir,branch),b=f(q+v*h0/2,v+a*h0/2,dir,branch),
   c=f(q+(v+a*h0/2)*h0/2,v+b*h0/2,dir,branch),
   d=f(q+(v+b*h0/2)*h0,v+c*h0,dir,branch)
  return [q+v*h0+h0*h0*(a+b+c)/6,v+h0*(a+2*b+2*c+d)/6]
 }
 // Integrate to root, keeping each RK stage on a smooth segment.
 function half(speed,rest=false,trace=null){
  let q=rest?0:-release,v=rest?0:-speed,b=rest?0:edge.b-pitch,
    w=rest?0:edge.s*speed,t=0,hit=null,branch=-1,peak=-q,turns=0
  check(b<face(q).b,'初期干渉')
  const record=(phase)=>{if(trace)trace.push({q,b,w,v,t,phase})}
  record('自由')
  for(let i=0;i<base*2/dt;i++){
   const free=branch<0
   let dir=sign(v)
   if(!dir){
    const right=free?drive(q,v,1):acc(q,v,1,branch),left=free?drive(q,v,-1):acc(q,v,-1,branch)
    dir=right>0?1:left<0?-1:0
    if(!dir&&!free)throw Error('静止摩擦で停止')
   }
   const state=step=>{
    let [x,u]=dir?advance(q,v,step,dir,branch):[q,0]
    if(free)return [x,u,b+w*step+.5*T/J*step*step,w+T/J*step]
    const g=face(x,branch)
    return [x,u,g.b,g.s*u]
   }
   let z=state(dt),h0=dt,kind=''
   const until=(key,fn)=>{
    if(!fn(z))return
    let lo=0,hi=h0
    for(let j=0;j<32;j++){let mid=(lo+hi)/2;if(fn(state(mid)))hi=mid;else lo=mid}
    h0=hi;z=state(hi);kind=key
   }
   if(free)until('hit',z=>z[2]>=face(z[0]).b)
   else if(dir>0)until('switch',z=>z[0]>=[flat,corner,release][branch])
   else until('switch',z=>z[0]<=[low,flat,corner][branch])
   if(v)until('turn',z=>z[1]*dir<=0)
   ;[q,v,b,w]=z;t+=h0
   check(q>=low+1e-10&&Number.isFinite(v),'逆側の縁を越えました')
   peak=Math.max(peak,-q)
   if(kind==='hit'){
    branch=q<flat?0:q<corner?1:2
    const g=face(q,branch)
    hit={q,w,v,b,t};[v,w]=impact(g,v,w);b=g.b
    record('受け')
   }else if(kind==='turn'){
    v=0;if(!free)w=0
    record('反転')
    if(++turns>3)throw Error('同じ爪上で停滞')
   }else if(kind==='switch'){
    if(branch===2&&dir>0){
     record('離脱')
     return {speed:v,time:t,peak,hit}
    }
    branch+=dir
    const g=face(q,branch);[v,w]=impact(g,v,w);b=g.b
    record('接触辺変更')
   }else if(trace)record(free?'自由':'接触')
  }
  throw Error('時間内に次の離脱なし')
 }
 function cycle(x,trace=null){
  const l=half(x,false,trace),other=trace?[]:null,r=half(l.speed,false,other)
  if(trace)for(let a of other)trace.push({...a,q:-a.q,v:-a.v,b:a.b+pitch,t:a.t+l.time})
  return {x,next:r.speed,period:l.time+r.time,peak:Math.max(l.peak,r.peak),half:l.speed}
 }
 return {m,half,cycle,release,edge,face,base}
}
function analyze(model,opts={}){
 const coarse=opts.steps||320
 function trial(steps){
  const kit=setup(model,{...opts,steps}),{cycle,half}=kit
  const x0=half(0,true).speed,settle=[]
  let x=x0
  for(let j=0;j<640;j++){
   let r=cycle(x)
   settle.push(r)
   if(abs(r.next-x)<=1e-9*abs(x)||j===639)break
   x=r.next
  }
  const last=settle.at(-1)
  check(x>1e-8&&abs(last.next-x)<abs(x)*1e-8,'固定点に未収束')
  function slope(rel){
   const a=x*(1+rel),b=x*(1-rel)
   return (cycle(a).next-cycle(b).next)/(a-b)
  }
  const lambda=slope(.0005),other=slope(.001)
  return {kit,x,x0,settle,lambda,other,period:last.period,peak:last.peak,residual:abs(last.next-x)}
 }
 let first=trial(coarse),fine=trial(2*coarse)
 const {kit,x,period,peak,lambda}=fine
 const sensitivity=Math.max(abs(first.lambda-lambda),abs(fine.other-lambda))
 const delta=abs(first.period-period)/period
 let stable=sensitivity<.01&&abs(lambda)+sensitivity<1&&delta<.001
 const trace=[],fixed=kit.cycle(x,trace)
 const sample=Array.from({length:33},(_,i)=>{
  const z=x*(.8+i/80)
  try{return kit.cycle(z)}catch{return {x:z,next:null}}
 })
 const kick=opts.kick??.05,returnPath=[]
 let y=x*(1+kick),recover=null,failed=null
 for(let n=0;n<=180;n++){
  try{
   const r=kit.cycle(y);returnPath.push(r)
   if(recover===null&&abs(y/x-1)<=.001)recover=n
   y=r.next
   if(recover!==null&&n>recover+6&&n>=18)break
  }catch(e){failed=e.message;break}
 }
 // Free period at identical amplitude: Gauss-AGM for the pendulum; Hooke's law for the balance.
 let free=null
 if(kit.m.gravity>0){
  let a=1,b=cos(peak/2)
  for(let i=0;i<10;i++)[a,b]=[(a+b)/2,sqrt(a*b)]
  free=2*PI*sqrt(kit.m.I/kit.m.gravity)/a
 }else if(kit.m.k>0)free=2*PI*sqrt(kit.m.I/kit.m.k)
 return {id:model.id,params:kit.m,steps:2*coarse,x,period,peak,lambda,residual:fine.residual,
  coarsePeriod:first.period,coarseLambda:first.lambda,lambdaWide:fine.other,sensitivity,delta,stable,free,
  kick,returnPath,recover,failed,sample,trace,settle:fine.settle,release:kit.release,half:fixed.half}
}
S.vergeMap={setup,analyze}
})(globalThis.AltSolid)
