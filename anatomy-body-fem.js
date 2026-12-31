// Component-level, small-strain 3D model. Internal units mm, N, MPa.
// An embedded structured grid follows each evaluated (including posed) part.
// Element integrals are weighted by the volume inside the closed outer surface.
(function(S,T,C){
  'use strict';
  const V=T.Vector3,D=Float64Array,{check}=C,clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
  const xyz=['x','y','z'],I=Int32Array;
  function basis(row){
    // Principal directions remove the dependency of resolution on joint rotation.
    const a=row.mesh.attributes.position,o=new V(),q=new V();
    for(let i=0;i<a.count;i++)o.add(q.fromBufferAttribute(a,i));
    o.divideScalar(a.count);
    const moments=new D(9);
    let seed=new V();
    for(let i=0;i<a.count;i++){
      q.fromBufferAttribute(a,i).sub(o);
      if(q.lengthSq()>seed.lengthSq())seed.copy(q);
      for(let j=0;j<3;j++)for(let k=0;k<3;k++)moments[j*3+k]+=q[xyz[j]]*q[xyz[k]];
    }
    function axis(v,other){
      for(let k=0;k<25;k++){
        const w=v.clone();
        for(let i=0;i<3;i++)v[xyz[i]]=moments[3*i]*w.x+moments[3*i+1]*w.y+moments[3*i+2]*w.z;
        if(other)v.addScaledVector(other,-v.dot(other));
        v.normalize();
      }
      return v;
    }
    const y=axis(seed);
    if(y.dot(row.ends[0].center.clone().sub(o))<0)y.negate();
    const x=new V();
    for(let i=0;i<a.count;i++){
      q.fromBufferAttribute(a,i).sub(o);q.addScaledVector(y,-q.dot(y));
      if(q.lengthSq()>x.lengthSq())x.copy(q);
    }
    axis(x,y);
    const z=x.clone().cross(y).normalize();
    const world=new T.Matrix4().makeBasis(x,y,z).setPosition(o),local=world.clone().invert();
    return {world,local};
  }
  // Even/odd intersections on parallel lines. Integrate intervals through the
  // thickness; partial cells retain their fractional volume. Thin surface
  // crossings missed by the quadrature receive a small positive weight.
  function grid(row,fine){
    const {local,world}=basis(row),g=row.mesh.clone().applyMatrix4(local);
    g.computeBoundingBox();
    const box=g.boundingBox,extent=box.getSize(new V()),max=Math.max(...extent.toArray());
    const counts=extent.toArray().map((v,i)=>clamp(Math.round((fine?20:14)*Math.sqrt(v/max)),
      i===1?12:fine?6:4,i===1?fine?26:18:fine?12:8));
    counts[1]=Math.max(counts[1],Math.min(fine?52:36,Math.ceil(extent.y/Math.min(extent.z,extent.x)*(fine?2.3:1.45))));
    const [nx,ny,nz]=counts,h=extent.clone().divide(new V(...counts)),p=g.attributes.position;
    const o=box.min.clone(),pts=Array.from({length:p.count},(_,i)=>new V().fromBufferAttribute(p,i).sub(o).divide(h));
    const at=(i,j,k)=>i+nx*(k+nz*j),len=nx*ny*nz;
    const fill=new D(len),skin=new Uint8Array(len);
    // Sweep along the thin direction, where a sparse 3D point test would
    // otherwise miss the blades of flat bones.
    const portions=new D(6*len),samples=[],score=new D(6*len);
    const sub=fine?9:7,n=nx*sub,m=ny*sub,columns=Array.from({length:m*n},()=>[]);
    const idx=g.index.array;
    for(let l=0;l<idx.length;l+=3){
      const a=pts[idx[l]],b=pts[idx[l+1]],c=pts[idx[l+2]];
      const u=b.x-a.x,v=b.y-a.y,w=c.x-a.x,t=c.y-a.y,det=u*t-v*w;
      const steps=Math.max(1,Math.ceil(1.7*Math.max(a.distanceTo(b),b.distanceTo(c),c.distanceTo(a))));
      for(let j=0;j<=steps;j++)for(let k=0;k<=steps-j;k++){
        const i=clamp(Math.floor(a.x+(j*u+k*w)/steps),0,nx-1);
        const y=clamp(Math.floor(a.y+(j*v+k*t)/steps),0,ny-1);
        const z=clamp(Math.floor(a.z+(j*(b.z-a.z)+k*(c.z-a.z))/steps),0,nz-1);
        skin[at(i,y,z)]=1;
      }
      if(Math.abs(det)<1e-12)continue;
      const left=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x)*sub)),right=Math.min(n,Math.ceil(Math.max(a.x,b.x,c.x)*sub));
      const top=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y)*sub)),bottom=Math.min(m,Math.ceil(Math.max(a.y,b.y,c.y)*sub));
      for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
        const x=(i+.5000001)/sub-a.x,y=(j+.5000003)/sub-a.y;
        const s=(x*t-y*w)/det,r=(u*y-v*x)/det;
        if(s>=0&&r>=0&&s+r<=1)columns[i+j*n].push(a.z+s*(b.z-a.z)+r*(c.z-a.z));
      }
    }
    for(let j=0;j<m;j++)for(let i=0;i<n;i++){
      const hits=columns[i+j*n].sort((a,b)=>a-b);
      for(let k=1;k<hits.length;k+=2){
        const a=Math.max(0,hits[k-1]),b=Math.min(nz,hits[k]);
        for(let z=Math.floor(a);z<b;z++){
          const x=Math.floor(i/sub),y=Math.floor(j/sub),q=at(x,y,z);
          const u=(i+.5000001)/sub-x,v=(j+.5000003)/sub-y;
          const lo=Math.max(a-z,0),hi=Math.min(b-z,1);
          fill[q]+=(hi-lo)/(sub*sub);
          // A ray crosses at most three Kuhn tetrahedra. Split its actual
          // inside interval at the planes z=x and z=y in the unit cell.
          const stops=[0,Math.min(u,v),Math.max(u,v),1];
          for(let k=0;k<3;k++){
            const start=Math.max(lo,stops[k]),end=Math.min(hi,stops[k+1]);
            if(end-start<1e-8)continue;
            const code=q*6+(u>=v?[0,1,4]:[2,3,5])[k];
            portions[code]+=(end-start)*6/(sub*sub);
            const z0=(start+end)*.5;
            const rating=(end-start)/(1+(u-.5)**2+(v-.5)**2);
            if(rating>score[code]){
              score[code]=rating;samples[code]=new V(x+u,y+v,z+z0).multiply(h).add(o);
            }
          }
        }
      }
    }
    const physical=fill.reduce((a,b)=>a+b,0)*h.x*h.y*h.z;
    for(let i=0;i<len;i++)if(skin[i]||fill[i])fill[i]=clamp(fill[i],.012,1);
    const dx=nx+1,dy=dx*(nz+1),map=new I(dy*(ny+1)).fill(-1),bricks=[],nodes=[];
    for(let j=0;j<ny;j++)for(let k=0;k<nz;k++)for(let i=0;i<nx;i++){
      const id=at(i,j,k);
      if(!fill[id])continue;
      const base=i+dx*k+dy*j,ids=[0,1,dy,dy+1,dx,dx+1,dy+dx,dy+dx+1].map(q=>q+base);
      for(const e of ids)map[e]=0;
      const weights=portions.slice(6*id,6*id+6);
      // Retain a fraction of the brick mean stiffness on very thin cut
      // portions. Report stress statistics only over quadrature material.
      const stiffness=weights.map(q=>.8*q+.2*fill[id]);
      bricks.push({i,j,k,ids,id,fraction:fill[id],weights,stiffness,probes:samples.slice(6*id,6*id+6),center:new V(i+.5,j+.5,k+.5).multiply(h).add(o)});
    }
    for(let e=0;e<map.length;e++)if(map[e]===0){
      map[e]=nodes.length;
      nodes.push(new V(e%dx,Math.floor(e/dy),Math.floor(e/dx)%(nz+1)).multiply(h).add(o));
    }
    for(const b of bricks)b.ids=b.ids.map(e=>map[e]);
    const brickAt=new Map(bricks.map(b=>[b.id,b]));
    function locate(v){
      const q=v.clone().sub(o).divide(h);
      let b=brickAt.get(at(clamp(Math.floor(q.x),0,nx-1),clamp(Math.floor(q.y),0,ny-1),clamp(Math.floor(q.z),0,nz-1)));
      if(!b){
        let best=Infinity;
        for(const e of bricks){
          const d=v.distanceToSquared(e.center);
          if(d<best){b=e;best=d}
        }
      }
      const c=[clamp(q.x-b.i,0,1),clamp(q.y-b.j,0,1),clamp(q.z-b.k,0,1)];
      const axes=[0,1,2].sort((a,b)=>c[b]-c[a]),[u,v1,w]=axes;
      const s=perms.findIndex(a=>a[0]===u&&a[1]===v1);
      const weights=[1-c[u],c[u]-c[v1],c[v1]-c[w],c[w]];
      return {b,s,weights};
    }
    let exact=0;
    const cross=new V();
    for(let i=0;i<idx.length;i+=3)exact+=pts[idx[i]].dot(cross.crossVectors(pts[idx[i+1]],pts[idx[i+2]]));
    exact=Math.abs(exact)*h.x*h.y*h.z/6;
    const volume=physical;
    check(volume>0&&exact>0,'要素の体積が不足しています。格子を細分化してください。');
    return {local,world,g,box,nodes,bricks,h,locate,volume,exact,counts};
  }
  const perms=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  const patterns=perms.map(([a,b])=>[0,1<<a,(1<<a)|(1<<b),7]);
  // Six conforming linear tetrahedra in each occupied brick. Gradients are
  // constant on each tetrahedron and reused at all stations in the grid.
  function elements(mesh,nu){
    const {h,bricks}=mesh,mu=1/(2*(1+nu)),la=nu/((1+nu)*(1-2*nu)),vol=h.x*h.y*h.z/6;
    const templates=perms.map(([i,j,k])=>{
      const grad=new D(12);
      for(const [q,a] of [i,j,k].entries()){
        grad[3*q+a]=-1/h[xyz[a]];grad[3*q+3+a]=1/h[xyz[a]];
      }
      const K=new D(144);
      for(let l=0;l<12;l++)for(let r=0;r<12;r++){
        const a=l-l%3,b=r-r%3;
        const dot=grad[a]*grad[b]+grad[a+1]*grad[b+1]+grad[a+2]*grad[b+2];
        K[l*12+r]=vol*(la*grad[l]*grad[r]+mu*(grad[a+r%3]*grad[b+l%3]+(l%3===r%3?dot:0)));
      }
      return {grad,K};
    });
    let band=0;
    for(const [j,b] of bricks.entries()){
      b.weights??=new D(6).fill(b.fraction);
      b.stiffness??=b.weights;
      b.index=j;b.tets=patterns.map(indices=>indices.map(i=>b.ids[i]));
      band=Math.max(band,3*(b.ids[7]-b.ids[0])+2);
    }
    Object.assign(mesh,{templates,band,vol,mu,la});
  }
  // Symmetric band Cholesky. No stabilising springs or fallback supports.
  function solveBand(A,b,w){
    const n=b.length,x=b.slice();
    for(let i=0;i<n;i++){
      const r=i*w,lo=Math.max(0,i-w+1);
      for(let j=lo;j<=i;j++){
        const s=j*w,m=r+i-j;
        let a=A[m];
        for(let k=lo;k<j;k++)a-=A[r+i-k]*A[s+j-k];
        if(i===j){
          check(a>0&&Number.isFinite(a),'支持面不足またはメッシュ分離。支持位置か分割を変えてください。');
          A[r]=Math.sqrt(a);x[i]/=A[r];
        }else{
          A[m]=a/A[s];x[i]-=A[m]*x[j];
        }
      }
    }
    for(let i=n-1;i>=0;i--){
      const r=i*w;
      x[i]/=A[r];
      for(let j=Math.max(0,i-w+1);j<i;j++)x[j]-=A[r+i-j]*x[i];
    }
    return x;
  }
  function patches(row){
    // Area quadrature on the *actual* cut footprints, including edge fragments.
    // For bones use a smooth elliptical window on the named facing surface.
    const a=row.mesh.attributes.position,ix=row.mesh.index.array;
    return row.ends.map(({foot,center,x,y,normal,w,h})=>{
      const points=[],tri=new T.Triangle(),v=new V(),n=new V();
      const pos=foot?foot.points.map(q=>new V(...q).add(center)):null;
      const ids=foot?foot.faces:ix;
      let area=0;
      for(let i=0;i<ids.length;i+=3){
        if(foot)tri.set(pos[ids[i]],pos[ids[i+1]],pos[ids[i+2]]);
        else{
          tri.a.fromBufferAttribute(a,ids[i]);tri.b.fromBufferAttribute(a,ids[i+1]);tri.c.fromBufferAttribute(a,ids[i+2]);
        }
        let weight=1;
        if(!foot){
          tri.getMidpoint(v).sub(center);
          const rho=(v.dot(x)/w)**2+(v.dot(y)/h)**2+(v.dot(normal)/Math.min(w,h))**2;
          if(rho>=1)continue;
          weight=(1-rho)*Math.max(0,tri.getNormal(n).dot(normal));
        }
        const value=tri.getArea()*weight;
        if(value>0){points.push({q:tri.getMidpoint(new V()),value});area+=value}
      }
      check(area>0,row.p.name+' の端部の面積が不足しています。');
      for(const p of points)p.value/=area;
      return {points,center,area};
    });
  }
  function weights(mesh,patch){
    const a=new D(mesh.nodes.length);
    for(const {q,value} of patch.points){
      const {b,s,weights}=mesh.locate(q.clone().applyMatrix4(mesh.local));
      for(let i=0;i<4;i++)a[b.tets[s][i]]+=weights[i]*value;
    }
    return a;
  }
  const defaults={fine:false,nu:.30,boneE:12000,muscleE:1,tendonE:50,active:.01,load:1,axis:'-Y',linked:false};
  const parameters={
    load:['試験荷重',0,100,.1,'N'],boneE:['骨の弾性率',100,30000,100,'MPa'],
    muscleE:['筋腹の弾性率',.05,50,.05,'MPa'],tendonE:['腱の弾性率',.1,2000,.1,'MPa'],
    active:['能動応力',0,.15,.001,'MPa'],nu:['ポアソン比',0,.45,.01,'']
  };
  function validate(settings,parts){
    if(settings===undefined)return;
    check(settings&&typeof settings==='object'&&!Array.isArray(settings),'骨筋FEMの設定を確認してください。');
    for(const [id,q] of Object.entries(settings)){
      const p=parts.find(p=>p.id===id);
      check(p?.ends&&q&&typeof q==='object'&&!Array.isArray(q),'骨筋FEMの対象が不正です。');
      for(const [key,v] of Object.entries(q)){
        if(key==='from'||key==='to')check(Number.isInteger(v)&&p.ends[v],'端部番号が不正です。');
        else if(key==='linked'||key==='fine')check(typeof v==='boolean');
        else if(key==='axis')check(typeof v==='string'&&/^[+-][XYZ]$/.test(v));
        else{
          check(Object.hasOwn(parameters,key),'骨筋FEMの未定義の設定です。');
          const [name,lo,hi]=parameters[key];
          check(Number.isFinite(v)&&v>=lo&&v<=hi,name+' の範囲を確認してください。');
        }
      }
      check(q.to!==(q.from??0),'支持部と荷重部を分けてください。');
    }
  }
  function pair(row,from=0){
    let to=-1,dist=-1;
    for(let j=0;j<row.ends.length;j++)if(j!==from){
      const d=row.ends[j].center.distanceToSquared(row.ends[from].center);
      if(d>dist){dist=d;to=j}
    }
    return to;
  }
  function material(mesh,row,opt){
    if(!row.muscle){
      for(const b of mesh.bricks){b.E=opt.boneE;b.region='骨'}
      return;
    }
    const {muscle:m}=row,segments=[],points=row.rings.map(r=>r.center.clone().applyMatrix4(mesh.local));
    for(const path of m.strands){
      for(let i=1;i<path.length;i++){
        const p=path[i-1].clone().applyMatrix4(mesh.local),q=path[i].clone().applyMatrix4(mesh.local);
        segments.push({p:p.clone().lerp(q,.5),d:q.sub(p).normalize()});
      }
    }
    const v=new V();
    for(const b of mesh.bricks){
      let best=Infinity,index=0;
      for(let j=0;j<points.length;j++){
        const ds=b.center.distanceToSquared(points[j]);
        if(ds<best){index=j;best=ds}
      }
      const belly=index>=m.i&&index<=m.j;
      b.region=belly?'筋腹':index<m.i?'起始腱':'停止腱';
      b.E=belly?opt.muscleE:opt.tendonE;
      if(!belly)continue;
      const t=v.subVectors(points[index+1],points[index-1]).normalize();
      let nearest=Infinity,fibre=t;
      for(const seg of segments){
        const ds=seg.p.distanceToSquared(b.center);
        if(ds<nearest){nearest=ds;fibre=seg.d}
      }
      const {x,y,z}=fibre;
      b.s0=[x*x,y*y,z*z,x*y,y*z,z*x].map(u=>u*opt.active);
    }
  }
  function constraints(mesh,patches,supports){
    const fixed=new I(mesh.nodes.length).fill(-1),v=new V(),cross=new V();
    for(const i of supports){
      const a=weights(mesh,patches[i]),c=patches[i].center.clone().applyMatrix4(mesh.local);
      const ids=mesh.nodes.map((_,j)=>j).filter(j=>fixed[j]<0).sort((j,k)=>a[k]-a[j]||
        mesh.nodes[j].distanceToSquared(c)-mesh.nodes[k].distanceToSquared(c));
      const peak=a[ids[0]],p=mesh.nodes[ids[0]],t=v.subVectors(mesh.nodes[ids[1]],p);
      let full=false;
      for(const j of ids){
        if(full&&a[j]<=peak*.055)break;
        fixed[j]=i;
        full=full||cross.subVectors(mesh.nodes[j],p).cross(t).lengthSq()>1e-16;
      }
      check(full,'支持面の格子分割が不足しています。');
    }
    return fixed;
  }
  function tensorVector(s,x,y,z){
    return [s[0]*x+s[3]*y+s[5]*z,s[3]*x+s[1]*y+s[4]*z,s[5]*x+s[4]*y+s[2]*z];
  }
  function assembly(mesh,fixed,loads){
    const n=mesh.nodes.length*3,w=mesh.band+1,K=new D(n*w),rhs=loads.slice(),dof=new I(12);
    for(const b of mesh.bricks)for(let k=0;k<6;k++){
      const t=b.tets[k],temp=mesh.templates[k],factor=b.stiffness[k]*b.E;
      for(let j=0;j<4;j++)for(let i=0;i<3;i++)dof[j*3+i]=t[j]*3+i;
      for(let j=0;j<12;j++){
        const id=dof[j];
        if(fixed[t[Math.floor(j/3)]]!==-1)continue;
        const base=id*w+id;
        for(let l=0;l<12;l++){
          if(dof[l]<=id&&fixed[t[Math.floor(l/3)]]===-1)K[base-dof[l]]+=temp.K[12*j+l]*factor;
        }
        if(b.s0){
          const m=j-j%3,g=temp.grad;
          rhs[id]-=tensorVector(b.s0,g[m],g[m+1],g[m+2])[j%3]*mesh.vol*b.stiffness[k];
        }
      }
    }
    for(let i=0;i<n;i++)if(fixed[Math.floor(i/3)]>=0){K[i*w]=1;rhs[i]=0}
    return solveBand(K,rhs,w);
  }
  function invariants(s){
    const [x,y,z,d,e,f]=s,mean=(x+y+z)/3,a=x-mean,b=y-mean,c=z-mean;
    const r=Math.sqrt((a*a+b*b+c*c+2*(d*d+e*e+f*f))/6);
    const det=a*b*c+2*d*e*f-a*e*e-b*f*f-c*d*d;
    const phi=r>1e-15?Math.acos(clamp(det/(2*r*r*r),-1,1))/3:0;
    const hi=mean+2*r*Math.cos(phi),lo=mean+2*r*Math.cos(phi+2*Math.PI/3);
    return [3*r,Math.max(0,hi),Math.max(0,-lo),(hi-lo)/2];
  }
  const metrics={vm:'ミーゼス応力',tension:'主引張応力',compression:'主圧縮応力',shear:'最大せん断応力',move:'変位量'};
  function recover(mesh,u,fixed,loads){
    const {nodes,mu,la,vol,world}=mesh,n=mesh.bricks.length*6;
    const tensor=new D(n*6),balance=loads.map(v=>-v),unit=new T.Matrix3().setFromMatrix4(world);
    const keys=Object.keys(metrics),fields=Object.fromEntries(keys.map(k=>[k,new D(n)]));
    const peak={},centers=[],displacements=[],reactions=[],moment=new V(),delta=new V(),v=new V();
    for(const key of keys)peak[key]={id:-1,value:0};
    let maxStrain=0,maxMove=0,where=0,energy=0;
    for(let j=0;j<nodes.length;j++){
      const d=new V().fromArray(u,j*3);
      if(d.length()>maxMove){maxMove=d.length();where=j}
      displacements.push(d);
    }
    for(const b of mesh.bricks)for(let k=0;k<6;k++){
      const t=b.tets[k],g=mesh.templates[k].grad,id=b.index*6+k,center=new V(),move=new V();
      let a=0,c=0,d=0,e=0,f=0,h=0;
      for(let j=0;j<4;j++){
        const x=g[3*j],y=g[3*j+1],z=g[3*j+2],q=displacements[t[j]];
        a+=q.x*x;c+=q.y*y;d+=q.z*z;e+=q.x*y+q.y*x;f+=q.y*z+q.z*y;h+=q.z*x+q.x*z;
        center.add(nodes[t[j]]);move.add(q);
      }
      const strain=Math.sqrt(a*a+c*c+d*d+.5*(e*e+f*f+h*h));
      if(b.weights[k]>0)maxStrain=Math.max(maxStrain,strain);
      const l=la*(a+c+d),E=b.E;
      const s=[l+2*mu*a,l+2*mu*c,l+2*mu*d,mu*e,mu*f,mu*h].map((v,j)=>v*E+(b.s0?.[j]||0));
      energy+=E*(mu*strain**2+la*(a+c+d)**2/2)*vol*b.stiffness[k];
      const sample=b.probes?.[k];
      tensor.set(s,id*6);centers.push(sample||center.multiplyScalar(.25));
      move.multiplyScalar(.25);
      if(sample){
        move.set(0,0,0);
        const at=mesh.locate(sample);
        for(let j=0;j<4;j++)move.addScaledVector(displacements[t[j]],at.weights[j]);
      }
      const values=[...invariants(s),move.length()];
      for(let j=0;j<5;j++){
        const key=keys[j],value=values[j];fields[key][id]=value;
        if(b.weights[k]>0&&(value>peak[key].value||peak[key].id<0))peak[key]={id,value};
      }
      for(let j=0;j<4;j++){
        const p=tensorVector(s,g[3*j],g[3*j+1],g[3*j+2]);
        for(let a=0;a<3;a++)balance[t[j]*3+a]+=p[a]*vol*b.stiffness[k];
      }
    }
    let residual=0;
    const net=new V(),moments=[];
    for(let i=0;i<nodes.length;i++){
      const r=v.fromArray(balance,3*i);
      if(fixed[i]===-1)residual+=r.lengthSq();
      else{
        (reactions[fixed[i]]??=new V()).add(r);
        (moments[fixed[i]]??=new V()).add(delta.crossVectors(nodes[i],r));
        net.add(r);moment.add(delta.crossVectors(nodes[i],r));
      }
      net.add(r.fromArray(loads,i*3));moment.add(delta.crossVectors(nodes[i],r));
    }
    for(const r of reactions)if(r)r.applyMatrix3(unit);
    for(const m of moments)if(m)m.applyMatrix3(unit);
    check(Number.isFinite(maxMove+energy+residual),'解析結果に非有限値があります。');
    return {tensor,centers,fields,peak,displacements,energy,maxMove,where,
      vector:displacements[where].clone().applyMatrix3(unit),reactions,moments,maxStrain,
      residual:Math.sqrt(residual),imbalance:net.length(),moment:moment.length()};
  }
  function solve(row,settings={},pulls=[]){
    const opt={...defaults,...settings};
    check(opt.nu>-.9&&opt.nu<.49&&[opt.boneE,opt.muscleE,opt.tendonE].every(x=>x>0&&Number.isFinite(x))&&
      Number.isFinite(opt.active)&&opt.active>=0&&Number.isFinite(opt.load)&&/^[+-][XYZ]$/.test(opt.axis),'材料または荷重を確認してください。');
    const from=opt.from??0,to=opt.to??pair(row,from);
    check(row.ends[from]&&row.ends[to]&&from!==to,'異なる二つの部位を指定してください。');
    const mesh=grid(row,opt.fine),patch=patches(row);
    elements(mesh,opt.nu);material(mesh,row,opt);
    const fixed=constraints(mesh,patch,row.muscle?[0,1]:[from]),loads=new D(mesh.nodes.length*3);
    function distribute(patch,force,couple){
      const weights3=weights(mesh,patch),R=new T.Matrix3().setFromMatrix4(mesh.local);
      const v=force.clone().applyMatrix3(R),c=new V(),d=new V(),w=new V();
      for(let j=0;j<weights3.length;j++)if(weights3[j])c.addScaledVector(mesh.nodes[j],weights3[j]);
      if(couple){
        // Preserve both the resultant and the attachment moment, even on
        // nonmatching bone and muscle meshes. Sum w r x (omega x r) = J omega.
        const J=new T.Matrix3().set(0,0,0,0,0,0,0,0,0);
        for(let j=0;j<weights3.length;j++)if(weights3[j]){
          d.subVectors(mesh.nodes[j],c);
          for(let k=0;k<3;k++)for(let l=0;l<3;l++)J.elements[3*k+l]+=weights3[j]*
            ((k===l?d.lengthSq():0)-d[xyz[k]]*d[xyz[l]]);
        }
        check(J.determinant()>1e-20,'付着面の分割が不足しています。');
        const arm=patch.center.clone().applyMatrix4(mesh.local).sub(c);
        w.copy(couple).applyMatrix3(R).add(arm.cross(v)).applyMatrix3(J.invert());
      }
      for(let j=0;j<weights3.length;j++)if(weights3[j]){
        d.subVectors(mesh.nodes[j],c).cross(w).negate().add(v);
        for(let k=0;k<3;k++)loads[3*j+k]+=d[xyz[k]]*weights3[j];
      }
    }
    if(!row.muscle){
      const v=new V();
      v[opt.axis[1].toLowerCase()]=(opt.axis[0]==='-'?-1:1)*opt.load;
      distribute(patch[to],v);
      for(const force of pulls)distribute(force.patch,force.vector,force.couple);
    }
    const u=assembly(mesh,fixed,loads),result=recover(mesh,u,fixed,loads);
    const rotation=new T.Matrix3().setFromMatrix4(mesh.world);
    function displacement(q){
      const {b,s,weights}=mesh.locate(q.clone().applyMatrix4(mesh.local)),v=new V();
      for(let j=0;j<4;j++)v.addScaledVector(result.displacements[b.tets[s][j]],weights[j]);
      return v.applyMatrix3(rotation);
    }
    const a=patch[from].center,b=patch[to].center,axis=b.clone().sub(a),shift=displacement(b).sub(displacement(a));
    for(let i=0;i<result.moments.length;i++)if(result.moments[i]){
      const arm=patch[i].center.clone().sub(new V().setFromMatrixPosition(mesh.world));
      result.moments[i].sub(arm.cross(result.reactions[i]));
    }
    const moved=axis.clone().add(shift);
    const angle=Math.atan2(axis.clone().cross(moved).length(),axis.dot(moved))*180/Math.PI;
    const rotationVector=axis.clone().cross(moved).normalize().multiplyScalar(angle);
    return {...result,row,mesh,patch,opt,fixed,loads,from,to,displacement,rotationVector,angle,shift,pulls};
  }
  function pulls(model,bone,solveMuscle){
    const list=[];
    for(const m of model.rows)if(m.muscle)for(const i of [0,1]){
      if(m.p.path.at(-i).on!==bone.p.id)continue;
      const solution=solveMuscle(m);
      list.push({id:m.p.id,i,patch:solution.patch[i],vector:solution.reactions[i].clone().negate(),
        couple:solution.moments[i].clone().negate()});
    }
    return list;
  }
  function summary(a){
    const {mesh,row,peak,from,to,angle,rotationVector,vector,maxMove,residual,maxStrain,imbalance,moment,opt}=a;
    const p95={};
    for(const key of Object.keys(metrics)){
      const f=a.fields[key],ids=Array.from(f.keys()).sort((a,b)=>f[a]-f[b]);
      let sum=0;
      for(const i of ids){
        sum+=mesh.bricks[Math.floor(i/6)].weights[i%6]*mesh.vol;
        if(sum>=mesh.volume*.95){p95[key]=f[i];break}
      }
    }
    return {id:row.p.id,name:row.p.name,kind:row.p.kind,from:row.p.ends[from].name,to:row.p.ends[to].name,
      angle,rotationVector,vector,maxMove,residual,maxStrain,imbalance,moment,opt,peak,p95,
      count:mesh.bricks.length*6,nodes:mesh.nodes.length,ratio:mesh.volume/mesh.exact,links:a.pulls.length,
      reaction:a.reactions[from].length(),reactionVector:a.reactions[from],reactionMoment:a.moments[from],
      point:a.centers[peak.vm.id].clone().applyMatrix4(mesh.world)};
  }
  function study(model,settings={}){
    // Only retain resultants for the 208 ends, not 104 full factorisations.
    const saved=new Map();
    function calculate(row){
      const opt=settings[row.p.id];
      const linked=!row.muscle&&opt?.linked;
      const a=solve(row,opt,linked?pulls(model,row,m=>saved.get(m.p.id)||calculate(m)):[]);
      if(row.muscle)saved.set(row.p.id,{reactions:a.reactions,moments:a.moments,patch:a.patch});
      return a;
    }
    return calculate;
  }
  S.bodyFEM={defaults,parameters,validate,metrics,grid,elements,assembly,recover,solve,pulls,pair,patterns,summary,study};
})(AltSolid,THREE,AltCAD);
