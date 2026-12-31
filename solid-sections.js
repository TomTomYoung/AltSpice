// Multi-section sweeps and frame/attachment dependencies. Coordinates in mm, angles in degrees.
(function (S, T, C) {
  'use strict';
  const { check } = C, { Vector3: V, Matrix4: M } = T;
  const deg = Math.PI / 180;
  const vec = a => new V(...a);
  const idOK = k => typeof k === 'string' && /^[\p{L}\d_.-]{1,80}$/u.test(k);

  // Width and depth are independent full diameters. Monotone Hermite slopes
  // preserve the extrema drawn by the designer even at very thin ends.
  function curves(profile) {
    check(Array.isArray(profile) && profile.length >= 2 && profile.length <= 40,
      '断面は2〜40か所です。');
    profile.forEach((a, i) => {
      check(a.length === 3 && a.every(Number.isFinite) && a[1] > 0 && a[2] > 0 &&
        Math.max(a[1], a[2]) <= 2000 && (!i || a[0] - profile[i - 1][0] >= 1e-5),
        '断面位置は昇順で、幅と厚さは正の値で指定してください。');
    });
    check(profile[0][0] === 0 && profile.at(-1)[0] === 1, '両端の断面が必要です。');
    const tangents = [1, 2].map(k => {
      const slopes = profile.slice(1).map((p,i) => (p[k]-profile[i][k])/(p[0]-profile[i][0]));
      return profile.map((_, i) => {
        const a = slopes[i-1], b = slopes[i];
        if (!i) return b;
        if (i === slopes.length) return a;
        return a*b > 0 ? 2*a*b/(a+b) : 0;
      });
    });
    return t => {
      const j = Math.max(1, profile.findIndex(p => p[0] >= t)), a = profile[j-1], b = profile[j];
      const h = b[0]-a[0], u = (t-a[0])/h;
      return tangents.map((m,i) => a[i+1] + (b[i+1]-a[i+1])*u*u*(3-2*u)
        + h*u*(1-u)*((1-u)*m[j-1]-u*m[j]));
    };
  }

  // Rotation-minimising frame. Stations are fractions of centreline arc length.
  function sections(points, profile, axis, sides = 16, steps = 20, muscle) {
    const interpolate = curves(profile);
    check(points.length >= 2 && points.length <= 48 &&
      points.every((p,i) => p.toArray().every(Number.isFinite) && (!i || p.distanceTo(points[i-1]) > 1e-5)),
      '経路の重複点または座標を確認してください。');
    check(Number.isInteger(sides) && sides >= 6 && sides <= 48 &&
      Number.isInteger(steps) && steps >= 2 && steps <= 96, '断面の分割数を確認してください。');
    const line = points.length === 2 ? new T.LineCurve3(...points) : new T.CatmullRomCurve3(points);
    line.arcLengthDivisions = Math.max(32,points.length*18);
    const length = line.getLength();
    check(Number.isFinite(length) && length > .001, '経路が短すぎます。');
    const times = profile.map(p=>p[0]);
    for (let i=1; i<steps; i++) if (!times.some(t=>Math.abs(t-i/steps)<1e-5)) times.push(i/steps);
    if(muscle)for(const t of S.muscleStations(muscle,length))
      if(t>0&&t<1&&!times.some(u=>Math.abs(u-t)<1e-6))times.push(t);
    times.sort((a,b)=>a-b);
    const pos=[], index=[], rings=[];
    let x = axis.clone(), prev;
    for (const t of times) {
      const center=line.getPointAt(t), tangent=line.getTangentAt(t);
      if (prev) x.applyQuaternion(new T.Quaternion().setFromUnitVectors(prev,tangent));
      x.addScaledVector(tangent,-x.dot(tangent));
      if (x.lengthSq()<1e-8) x.crossVectors(tangent,Math.abs(tangent.z)<.8 ? new V(0,0,1) : new V(0,1,0));
      x.normalize();
      const y = new V().crossVectors(tangent,x).normalize();
      const [w,h] = interpolate(t);
      const start = pos.length/3;
      rings.push({t,center,x:x.clone(),y,w,h,start});
      for (let i=0;i<sides;i++) {
        const a = i*2*Math.PI/sides;
        const p=center.clone().addScaledVector(x,w*.5*Math.cos(a)).addScaledVector(y,h*.5*Math.sin(a));
        pos.push(p.x,p.y,p.z);
        if (prev) {
          const c=start+i,d=start+(i+1)%sides;
          // Alternate diagonals so a reflected strip has the same triangulation.
          if (i%2) index.push(c-sides,d-sides,d,c-sides,d,c);
          else index.push(c-sides,d-sides,c,c,d-sides,d);
        }
      }
      prev=tangent;
    }
    for (const end of [0,1]) {
      const ring=rings[end?rings.length-1:0], c=pos.length/3;
      pos.push(...ring.center.toArray());
      for (let i=0;i<sides;i++) {
        const a=ring.start+i,b=ring.start+(i+1)%sides;
        index.push(c,end?a:b,end?b:a);
      }
    }
    const mesh = new T.BufferGeometry();
    mesh.setAttribute('position', new T.Float32BufferAttribute(pos,3));
    mesh.setIndex(index);
    mesh.computeVertexNormals();
    mesh.computeBoundingBox();

    // Interpolate on the actual two-triangle strip, not on an ideal cylinder.
    function surface(t, angle) {
      check(Number.isFinite(t) && t>=0 && t<=1 && Number.isFinite(angle), '付着点の位置と角度を確認してください。');
      const j=Math.max(1,times.findIndex(u=>u>=t));
      const u=(t-times[j-1])/(times[j]-times[j-1]);
      const a=((angle%360+360)%360)/360*sides, i=Math.floor(a), v=a-i;
      const point=(r,k)=>new V().fromBufferAttribute(mesh.attributes.position,rings[r].start+k%sides);
      const b=point(j-1,i+1),c=point(j,i);
      if (i%2) {
        const a=point(j-1,i), d=point(j,i+1);
        if (v>=u) return a.multiplyScalar(1-v).addScaledVector(b,v-u).addScaledVector(d,u);
        return a.multiplyScalar(1-u).addScaledVector(c,u-v).addScaledVector(d,v);
      }
      if (u+v<=1) return point(j-1,i).multiplyScalar(1-u-v).addScaledVector(b,v).addScaledVector(c,u);
      return point(j,i+1).multiplyScalar(u+v-1).addScaledVector(b,1-u).addScaledVector(c,1-v);
    }
    return {mesh, rings, length, surface, interpolate, points, profile, sides};
  }

  function buildSections(doc,reusable,defer) {
    check(doc?.format==='AltSpice-Sections-1' && Array.isArray(doc.frames) && doc.frames.length<=256 &&
      Array.isArray(doc.parts) && doc.parts.length<=800, '断面組立の形式を確認してください。');
    const { evaluate }=S.parameters(doc.params);
    const triple=a=>{
      check(Array.isArray(a) && a.length===3,'座標には3成分が必要です。');
      return a.map(evaluate);
    };
    const source=new Map(), resolved=new Map(), visiting=new Set();
    for (const [kind,items] of [['frame',doc.frames],['part',doc.parts]]) for(const n of items) {
      check(idOK(n.id) && !source.has(n.id),'ノード名が不正または重複しています。');
      source.set(n.id,{kind,n});
    }
    const graph=new Map(),rest=new Map();
    // Reuse posed bone surface evaluations. A rigid inverse followed by the
    // neutral transform gives the same attachment in the unposed skeleton.
    for(const f of doc.restFrames||[]){
      const m=new M().makeRotationFromEuler(new T.Euler(...triple(f.rotation).map(v=>v*deg),'YXZ'))
        .setPosition(...triple(f.origin));
      if(f.parent!=null)m.premultiply(rest.get(f.parent));
      rest.set(f.id,m);
    }
    function solve(id,expected) {
      const entry=source.get(id);
      check(entry?.kind===expected,'参照先が見つかりません　'+id);
      if (resolved.has(id)) return resolved.get(id);
      check(!visiting.has(id) && visiting.size<100,'ノードの循環参照または階層過多　'+id);
      visiting.add(id);
      const {n,kind}=entry, deps=new Set();
      const get=(k,type='frame')=>{deps.add(k);return solve(k,type)};
      let obj;
      if(kind==='frame'){
        obj=new M().makeRotationFromEuler(new T.Euler(...triple(n.rotation||[0,0,0]).map(v=>v*deg),'YXZ'))
          .setPosition(...triple(n.origin));
        if(n.parent!=null) obj.premultiply(get(n.parent));
      } else {
        check(Array.isArray(n.path) && n.path.length<=48 && Array.isArray(n.profile) && n.profile.length<=40);
        const m=get(n.frame);
        const points=n.path.map(p=>{
          if(p.on!=null) return get(p.on,'part').surface(evaluate(p.t),evaluate(p.angle));
          return vec(triple(p.point||p)).applyMatrix4(p.frame ? get(p.frame) : m);
        });
        const axis=vec(triple(n.axis||[1,0,0])).transformDirection(m);
        const profile=n.profile.map(triple);
        let recipe,bones;
        if(n.muscle){
          bones=[n.path[0],n.path.at(-1)].map(a=>get(a.on,'part').mesh);
          const neutral=!rest.size?points:points.map((point,i)=>{
            const a=n.path[i],frame=a.on?get(a.on,'part').p.frame:a.frame||n.frame;
            return point.clone().applyMatrix4(solve(frame,'frame').clone().invert()).applyMatrix4(rest.get(frame));
          });
          const line=new T.CatmullRomCurve3(neutral);
          line.arcLengthDivisions=Math.max(32,points.length*18);
          recipe={...n.muscle,rest:line.getLength(),color:n.finish.color,hand:n.axis[0]?n.muscle.side:1};
        }
        let tooth;
        if(n.tooth){
          const bone=get(n.tooth.parent,'part'),mat=new M().fromArray(n.tooth.matrix);
          const seat=new V().setFromMatrixPosition(mat),offset=bone.socket(seat).sub(seat);
          for(const point of points)point.add(offset.clone().applyMatrix4(m).sub(new V().setFromMatrixPosition(m)));
          tooth={...n.tooth,matrix:mat.setPosition(seat.add(offset)).toArray()};
        }
        const key=reusable&&(n.sculpt||recipe||tooth)?JSON.stringify([tooth,n.sculpt,points,profile,axis,m.elements,n.sides,n.steps,
          recipe,bones?.map(g=>g.uuid)]):null;
        const last=key&&reusable.get(id);
        if(last&&last.key===key) obj={...last.row,p:n};
        else{
          obj=sections(points,profile,axis,n.sides,n.steps,recipe);
          if(recipe)S.shapeMuscle(obj,recipe,bones);
          if(tooth)S.teeth.shape(obj,tooth,m);
          if(n.sculpt) S.shapeSections(obj,n.sculpt,m);
          obj.p=n;
          if(key) reusable.set(id,{key,row:obj});
        }
      }
      graph.set(id,[...deps]);
      visiting.delete(id);
      resolved.set(id,obj);
      return obj;
    }
    const frames=new Map(doc.frames.map(f=>[f.id,solve(f.id,'frame')]));
    // For the built-in viewer only, keep off-screen part metadata available
    // in the tree without triangulating the rest of the body. On first use,
    // populate the same row in place, so selection and export retain identity.
    // Imported documents and the ordinary assembly API remain eager.
    function rowFor(n){
      if(!defer?.(n)||resolved.has(n.id))return solve(n.id,'part');
      const deps=new Set([n.frame,...n.path.map(q=>q.on||q.frame||n.frame)]);
      if(n.tooth)deps.add(n.tooth.parent);
      graph.set(n.id,[...deps]);
      let ready=false;
      function materialize(target){
        if(!ready){Object.assign(target,solve(n.id,'part'));ready=true}
        return target;
      }
      return new Proxy({p:n},{
        get(t,k){return (k==='p'?t:materialize(t))[k]},
        has(t,k){return k in materialize(t)},
        set(t,k,v){return Reflect.set(materialize(t),k,v)},
        ownKeys(t){return Reflect.ownKeys(materialize(t))},
        getOwnPropertyDescriptor(t,k){return Reflect.getOwnPropertyDescriptor(materialize(t),k)}
      });
    }
    const rows=doc.parts.map(rowFor);
    // Keep shared vertex normals for interactive rendering. Expand only at export.
    const exportRows=(list=rows)=>list.map(r=>({p:r.p,g:r.mesh.toNonIndexed(),landmarks:r.landmarks,muscle:r.muscle,dental:r.dental}));
    return {frames,rows,graph,parts:new Map(rows.map(r=>[r.p.id,r])),exportRows};
  }
  // A re-editable source drawing. X encodes arc length. The two ordinate
  // heights above their baselines are full diameters, before assembly scaling.
  function sectionSheet(row) {
    const d=C.empty(), {p,length}=row, profile=p.drawing||row.profile;
    const span=Math.max(...profile.flatMap(([,w,h])=>[w,h]));
    d.paper='A3';
    d.scale=Math.max(.05,Math.ceil(100*Math.max(length/331,span/93))/100);
    d.grid=Math.max(.01,d.scale);
    d.layers[0].name='幅'; d.layers[0].color='#06756d';
    d.layers[1].name='厚さ'; d.layers[1].color='#316697';
    d.layers[2].locked=d.layers[3].locked=true;
    const s=d.scale, x=43*s;
    const text=(x,y,str,size=4)=>C.insert(d,{k:'text',p:[[x*s,y*s]],text:str,size:size*s,layer:3});
    text(14,14,'AltSpice   /   '+p.name+'    断面原図',5);
    text(14,24,'折れ線の各頂点を上下に動かすと直径が変わります。上下の図で同じ位置の頂点は X 座標をそろえます。');
    const tracks=[142,268].map((level,i)=>{
      const y=level*s;
      text(13,level-50,i?'厚さ':'幅',5);
      const base=C.insert(d,{k:'line',layer:2,p:[[x,y],[x+length,y]]});
      const points=profile.map(a=>[x+a[0]*length,y-a[i+1]]);
      for (const [u,v] of points) C.insert(d,{k:'line',layer:3,p:[[u,y],[u,v]],width:.11});
      const line=C.insert(d,{k:'poly',layer:i,p:points,width:.55});
      return [base.id,line.id];
    });
    text(14,286,'mm   /   中心線長 '+C.fmt(length)+'   /   始端 0 %  →  終端 100 %   /   全体倍率を掛ける前の直径');
    d.sectionSource={version:1,part:p.id,tracks};
    return C.valid(d);
  }
  function readSectionSheet(d,id){
    C.valid(d);
    const meta=d.sectionSource;
    check(meta?.version===1&&meta.part===id&&Array.isArray(meta.tracks)&&meta.tracks.length===2,
      '選択部品と同じ断面原図の CAD JSON を開いてください。');
    const tracks=meta.tracks.map(([base,line])=>{
      const a=d.items.find(e=>e.id===base), b=d.items.find(e=>e.id===line);
      check(a?.k==='line'&&b?.k==='poly'&&!b.closed&&b.p.length<=40,'基準線と折れ線を残してください。');
      const [[x,y],[x2,y2]]=a.p;
      check(x2>x&&y2===y,'基準線を水平に戻してください。');
      return b.p.map(([u,v])=>[(u-x)/(x2-x),y-v]);
    });
    check(tracks[0].length===tracks[1].length,'幅と厚さの頂点数をそろえてください。');
    const profile=tracks[0].map(([t,w],i)=>{
      const [u,h]=tracks[1][i];
      check(Math.abs(t-u)<1e-6,'幅と厚さの断面位置が一致しません。');
      return [+(t.toFixed(8)),+w.toFixed(6),+h.toFixed(6)];
    });
    curves(profile);
    return profile;
  }
  // Transfer the evaluated centreline and diameters as one ordinary, editable part.
  // The standard solid editor places the origin at the bounding-box centre.
  function sectionPart(model,id) {
    const r=model.parts.get(id), n=r.p;
    const p=S.part('sections',1);
    p.name=n.name;
    p.profile=r.profile.map(a=>a.join(',')).join(' ');
    p.path=r.points.map(a=>a.toArray().join(',')).join(' ');
    p.axis=vec(n.axis||[1,0,0]).transformDirection(model.frames.get(n.frame)).toArray();
    if(n.tooth){
      p.tooth=C.clone(n.tooth);
      p.tooth.matrix=model.frames.get(n.frame).clone().invert().multiply(r.dental.mat).toArray();
      p.partFrame=model.frames.get(n.frame).toArray();
    }
    if(n.sculpt){
      p.sculpt=C.clone(n.sculpt);
      if(n.sculpt.field)p.sculpt.rail=r.points.map(a=>a.toArray());
      p.partFrame=model.frames.get(n.frame).toArray();
    }
    if(r.muscle)p.muscle=C.clone(r.muscle.recipe);
    p.finish=n.finish;
    p.sides=r.sides; p.steps=n.steps;
    [p.x,p.y,p.z]=r.mesh.boundingBox.getCenter(new V()).toArray();
    return {format:'AltSpice-3D-1',parts:[p]};
  }
  S.types.sections='多断面掃引';
  Object.assign(S,{sectionCurve:curves,sections,buildSections,sectionSheet,readSectionSheet,sectionPart});
})(AltSolid,THREE,AltCAD);
