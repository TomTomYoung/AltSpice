// Geometric morphometrics, lengths in micrometres. x anterior->posterior, y dorsal, z transverse.
// Inputs exclude held-out points, independent studies and all baseline organ metrics.
function geometry(C,vol0,detail=1){
 const {sin,cos,PI,sqrt,hypot,max,min,exp,log,pow,abs}=Math,TAU=2*PI
 const clamp=x=>max(0,min(1,x)),smooth=x=>clamp(x)**2*(3-2*clamp(x)),mix=(a,b,x)=>a+x*(b-a)
 const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
 const norm=(a,b)=>hypot(...a.map((v,i)=>v-b[i]))
 const length=p=>p.slice(1).reduce((s,x,i)=>s+norm(x,p[i]),0)
 function stats({v,f},area=false){
  let vol=0,A=0
  for(let i=0;i<f.length;i+=3){
   const a=f[i]*3,b=f[i+1]*3,c=f[i+2]*3
   const x=v[b]-v[a],y=v[b+1]-v[a+1],z=v[b+2]-v[a+2],u=v[c]-v[a],w=v[c+1]-v[a+1],h=v[c+2]-v[a+2]
   const nx=y*h-z*w,ny=z*u-x*h,nz=x*w-y*u
   vol+=nx*v[a]+ny*v[a+1]+nz*v[a+2]
   if(area)A+=hypot(nx,ny,nz)/2
  }
  return {vol:vol/6,area:A}
 }
 function tube(N,K,point,poles=true){
  const v=[],f=[],rings=[]
  for(let i=0;i<=N;i++){
   const n=poles&&(i===0||i===N)?1:K,base=v.length/3
   rings.push(base)
   for(let j=0;j<n;j++)v.push(...point(i/N,j*TAU/K,i,j))
   if(i>0)for(let j=0;j<K;j++){
    const k=(j+1)%K,prev=rings[i-1],a=prev+j,b=prev+k,c=base+j,d=base+k
    if(poles&&i===1)f.push(prev,d,c)
    else if(poles&&i===N)f.push(a,b,base)
    else f.push(a,b,c,b,d,c)
   }
  }
  if(!poles)for(let j=1;j<K-1;j++)f.push(0,j+1,j,N*K,N*K+j,N*K+j+1)
  return {v,f,rings,K,N}
 }
 const [a,b,c]=C.g.s,power=log((b-a)/(c-a))/log(.5)
 function tip(t){return a+(c-a)*clamp(t/C.g.duration)**power}
 const {wStart,hStart,v1,v2,switchW}=C.d,change=(wStart-switchW)/v1,end=change+switchW/v2
 const width=t=>max(0,wStart-v1*min(change,t)-v2*max(0,t-change))
 const height=t=>hStart*clamp(1-t/end)
 // Keep dorsal AP and DV coordinates in physical units when adjusting the y-scale.
 function surface(time){
  const g=clamp((time-C.g.t0)/C.g.duration),tip0=a/100,ap=tip(g*120)/100
  const u0=tip0,dt=max(time-C.d.start,0),zipped=clamp(dt/end)
  const eta=ap*(1-u0)/(u0*(1-ap)), N=88*detail,K=56*detail,mark=Math.round(u0*N)
  function transform(s,phi){
   // Dorsal material slides monotonically in AP. Pull both angular flanks to the seam.
   const u=s<mark/N?s*N/mark*u0:u0+(1-u0)*(s*N-mark)/(N-mark)
   const k=eta**(((1+cos(phi))*.5)**3)
   const x=u*k/(1-u+u*k),R=170*sqrt(x*(1-x))
   const angle=phi-.72*zipped*exp(-((x-.5)**4)/.006)*sin(phi)
   return [(x-.5)*500,R*cos(angle),R*sin(angle)]
  }
  const mesh=tube(N,K,transform)
  const factor=vol0/stats(mesh).vol
  for(let i=1;i<mesh.v.length;i+=3)mesh.v[i]*=factor
  mesh.mark=mesh.rings[mark];mesh.factor=factor
  return mesh
 }
 function dorsal(t,fac=1){
  const w=width(t),h=height(t)
  if(!w)return {w:0,h:0,p:[]}
  // Two approaching fronts on the ellipsoid, with no duplicate tips.
  const n=64
  const point=(i,sign)=>{const u=2*i/n-1,x=u*w/2,z=sign*h/2*max(0,1-u*u)**.85
   return [x,fac*85*sqrt(max(0,1-(x/250)**2-(z/85)**2)),z]}
  return {w,h,p:seq(n+1,i=>point(i,1)).concat(seq(n-1,i=>point(n-i-1,-1)))}
 }
 const gutPower=log((C.m.Lmid-1)/(C.m.Lend-1))/log(.5)
 function lumen(t){
  const u=clamp(t/C.m.duration),N=96*detail,K=32*detail
  // A shear of ordered planar sections. Limiting the centre displacement keeps
  // the lumen inside the body. Three necks form in central, posterior, anterior order.
  const folds=[.50,.75,.26].map((s,i)=>[s,smooth((t-C.m.foldMin[i])/[58,51,52][i])])
  const target=1+(C.m.Lend-1)*u**gutPower
  const path=A=>seq(N+1,i=>{const s=i/N,phi=TAU*3.5*s,amp=A*(.68+.32*sin(PI*s))
   return [(s-.5)*220*(1+.08*u),-6+amp*cos(phi),amp*sin(phi)]})
  let lo=0,hi=50
  for(let i=0;i<32;i++){const mid=(lo+hi)/2;if(length(path(mid))<220*target)lo=mid;else hi=mid}
  const P=path((lo+hi)/2)
  const radii=seq(N+1,i=>{const s=i/N
   let r=37*(1.17-.34*s)*pow(max(0,4*s*(1-s)),.36)
   for(const [z,q] of folds)r*=1-.56*q*exp(-.5*((s-z)/.038)**2)
   return r})
  const mesh=tube(N,K,(s,phi,i)=>[P[i][0],P[i][1]+radii[i]*cos(phi),P[i][2]+radii[i]*sin(phi)])
  const raw=stats(mesh).vol
  const scale=sqrt((gutV||raw)*mix(1,C.m.Vend,u)/raw)
  for(let i=0;i<=N;i++){
   let a=mesh.rings[i],b=mesh.rings[i+1]??mesh.v.length/3
   for(let j=a;j<b;j++)for(let l=1;l<=2;l++)mesh.v[3*j+l]=mix(P[i][l],mesh.v[3*j+l],scale)
  }
  const ar=stats(mesh,true)
  return {mesh,P,folds,L:length(P)/220,V:ar.vol/(gutV||raw),A:ar.area/(gutA||ar.area),...ar,raw,scale}
 }
 let gutV=0,gutA=0
 const ref=lumen(0);gutV=ref.vol;gutA=ref.area
 function trachea(t,side=1){
  const u=clamp(t/C.t.duration),fit=C.t.fit
  function series(j){return seq(9,i=>{
   const value=a=>(a[Math.floor(i/2)]+a[Math.ceil(i/2)])/2
   return mix(value(fit[0][j]),value(fit[1][j]),u)})}
  const L=series(0),D=series(1),diam=D.map(v=>2*sqrt(v/PI))
  const X=[0]; for(let l of L)X.push(X.at(-1)+l)
  const K=24*detail,n=6*detail,N=9*n
  const P=[],R=[]
  const mesh=tube(N,K,(s,phi,i)=>{
   const x=i/n,j=min(8,Math.floor(x)),p=clamp((x-.5)/8)*8,k=min(7,Math.floor(p))
   const r=sqrt(mix(D[k],D[k+1],p-k)/PI)
   const a=mix(X[j],X[j+1],x-j)-X.at(-1)/2
   // Bow the axis inwards at the poles while keeping arc length per segment.
   const angle=a/320
   P[i]=[320*sin(angle),58+320*(cos(angle)-1),side*46];R[i]=r
   return [P[i][0]+r*cos(phi)*sin(angle),P[i][1]+r*cos(phi)*cos(angle),P[i][2]+r*sin(phi)]
  },false)
  const seg=seq(9,i=>length(P.slice(i*n,(i+1)*n+1)))
  // Mid-segment inscribed circular sections, true mesh lateral area (without caps).
  const area=seq(9,i=>stats({v:mesh.v,f:mesh.f.slice(i*n*K*6,(i+1)*n*K*6)},true).area)
  return {mesh,P,seg,D,diam,area,R}
 }
 return {surface,dorsal,tip,height,width,end,change,power,gutPower,lumen,trachea,stats,length}
}
if(typeof module!=='undefined')module.exports=geometry
