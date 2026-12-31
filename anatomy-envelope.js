// Conservative, pose-specific inner boundary of the soft tissues (mm).
// Every triangle is assigned as a whole. For an axial slab and an angular
// sector all four corner radii exceed max radius / cos(half-sector). Thus
// both triangles of the ruled patch lie outside the source wedge, including
// its interior, not just the three samples. End caps extend past the source.
(function(S,T){
  'use strict';
  const P=S.anatomy.physique,V=T.Vector3,M=T.Matrix4, tau=Math.PI*2;
  const {max,min,abs,floor,sqrt}=Math;
  function enclose(model,thickness){
    const groups=new Map(),frames=model.frames,info={parts:0,triangles:0,vertices:0,patches:0};
    const reach=id=>-model.source.frames.find(f=>f.id===id).origin[1];
    function frame(id,owner,m,lo,hi,step=8,n=48){
      const a={id,owner,m:m.toArray(),inv:m.clone().invert().toArray(),lo,hi,n,step,bins:new Map()};
      groups.set(id,a);
      return a;
    }
    frame('body','torso',frames.get('body'),-120,730,7,80);
    frame('root','torso',frames.get('root'),-130,150,7,64);
    frame('skull','head',frames.get('skull'),-45,210,4,72);
    frame('mandible','head',frames.get('skull').clone().multiply(new M().makeTranslation(0,0,44)),-50,80,4);
    for(const s of ['L','R']){
      for(const [k,end] of [['upper','lower'],['lower','palm'],['thigh','shin'],['shin','sole']])
        frame(s+k,s+(['upper','lower'].includes(k)?'upper':'thigh'),frames.get(s+k),-reach(s+end),0,6);
      frame(s+'palm',s+'palm',frames.get(s+'palm'),-105,0,4,36);
      frame(s+'sole',s+'sole',frames.get(s+'sole').clone().multiply(new M().makeTranslation(0,-44,0))
        .multiply(new M().makeRotationX(Math.PI/2)),-66,300,4,40);
      for(let i=0;i<5;i++){
        const path=j=>model.parts.get(s+'finger'+i+'_'+j).p.path;
        const a=new V(...path(0)[0]),b=new V(...path(i?3:2)[1]).sub(a);
        const q=new T.Quaternion().setFromUnitVectors(new V(0,1,0),b.clone().normalize());
        frame(s+'digit'+i,s+'digit'+i,frames.get(s+'palm').clone().multiply(new M().makeRotationFromQuaternion(q).setPosition(a)),0,b.length(),3,20);
      }
    }
    function cost(a,x,y,z){
      const e=a.inv,u=e[0]*x+e[4]*y+e[8]*z+e[12],v=e[1]*x+e[5]*y+e[9]*z+e[13],w=e[2]*x+e[6]*y+e[10]*z+e[14];
      const d=max(0,a.lo-v,v-a.hi);
      return u*u+w*w+d*d;
    }
    function raster(g,pos,ia,ib,ic){
      const e=g.inv,n=g.n,h=g.step;
      let low=Infinity,high=-Infinity,r2=0,a=0,b=0,c=0;
      for(let k=0;k<3;k++){
        const j=k===0?ia:k===1?ib:ic,x=pos[j],y=pos[j+1],z=pos[j+2];
        const u=e[0]*x+e[4]*y+e[8]*z+e[12],v=e[1]*x+e[5]*y+e[9]*z+e[13],w=e[2]*x+e[6]*y+e[10]*z+e[14];
        low=min(low,v);high=max(high,v);r2=max(r2,u*u+w*w);
        const angle=Math.atan2(w,u)*n/tau;
        if(!k)a=angle;else if(k===1)b=angle;else c=angle;
      }
      // Shortest angular arc enclosing the projected triangle, or a full
      // revolution when its convex hull contains the longitudinal axis.
      if(a>b){const t=a;a=b;b=t}
      if(b>c){const t=b;b=c;c=t}
      if(a>b){const t=a;a=b;b=t}
      if(b-a>n/2){c=a+n;a=b}
      else if(c-b>n/2){a=c;c=b+n}
      else if(c-a>=n/2){a=0;c=n}
      const d=sqrt(r2),pad=max(1,thickness),r=(d+pad+.08)/Math.cos(Math.PI/n);
      const i0=floor(a)+n,i1=min(i0+n-1,floor(c)+n+1);
      for(let j=floor((low-pad)/h),top=floor((high+pad)/h)+1;j<=top;j++){
        let bin=g.bins.get(j);
        if(!bin){bin=new Float32Array(n);g.bins.set(j,bin)}
        for(let i=i0;i<=i1;i++){const k=i%n;if(bin[k]<r)bin[k]=r}
      }
    }
    for(const row of model.rows){
      const p=row.p;
      if(p.kind!=='bone'&&p.kind!=='muscle')continue;
      const geo=row.mesh,pos=geo.attributes.position.array,indices=geo.index.array;
      const finger=p.id.match(/^([LR])finger(\d)_/);
      const main=groups.get(finger?finger[1]+'digit'+finger[2]:p.frame);
      if(!main)throw Error('未登録の保護領域 '+p.id);
      const alt=[];
      if(p.muscle)for(const knot of p.path){
        const f=knot.on?model.parts.get(knot.on).p.frame:knot.frame;
        const g=groups.get(f);
        if(g&&g!==main&&!alt.includes(g))alt.push(g);
      }
      const upper=[main,...alt].some(a=>a.id.endsWith('upper')),body=groups.get('body');
      if(upper&&main!==body&&!alt.includes(body))alt.push(body);
      function rate(a,x,y,z){return cost(a,x,y,z)*(upper&&a===body?.21:1)}
      for(let k=0;k<indices.length;k+=3){
        const i=indices[k]*3,j=indices[k+1]*3,l=indices[k+2]*3;
        let g=main;
        if(alt.length){
          const x=(pos[i]+pos[j]+pos[l])/3,y=(pos[i+1]+pos[j+1]+pos[l+1])/3,z=(pos[i+2]+pos[j+2]+pos[l+2])/3;
          // Split the pectoral/scapular spans between rib cage and
          // deltoid at the axilla, avoiding a radial wing over the arm.
          let d=rate(g,x,y,z);
          for(let b=0;b<alt.length;b++){
            const e=rate(alt[b],x,y,z);
            if(e<d){d=e;g=alt[b]}
          }
        }
        raster(g,pos,i,j,l);
      }
      info.parts++;info.vertices+=pos.length/3;info.triangles+=indices.length/3;
    }
    const pieces=[];
    for(const g of groups.values()){
      if(!g.bins.size)continue;
      const {id,owner,m,inv,n,step,bins}=g,start=min(...bins.keys()),last=max(...bins.keys());
      const count=last-start+1,data=new Float32Array(count*n).fill(.75);
      for(const [j,r] of bins)for(let i=0;i<n;i++)data[(j-start)*n+i]=max(.75,r[i]);
      // One-sided membrane relaxation preserves every supporting inequality.
      for(let k=0;k<6;k++){
        const old=data.slice();
        for(let j=0;j<count;j++)for(let i=0;i<n;i++){
          const t=j*n+i;
          const mean=(old[j*n+(i+n-1)%n]+old[j*n+(i+1)%n]+old[j?t-n:t]+old[j+1<count?t+n:t])*.25;
          data[t]=max(data[t],mean);
        }
      }
      info.patches+=n*(count-1);
      pieces.push({id,owner,m,inv,n,step,start,data});
    }
    return {pieces,info};
  }
  function geometry(g){
    const {n,m,step,start,data}=g,mat=new M().fromArray(m),rows=[];
    for(let j=0;j<data.length/n;j++){
      const ring=[];
      for(let i=0;i<n;i++){
        const a=tau*i/n,r=data[j*n+i];
        ring.push(new V(r*Math.cos(a),(start+j)*step,r*Math.sin(a)).applyMatrix4(mat));
      }
      rows.push(ring);
    }
    const geo=P.loft(g.id,g.id,rows).mesh;
    // The mean of a concave cap may be outside its kernel. The polar
    // origin is always in the kernel and makes a non-overlapping fan.
    const p=geo.attributes.position;
    for(const k of [0,1]){
      const v=new V(0,(start+k*(rows.length-1))*step,0).applyMatrix4(mat);
      p.setXYZ(p.count-2+k,v.x,v.y,v.z);
    }
    S.fieldNormals(geo);
    return geo;
  }
  function radius(g,y,angle){
    const u=(angle/tau+1)*g.n,j=floor(u),a=j%g.n,b=(a+1)%g.n,s=u-j;
    const v=y/g.step-g.start,k=floor(v),t=v-k,i=k*g.n;
    if(k<0||i+g.n>=g.data.length)return 0;
    return (g.data[i+a]*(1-s)+g.data[i+b]*s)*(1-t)+(g.data[i+g.n+a]*(1-s)+g.data[i+g.n+b]*s)*t;
  }
  P.envelope={enclose,geometry,radius};
})(AltSolid,THREE);
