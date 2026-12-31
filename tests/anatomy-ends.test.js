'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
if (!global.THREE) global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-drawing',
    'solid-export','solid-sections','skull-vault','skull-base','skull-face','solid-skull',
  'solid-fields','solid-ends','solid-teeth','anatomy-bite','solid-muscle','anatomy-detail','anatomy-bones','anatomy'])require('../'+f);
require('../anatomy-ends');
const S=AltSolid,A=S.anatomy,E=S.ends,V=THREE.Vector3,doc=A.defaults(),model=A.build(doc);
const ms=model.rows.filter(r=>r.muscle),bones=model.rows.filter(r=>r.p.sculpt);
assert.equal(bones.length,206);assert.equal(ms.length,104);
let sites=0,faces=0,probes=0,worst=0,rings=0,bundles=0,clearance=Infinity;
// Independent nearest triangle query on the posed parent geometry.
function distances(g,center,range){
  const attr=g.attributes.position,idx=g.index.array,list=[];
  const box=new THREE.Box3().setFromCenterAndSize(center,new V(1,1,1).multiplyScalar(2*range));
  const tri=new THREE.Triangle(),v=new V(),p=new V(),n=new V(),bb=new THREE.Box3();
  for(let i=0;i<idx.length;i+=3){
    tri.a.fromBufferAttribute(attr,idx[i]);tri.b.fromBufferAttribute(attr,idx[i+1]);tri.c.fromBufferAttribute(attr,idx[i+2]);
    bb.setFromPoints([tri.a,tri.b,tri.c]);
    if(box.intersectsBox(bb))list.push([tri.clone(),bb.clone()]);
  }
  return q=>{
    let best=Infinity;
    for(const [t,b] of list){
      if(b.clampPoint(q,v).distanceToSquared(q)>best)continue;
      t.closestPointToPoint(q,v);
      const d=v.distanceToSquared(q);
      if(d<best){best=d;p.copy(v);t.getNormal(n)}
    }
    return (v.subVectors(q,p).dot(n)<0?-1:1)*Math.sqrt(best);
  };
}
function checkCap(row,i){
  const {center,normal,w,h,foot:f}=row.ends[i],p=row.p;
  const run=i?row.muscle.dist:row.muscle.prox,zone=Math.min(.45*run,16);
  const parent=model.parts.get(p.path.at(-i).on),dist=distances(parent.mesh,center,Math.max(w,h)*2+zone+15);
  assert.ok(f.area>0&&f.loop.length>=row.sides*2&&f.slots.length===row.sides);
  const tri=new THREE.Triangle(),n=new V(),v=new V(),a=row.mesh.attributes.position;
  let area=0;
  const points=f.points.map(q=>new V(...q).add(center));
  for(let j=0;j<f.faces.length;j+=3){
    tri.set(...[0,1,2].map(k=>points[f.faces[j+k]]));
    area+=tri.getArea();faces++;
    assert.ok(tri.getNormal(n).dot(normal)>0,p.id+' inverted cap '+i);
    worst=Math.max(worst,Math.abs(dist(tri.getMidpoint(v))));probes++;
  }
  assert.ok(Math.abs(area-f.area)<1e-6);
  for(const q of points){worst=Math.max(worst,Math.abs(dist(q)));probes++}
  assert.ok(worst<.00015,p.id+' cap gap '+worst);
  const strands=E.bundles(row,i);
  assert.equal(strands.length,row.muscle.recipe.params.count);
  for(const {mesh,origin} of strands){
    assert.ok(Math.abs(dist(origin))<.00015);bundles++;
    assert.ok(mesh.attributes.position.array.every(Number.isFinite));
  }
  let k=0;
  for(const ring of (i?row.rings.slice().reverse():row.rings).slice(1)){
    if((i?1-ring.t:ring.t)*row.length>zone)break;
    for(let j=0;j<row.sides;j++){
      const d=dist(v.fromBufferAttribute(a,ring.start+j));
      assert.ok(d>=-.01,p.id+' cap '+i+' inward side '+d);
      clearance=Math.min(clearance,d);rings++;
    }
    k++;
  }
  assert.ok(k>0);
}
for(const r of [...bones,...ms]){
  const {p,ends}=r;
  assert.equal(p.ends.length,ends.length);
  assert.ok(ends.length>=2);
  if(!r.muscle)sites+=ends.length;
  for(const [i,end] of ends.entries()){
    assert.ok(end.w>0&&end.h>0&&Math.abs(end.normal.length()-1)<1e-6);
    if(end.foot)checkCap(r,i);
    else if(p.sculpt.detail?.follow){
      const n=new V().fromBufferAttribute(r.mesh.attributes.normal,end.vertex);
      assert.ok(n.dot(end.normal)>0,p.id+' folded end '+i);
    }
    const drawing=E.sheet(model,r,i);
    assert.deepEqual(E.read(drawing,p,i),E.values(p,i));
    assert.ok(drawing.items.some(e=>e.layer===0&&e.k==='line'),p.id+' no bone section');
    assert.throws(()=>E.read(drawing,p,(i+1)%ends.length));
  }
}
assert.equal(sites,605);assert.equal(bundles,3980);
console.log({sites,feet:ms.length*2,faces,probes,worst,rings,clearance,bundles});
const b=model.parts.get('Lfemur'),m=model.parts.get('Lbiceps'),d=A.defaults();
const sheet=E.sheet(model,b,5),k=sheet.endSheet.fields.find(f=>f.key==='tilt');
const value=sheet.items.find(q=>q.id===k.entity);
value.text='14';assert.throws(()=>E.read(sheet,b.p,5));
value.text='8';E.set(d,b.p,5,E.read(sheet,b.p,5));
E.set(d,m.p,1,{depth:10,angle:19,fan:82,to:12});
const after=A.build(JSON.parse(JSON.stringify(d)));
assert.notDeepEqual(after.parts.get('Lfemur').mesh.attributes.position.array,b.mesh.attributes.position.array);
assert.deepEqual(after.parts.get('Rfemur').mesh.attributes.position.array,model.parts.get('Rfemur').mesh.attributes.position.array);
const muscle=after.parts.get('Lbiceps');
assert.equal(muscle.ends[0].foot.area,m.ends[0].foot.area);
assert.notEqual(muscle.ends[1].foot.area,m.ends[1].foot.area);
assert.equal(muscle.p.muscle.params.to,12);
d.values.Lelbow=90;d.values.arm+=30;
const moved=A.build(d).parts.get('Lbiceps');
assert.ok(moved.ends[1].center.distanceTo(muscle.ends[1].center)>30);
assert.equal(moved.p.ends[1].params.depth,10);
E.set(d,m.p,1);assert.deepEqual(E.values(A.design(d).parts.find(q=>q.id===m.p.id),1),E.values(m.p,1));
for(const ends of [{3:{}},{0:{depth:-1}},{0:{unlisted:5}}]){
  d.edits.Lbiceps.ends=ends;assert.throws(()=>A.design(d));
}
console.log('All endpoint drawings, independent edits, skeleton and pose updates passed.');
for(const r of ms)for(const mesh of [r.mesh,...S.muscleShell(r).map(a=>a.mesh)]){
const ix=mesh.index.array,E=new Set()
for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){let a=ix[i+j],b=ix[i+(j+1)%3]; if(E.has(a*1e6+b))throw Error(r.p.id+' duplicate');E.add(a*1e6+b)}
for(let k of E)if(!E.has((k%1e6)*1e6+Math.floor(k/1e6)))throw Error(r.p.id+' hole')
if(mesh.attributes.position.count-ix.length/6!==2) throw Error(r.p.id+' Euler '+(mesh.attributes.position.count-ix.length/6))
}
console.log("all topology ok")
