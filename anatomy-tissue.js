// Two compliant layers in material coordinates. Displacements in mm.
// Each radial column has a fat spring and a skin membrane. Pair impulses
// are shared by compliance. Adjacent columns exchange displaced volume.
(function(S,T){
  'use strict';
  const P=S.anatomy.physique,V=T.Vector3,{min,max,sqrt,abs,cos,sin,exp}=Math;
  const tau=Math.PI*2,clamp=(v,a,b)=>max(a,min(b,v));
  const gauss=(v,c,s)=>exp(-(((v-c)/s)**2));
  function thickness(id,t,q){
    if(id==='torso')return q.fat*(.63+.66*q.hip/100*gauss(t,.03,.19)+.7*q.belly/100*gauss(t,.34,.26));
    if(id==='head')return 2+q.fat*.11;
    return q.fat*q.limb/100*(id.endsWith('upper')?.57:id.endsWith('thigh')?.8:.13);
  }
  function prepare(source,q,options,guard){
    const row={...source,mesh:source.mesh.clone()},id=row.p.id.slice(5);
    const {n,count}=row,length=n*count,arr=()=>new Float32Array(length);
    const p=row.mesh.attributes.position.array,base=source.mesh.attributes.position.array.slice();
    const delta=arr(),target=arr(),fat=arr(),support=arr(),compression=arr(),normal=new Float32Array(3*length);
    const rings=[],arm=id.endsWith('upper'),leg=id.endsWith('thigh');
    const shapes=guard?.pieces.filter(g=>g.owner===id)||[];
    for(let j=0;j<count;j++){
      const k=n*j,t=row.times?.[j]??j/(count-1),mid=new V();
      for(let i=k*3;i<(k+n)*3;i+=3){mid.x+=p[i];mid.y+=p[i+1];mid.z+=p[i+2]}
      mid.divideScalar(n);
      const u=new V().fromArray(p,k*3).sub(mid).normalize();
      const z=new V().fromArray(p,(k+Math.round(n/4))*3).sub(mid);
      z.addScaledVector(u,-z.dot(u)).normalize();
      const axis=new V().crossVectors(u,z),depth=thickness(id,t,q);
      const frame=id==='torso'?'body':arm||leg?(t>1?id[0]+(arm?'lower':'shin'):id):id;
      const relevant=shapes.filter(g=>g.id===frame||(id==='torso'&&g.id==='root'&&t<.29));
      let r2=0,rx=0,rz=0;
      for(let i=k;i<k+n;i++){
        const a=3*i,x=p[a]-mid.x,y=p[a+1]-mid.y,w=p[a+2]-mid.z;
        const radius=sqrt(x*x+y*y+w*w)||.01;
        r2=max(r2,radius);rx=max(rx,abs(x*u.x+y*u.y+w*u.z));rz=max(rz,abs(x*z.x+y*z.y+w*z.z));
        normal[a]=x/radius;normal[a+1]=y/radius;normal[a+2]=w/radius;
        fat[i]=min(depth,radius*.58);
        support[i]=-min(radius*.36,2.6+.68*fat[i]+.076*radius);
        // The detailed internal envelope is also kept as a closed backing,
        // covering oblique transitions and limiting the skin's inward travel.
        if(row.times&&radius>16)for(const g of relevant){
          const m=g.inv,px=p[a],py=p[a+1],pz=p[a+2];
          const X=m[0]*px+m[4]*py+m[8]*pz+m[12],Y=m[1]*px+m[5]*py+m[9]*pz+m[13],Z=m[2]*px+m[6]*py+m[10]*pz+m[14];
          const dr=P.envelope.radius(g,Y,Math.atan2(Z,X))-sqrt(X*X+Z*Z);
          if(dr<radius*.75)support[i]=max(support[i],min(41,dr+q.skin+2));
        }
      }
      rings.push({j,k,t,mid,u,z,axis,rx,rz,r:r2,depth,compliance:(3+depth*options.softness/100)/(1+.2*q.skin*options.tension/100)});
    }
    // Spread the load from a bony landmark over neighbouring material.
    // Preserve the obstacle while smoothing the transition to unloaded skin.
    if(shapes.length&&row.times){
      const r=arr();
      for(let it=0;it<16;it++){
        for(let i=0;i<length;i++){
          const l=i%n,u=support[l?i-1:i+n-1],v=support[l<n-1?i+1:i-n+1];
          const a=support[i>=n?i-n:i],b=support[i+n<length?i+n:i];
          r[i]=max(support[i],(u+v+a+b)*.25,max(u,v,a,b)-4);
        }
        support.set(r);
      }
      // Equilibrate the unloaded layers around the protected core *before*
      // detecting contacts. Measure compression from this fitted surface,
      // including where the core itself lies outside the nominal outline.
      for(const station of rings){
        const {mid,u,z}=station;
        for(let i=station.k;i<station.k+n;i++){
          const travel=min(12,.72*fat[i]+1.2);
          const offset=max(0,support[i]+travel);
          if(!offset)continue;
          support[i]-=offset;
          const k=i*3;
          for(let h=k;h<k+3;h++)p[h]=base[h]+=offset*normal[h];
          const x=p[k]-mid.x,y=p[k+1]-mid.y,w=p[k+2]-mid.z;
          station.r=max(station.r,sqrt(x*x+y*y+w*w));
          station.rx=max(station.rx,abs(x*u.x+y*u.y+w*u.z));
          station.rz=max(station.rz,abs(x*z.x+y*z.y+w*z.z));
        }
      }
      row.mesh.computeBoundingBox();
    }
    return {id,row,p,n,count,base,normal,rings,delta,target,fat,support,compression,arm,leg};
  }
  function allowed(a,b,t,s){
    if(a===b)return (a.arm||a.leg)&&t<.96&&s>1.04&&s-t>.39;
    if(a.id==='torso'){
      if(b.id==='head')return false;
      if(b.arm&&s<.28||b.leg&&s<.23)return false;
    }
    if(a.id[0]===b.id[0]&&(a.arm&&b.id.endsWith('palm')||a.leg&&b.id.endsWith('sole'))&&t>1.52)return false;
    return true;
  }
  // A station is a thin elliptical disk. Against a foreign surface it
  // contributes only within its axial support, even for a deeply folded limb.
  function press(a,A,B,soft){
    const {mid,u,z,axis}=B,th=min(34,B.r*.66),span=1/(th*th);
    const rx=1/(B.rx*B.rx),rz=1/(B.rz*B.rz),pa=a.base;
    const share=A.compliance/(A.compliance+B.compliance);
    for(let i=A.k;i<A.k+a.n;i++){
      const k=3*i,x=pa[k]-mid.x,y=pa[k+1]-mid.y,w=pa[k+2]-mid.z;
      const h=x*axis.x+y*axis.y+w*axis.z;
      if(abs(h)>th)continue;
      const U=x*u.x+y*u.y+w*u.z,Z=x*z.x+y*z.y+w*z.z;
      const d=U*U*rx+Z*Z*rz+h*h*span;
      if(d>=1)continue;
      const facing=(mid.x-A.mid.x)*a.normal[k]+(mid.y-A.mid.y)*a.normal[k+1]+(mid.z-A.mid.z)*a.normal[k+2];
      if(facing<0)continue;
      const indent=(1-sqrt(d))*min(B.rx,B.rz)*share*soft;
      a.target[i]=min(a.target[i],-indent);
    }
  }
  function contacts(list,options){
    const soft=1.35*options.softness/(options.softness+35);
    for(let i=0;i<list.length;i++)for(let j=i;j<list.length;j++){
      const a=list[i],b=list[j];
      if(i===j&&!a.leg&&!a.arm||!a.row.mesh.boundingBox.intersectsBox(b.row.mesh.boundingBox))continue;
      for(const A of a.rings){
        if(A.r<9)continue;
        for(const B of b.rings){
          if(B.r<9||!allowed(a,b,A.t,B.t))continue;
          const ds=A.mid.distanceToSquared(B.mid);
          if(ds>(A.r+B.r)**2||ds<25)continue;
          press(a,A,B,soft);press(b,B,A,soft);
        }
      }
    }
  }
  function relax(part,opt,q,stats,fast,heat){
    const {n,rings,delta:x,target,fat,support,normal,compression,p,base,row}=part;
    const fatDepth=part.fatDepth=new Float32Array(x.length);
    const L=x.length,bulge=new Float32Array(L),next=new Float32Array(L);
    if(heat)row.vertexRGB=new Float32Array(p.length).fill(169);
    const tension=.38*q.skin*opt.tension/100;
    // Displace a fraction of the compressed area into the unbound sectors.
    for(const r of rings){
      let area=0,free=0;
      for(let j=r.k;j<r.k+n;j++){
        const d=max(support[j],target[j]);
        x[j]=d;
        if(target[j]<-.05)area+=max(0,-d)*(1+.5*min(0,d)/max(1,r.r));else free++;
      }
      const expand=min(.085*r.r,.79*area/max(n*.23,free));
      for(let j=r.k;j<r.k+n;j++)if(target[j]>=-.05)bulge[j]=expand;
    }
    // Project a spring lattice to quasi-static equilibrium. Each contact
    // spring competes with the adipose foundation and surface tension.
    for(let it=0;it<(fast?3:9);it++){
      for(let i=0;i<L;i++){
        const l=i%n,u=x[l?i-1:i+n-1],v=x[l<n-1?i+1:i-n+1];
        const neighbors=u+v+x[i>=n?i-n:i]+x[i+n<L?i+n:i];
        const k=1/(.45+fat[i]*opt.softness*.001),c=target[i]<-.01?6:0;
        const y=(neighbors*tension+k*bulge[i]+c*target[i])/(4*tension+k+c);
        next[i]=max(support[i],y);
      }
      x.set(next);
    }
    for(let i=0;i<L;i++){
      const k=3*i,d=x[i];
      p[k]=base[k]+d*normal[k];p[k+1]=base[k+1]+d*normal[k+1];p[k+2]=base[k+2]+d*normal[k+2];
      const indent=compression[i]=max(0,-d);
      if(target[i]<-.1)stats.samples++;
      stats.indent=max(stats.indent,indent);
      // Compliant fat over a yielding muscle bed. Skin thickness is
      // preserved; excess travel is taken up by the underlying tissue.
      const f=fat[i]*opt.softness/100;
      fatDepth[i]=max(.15*fat[i],fat[i]+min(d,bulge[i])*f/(f+q.skin));
      stats.fatLoss=max(stats.fatLoss,fat[i]-fatDepth[i]);
      if(heat){
        const w=clamp(indent/12,0,1);
        row.vertexRGB[k]=87+168*min(1,w*2);row.vertexRGB[k+1]=177+28*w-160*max(0,2*w-1);
        row.vertexRGB[k+2]=200-160*min(1,w*1.8);
      }
    }
    S.fieldNormals(row.mesh);row.mesh.computeBoundingBox();
  }
  function sections(source,torso,q){
    const a=torso.p,{n,rings}=torso;
    return source.sections.map(section=>{
      const r=rings.find(r=>r.t===section.t);
      const outlines=[[],[],[]];
      for(let i=0;i<n;i++){
        const idx=r.k+i,p=new V().fromArray(a,3*idx).sub(r.mid);
        const x=p.dot(r.u),z=p.dot(r.z);
        const outer=new V(x,0,z),unit=outer.clone().normalize();
        const depth=torso.fatDepth[idx];
        const middle=outer.clone().addScaledVector(unit,-q.skin);
        outlines[2].push(outer);outlines[1].push(middle);outlines[0].push(middle.clone().addScaledVector(unit,-depth));
      }
      const mm=outlines[2].reduce((a,p,i,r)=>a+p.distanceTo(r[(i+1)%n]),0);
      return {...section,mm,outlines};
    });
  }
  function solve(model,doc,{guard,heat=false,fast=false,cloth,dt=0}={}){
    const q=P.settings(doc),opt=P.tissue(doc),src=P.surface(model,doc,fast);
    const stats={samples:0,indent:0,fatLoss:0};
    const list=src.rows.map(row=>prepare(row,q,opt,guard));
    // At the measured stations use the actual local thickness of the
    // two unloaded contours rather than the mean depth of that ring.
    for(const section of src.sections){
      const torso=list[0],r=torso.rings.find(r=>r.t===section.t);
      for(let i=0;i<torso.n;i++)torso.fat[r.k+i]=section.outlines[1][i].distanceTo(section.outlines[0][i]);
    }
    contacts(list.filter(a=>!a.id.includes('digit')),opt);
    for(const a of list)relax(a,opt,q,stats,fast,heat&&opt.style==='form');
    const body={fast,rows:list.map(a=>a.row),sections:sections(src,list[0],q),height:src.height,stats,guard:guard?.info,
      parts:new Map(list.map(a=>[a.id,a])),style:opt.style};
    if(opt.style!=='form')P.avatar(body,model,doc,cloth,dt);
    if(guard)P.backing(body,guard,model,doc);
    if(doc.values.stool)P.stool(body,doc);
    return body;
  }
  P.solveSkin=solve;
})(AltSolid,THREE);
