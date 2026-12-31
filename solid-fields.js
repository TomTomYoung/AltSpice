// Closed surfaces from smoothly joined / subtracted tapered ellipsoids.
// The field and mesh live in the part frame. Joint motion reuses the same samples.
(function(S,T,C){
  'use strict';
  const {check}=C,V=T.Vector3;
  const cache=new Map();
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const mix=(x,y,t)=>x+(y-x)*t;
  const clamp=x=>Math.max(0,Math.min(1,x));
  const xyz=[0,1,2];
  // A cell's crossed edges, ambiguous-face pairing and ordered loops depend
  // only on its eight sign bits. Trace them once, preserving the original
  // edge order (including ties); interpolation and diagonal choice stay local.
  const starts=[0,1,3,0,4,5,7,4,0,1,2,3],ends=[1,2,2,3,5,6,6,7,4,5,6,7];
  const axes=[0,1,0,1,0,1,0,1,2,2,2,2];
  const cells=Array.from({length:256},(_,mask)=>{
    const sides=[[0,1,2,3],[4,5,6,7],[0,9,4,8],[2,10,6,11],[3,11,7,8],[1,10,5,9]];
    const corner=[0,4,0,3,0,1],edges=[],loops=[],links=starts.map(()=>[]);
    const join=(a,b)=>{links[a].push(b);links[b].push(a)};
    for(let i=0;i<12;i++)if(((mask>>starts[i])^(mask>>ends[i]))&1)edges.push(i);
    sides.forEach((side,j)=>{
      const list=side.filter(e=>edges.includes(e));
      if(list.length===2)join(...list);
      if(list.length===4){
        if(mask&(1<<corner[j]))list.push(list.shift());
        join(list[0],list[1]);join(list[2],list[3]);
      }
    });
    let seen=0;
    for(const start of edges){
      if(seen&(1<<start))continue;
      let prev=-1,cur=start;
      const loop=[];
      do{
        check(links[cur].length===2&&!(seen&(1<<cur)),'断面の交差を確認してください。');
        loop.push(cur);seen|=1<<cur;
        const next=links[cur][0]===prev?links[cur][1]:links[cur][0];
        prev=cur;cur=next;
      }while(cur!==start);
      loops.push(loop);
    }
    return {edges,loops};
  });
  function fieldMesh({ops,step,holes,sample}){
    check(Array.isArray(ops)&&(ops.length||sample)&&ops.length<=70&&step>=.055&&step<=12,'合成形状の定義を確認してください。');
    const low=[Infinity,Infinity,Infinity],high=low.map(x=>-x);
    const terms=ops.map(o=>{
      check(Array.isArray(o)&&o.length===14&&o.every(Number.isFinite));
      const [cut,k,...v]=o;
      check((cut===1||cut===0)&&k>=0&&k<=40);
      const a=v.slice(0,3),r=v.slice(3,6),b=v.slice(6,9),s=v.slice(9);
      check([...r,...s].every(x=>x>0&&x<1000)&&[...a,...b].every(x=>Math.abs(x)<5000));
      const l=[],h=[];
      for(const i of xyz){
        l[i]=Math.min(a[i]-r[i],b[i]-s[i])-k-step*2;
        h[i]=Math.max(a[i]+r[i],b[i]+s[i])+k+step*2;
        if(!cut){low[i]=Math.min(low[i],l[i]);high[i]=Math.max(high[i],h[i])}
      }
      return {cut,k,a,r,b,s,l,h};
    });
    if(sample)for(const i of xyz){low[i]=sample.low[i];high[i]=sample.high[i]}
    const dims=low.map((x,i)=>Math.ceil((high[i]-x)/step)+2);
    const symmetric=Math.abs(low[0]+high[0])<1e-6;
    if(symmetric){
      low[0]=-(dims[0]-1)*step/2;
    }
    const [nx,ny,nz]=dims,plane=nx*ny,n=plane*nz;
    check(Number.isSafeInteger(n)&&n>0&&n<=650000,'格子の範囲を確認してください。');
    const f=new Float32Array(n).fill(1e5);
    // Visit only the padded local support of each primitive.
    for(const {cut,k,a,b,r,s,l,h} of terms){
      const [x0,y0,z0]=l.map((v,i)=>Math.max(0,Math.floor((v-low[i])/step)));
      const [x1,y1,z1]=h.map((v,i)=>Math.min(dims[i]-1,Math.ceil((v-low[i])/step)));
      const d=b.map((v,i)=>v-a[i]), weights=d.map((v,i)=>v/(r[i]+s[i])**2);
      const denom=dot(d,weights)||1;
      const [u,v,w]=weights.map(x=>x/denom);
      for(let z=z0;z<=z1;z++)for(let y=y0;y<=y1;y++){
        const Z=low[2]+z*step-a[2],Y=low[1]+y*step-a[1],base=Y*v+Z*w;
        let i=z*plane+y*nx+x0;
        for(let x=x0;x<=x1;x++,i++){
          const X=low[0]+x*step-a[0],t=clamp(X*u+base);
          const rx=mix(r[0],s[0],t),ry=mix(r[1],s[1],t),rz=mix(r[2],s[2],t);
          const p=(X-t*d[0])/rx,q=(Y-t*d[1])/ry,j=(Z-t*d[2])/rz;
          const dist=(Math.sqrt(p*p+q*q+j*j)-1)*Math.min(rx,ry,rz);
          const prev=cut?-f[i]:f[i];
          const delta=Math.max(0,k-Math.abs(prev-dist));
          const val=Math.min(prev,dist)-(k?delta*delta/(4*k):0);
          f[i]=cut?-val:val;
        }
      }
    }
    if(sample){
      let i=0;
      for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)
        f[i++]=sample.at(low[0]+step*x,low[1]+step*y,low[2]+step*z,x,z);
    }
    // One crossing per grid edge. Trace loops on the six faces of each cell.
    // On a checkerboard face, both neighbouring cells pair around negative corners.
    const offsets=[0,1,nx+1,nx,plane,plane+1,plane+nx+1,plane+nx];
    const points=[],indices=[],shared=new Int32Array(n*3).fill(-1);
    const crossing=new Int32Array(12),loop=new Int32Array(12);
    const a=new V(),b=new V(),c=new V(),mid=new V();
    for(let z=0;z<nz-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
      const base=z*plane+y*nx+x;
      const mask=(f[base]<0)|((f[base+1]<0)<<1)|((f[base+nx+1]<0)<<2)|((f[base+nx]<0)<<3)|
        ((f[base+plane]<0)<<4)|((f[base+plane+1]<0)<<5)|((f[base+plane+nx+1]<0)<<6)|((f[base+plane+nx]<0)<<7);
      if(mask===0||mask===255)continue;
      const {edges,loops}=cells[mask];
      for(let j=0;j<edges.length;j++){
        const e=edges[j],start=starts[e],k=base+offsets[start],axis=axes[e],slot=3*k+axis;
        if(shared[slot]<0){
          const val=f[k],fraction=Math.max(.001,Math.min(.999,val/(val-f[base+offsets[ends[e]]])));
          shared[slot]=points.length/3;
          points.push(low[0]+step*(x+((start^(start>>1))&1)+(axis===0?fraction:0)),
            low[1]+step*(y+((start>>1)&1)+(axis===1?fraction:0)),
            low[2]+step*(z+(start>>2)+(axis===2?fraction:0)));
        }
        crossing[e]=shared[slot];
      }
      for(let q=0;q<loops.length;q++){
        const path=loops[q],start=path[0],len=path.length;
        a.fromArray(points,3*crossing[start]);
        b.fromArray(points,3*crossing[path[1]]);
        c.fromArray(points,3*crossing[path[len-1]]);
        const normal=b.sub(a).cross(c.sub(a)).getComponent(axes[start]);
        const reverse=(normal>0)!==!!(mask&(1<<starts[start]));
        for(let i=0;i<len;i++)loop[i]=crossing[path[reverse?len-1-i:i]];
        if(len===3)indices.push(loop[0],loop[1],loop[2]);
        else if(!symmetric&&len===4){
          const i=loop[0],j=loop[1],k=loop[2],l=loop[3];
          const d=a.fromArray(points,i*3).distanceToSquared(b.fromArray(points,k*3));
          if(d<a.fromArray(points,j*3).distanceToSquared(b.fromArray(points,l*3)))
            indices.push(i,j,k,i,k,l);
          else indices.push(i,j,l,l,j,k);
        }else{
          mid.set(0,0,0);
          for(let i=0;i<len;i++)mid.add(a.fromArray(points,3*loop[i]));
          const id=points.length/3;
          mid.divideScalar(len);
          points.push(mid.x,mid.y,mid.z);
          for(let i=0;i<len;i++)indices.push(id,loop[i],loop[(i+1)%len]);
        }
      }
    }
    check(indices.length>0&&indices.length<=540000,'合成形状の面数を確認してください。');
    // The construction must yield one connected closed surface with the intended
    // through holes. Refuse combinations that split a process or puncture a plate.
    if(holes!=null){
      const link=new Int32Array(points.length/3).fill(-1);
      let pieces=link.length;
      function root(i){
        while(link[i]>=0){
          if(link[link[i]]>=0)link[i]=link[link[i]];
          i=link[i];
        }
        return i;
      }
      for(let i=0;i<indices.length;i+=3)for(let j=1;j<3;j++){
        let a=root(indices[i]),b=root(indices[i+j]);
        if(a===b)continue;
        if(link[a]>link[b])[a,b]=[b,a];
        link[a]+=link[b];link[b]=a;pieces--;
      }
      check(pieces===1&&link.length-indices.length/6===2-2*holes,
        'この組み合わせでは部品が分離するか、孔の数が変わります。寸法を調整してください。');
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(indices);
    // Two mild passes on shared vertices, preserving the topology of through holes.
    const pos=g.attributes.position.array,tmp=new Float32Array(pos.length),count=new Uint16Array(pos.length/3);
    for(const amount of [.45,.34]){
      tmp.fill(0);count.fill(0);
      for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
        const a=indices[i+j],b=indices[i+(j+1)%3];
        count[a]++;
        for(let k=0;k<3;k++)tmp[a*3+k]+=pos[b*3+k];
      }
      for(let j=0;j<pos.length;j++)pos[j]=mix(pos[j],tmp[j]/count[Math.floor(j/3)],amount);
    }
    g.computeBoundingBox();
    return g;
  }

  // Indexed surfaces produced here have contiguous Float32 coordinates.
  // Match the triangle accumulation order and rounding of THREE r160.
  function fieldNormals(g){
    const pos=g.attributes.position.array,ix=g.index.array;
    if(!g.attributes.normal)g.setAttribute('normal',new T.BufferAttribute(new Float32Array(pos.length),3));
    const out=g.attributes.normal.array;
    out.fill(0);
    for(let i=0;i<ix.length;i+=3){
      const a=3*ix[i],b=3*ix[i+1],c=3*ix[i+2];
      const x=pos[c]-pos[b],y=pos[c+1]-pos[b+1],z=pos[c+2]-pos[b+2];
      const u=pos[a]-pos[b],v=pos[a+1]-pos[b+1],w=pos[a+2]-pos[b+2];
      const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
      out[a]+=nx;out[a+1]+=ny;out[a+2]+=nz;
      out[b]+=nx;out[b+1]+=ny;out[b+2]+=nz;
      out[c]+=nx;out[c+1]+=ny;out[c+2]+=nz;
    }
    for(let i=0;i<out.length;i+=3){
      const x=out[i],y=out[i+1],z=out[i+2],m=1/(Math.sqrt(x*x+y*y+z*z)||1);
      out[i]=x*m;out[i+1]=y*m;out[i+2]=z*m;
    }
    g.attributes.normal.needsUpdate=true;
  }

  // Use the closest point on the finished part, including cut and blended areas.
  function nearest(g,point){
    const p=g.attributes.position,ii=g.index.array,t=new T.Triangle(),out=new V(),q=new V();
    let min=Infinity;
    const coords=p.array,{x,y,z}=point;
    for(let i=0;i<ii.length;i+=3){
      // Reject only triangles whose bounding box is already farther than
      // the best point. Preserve the original order when distances tie.
      const a=ii[i]*3,b=ii[i+1]*3,c=ii[i+2]*3;
      const dx=Math.max(0,Math.min(coords[a],coords[b],coords[c])-x,x-Math.max(coords[a],coords[b],coords[c]));
      if(dx*dx>min)continue;
      const dy=Math.max(0,Math.min(coords[a+1],coords[b+1],coords[c+1])-y,y-Math.max(coords[a+1],coords[b+1],coords[c+1]));
      if(dx*dx+dy*dy>min)continue;
      const dz=Math.max(0,Math.min(coords[a+2],coords[b+2],coords[c+2])-z,z-Math.max(coords[a+2],coords[b+2],coords[c+2]));
      if(dx*dx+dy*dy+dz*dz>min)continue;
      t.a.fromBufferAttribute(p,ii[i]);t.b.fromBufferAttribute(p,ii[i+1]);t.c.fromBufferAttribute(p,ii[i+2]);
      t.closestPointToPoint(point,q);
      const d=q.distanceToSquared(point);
      if(d<min){min=d;out.copy(q)}
    }
    return out;
  }
  // The vault is shared by the frontal, parietal, temporal and occipital
  // plates. Use continuous offsets in anatomical space on both sides of
  // the bone wall, before rotation into the assembly. Units are mm.
  function cranialContour({crown,slope,temple,eminence,rear,nape,inion}){
    check([crown,slope,temple,eminence,rear,nape,inion].every(x=>Number.isFinite(x)&&Math.abs(x)<=30));
    const ramp=(x,a,b)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)};
    const bell=(x,c,w)=>Math.exp(-(((x-c)/w)**2));
    return (x,y,z)=>{
      const lat=Math.abs(x),sign=Math.sign(x);
      const upper=ramp(y,70,118),front=ramp(z,0,78),back=ramp(-z,30,95);
      // A high, broad crown falls away at the temples. The parietal boss
      // lies behind the ear, distinct from the narrower frontal squama.
      const side=ramp(lat,25,77),fossa=bell(y,96,36)*bell(z,26,62);
      const line=bell(y,134-.009*(z-10)**2,6)*bell(z,12,64);
      const lateral=side*(-temple*fossa-4*front*upper
        +eminence*bell(y,140,35)*bell(z,-36,35)+.9*line);
      const X=x+sign*lateral+x*.071*ramp(y,143,192);
      // Tuck in the central vault and shift the vertex posteriorly.
      const flat=Math.max(0,y-158);
      const Y=y-crown*(flat<=44?(flat/44)**2:1+(flat-44)/22)
        -front*2.5*ramp(y,122,183)+back*5*bell(y,53,26)
        +front*2*bell(lat,32,15)*bell(y,94,13)-5*bell(y,18,14)*ramp(-z,30,70);
      const brow=bell(y,100,8)*bell(lat,24,22);
      const forehead=front*(1.2*brow+2*bell(lat,30,17)*bell(y,144,20)
        +4*ramp(lat,12,49)*bell(y,128,40)-4.5*ramp(y,88,122)-2*ramp(y,97,156));
      const crest=inion*bell(y,78-.009*x*x,6)*(.68*bell(x,0,15)+.29);
      const Z=z+forehead-slope*ramp(y,112,197)*ramp(z,-55,62)
        -rear*back*bell(y,118,54)+back*(nape*(1-ramp(y,26,91))-crest);
      return [X,Y,Z];
    };
  }
  // In the facial skeleton the nasal bones meet on a ridge. Drop their outer
  // edges into the maxilla, flatten the infraorbital plane and taper the chin.
  function facialContour({part}){
    const ramp=(x,a,b)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)};
    const bell=(x,c,w)=>Math.exp(-(((x-c)/w)**2));
    if(part==='nasal')return (x,y,z)=>{
      const tip=ramp(88-y,0,28);
      return [x*(.84+.22*tip),y+tip*(x*.46-1),
        88+(z-88)*.67+(3.6-.83*x)*(.8+tip*.85)+tip*1.5];
    };
    if(part==='maxilla')return (x,y,z)=>{
      const mid=bell(y,39,13)*ramp(z,58,86),lower=ramp(30-y,0,22);
      const bridge=bell(x,11,9)*ramp(y,49,69);
      return [x+bridge*1.8-2.6*mid*bell(x,35,16),
        y+mid*1.8+7*ramp(38-y,0,33),
        z+3*lower*ramp(z,48,79)-mid*4-bridge*5];
    };
    if(part==='zygomatic')return (x,y,z)=>{
      const cheek=ramp(z,37,65);
      return [x+cheek*(2.8*bell(y,57,11)-2*ramp(y,72,93)),
        y-3.3*cheek*bell(x,49,11)*ramp(67-y,0,17),
        z+cheek*(2.6-ramp(x,42,64)*5)];
    };
    check(part==='jaw');
    return (x,y,z)=>{
      const lat=Math.abs(x),chin=ramp(z,48,83);
      const angle=bell(z,28,14)*bell(y,0,18);
      return [x*(1-.17*chin+.025*angle),y+3*bell(lat,31,13)*chin-3*angle
        +(y< -17?(-17-y)*.42:0)-ramp(39-y,0,31)*(11+9*ramp(76-z,0,39)),z-chin*(4+2.5*bell(y,-8,5))-4*angle];
    };
  }
  function shapeSections(row,recipe,matrix){
    const {field,reference,side=1,origin,params,widthSide=side}=recipe;
    check(Array.isArray(origin)&&origin.length===3&&origin.every(Number.isFinite)&&
      (side===1||side===-1)&&params&&Object.values(params).every(Number.isFinite));
    const {bend=0,depthBend=0,turn=0,full=2,ridge=0,wide=100,thick=100}=params;
    const place=matrix.clone().multiply(new T.Matrix4().makeTranslation(...origin))
      .multiply(new T.Matrix4().makeScale(side,1,1));
    const inverse=place.clone().invert(), initial=row.surface;
    if(field){
      const detail=recipe.detail;
      const key=JSON.stringify([field,recipe.ends]);
      if(!cache.has(key)){
        if(cache.size>=160)cache.delete(cache.keys().next().value);
        const base=S.ends.shape(field.atlas?S.skull.mesh(field):fieldMesh(field),recipe.ends,field.step);
        // The normals of the undeformed surface were used by ends.shape.
        // Every posed copy recomputes its own normals after deformation.
        base.deleteAttribute('normal');
        cache.set(key,base);
      }
      const raw=cache.get(key),g=raw.clone(),a=g.attributes.position;
      const bounds=raw.boundingBox,extent=bounds.max.y-bounds.min.y;
      check(Array.isArray(reference)&&reference.length>=2&&reference.length<=40);
      const coords=row.points.map(p=>p.clone().applyMatrix4(inverse));
      // In the generic solid editor an edited rail displaces the original solid.
      let railShift;
      if(recipe.rail&&!detail?.follow){
        check(Array.isArray(recipe.rail)&&recipe.rail.length>=2&&recipe.rail.length<=48);
        const base=recipe.rail.map(a=>{
          check(Array.isArray(a)&&a.length===3&&a.every(Number.isFinite));
          return new V(...a).applyMatrix4(inverse);
        });
        const line=ps=>ps.length===2?new T.LineCurve3(...ps):new T.CatmullRomCurve3(ps);
        const old=line(base),edited=line(coords);
        railShift=t=>edited.getPointAt(t).sub(old.getPointAt(t));
      }
      // Apply edits to the base drawing after the solid operations. Use the
      // reference centreline as the pivot for transverse scale and twist.
      const first=coords[0],last=coords.at(-1);
      const original=S.sectionCurve(reference),map=[];
      for(let i=0;i<=128;i++){
        const t=i/128,p=row.interpolate(t);
        const base=original(t);
        const sx=p[0]/base[0]*wide/100,sz=p[1]/base[1]*thick/100;
        const x=mix(first.x,last.x,t),z=mix(first.z,last.z,t),b=4*t*(1-t),angle=turn*t*Math.PI/180;
        const delta=railShift?railShift(t):new V();
        map.push([sx,sz,x,z,b*bend+delta.x,b*depthBend+delta.z,Math.sin(angle),Math.cos(angle),delta.y]);
      }
      const guides=row.rings;
      const sameSection=row.profile.length===reference.length&&row.profile.every((p,i)=>p.every((v,j)=>v===reference[i][j]));
      const guideX=new V(),guideZ=new V();
      // Develop a detailed straight pattern along the transported drawing frame.
      // Its local -Y runs from the root to the tip, +X across the first axis.
      function detailPoint(X,Y,Z){
        const {follow,scale=1,round=2}=detail;
        const t=clamp(follow?-Y/follow:(bounds.max.y-Y)/extent);
        const h=4*t*(1-t),section=row.interpolate(t),base=sameSection?section:original(t);
        let corr=1;
        if(round!==full||ridge){
          const angle=Math.atan2(Z,X);
          corr+=(round-full)*.038*Math.cos(4*angle);
          corr+=ridge*.01*h*Math.sin(3*angle);
        }
        const a=X*corr*scale*wide*.01*section[0]/base[0];
        const b=Z*corr*scale*thick*.01*section[1]/base[1];
        const rad=t*turn*Math.PI/180;
        const x=h*bend+a*Math.cos(rad)-b*Math.sin(rad);
        const z=h*depthBend+b*Math.cos(rad)+a*Math.sin(rad);
        if(!follow){
          if(!railShift)return new V(x,Y*scale,z).applyMatrix4(place);
          const shift=railShift(t);
          return new V(x+shift.x,Y*scale+shift.y,z+shift.z).applyMatrix4(place);
        }
        const j=Math.max(1,guides.findIndex(r=>r.t>=t));
        const g=guides[j-1],q=guides[j],u=(t-g.t)/(q.t-g.t);
        const ux=guideX.copy(g.x).lerp(q.x,u).normalize(),uz=guideZ.copy(g.y).lerp(q.y,u).normalize();
        const pos=g.center.clone().lerp(q.center,u);
        if(Y>0||Y< -follow)pos.addScaledVector(ux.clone().cross(uz),-(Y+t*follow));
        return pos.addScaledVector(ux,x*widthSide).addScaledVector(uz,z*widthSide*side);
      }
      function deform(X,y,Z){
        const t=clamp((bounds.max.y-y)/extent)*128;
        const k=Math.min(127,Math.floor(t)),u=t-k;
        const lo=map[k],hi=map[k+1],v=j=>mix(lo[j],hi[j],u);
        const cx=recipe.face?.part==='jaw'?0:v(2),cz=v(3),x=(X-cx)*v(0),z=(Z-cz)*v(1);
        return [cx+v(4)+v(7)*x+v(6)*z,y+v(8),cz+v(5)+v(7)*z-v(6)*x];
      }
      if(detail)check(Number.isFinite(detail.scale)&&detail.scale>0&&detail.scale<10&&
        Number.isFinite(detail.round)&&Number.isFinite(detail.follow)&&detail.follow>=0);
      const basis=detail?detailPoint:(...q)=>new V(...deform(...q)).applyMatrix4(place);
      let mapPoint=basis;
      if(recipe.vault||recipe.face){
        const scale=(recipe.vault||recipe.face).scale;
        check(Number.isFinite(scale)&&scale>=.85&&scale<=1.15);
        const warp=field.atlas?(recipe.vault?S.skull.contour(recipe.vault):(...q)=>q)
          :recipe.vault?cranialContour(recipe.vault):facialContour(recipe.face),k=detail?1:scale;
        const [cx,cy,cz]=[side*origin[0]/scale,origin[1]/scale,origin[2]/scale];
        mapPoint=(x,y,z)=>{
          const [a,b,c]=warp(cx+x/k,cy+y/k,cz+z/k);
          return basis((a-cx)*k,(b-cy)*k,(c-cz)*k);
        };
      }
      // The neck coordinates are already in the contoured jaw. Use the same
      // section scaling and twist as the alveolar process to move the socket.
      if(['jaw','maxilla'].includes(recipe.face?.part)){
        const local=matrix.clone().invert(),scale=detail?.scale||1;
        row.socket=point=>{
          const q=point.clone().applyMatrix4(matrix).applyMatrix4(inverse).divideScalar(scale);
          return basis(q.x,q.y,q.z).applyMatrix4(local);
        };
      }
      if(field.atlas&&recipe.sitesLocal)row.sitePoints=recipe.sitesLocal.map(pt=>mapPoint(...pt));
      if(recipe.ends)S.ends.orient(row,g,mapPoint);
      for(let i=0;i<a.count;i++){
        const pt=mapPoint(a.getX(i),a.getY(i),a.getZ(i));
        a.setXYZ(i,pt.x,pt.y,pt.z);
      }
      row.landmarks=(recipe.marks||[]).map(({name,point})=>({name,point:mapPoint(...point)}));
      if(side<0){
        const ix=g.index.array;
        for(let i=0;i<ix.length;i+=3)[ix[i],ix[i+1]]=[ix[i+1],ix[i]];
      }
      fieldNormals(g);g.computeBoundingBox();
      row.mesh.dispose();row.mesh=g;
      const anchors=new Map();
      row.surface=(t,angle)=>{
        const key=t+','+angle;
        if(!anchors.has(key)){
          if(anchors.size>=48)anchors.clear();
          anchors.set(key,nearest(g,initial(t,angle)));
        }
        return anchors.get(key).clone();
      };
    }else{
      const attr=row.mesh.attributes.position;
      const signedPow=x=>Math.sign(x)*Math.abs(x)**(2/full);
      const shift=new V();
      row.rings.forEach((r,j)=>{
        const u=r.t,b=4*u*(1-u),theta=turn*u*Math.PI/180*side;
        const cs=Math.cos(theta),sn=Math.sin(theta);
        shift.copy(r.x).multiplyScalar(b*bend*widthSide).addScaledVector(r.y,b*depthBend*widthSide*side);
        for(let i=0;i<row.sides;i++){
          const a=i*2*Math.PI/row.sides;
          const extra=1+ridge*.01*b*Math.cos(3*(a-Math.PI/2))*widthSide*side;
          const x=signedPow(Math.cos(a))*r.w*wide/200*extra;
          const y=signedPow(Math.sin(a))*r.h*thick/200*extra;
          const q=r.center.clone().add(shift).addScaledVector(r.x,x*cs-y*sn).addScaledVector(r.y,x*sn+y*cs);
          attr.setXYZ(r.start+i,q.x,q.y,q.z);
        }
      });
      row.mesh.computeVertexNormals();row.mesh.computeBoundingBox();
    }
  }
  Object.assign(S,{shapeSections,fieldMesh,fieldNormals,nearest});
})(AltSolid,THREE,AltCAD);
