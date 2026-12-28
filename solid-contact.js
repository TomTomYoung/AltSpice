// Small convex and contact kernels. Vectors and matrices are plain arrays.
// Algorithms operate on the convex hull of finite input clouds. No mesh decimation.
(function(S){
'use strict'
const {abs,sqrt,min,max,hypot}=Math
const sub=(a,b)=>a.map((x,i)=>x-b[i]), add=(a,b)=>a.map((x,i)=>x+b[i]), mul=(a,s)=>a.map(x=>x*s)
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),norm=a=>sqrt(dot(a,a))
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
function requireOk(b,msg){if(!b)throw Error(msg)}
function solve(A,b){
 let n=b.length,B=A.map((r,i)=>[...r,b[i]])
 for(let k=0;k<n;k++){
  let p=k
  for(let j=k+1;j<n;j++)if(abs(B[j][k])>abs(B[p][k]))p=j
  if(abs(B[p][k])<1e-14)return null
  ;[B[p],B[k]]=[B[k],B[p]]
  for(let j=k+1;j<n;j++){
   let r=B[j][k]/B[k][k]
   for(let l=k;l<=n;l++)B[j][l]-=r*B[k][l]
  }
 }
 let x=Array(n).fill(0)
 for(let i=n-1;i>=0;i--){
  let a=B[i][n]
  for(let j=i+1;j<n;j++)a-=B[i][j]*x[j]
  x[i]=a/B[i][i]
 }
 return x
}
function vertices(g){
 const a=g.attributes.position.array,unique=new Map
 for(let k=0;k<a.length;k+=3){
  const v=[a[k],a[k+1],a[k+2]]
  unique.set(v.join(),v)
 }
 return [...unique.values()]
}
function support(A,B,d){
 function far(a,s){
  let r=-Infinity,p
  for(let v of a){
   const t=(v[0]*d[0]+v[1]*d[1]+v[2]*d[2])*s
   if(t>r){r=t;p=v}
  }
  return p
 }
 return sub(far(A,1),far(B,-1))
}
// Barycentric projection to an affine hull. Check all subfaces (at most 15).
function projection(v){
 const a=v[0],basis=v.slice(1).map(p=>sub(p,a))
 const w=solve(basis.map(x=>basis.map(y=>dot(x,y))),basis.map(x=>-dot(a,x)))
 if(!w)return null
 const l=[1-w.reduce((s,x)=>s+x,0),...w]
 if(min(...l)<-1e-10)return null
 return {p:basis.reduce((x,b,i)=>add(x,mul(b,w[i])),a),l}
}
function closest(v){
 let best=null
 for(let k=1;k<1<<v.length;k++){
  const u=v.filter((_,i)=>k>>i&1),r=projection(u)
  if(!r)continue
  const q=dot(r.p,r.p)
  if(!best||q<best.q)best={p:r.p,q,v:u.filter((_,i)=>r.l[i]>1e-11)}
 }
 return best
}
const axis=[[1,0,0],[0,1,0],[0,0,1]]
function epa(A,B,seed,eps){
 let pts=seed.slice()
 function insert(v){if(pts.every(p=>norm(sub(p,v))>eps))pts.push(v)}
 function result(depth,normal){return {distance:0,lower:0,depth,normal}}
 // If GJK hit a line/triangle, construct a strict enclosing tetrahedron first.
 let dirs=[]
 if(seed.length===2)for(let a of axis)dirs.push(cross(sub(seed[0],seed[1]),a))
 if(seed.length===3)dirs.push(cross(sub(seed[1],seed[0]),sub(seed[2],seed[0])))
 for(let d of dirs)if(norm(d)>eps)for(let s of [1,-1])insert(support(A,B,mul(d,s)))
 let initial=null
 function find(){
  for(let i=3;i<pts.length;i++)for(let j=2;j<i;j++)for(let k=1;k<j;k++)for(let l=0;l<k;l++){
   let tetra=[pts[l],pts[k],pts[j],pts[i]],r=projection(tetra)
   if(r&&min(...r.l)>1e-10&&norm(r.p)<eps){initial=tetra;return}
  }
 }
 find()
 if(!initial){
  for(let d of axis)for(let s of [1,-1]){
   const n=mul(d,s),v=support(A,B,n)
   if(dot(n,v)<=eps)return result(0,n)
   insert(v)
  }
  for(let i of [-1,1])for(let j of [-1,1])for(let k of [-1,1])insert(support(A,B,[i,j,k]))
  find()
 }
 if(!initial){
  // Only certify touch if a supporting plane through zero was found.
  for(let i=0;i<pts.length;i++)for(let j=0;j<i;j++){
   const d=cross(pts[i],pts[j])
   if(norm(d)<eps)continue
   for(let s of [1,-1]){
    const n=mul(d,s/norm(d))
    if(dot(support(A,B,n),n)<=eps)return result(0,n)
   }
  }
  throw Error('EPA の初期多面体を確定できません')
 }
 pts=initial
 let faces=[]
 function face(i,j,k){
  let n=cross(sub(pts[j],pts[i]),sub(pts[k],pts[i])),len=norm(n)
  if(len<eps*eps)return
  n=mul(n,1/len)
  if(dot(n,pts[i])<0){n=mul(n,-1);[j,k]=[k,j]}
  faces.push({i,j,k,n,d:dot(n,pts[i])})
 }
 face(0,1,2);face(0,1,3);face(0,2,3);face(1,2,3)
 for(let it=0;it<128&&faces.length;it++){
  let f=faces.reduce((x,y)=>x.d<y.d?x:y),v=support(A,B,f.n)
  if(dot(f.n,v)-f.d<=eps)return result(f.d,f.n)
  const border=new Map()
  function edge(i,j){if(!border.delete(j+','+i))border.set(i+','+j,[i,j])}
  faces=faces.filter(({i,j,k,n,d})=>{
   if(dot(n,v)-d<=eps*.01)return true
   edge(i,j);edge(j,k);edge(k,i);return false
  })
  const k=pts.push(v)-1
  for(let e of border.values())face(...e,k)
 }
 throw Error('EPA 未収束')
}
function gjk(A,B,eps=1e-7,penetration=true){
 requireOk(A.length&&B.length&&eps>0,'頂点と許容差を確認してください')
 let v=[support(A,B,sub(A[0],B[0]))]
 for(let i=0;i<80;i++){
  const r=closest(v),dist=sqrt(r.q)
  if(dist<=eps)return penetration?epa(A,B,r.v,eps):{distance:0,lower:0,depth:0}
  const normal=mul(r.p,-1/dist),p=support(A,B,normal),lower=max(0,-dot(p,normal))
  if(dist-lower<=eps)return {distance:dist,depth:0,normal,lower}
  requireOk(r.v.length<4&&!r.v.some(a=>norm(sub(p,a))<eps*.01),'GJK の距離を確定できません')
  v=[...r.v,p]
 }
 throw Error('GJK 未収束')
}
// A(t) relative to B, constant translation and rotation. Interval [0,end] in s.
// Projected gap is a lower bound; speed bounds the approach of every vertex.
function sweep(A,B,velocity,end,spin=[0,0,0],pivot=[0,0,0],eps=1e-6){
 const w=norm(spin),axis=w?mul(spin,1/w):[0,0,0]
 let radius=A.reduce((r,p)=>max(r,norm(cross(sub(p,pivot),axis))),0),t=0
 const at=t=>{
  const c=Math.cos(w*t),s=Math.sin(w*t),u=add(pivot,mul(velocity,t))
  return A.map(p=>{
   let v=sub(p,pivot)
   return add(u,add(mul(v,c),add(mul(cross(axis,v),s),mul(axis,dot(axis,v)*(1-c)))))
  })
 }
 requireOk(end>=0&&eps>0&&Number.isFinite(end+w+norm(velocity)),'運動の条件が不正です')
 for(let i=0;i<192;i++){
  const q=gjk(at(t),B,eps*.1,false)
  if(q.distance<=eps)return {hit:true,t,iterations:i+1}
  let speed=dot(q.normal,velocity)+w*radius
  if(speed<=0||t+q.lower/speed>end)return {hit:false,t:end,iterations:i+1}
  t+=q.lower/speed
 }
 throw Error('連続衝突判定の反復上限（未判定）')
}
// Planar Coulomb MLCP with bilateral rows. Resolve normal, two slip directions
// and stick by active-set enumeration. Jacobians map generalized speeds to m/s.
function step({mass,v,force,contacts=[],joints=[],dt}){
 const n=v.length
 requireOk(n&&n===mass.length&&mass.every(x=>x>0)&&contacts.length<=5&&dt>0,'自由度、質量、刻み、接触数（最大5）を確認してください')
 const inverse=a=>a.map((x,i)=>x/mass[i]),u=add(v,mul(inverse(force),dt))
 const valid=a=>a?.length===n&&a.every(Number.isFinite)
 requireOk(valid(u)&&joints.every(j=>valid(j.row))&&contacts.every(c=>valid(c.N)&&(!c.T||valid(c.T))&&(c.mu??0)>=0),'接触行列が不正です')
 const vn=(c,w)=>dot(c.N,w)+(c.gap||0)/dt
 const tol=1e-9
 for(let code=0;code<4**contacts.length;code++){
  let modes=contacts.map((_,i)=>code>>(2*i)&3)
  if(contacts.some((c,i)=>modes[i]>1&&(!c.T||!c.mu)))continue
  let rows=joints.map(j=>j.row),cols=rows.slice(),rhs=joints.map(j=>(j.target||0)-dot(j.row,u)),starts=[]
  contacts.forEach((c,i)=>{
   let m=modes[i];starts.push(rows.length)
   if(!m)return
   rows.push(c.N);rhs.push(-vn(c,u))
   cols.push(m===2||m===3?add(c.N,mul(c.T,m===2?-c.mu:c.mu)):c.N)
   if(m===1&&c.T&&c.mu){rows.push(c.T);cols.push(c.T);rhs.push(-dot(c.T,u))}
  })
  if(rows.length>n)continue
  let p=solve(rows.map(a=>cols.map(b=>dot(a,inverse(b)))),rhs)
  if(!p)continue
  const y=cols.reduce((s,b,j)=>add(s,mul(inverse(b),p[j])),u)
  const impulses=contacts.map((c,i)=>{
   let m=modes[i],j=starts[i],normal=m?p[j]:0,tangent=m===1&&c.T&&c.mu?p[j+1]:m>=2?(m===2?-1:1)*c.mu*normal:0
   return {normal,tangent,state:['open','stick','slip+','slip-'][m]}
  })
  if(contacts.every((c,i)=>{
   const {normal,tangent}=impulses[i],s=c.T?dot(c.T,y):0
   return normal>=-tol&&vn(c,y)>=-tol&&abs(tangent)<=(c.mu||0)*normal+tol&&(modes[i]!==2||s>=-tol)&&(modes[i]!==3||s<=tol)
  }))return {v:y,positionDelta:mul(y,dt),impulses,joint:p.slice(0,joints.length)}
 }
 throw Error('接触・拘束条件の解を得られません')
}
// 1D rod FEM (linear two-node elements, row-sum lumping) + unilateral Hertz/Hunt-Crossley tip.
// SI inputs; compressive displacement into a fixed-base bar is positive.
function impact({E=70e9,nu=.33,radius=.003,area=4e-6,length=.02,rho=2700,mass=.002,speed=.35,damping=.6,n=16,cfl=.48}={}){
 requireOk([E,radius,area,length,rho,mass,speed,cfl].every(x=>x>0&&Number.isFinite(x))&&damping>=0&&nu>=0&&nu<.5&&n>=2&&n<=128&&Number.isInteger(n)&&cfl<=.6,'衝突試験の入力範囲外')
 const K=4*E*sqrt(radius)/(3*(1-nu**2)),dx=length/n,k=E*area/dx,m=rho*area*dx
 const xmax=(1.25*mass*speed**2/K)**.4
 const dt=cfl*min(dx/sqrt(E/rho),sqrt(min(m/2,mass)/(1.5*K*sqrt(xmax))))
 const x=new Float64Array(n+1),vel=x.slice(),a=x.slice()
 let z=0,v=speed,peak=0,pressure=0,reaction=0,deformation=0,loss=0,trace=[],t=0
 const force=()=>K*max(0,z-x[0])**1.5*max(0,1+damping*(v-vel[0]))
 function accel(f){
  a[0]=2*(f+k*(x[1]-x[0]))/m
  for(let i=1;i<n;i++)a[i]=k*(x[i-1]-2*x[i]+x[i+1])/m
 }
 let f=0
 for(let j=0;j<180000;j++){
  v-=.5*dt*f/mass;z+=v*dt
  for(let i=0;i<n;i++){vel[i]+=.5*dt*a[i];x[i]+=dt*vel[i]}
  t+=dt;f=force();accel(f)
  const rate=v-vel[0],delta=max(0,z-x[0])
  loss+=dt*(f-K*delta**1.5)*rate
  v-=.5*dt*f/mass
  for(let i=0;i<n;i++)vel[i]+=.5*dt*a[i]
  peak=max(peak,f);pressure=max(pressure,delta?3*f/(2*PI*radius*delta):0)
  deformation=max(deformation,delta);reaction=max(reaction,k*x[n-1])
  if(j%max(1,Math.floor(n/2))===0)trace.push([t,f,x[0],v])
  if(z<x[0]&&v<vel[0]){
   let energy=mass*v*v/2
   for(let i=0;i<n;i++)energy+=m*(i===0?.5:1)*vel[i]**2/2+k*(x[i+1]-x[i])**2/2
   return {peak,pressure,deformation,reaction,loss,t,dt,trace,bounce:-v/speed,error:(energy+loss)/(.5*mass*speed*speed)-1}
  }
 }
 throw Error('接触終了未確認')
}
const PI=Math.PI
S.contact={gjk,sweep,vertices,step,impact}
})(globalThis.AltSolid)
