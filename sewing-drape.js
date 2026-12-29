// Coarse, chart-local cloth. Positions in mm, fixed simulation ticks at 60 Hz.
(function(root){
'use strict';
const {min,max,round,sqrt,abs,hypot}=Math;
function build(sim){
 const P=sim.panels,samples=[],edges=[],faces=[],maps=[],keys=new Map();
 function node(part,i){
    const p=P[part],xyz=p.xyz[i];
    const key=xyz.map(v=>round(v*2)).join('/');
    if(keys.has(key))return keys.get(key);
    const id=samples.length;keys.set(key,id);
    const [x,y,z]=xyz,flag=sim.binding[part].flags[i];
    const support=/帯|ひも|留め|立ち衿|襞衿|台衿|胸当て/.test(p.name)||y>1330||
      (!flag&&y>1035&&y<1085&&abs(x)<250);
    const mobility=support?0:flag?.48:Math.min(1,max(.18,(1170-y)/720));
    samples.push({part,i,xyz,flag,mobility,layer:p.layer});return id
 }
 const seen=new Set();
 function link(i,j,stiffness){
    if(i===j)return;
    let key=min(i,j)*100000+max(i,j);if(seen.has(key))return;
    seen.add(key);
    let a=samples[i].xyz,b=samples[j].xyz;
    edges.push(i,j,hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),stiffness)
 }
 P.forEach((p,part)=>{
    const stride=new Int32Array(p.xyz.length*4),w=new Float32Array(p.xyz.length*4);
    maps.push({stride,w});
    for(let {a,n,h} of p.grids){
      const vertex=(u,v)=>a+v*(n+1)+u;
      function length(vert){
        let total=0;
        for(let r of [0,.5,1]){
          let d=0,prev;
          for(let l=0;l<=(vert?h:n);l++){
            let q=p.xyz[vertex(vert?round(r*n):l,vert?l:round(r*h))];
            if(prev)d+=hypot(q[0]-prev[0],q[1]-prev[1],q[2]-prev[2]);prev=q
          }
          total=max(total,d)
        }
        return total
      }
      const U=min(n,max(2,round(length(false)/(sim.id===6?105:66)))),V=min(h,max(2,round(length(true)/(sim.id===6?110:70)))),ids=[];
      const at=(i,j)=>ids[j*(U+1)+i];
      for(let j=0;j<=V;j++)for(let i=0;i<=U;i++){
        const k=node(part,vertex(round(i*n/U),round(j*h/V)));ids.push(k);
        if(i)link(k,at(i-1,j),.83);if(j)link(k,at(i,j-1),.83);
        if(i>1)link(k,at(i-2,j),.055);if(j>1)link(k,at(i,j-2),.055);
        if(i&&j){
          const l=at(i-1,j-1),m=at(i-1,j),o=at(i,j-1);
          link(k,l,.32);link(m,o,.32);
          if(k!==l&&k!==m&&l!==m)faces.push(l,m,k);
          if(k!==l&&k!==o&&l!==o)faces.push(l,k,o)
        }
      }
      // Transfer only displacements. The original high-frequency folds survive.
      for(let j=0;j<=h;j++)for(let i=0;i<=n;i++){
        const k=4*vertex(i,j),u=i*U/n,v=j*V/h,x=min(U-1,Math.floor(u)),y=min(V-1,Math.floor(v)),s=u-x,t=v-y;
        stride[k]=3*at(x,y);stride[k+1]=3*at(x+1,y);stride[k+2]=3*at(x,y+1);stride[k+3]=3*at(x+1,y+1);
        w[k]=(1-s)*(1-t);w[k+1]=s*(1-t);w[k+2]=(1-s)*t;w[k+3]=s*t
      }
    }
 });
 const N=samples.length,L=3*N,arr=()=>new Float32Array(L);
 const x=arr(),prev=arr(),base=arr(),target=arr(),delta=arr(),guide=arr(),mass=Float32Array.from(samples,s=>s.mobility),links=new Float32Array(edges);
 let initialized=false,acc=0,time=0,wind=0,enabled=true;
 const state={x,prev,base,target,delta,samples,mass,faces:new Uint32Array(faces),links,count:N,panels:P,ticks:0,look:sim.id};
 state.contacts=root.SewProxy?.create(state);
 function solve(){
  for(let e=0;e<links.length;e+=4){
    const a=links[e],b=links[e+1],ma=mass[a],mb=mass[b];
    if(ma+mb===0)continue;
    const i=3*a,j=3*b,dx=x[i]-x[j],dy=x[i+1]-x[j+1],dz=x[i+2]-x[j+2];
    const d=sqrt(dx*dx+dy*dy+dz*dz);if(d<.0001)continue;
    const u=base[i]-base[j],v=base[i+1]-base[j+1],w=base[i+2]-base[j+2];
    const goal=.82*sqrt(u*u+v*v+w*w)+.18*links[e+2];
    const f=(1-goal/d)*links[e+3]/(ma+mb);
    x[i]-=dx*f*ma;x[i+1]-=dy*f*ma;x[i+2]-=dz*f*ma;
    x[j]+=dx*f*mb;x[j+1]+=dy*f*mb;x[j+2]+=dz*f*mb
  }
 }
 function step(frac,frames){
   state.ticks++;time+=1/60;
   for(let j=0,i=0;j<N;j++,i+=3){
     const w=mass[j],push=wind*(.7+.3*Math.sin(time*4+base[i+1]*.008))*w;
     for(let c=0;c<3;c++){
       const k=i+c,p=x[k],v=(p-prev[k])*.94;
       prev[k]=p;base[k]=guide[k]+frac*(target[k]-guide[k]);
       x[k]=w?p+v+(c===1?-2.725*w:c===0?push:0):base[k]
     }
   }
   for(let it=0;it<3;it++){
      solve();
      for(let i=0,j=0;j<N;j++,i+=3){
        const w=mass[j],rate=.028+.21*(1-w)*(1-w);
        if(w)for(let k=i;k<i+3;k++)x[k]+=(base[k]-x[k])*rate
      }
   }
   for(let i=0,j=0;j<N;j++,i+=3){
     let u=x[i]-base[i],v=x[i+1]-base[i+1],w=x[i+2]-base[i+2],d=sqrt(u*u+v*v+w*w),r=mass[j]*86;
     if(d>r){x[i]=base[i]+r*u/d;x[i+1]=base[i+1]+r*v/d;x[i+2]=base[i+2]+r*w/d}
     if(x[i+1]<3)x[i+1]=3
   }
   state.contacts?.solve(frames);
 }
 function update(frames,dt=0,playing=true){
    if(!enabled)return;
    for(let j=0,k=0;j<N;j++,k+=3){
      const {part,i}=samples[j],src=sim.binding[part].out;
      target[k]=src[3*i];target[k+1]=src[3*i+1];target[k+2]=src[3*i+2]
    }
    if(!initialized){
      x.set(target);prev.set(target);base.set(target);guide.set(target);initialized=true
    }
    if(playing)acc+=min(.067,max(0,dt))*60;
    let n=min(4,Math.floor(acc+1e-6));acc-=n;
    if(n){
      for(let i=1;i<=n;i++)step(i/n,frames);
      guide.set(target)
    }
    for(let k=0;k<L;k++)delta[k]=x[k]-base[k];
    // Couple corresponding layers of the five nested robes to resist differential sliding.
    const shared=sim.id===6&&state.contacts?.flags.layers;
    for(let i=0;i<P.length;i++){
      const {stride:s,w}=maps[i],v=sim.binding[i].out;
      for(let k=0,j=0;k<v.length;k+=3,j+=4){
        for(let c=0;c<3;c++){
           let amount=w[j]*delta[s[j]+c]+w[j+1]*delta[s[j+1]+c]+w[j+2]*delta[s[j+2]+c]+w[j+3]*delta[s[j+3]+c];
           v[k+c]+=shared?max(-18,min(18,amount))*.45:amount
        }
      }
    }
    if(shared)for(let i=0;i<8;i++){
      let group=[0,8,16,24,32].map(n=>sim.binding[n+i]);
      for(let j=0;j<group[0].out.length;j++){
         let mean=0;
         for(let g of group)mean+=g.out[j]-g.rest[j];
         for(let g of group)g.out[j]=g.rest[j]+.06*(g.out[j]-g.rest[j])+.188*mean
      }
    }
    if(state.contacts?.flags.body)state.contacts.envelope(sim.binding,frames);
 }
 function reset(){initialized=false;acc=0;time=0;state.ticks=0;state.contacts?.reset();delta.fill(0)}
 return Object.assign(state,{reset,update,configure(options){if(options.wind!=null)wind=max(-3,min(3,Number(options.wind)||0));if(options.active!=null&&enabled!==options.active){enabled=!!options.active;reset()}}})
}
root.SewDrape={build};if(typeof module!=='undefined')module.exports=root.SewDrape
})(globalThis);
