// Periodontal support and quasi-static bite mechanics. Internal units: N, mm, s.
// A ligament is a child of its actual root mesh and its alveolar frame.
(function(S,T,C){
  'use strict';
  const V=T.Vector3,M=T.Matrix4,{check}=C;
  const support=[
    ['neck','歯頸側の厚さ',.24,.12,.4,'mm',.01],['middle','中央の厚さ',.18,.1,.36,'mm',.01],
    ['tip','根尖側の厚さ',.27,.12,.45,'mm',.01],['margin','歯頸からの距離',1,.3,2,'mm',.1],
    ['modulus','初期弾性率',.9,.2,3,'MPa',.05],['shear','せん断剛性比',.32,.12,.5,'',.01],
    ['hard','硬化係数',8,0,24,'',.5],['tau','粘性の時定数',.12,0,.6,'s',.01]];
  const drive=[
    ['right','右咬筋の活動',60,0,100,'%',1],['left','左咬筋の活動',60,0,100,'%',1],
    ['stress','最大筋応力',.3,.1,.55,'MPa',.01],['stroke','自由短縮率',12,4,25,'%',1],
    ['contact','歯冠接触剛性',3000,500,9000,'N/mm³',100],
    ['roll','左右差の拘束',2000,300,5000,'N/mm',50],
    ['close','閉口の抵抗',8,1,80,'N/mm',1]];
  function read(specs,edit={}){
    check(edit&&typeof edit==='object'&&!Array.isArray(edit),'咬合力の設定を確認してください。');
    const result={};
    for(const [key,label,def,lo,hi] of specs){
      const x=Object.hasOwn(edit,key)?edit[key]:def;
      check(Number.isFinite(x)&&lo<=x&&x<=hi,label+' は '+lo+'〜'+hi+' です。');
      result[key]=x;
    }
    check(Object.keys(edit).every(k=>Object.hasOwn(result,k)),'歯根膜・咬合力の設定項目を確認してください。');
    return result;
  }
  const templates=new WeakMap();
  // Clip the entire connected surface once, sharing vertices across edges.
  // The clipped patch includes the trunk, furcations and all apices.
  function clipRoot(local,margin){
    let cache=templates.get(local);
    if(!cache)templates.set(local,cache=new Map());
    if(cache.has(margin))return cache.get(margin);
    const a=local.attributes.position,n=local.attributes.normal,ix=local.index.array;
    const pos=[],norm=[],area=[],faces=[],wall=[],keys=new Map(),cut=-margin;
    function vertex(i,j=i){
      if(j<i)[i,j]=[j,i];
      const key=i*a.count+j;
      if(keys.has(key))return keys.get(key);
      const t=i===j?0:(cut-a.getY(i))/(a.getY(j)-a.getY(i)),id=pos.length;
      const lerp=attr=>new V().fromBufferAttribute(attr,i).lerp(new V().fromBufferAttribute(attr,j),t);
      pos.push(lerp(a));norm.push(lerp(n).normalize());area.push(0);
      keys.set(key,id);return id;
    }
    const v=new V(),u=new V();
    for(let i=0;i<ix.length;i+=3){
      const ring=[],edge=[];
      for(let j=0;j<3;j++){
        const l=ix[i+j],r=ix[i+(j+1)%3],inside=a.getY(l)<cut;
        if(inside)ring.push(vertex(l));
        if(inside!==(a.getY(r)<cut)){
          const q=vertex(l,r);ring.push(q);
          edge[inside?0:1]=q;
        }
      }
      if(edge.length)wall.push(edge);
      for(let j=2;j<ring.length;j++){
        const l=ring[0],m=ring[j-1],r=ring[j];
        const s=v.subVectors(pos[m],pos[l]).cross(u.subVectors(pos[r],pos[l])).length()/6;
        faces.push(l,m,r);area[l]+=s;area[m]+=s;area[r]+=s;
      }
    }
    const count=pos.length,index=[];
    // Outer faces point away from the tooth. Reverse the inner skin and
    // bridge every boundary edge at the collar to obtain a closed volume.
    for(let i=0;i<faces.length;i+=3){
      const a=faces[i],b=faces[i+1],c=faces[i+2];
      index.push(a+count,b+count,c+count,a,c,b);
    }
    for(const [a,b] of wall)index.push(a,b,b+count,a,b+count,a+count);
    check(count&&wall.length,'歯根膜の境界を作成できません。');
    const data={count,pos,norm,index,area,faces,depth:-local.boundingBox.min.y};
    if(cache.size>=3)cache.delete(cache.keys().next().value);
    cache.set(margin,data);
    return data;
  }
  function material(row,params,axis){
    const {local,mat}=row.dental,k=mat.getMaxScaleOnAxis();
    const base=clipRoot(local,params.margin),{count,pos,norm,area,depth}=base;
    const t=new Float64Array(count),linear=new Float64Array(count),cubic=new Float64Array(count);
    const y=axis.clone().transformDirection(mat.clone().invert());
    let K=0,B=0,A=0,limit=Infinity;
    for(let i=0;i<count;i++){
      const f=(-pos[i].y-params.margin)/(depth-params.margin);
      const thick=params.middle+(f<.5?params.neck-params.middle:params.tip-params.middle)*(2*f-1)**2;
      const ny=y.dot(norm[i]),w=ny*ny+params.shear*(1-ny*ny),s=area[i]*k*k;
      t[i]=thick*k;
      linear[i]=params.modulus*w/t[i];
      cubic[i]=linear[i]*params.hard*w/(t[i]*t[i]);
      K+=linear[i]*s;B+=cubic[i]*s;A+=s;
      limit=Math.min(limit,t[i]/Math.max(.001,Math.abs(ny)));
    }
    return {base,t,linear,cubic,K,B,A,k,y,limit};
  }
  function reverse(ix){
    for(let i=0;i<ix.length;i+=3)[ix[i],ix[i+1]]=[ix[i+1],ix[i]];
  }
  function membrane(node,sink=0,local=false){
    const {base,t,k,y}=node.material,{count,pos,norm,index}=base;
    const attr=new Float32Array(count*6);
    const dir=node.p.upper?1:-1;
    for(let i=0;i<count;i++){
      const p=pos[i],q=norm[i];
      for(let j=0;j<3;j++){
        attr[i*3+j]=p.getComponent(j)+dir*y.getComponent(j)*sink/k;
        attr[(count+i)*3+j]=p.getComponent(j)+q.getComponent(j)*t[i]/k;
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(attr,3));g.setIndex(index);
    if(!local){
      g.applyMatrix4(node.tooth.dental.mat);
      if(node.tooth.dental.mat.determinant()<0)reverse(g.index.array);
    }
    g.computeVertexNormals();g.computeBoundingBox();return g;
  }
  // Keep the standard assembly lightweight. Generate child meshes lazily for
  // inspection, the force solver and full GLB export.
  function bind(model,doc){
    const axis=new V(0,1,0).transformDirection(model.frames.get('skull'));
    model.drive=read(drive,doc.bite);
    model.ligaments=new Map();
    for(const tooth of model.rows){
      if(!tooth.p.tooth)continue;
      const {number,upper,parent}=tooth.p.tooth,id='pdl'+number;
      const params=read(support,doc.edits[tooth.p.id]?.pdl);
      const p={id,number,upper,kind:'ligament',frame:tooth.p.frame,side:tooth.p.side,parent:tooth.p.id,
        name:tooth.p.name+' 歯根膜',region:upper?'上顎歯根膜':'下顎歯根膜',params,
        finish:{color:'#54d2bf',metal:0,gloss:.24}};
      let metrics,mesh;
      const node={p,tooth,get material(){return metrics??=material(tooth,params,axis)},
        get mesh(){return mesh??=membrane(node)}};
      model.ligaments.set(number,node);model.parts.set(id,node);
      model.graph.set(id,[tooth.p.id,parent]);
    }
    return model;
  }

  // q[0] and q[1] are closure and roll expressed as travel at a 50 mm
  // reference radius. q[2..33] are vertical intrusions relative to the sockets.
  const N=34,systems=new WeakMap();
  function prepare(model){
    if(systems.has(model))return systems.get(model);
    const oc=S.teeth.occlusion(model),{step,w,mid,front,top,bottom,gaps}=oc;
    const skull=model.frames.get('skull'),inv=skull.clone().invert();
    const scale=step/.16,R=50*scale;
    const pivot=new V(0,(model.parts.get('jaw').p.sculpt.params.height-12)*scale,16*scale)
      .applyMatrix4(model.frames.get('mandible')).applyMatrix4(inv);
    const nodes=[...model.ligaments.values()],index=new Map(nodes.map((r,i)=>[r.p.number,i+2]));
    const muscles=['Rmasseter','Lmasseter'].map((id,j)=>{
      const row=model.parts.get(id),m=row.muscle,points=row.points.map(v=>v.clone().applyMatrix4(inv));
      const end=points.at(-1),d=points.at(-2).clone().sub(end).normalize();
      const {x,y,z}=end.clone().sub(pivot);
      // Virtual work along the terminal line of action at the insertion.
      const a=(d.y*z-d.z*y)/R,b=(d.y*x-d.x*y)/R;
      const area=Math.PI*m.peak.w*m.peak.h*.25;
      const L=m.belly/m.restBelly;
      const force=area*model.drive.stress*Math.cos(m.recipe.params.angle*Math.PI/180)
        *Math.exp(-(((L-1)/.5)**2));
      return {id,key:j?'left':'right',a,b,area,force,free:m.restBelly*model.drive.stroke/100};
    });
    // Re-seat existing interference by withdrawing the jaw along the hinge
    // before activation. This explicit offset avoids fictitious preload.
    let zero=0;
    const candidates=[];
    for(let j=0;j<gaps.length;j++){
      if(!Number.isFinite(gaps[j]))continue;
      const a=(front-Math.floor(j/w)*step-pivot.z)/R,b=((j%w-mid)*step-pivot.x)/R;
      if(a<=.02)continue;
      zero=Math.min(zero,gaps[j]/a);
      if(gaps[j]>.95*scale*(a+Math.abs(b)))continue;
      candidates.push({j,a,b,u:index.get(top.id[j]),l:index.get(bottom.id[j]),gap:gaps[j]});
    }
    const travel=.95*scale;
    const sites=candidates.filter(c=>c.gap<c.a*(zero+travel)+Math.abs(c.b)*travel);
    for(const c of sites){
      c.gap=Math.max(0,c.gap-zero*c.a);
      c.ids=[0,1,c.u,c.l];c.jac=[c.a,c.b,-1,-1];
    }
    const data={nodes,R,pivot,skull,inv,oc,sites,muscles,zero,travel,drive:model.drive};
    systems.set(model,data);return data;
  }
  // In-place Cholesky solve for the positive definite incremental stiffness.
  function direction(H,g,lock){
    const N=g.length;
    for(let i=0;i<N;i++)if(lock[i]){
      for(let j=0;j<N;j++)H[i*N+j]=H[j*N+i]=0;
      H[i*N+i]=1;
    }
    const d=new Float64Array(N);
    for(let i=0;i<N;i++){
      let v=lock[i]?0:-g[i];
      for(let j=0;j<=i;j++){
        let s=H[i*N+j];
        for(let k=0;k<j;k++)s-=H[i*N+k]*H[j*N+k];
        if(i===j){
          check(s>0,'剛性の設定を確認してください。');
          H[i*N+i]=Math.sqrt(s);d[i]=v/H[i*N+i];
        }else{
          H[i*N+j]=s/H[j*N+j];v-=H[i*N+j]*d[j];
        }
      }
    }
    for(let i=N-1;i>=0;i--){
      for(let j=i+1;j<N;j++)d[i]-=H[j*N+i]*d[j];
      d[i]/=H[i*N+i];
    }
    return d;
  }
  function solveStep(sys,activity=1,previous=null,dt=0){
    const {nodes,sites,drive,oc,muscles,travel}=sys;
    const old=previous?.q||new Float64Array(N),q=old.slice();
    const H=new Float64Array(N*N),g=new Float64Array(N),lock=new Uint8Array(N);
    const A=oc.step**2,kc=drive.contact*A;
    const tension=muscles.map(m=>m.force*activity*drive[m.key]/100);
    const damping=nodes.map(r=>dt?r.p.params.tau*r.material.K/dt:0);
    // Energy, gradient and exact tangent. Unilateral contact contributions
    // are assembled from actual opposing surface samples, including multiple
    // antagonists per tooth and the moments of off-centre contacts.
    function energy(x,diff){
      let e=0;
      if(diff){H.fill(0);g.fill(0)}
      for(let i=0;i<N;i++){
        const K=i<2?(i?drive.roll:drive.close):nodes[i-2].material.K;
        const B=i<2?0:nodes[i-2].material.B,D=i<2?0:damping[i-2];
        const v=x[i],v2=v*v;
        e+=(K*.5+B*.25*v2)*v2+.5*D*(v-old[i])**2;
        if(diff){g[i]=K*v+B*v*v2+D*(v-old[i]);H[i*N+i]=K+3*B*v2+D}
      }
      for(let j=0;j<2;j++){
        const {a,b,free}=muscles[j],u=x[0]*a+x[1]*b;
        const shorten=Math.max(0,Math.min(u,free)),f=tension[j];
        e+=f*(.5*shorten*shorten/free-Math.min(u,free));
        if(diff){
          const force=f*(1-shorten/free),k=u>=0&&u<free?f/free:0;
          g[0]-=force*a;g[1]-=force*b;
          H[0]+=k*a*a;H[1]+=k*a*b;H[N]+=k*b*a;H[N+1]+=k*b*b;
        }
      }
      for(const c of sites){
        const compression=c.a*x[0]+c.b*x[1]-c.gap-x[c.u]-x[c.l];
        if(compression<=0)continue;
        const f=kc*compression;
        e+=.5*f*compression;
        if(diff)for(let i=0;i<4;i++){
          const a=c.ids[i],v=c.jac[i];g[a]+=f*v;
          for(let j=0;j<4;j++)H[a*N+c.ids[j]]+=kc*v*c.jac[j];
        }
      }
      return e;
    }
    let error=Infinity,iterations=0;
    const trial=new Float64Array(N);
    for(;iterations<65;iterations++){
      const e=energy(q,true);
      error=0;
      for(let i=0;i<N;i++){
        lock[i]=i<2&&((q[i]>=travel&&g[i]<0)||(q[i]<=-travel&&g[i]>0))?1:0;
        if(!lock[i])error=Math.max(error,Math.abs(g[i]));
      }
      if(error<1e-6)break;
      const d=direction(H,g,lock);
      let accepted=false;
      for(let t=1;t>1e-12;t*=.5){
        let slope=0;
        for(let i=0;i<N;i++){
          const next=q[i]+t*d[i];
          trial[i]=i<2?Math.max(-travel,Math.min(travel,next)):next;
          slope+=g[i]*(trial[i]-q[i]);
        }
        if(slope<0&&energy(trial,false)<=e+1e-4*slope+1e-12){q.set(trial);accepted=true;break}
      }
      if(!accepted)break;
    }
    const teeth=new Map(nodes.map((node,j)=>{
      const i=j+2,d=q[i],{A,K,B,limit}=node.material,rate=dt?(d-old[i])/dt:0;
      return [node.p.number,{node,d,rate,load:0,force:K*d+B*d**3+damping[j]*(d-old[i]),
        area:A,mean:0,peak:0,contact:0,over:d>=limit,opposing:new Map()}];
    }));
    const patches=[],pairs=new Map();
    let total=0,peak=0,area=0,moment=0,rollMoment=0;
    for(const c of sites){
      const p=drive.contact*(c.a*q[0]+c.b*q[1]-c.gap-q[c.u]-q[c.l]);
      if(p<=1e-8)continue;
      const f=A*p,u=oc.top.id[c.j],l=oc.bottom.id[c.j];
      patches.push({j:c.j,p,u,l});
      total+=f;area+=A;peak=Math.max(peak,p);moment+=f*c.a;rollMoment+=f*c.b;
      for(const n of [u,l]){
        const t=teeth.get(n),other=n===u?l:u;
        t.load+=f;t.contact+=A;t.peak=Math.max(p,t.peak);
        t.opposing.set(other,(t.opposing.get(other)||0)+f);
      }
      const key=u*100+l;
      if(!pairs.has(key))pairs.set(key,{u,l,load:0,area:0,peak:0});
      const pair=pairs.get(key);pair.load+=f;pair.area+=A;pair.peak=Math.max(pair.peak,p);
    }
    for(const t of teeth.values())t.mean=t.load/t.area;
    const pulls=muscles.map((m,j)=>{
      const shortening=m.a*q[0]+m.b*q[1],f=tension[j]*Math.max(0,1-Math.max(0,shortening/m.free));
      return {...m,shortening,f,activity:activity*drive[m.key]};
    });
    const warnings=[];
    if(error>1e-4)warnings.push('未収束');
    if(sys.zero<-.001)warnings.push('初期干渉を除去');
    if(Math.abs(sys.zero)>travel)warnings.push('微小変位の範囲外');
    if(lock[0]||lock[1])warnings.push('顎の移動上限');
    if([...teeth.values()].some(t=>t.over))warnings.push('膜厚を超過');
    return {q,teeth,total,area,peak,patches,pairs:[...pairs.values()].sort((a,b)=>b.load-a.load),
      moment,rollMoment,pulls,error,iterations,warnings,activity,stop:[g[0],g[1]],sys};
  }
  const answers=new WeakMap();
  function solve(model,cycle=false){
    if(!answers.has(model))answers.set(model,{});
    const cache=answers.get(model),sys=prepare(model);
    if(!cycle)return cache.static??=solveStep(sys);
    if(!cache.cycle){
      const list=[];
      for(let i=0;i<=40;i++){
        const activation=Math.max(0,Math.min(i/8,1,(28-i)/8));
        const r=solveStep(sys,activation,list.at(-1),.05);
        r.time=i*.05;list.push(r);
      }
      cache.cycle=list;
    }
    return cache.cycle;
  }
  // Colour the actual deformed layer by the vertical traction integrated in
  // the constitutive model (elastic + viscous). Loads are not double-counted.
  const palette=[[77,152,194],[62,205,178],[234,219,111],[255,143,71],[233,65,55]];
  function heat(x){
    const t=Math.min(4,Math.max(0,4*x)),a=Math.min(3,Math.floor(t));
    return palette[a].map((v,i)=>Math.round(v+(palette[a+1][i]-v)*(t-a)));
  }
  function traction(t,i){
    const m=t.node.material;
    return m.linear[i]*(t.d+t.node.p.params.tau*t.rate)+m.cubic[i]*t.d**3;
  }
  function display(model,result,num,mode){
    const {skull,inv,pivot,zero,R}=result.sys,entry=result.teeth.get(num),rows=[];
    const single=mode==='root'||mode==='layer',tooth=entry.node.tooth;
    const cap=Math.max(1,...[...result.teeth.values()].map(t=>t.load));
    const {q}=result;
    const neckShift=t=>new V(0,t.node.p.upper?1:-1,0).transformDirection(skull).multiplyScalar(t.d);
    const center=new M().makeTranslation(...pivot.toArray());
    const jaw=skull.clone().multiply(center).multiply(new M().makeRotationZ(q[1]/R))
      .multiply(new M().makeRotationX(-(q[0]+zero)/R)).multiply(center.clone().invert()).multiply(inv);
    const placed=(source,mesh,rgb)=>({...source,mesh,rgb});
    let maximum=cap;
    if(single){
      const {node,d}=entry,{y,k,base}=node.material;
      const offset=y.clone().multiplyScalar((node.p.upper?1:-1)*d/k);
      if(mode==='root'){
        const toothMesh=tooth.dental.local.clone().translate(...offset.toArray());
        rows.push(placed(tooth,toothMesh,[254,246,222]));
      }
      const mesh=membrane(node,d,true),rgb=new Float32Array(base.count*6);
      const values=new Float64Array(base.count);
      maximum=.001;
      for(let i=0;i<base.count;i++){
        values[i]=Math.abs(traction(entry,i));maximum=Math.max(maximum,values[i]);
      }
      for(let i=0;i<base.count;i++){
        const col=heat(values[i]/maximum);rgb.set(col,i*3);rgb.set(col,(base.count+i)*3);
      }
      rows.push({...placed(node,mesh,[88,200,181]),vertexRGB:rgb});
    }else{
      for(const t of result.teeth.values()){
        const source=t.node.tooth,mesh=source.mesh.clone(),v=neckShift(t);
        if(!t.node.p.upper)mesh.applyMatrix4(jaw);
        mesh.translate(...v.toArray());
        rows.push(placed(source,mesh,heat(t.load/cap)));
      }
      if(mode==='joint'){
        const lower=model.parts.get('jaw');
        const bone=placed(lower,lower.mesh.clone().applyMatrix4(jaw),[225,205,172]);
        rows.push(bone);
        for(const id of ['Lmaxilla','Rmaxilla','Lzygomatic','Rzygomatic'])rows.push(model.parts.get(id));
        for(const pull of result.pulls){
          const r=model.parts.get(pull.id),pts=r.points.map(p=>p.clone());
          pts[pts.length-1].applyMatrix4(jaw);
          const axis=new V(...r.p.axis).transformDirection(model.frames.get(r.p.frame));
          const out=S.sections(pts,r.profile,axis,r.sides,r.p.steps,r.muscle.recipe);
          S.shapeMuscle(out,r.muscle.recipe,r.p.path.slice(0,1).map(a=>model.parts.get(a.on).mesh).concat([bone.mesh]));
          const activity=pull.activity*.01;
          rows.push({...out,p:r.p,rgb:[153+95*activity,108-54*activity,93-38*activity]});
        }
      }
    }
    return {rows,maximum,mode,num,single};
  }
  function exportRow(row){
    const {p,mesh,rgb,vertexRGB}=row;
    if(vertexRGB){
      const g=mesh.clone(),a=new Float32Array(vertexRGB.length),c=new T.Color();
      for(let i=0;i<a.length;i+=3){
        c.setRGB(vertexRGB[i]/255,vertexRGB[i+1]/255,vertexRGB[i+2]/255,T.SRGBColorSpace);
        c.toArray(a,i);
      }
      g.setAttribute('color',new T.BufferAttribute(a,3));
      return {p,g};
    }
    if(rgb&&p.tooth){
      const color='#'+rgb.map(x=>x.toString(16).padStart(2,'0')).join('');
      return {p:{...p,finish:{...p.finish,color}},g:mesh};
    }
    return {p,g:mesh};
  }
  S.bite={clipRoot,direction,support,drive,bind,membrane,solve,prepare,display,heat,traction,exportRow};
})(AltSolid,THREE,AltCAD);
