// 3D elastic periodontal layer, rigid teeth, unilateral occlusal contact.
// Local lengths in nominal mm. The condensed stiffness scales as E * headScale.
(function(S,T,C){
  'use strict';
  const {check}=C,V=T.Vector3,B=S.bite,D=Float64Array,L=10;
  const cache=new WeakMap();
  function surface(node,step){
    const p=node.p.params;
    const sample=S.teeth.sampleTooth(S.teeth.type(node.p.number),node.tooth.p.tooth.params);
    const g=S.fieldMesh({sample,ops:[],step,holes:0});
    g.computeVertexNormals();
    const patch=B.clipRoot(g,p.margin);
    g.dispose();
    // Collapse short edges at the clipped collar. Preserve the crest plane.
    const {pos,faces}=patch,ids=pos.map((_,i)=>i),crest=v=>Math.abs(v.y+p.margin)<1e-6;
    function find(i){while(ids[i]!==i)i=ids[i];return i}
    for(let j=0;j<faces.length;j+=3)for(let i=0;i<3;i++){
      let a=find(faces[j+i]),b=find(faces[j+(i+1)%3]);
      if(a===b||pos[a].distanceTo(pos[b])>step*.29)continue;
      if(crest(pos[b]))[a,b]=[b,a];
      ids[b]=a;
    }
    // A collapse against the cut can leave an ear with three vertices
    // on the same plane. Merge its shortest edge before extrusion.
    for(let changed=true;changed;){
      changed=false;
      for(let i=0;i<faces.length;i+=3){
        const a=find(faces[i]),b=find(faces[i+1]),c=find(faces[i+2]);
        if(a===b||b===c||a===c||![a,b,c].every(k=>crest(pos[k])))continue;
        const ab=pos[a].distanceTo(pos[b]),bc=pos[b].distanceTo(pos[c]),ca=pos[c].distanceTo(pos[a]);
        if(ab<=bc&&ab<=ca)ids[b]=a;
        else if(bc<=ca)ids[c]=b;
        else ids[a]=c;
        changed=true;
      }
    }
    const index=[],points=[],map=new Map();
    for(let i=0;i<faces.length;i+=3){
      const a=find(faces[i]),b=find(faces[i+1]),c=find(faces[i+2]);
      if(a===b||b===c||a===c)continue;
      for(const j of [a,b,c]){
        if(!map.has(j)){map.set(j,points.length);points.push(pos[j].clone())}
        index.push(map.get(j));
      }
    }
    const n=points.length,adj=points.map(()=>new Set());
    for(let i=0;i<index.length;i+=3)for(let j=0;j<3;j++){
      const a=index[i+j],b=index[i+(j+1)%3];
      adj[a].add(b);adj[b].add(a);
    }
    const edges=new Set();
    for(let i=0;i<index.length;i+=3)for(let j=0;j<3;j++){
      const id=index[i+j]*n+index[i+(j+1)%3];
      check(!edges.has(id),'歯根膜の面が重複しています。分割を切り替えてください。');
      edges.add(id);
    }
    let boundary=0;
    for(const id of edges){
      const a=Math.floor(id/n),b=id%n;
      if(!edges.has(b*n+a)){
        check(crest(points[a])&&crest(points[b]),'歯根膜の歯頸部以外に開口があります。');
        boundary++;
      }
    }
    check(n-(edges.size+boundary)/2+index.length/3===1,'歯根膜の接続を確認してください。');
    function smooth(field,amount){
      const out=field.map((v,i)=>{
        const m=new V();let count=0;
        for(const j of adj[i]){
          if(field===points&&crest(v)&&!crest(points[j]))continue;
          m.add(field[j]);count++;
        }
        if(!count)return v;
        return v.clone().lerp(m.divideScalar(count),amount);
      });
      for(let i=0;i<n;i++)field[i]=out[i];
    }
    smooth(points,.44);smooth(points,.38);
    function offsets(){
      const normals=points.map(()=>new V()),u=new V(),v=new V();
      for(let i=0;i<index.length;i+=3){
        const a=index[i],b=index[i+1],c=index[i+2];
        u.subVectors(points[b],points[a]).cross(v.subVectors(points[c],points[a]));
        normals[a].add(u);normals[b].add(u);normals[c].add(u);
      }
      normals.forEach(v=>v.normalize());
      smooth(normals,.45);
      return normals;
    }
    return {points,n,index,offsets,adj,depth:patch.depth};
  }
  // A conforming subdivision: all neighbouring prisms split a shared quad
  // from the lower-numbered inner node to the higher-numbered outer node.
  function volume(node,step){
    const {points,n,index,offsets,adj,depth}=surface(node,step),p=node.p.params;
    const cells=new Uint32Array(index.length*8),x=points.slice(),grad=new D(index.length*26);
    let at=0;
    for(let j=0;j<index.length;j+=3){
      let a=index[j],b=index[j+1],c=index[j+2],flip=false;
      if(a>b){[a,b]=[b,a];flip=!flip}
      if(b>c){[c,b]=[b,c];flip=!flip}
      if(a>b){[a,b]=[b,a];flip=!flip}
      for(let s=0;s<2;s++){
        const A=a+n,B=b+n,C=c+n;
        cells.set([a,b,c,C, a,b,C,B, a,A,B,C],at);
        if(flip)for(let i=at;i<at+12;i+=4){const k=cells[i];cells[i]=cells[i+1];cells[i+1]=k}
        at+=12;a=A;b=B;c=C;
      }
    }
    const e=new V(),f=new V(),h=new V(),tmp=new V();
    const normals=offsets(),thick=new D(n);
    for(let i=0;i<n;i++){
      const r=points[i],z=(-r.y-p.margin)/(depth-p.margin);
      thick[i]=p.middle+(z<.5?p.neck-p.middle:p.tip-p.middle)*(2*z-1)**2;
      const u=normals[i].normalize();
      x[i+n]=r.clone().addScaledVector(u,thick[i]/2);x[i+2*n]=r.clone().addScaledVector(u,thick[i]);
    }
    let vol=0,min=Infinity,pass=0;
    const goal=step*step*.002;
    for(;pass<18;pass++){
      vol=0;min=Infinity;
      let invalid=0;
      for(let i=0,j=0;i<cells.length;i+=4,j+=13){
        const a=x[cells[i]];
        e.subVectors(x[cells[i+1]],a);f.subVectors(x[cells[i+2]],a);h.subVectors(x[cells[i+3]],a);
        const det=tmp.crossVectors(f,h).dot(e);
        if(!(det>goal)){
          // Untangle tight furcations by a projected signed-volume gradient
          // step. Preserve layer thickness and collinear through-wall nodes.
          const u=tmp.clone(),v=new V().crossVectors(h,e),w=new V().crossVectors(e,f);
          const ds=[u.clone().add(v).add(w).negate(),u,v,w],cols=new Map();
          for(let l=0;l<4;l++){
            const k=cells[i+l],r=k%n,t=(k-r)/n*.5;
            if(!cols.has(r))cols.set(r,[new V(),new V()]);
            const [da,db]=cols.get(r);
            da.addScaledVector(ds[l],1-t);db.addScaledVector(ds[l],t);
          }
          let size=0;
          for(const [r,[da,db]] of cols){
            const axis=normals[r],m=.5*(db.dot(axis)-da.dot(axis));
            da.addScaledVector(axis,m);db.addScaledVector(axis,-m);
            size+=da.lengthSq()+db.lengthSq();
          }
          for(const [r,[da,db]] of cols){
            const rate=Math.min(1.2*(goal-det)/Math.max(size,1e-16),.06/Math.sqrt(size));
            x[r].addScaledVector(da,rate);x[r+2*n].addScaledVector(db,rate);
            const axis=normals[r].subVectors(x[r+2*n],x[r]).normalize();
            x[r+n].lerpVectors(x[r],x[r+2*n],.5);
            x[r].copy(x[r+n]).addScaledVector(axis,-thick[r]/2);
            x[r+2*n].copy(x[r+n]).addScaledVector(axis,thick[r]/2);
          }
          invalid++;continue;
        }
        tmp.divideScalar(det).toArray(grad,j+3);
        tmp.crossVectors(h,e).divideScalar(det).toArray(grad,j+6);
        tmp.crossVectors(e,f).divideScalar(det).toArray(grad,j+9);
        for(let l=j;l<j+3;l++)grad[l]=-grad[l+3]-grad[l+6]-grad[l+9];
        grad[j+12]=det/6;vol+=det/6;min=Math.min(min,det/6);
      }
      if(!invalid)break;
      check(pass<17,node.p.number+' の四面体 '+invalid+' 個で体積不足です。メッシュ間隔を切り替えてください。');
    }
    return {x,n,cells,grad,index,adj,vol,min,pass,depth,step};
  }

  // Unit elastic modulus. Eliminate prescribed outer nodes and impose rigid
  // kinematics on the inner boundary before solving for the free mid-layer.
  function condense(mesh,nu){
    const {n,adj,x,cells,grad}=mesh,nd=3*n;
    const mu=.5/(1+nu),la=2*mu*nu/(1-2*nu);
    const row=new Int32Array(n+1),col=[],map=adj.map((set,i)=>{
      const m=new Map();row[i]=col.length;
      for(const j of [i,...set]){m.set(j,col.length*9);col.push(3*j)}
      return m;
    });
    row[n]=col.length;
    const K=new D(36),G=new D(nd*6),H=new D(col.length*9);
    const rigid=new D(n*18);
    for(let i=0;i<n;i++){
      const a=x[i];
      rigid.set([1,0,0,0,a.z/L,-a.y/L,0,1,0,-a.z/L,0,a.x/L,0,0,1,a.y/L,-a.x/L,0],i*18);
    }
    // K_ij = V [mu (grad_i . grad_j) I + lambda grad_i grad_j^T + mu grad_j grad_i^T].
    for(let z=0,o=0;z<cells.length;z+=4,o+=13){
      const vol=grad[o+12];
      for(let i=0;i<4;i++){
        const a=cells[z+i],ia=o+3*i;
        if(a>=2*n)continue;
        for(let j=0;j<4;j++){
          const b=cells[z+j],ib=o+3*j;
          if(b>=2*n||(a<n&&b>=n))continue;
          const diag=mu*(grad[ia]*grad[ib]+grad[ia+1]*grad[ib+1]+grad[ia+2]*grad[ib+2]);
          const off=b>=n?map[a-n].get(b-n):0;
          for(let u=0;u<3;u++)for(let v=0;v<3;v++){
            const val=vol*((u===v?diag:0)+la*grad[ia+u]*grad[ib+v]+mu*grad[ib+u]*grad[ia+v]);
            if(b>=n){H[off+3*u+v]+=val;continue}
            const r=a*18+u*6,s=b*18+v*6;
            if(a>=n){
              for(let l=0;l<6;l++)G[r-18*n+l]+=val*rigid[s+l];
            }else for(let k=0;k<6;k++){
              const w=rigid[r+k]*val;
              if(w)for(let l=0;l<6;l++)K[k*6+l]+=w*rigid[s+l];
            }
          }
        }
      }
    }
    // Jacobi-preconditioned conjugate gradients. Six independent unit motions.
    const diag=new D(nd),U=new D(nd*6),r=new D(nd),p=new D(nd),y=new D(nd);
    for(let i=0;i<n;i++)for(let j=0;j<3;j++)diag[3*i+j]=1/H[row[i]*9+4*j];
    function multiply(){
      for(let i=0;i<n;i++){
        let a=0,b=0,c=0;
        for(let j=row[i];j<row[i+1];j++){
          const k=col[j],l=9*j,u=p[k],v=p[k+1],w=p[k+2];
          a+=H[l]*u+H[l+1]*v+H[l+2]*w;
          b+=H[l+3]*u+H[l+4]*v+H[l+5]*w;
          c+=H[l+6]*u+H[l+7]*v+H[l+8]*w;
        }
        y[3*i]=a;y[3*i+1]=b;y[3*i+2]=c;
      }
    }
    let residual=0,iterations=0;
    for(let s=0;s<6;s++){
      let rz=0;
      for(let i=0;i<nd;i++){
        r[i]=-G[i*6+s];p[i]=r[i]*diag[i];rz+=r[i]*p[i];
      }
      const start=rz;
      let it=0;
      for(;it<480&&rz>start*1e-20;it++){
        multiply();
        let dot=0,next=0;
        for(let i=0;i<nd;i++)dot+=p[i]*y[i];
        const alpha=rz/dot;
        for(let i=0;i<nd;i++){
          U[i*6+s]+=alpha*p[i];r[i]-=alpha*y[i];next+=r[i]*r[i]*diag[i];
        }
        const beta=next/rz;
        for(let i=0;i<nd;i++)p[i]=diag[i]*r[i]+beta*p[i];
        rz=next;
      }
      residual=Math.max(residual,Math.sqrt(rz/start));iterations=Math.max(iterations,it);
      for(let k=0;k<6;k++)for(let i=0;i<nd;i++)K[k*6+s]+=G[i*6+k]*U[i*6+s];
    }
    check(residual<1e-9,'歯根膜内部のつり合いが未収束です。');
    for(let i=0;i<6;i++)for(let j=0;j<i;j++)K[i*6+j]=K[j*6+i]=.5*(K[i*6+j]+K[j*6+i]);
    B.direction(K.slice(),new D(6),[]);
    return {K,U,rigid,residual,iterations,nu,mu,la};
  }
  function template(node,step,nu){
    const local=node.tooth.dental.local,{neck,middle,tip,margin}=node.p.params;
    let items=cache.get(local);
    if(!items)cache.set(local,items=new Map());
    const key=[neck,middle,tip,margin,step,nu].join('/');
    if(items.has(key))return items.get(key);
    // A small change in the sampling interval can avoid a degenerate cut
    // through a branch. Never take the absolute value of a signed volume.
    let mesh,err;
    for(const delta of [0,-.02,.02,-.04,.04,-.01,.01,-.06,.06]){
      try{mesh=volume(node,step+delta);break}catch(e){err=e}
    }
    if(!mesh)throw err;
    const data={...mesh,...condense(mesh,nu)};
    delete data.adj;
    if(items.size>=3)items.delete(items.keys().next().value);
    items.set(key,data);
    return data;
  }

  // Components are kept in the tooth frame, including on mirrored quadrants.
  // q = [translation, rotation * 10 mm * headScale]. The contact Jacobian
  // therefore uses the unscaled local lever arm divided by 10 mm.
  function contactSystem(sys,step,nu){
    const {oc,inv,R,pivot,zero}=sys,{top,bottom,w,mid,front}=oc;
    const teeth=new Map(),sites=[],N=2+6*sys.nodes.length;
    sys.nodes.forEach((node,i)=>{
      const num=node.p.number,mesh=template(node,step,nu);
      const mat=inv.clone().multiply(node.tooth.dental.mat),local=mat.clone().invert();
      const normal=new V(0,1,0).transformDirection(local);
      teeth.set(num,{node,num,mesh,local,normal,k:mat.getMaxScaleOnAxis(),base:2+i*6,
        E:node.p.params.modulus,load:0,area:0,moment:new V(),opposing:new Map()});
    });
    const v=new V();
    for(let j=0;j<oc.gaps.length;j++){
      const u=teeth.get(top.id[j]),l=teeth.get(bottom.id[j]);
      if(!u||!l)continue;
      const x=(j%w-mid)*oc.step,z=front-Math.floor(j/w)*oc.step;
      const a=(z-pivot.z)/R,b=(x-pivot.x)/R;
      if(a<=.02)continue;
      const gap=Math.max(0,oc.gaps[j]-zero*a),jac=new D(14),ids=new Int16Array(14);
      jac[0]=a;jac[1]=b;ids[1]=1;
      for(let i=2;i<=8;i+=6){
        const t=i===2?u:l,d=i===2?-1:1;
        v.set(x,d<0?top.depth[j]:-bottom.depth[j],z).applyMatrix4(t.local);
        v.cross(t.normal).divideScalar(L);
        for(let r=0;r<6;r++){
          ids[i+r]=t.base+r;
          jac[i+r]=d*(r<3?t.normal.getComponent(r):v.getComponent(r-3));
        }
      }
      sites.push({j,u,l,gap,ids,jac});
    }
    return {teeth,sites,N};
  }
  function penetration(c,q){
    const {jac,ids}=c;
    let x=-c.gap;
    for(let i=0;i<14;i++)x+=jac[i]*q[ids[i]];
    return x;
  }
  function solve(model,{fine=false,nu=.3}={}){
    check(nu>=0&&nu<=.45,'ポアソン比が範囲外です。');
    const sys=B.prepare(model),{drive,travel,muscles,oc}=sys;
    const {teeth,sites,N}=contactSystem(sys,fine?.49:.68,nu);
    const q=new D(N),trial=new D(N),H=new D(N*N),g=new D(N),locked=new Uint8Array(N);
    const area=oc.step**2,kc=area*drive.contact,F=muscles.map(m=>m.force*drive[m.key]/100);
    function energy(x,diff){
      let e=0;
      if(diff){g.fill(0);H.fill(0)}
      for(const {base,k,E,mesh} of teeth.values())for(let i=0;i<6;i++){
        let y=0;
        for(let j=0;j<6;j++){
          const a=mesh.K[6*i+j]*k*E;
          y+=a*x[base+j];
          if(diff)H[(base+i)*N+base+j]=a;
        }
        e+=.5*y*x[base+i];
        if(diff)g[base+i]=y;
      }
      for(let j=0;j<2;j++){
        const K=j?drive.roll:drive.close,{a,b,free}=muscles[j];
        const u=a*x[0]+b*x[1],s=Math.min(free,Math.max(u,0));
        e+=.5*K*x[j]**2+F[j]*(.5*s*s/free-Math.min(u,free));
        if(diff){
          const force=F[j]*(1-s/free),m=u>=0&&u<free?F[j]/free:0;
          g[j]+=K*x[j];H[j*N+j]+=K;
          g[0]-=a*force;g[1]-=b*force;
          H[0]+=m*a*a;H[1]+=m*a*b;H[N]+=m*a*b;H[N+1]+=m*b*b;
        }
      }
      for(const c of sites){
        const z=penetration(c,x);
        if(z<=0)continue;
        e+=.5*kc*z*z;
        if(diff)for(let i=0;i<14;i++){
          const r=c.ids[i],m=kc*c.jac[i];
          if(!m)continue;
          g[r]+=m*z;
          for(let j=0;j<14;j++)H[r*N+c.ids[j]]+=m*c.jac[j];
        }
      }
      return e;
    }
    let error,iterations=0;
    for(;iterations<80;iterations++){
      const e=energy(q,true);
      error=0;
      for(let i=0;i<N;i++){
        locked[i]=i<2&&((q[i]>=travel&&g[i]<0)||(q[i]<=-travel&&g[i]>0));
        if(!locked[i])error=Math.max(error,Math.abs(g[i]));
      }
      if(error<1e-6)break;
      const d=B.direction(H,g,locked);
      let ok=false;
      for(let t=1;t>1e-12;t*=.5){
        let slope=0;
        for(let i=0;i<N;i++){
          const next=q[i]+t*d[i];
          trial[i]=i<2?Math.min(travel,Math.max(-travel,next)):next;
          slope+=g[i]*(trial[i]-q[i]);
        }
        if(slope<0&&energy(trial,false)<=e+1e-4*slope+1e-12){q.set(trial);ok=true;break}
      }
      if(!ok)break;
    }
    check(error<1e-5,'咬合接触が未収束です。変位を小さくしてください。');
    const patches=[];
    let total=0,count=0,maxStrain=0;
    for(const c of sites){
      const f=kc*penetration(c,q);
      if(f<=0)continue;
      total+=f;
      patches.push({u:c.u.num,l:c.l.num,j:c.j,f});
      for(const t of [c.u,c.l]){
        const id=t===c.u?c.l.num:c.u.num;
        t.load+=f;t.area+=area;
        t.opposing.set(id,f+(t.opposing.get(id)||0));
        t.moment.addScaledVector(new V().fromArray(c.jac,t===c.u?5:11),-f*L*t.k);
      }
    }
    for(const t of teeth.values()){
      t.q=q.slice(t.base,t.base+6);
      const angle=180/Math.PI/(L*t.k);
      t.dx=-t.q[5]*angle;t.dz=t.q[3]*angle;t.twist=t.q[4]*angle;
      t.tilt=Math.hypot(t.dx,t.dz);
      t.direction=direction(t,t.dx,t.dz);
      t.field=recover(t);
      count+=t.mesh.cells.length/4;
      maxStrain=Math.max(maxStrain,t.field.maxStrain);
    }
    const warnings=[];
    if(locked[0]||locked[1])warnings.push('顎の移動限界');
    if(sys.zero<-.001)warnings.push('初期干渉を補正');
    if(Math.abs(sys.zero)>travel)warnings.push('初期補正が大きい');
    if(maxStrain>.1)warnings.push('大ひずみあり・線形近似に注意');
    return {sys,teeth,patches,q,error,iterations,total,count,maxStrain,warnings,nu,fine};
  }

  function direction(t,x,z){
    if(Math.hypot(x,z)<1e-7)return 'なし';
    const lab=t.num%10<4?'唇側':'頬側',inner=t.node.p.upper?'口蓋側':'舌側';
    const a=Math.abs(x),b=Math.abs(z);
    return [a>b*.414?(x>0?'遠心':'近心'):'',b>a*.414?(z>0?lab:inner):''].filter(Boolean).join('・');
  }
  function centroid(mesh,id){
    const q=new V();
    for(let j=0;j<4;j++)q.add(mesh.x[mesh.cells[4*id+j]]);
    return q.multiplyScalar(.25);
  }
  function location(t,id){
    if(id<0)return 'なし';
    const x=centroid(t.mesh,id),m=t.node.p.params.margin;
    const r=(-x.y-m)/(t.mesh.depth-m);
    const roots=t.node.tooth.dental.pins.filter(a=>a.point.y<0);
    let near=roots[0];
    for(const tip of roots)if(tip.point.distanceToSquared(x)<near.point.distanceToSquared(x))near=tip;
    const name=roots.length>1&&r>.32?near.name.replace(/尖$/,'')+'・':'';
    const band=r<1/3?'歯頸部':r<2/3?'中央':'根尖部';
    return [name+band,direction(t,x.x,x.z),id%6<3?'歯根側':'骨側'].join(' / ');
  }
  function percentile(t,key){
    const {grad,vol}=t.mesh,values=t.field[key],peak=t.field.peak[key];
    if(peak.id<0)return 0;
    if(peak.p95!=null)return peak.p95;
    let w=0;
    const order=Uint32Array.from(values,(_,i)=>i);
    order.sort((a,b)=>values[b]-values[a]);
    for(const i of order){
      w+=grad[13*i+12];
      if(w>=.05*vol)return peak.p95=values[i];
    }
    return 0;
  }
  const metrics={vm:'ミーゼス応力',compression:'主圧縮応力の大きさ',tension:'主引張応力の大きさ',shear:'最大せん断応力'};
  function recover(t){
    const {mesh,q,k,E}=t,{n,rigid,U,grad,cells,mu,la}=mesh;
    const dis=new D(n*9),nt=cells.length/4,tensor=new Float32Array(nt*6);
    const field={dis,tensor,maxStrain:0,peak:{}};
    for(const key in metrics){field[key]=new Float32Array(nt);field.peak[key]={id:-1,value:0}}
    if(!q.some(v=>v!==0))return field;
    for(let i=0;i<3*n;i++)for(let j=0;j<6;j++){
      dis[i]+=q[j]*rigid[i*6+j];dis[3*n+i]+=q[j]*U[i*6+j];
    }
    for(let i=0,o=0;i<nt;i++,o+=13){
      let a=0,b=0,c=0,d=0,e=0,f=0;
      for(let j=0;j<4;j++){
        const l=o+3*j,m=3*cells[i*4+j];
        const x=grad[l]/k,y=grad[l+1]/k,z=grad[l+2]/k,u=dis[m],v=dis[m+1],w=dis[m+2];
        a+=u*x;b+=v*y;c+=w*z;d+=u*y+v*x;e+=v*z+w*y;f+=w*x+u*z;
      }
      field.maxStrain=Math.max(field.maxStrain,Math.sqrt(a*a+b*b+c*c+.5*(d*d+e*e+f*f)));
      const p=E*la*(a+b+c),g=E*mu,l=i*6;
      tensor[l]=a=p+2*g*a;tensor[l+1]=b=p+2*g*b;tensor[l+2]=c=p+2*g*c;
      tensor[l+3]=d*=g;tensor[l+4]=e*=g;tensor[l+5]=f*=g;
      const mean=(a+b+c)/3;
      a-=mean;b-=mean;c-=mean;
      const r=Math.sqrt((a*a+b*b+c*c+2*(d*d+e*e+f*f))/6);
      const det=a*b*c+2*d*e*f-a*e*e-b*f*f-c*d*d;
      const phi=r>1e-15?Math.acos(Math.max(-1,Math.min(1,det/(2*r*r*r))))/3:0;
      const hi=mean+2*r*Math.cos(phi),lo=mean+2*r*Math.cos(phi+2*Math.PI/3);
      field.vm[i]=3*r;field.compression[i]=Math.max(0,-lo);field.tension[i]=Math.max(0,hi);
      field.shear[i]=(hi-lo)/2;
    }
    for(const key in metrics){
      const values=field[key],peak=field.peak[key];
      for(let i=0;i<nt;i++)if(values[i]>peak.value){peak.value=values[i];peak.id=i}
    }
    return field;
  }
  S.fem={percentile,volume,template,solve,centroid,location,direction,metrics,recover};
})(AltSolid,THREE,AltCAD);
