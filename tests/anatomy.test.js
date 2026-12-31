'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
if (!global.THREE) global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-drawing',
    'solid-export','solid-sections','anatomy'])require('../'+f);
const S=AltSolid,C=AltCAD,A=S.anatomy,V=THREE.Vector3;
const near=(a,b,eps=1e-4)=>assert.ok(Math.abs(a-b)<=eps,a+' != '+b);
const doc=A.defaults(), base=A.build(doc);
const bones=base.rows.filter(r=>r.p.kind==='bone'), muscles=base.rows.filter(r=>r.p.kind==='muscle');
assert.equal(bones.length,206);
assert.equal(bones.filter(r=>['脊柱','胸郭','頭頸部'].includes(r.p.region)).length,80);
assert.equal(muscles.length,104);
assert.equal(base.graph.size,base.frames.size+310);
const mirror=new V(-1,1,1);
let asymmetry=0;
for(const row of base.rows){
  const {p,mesh}=row;
  if(p.side==='L'){
    const mate=base.parts.get('R'+p.id.slice(1));
    row.points.forEach((q,i)=>{asymmetry=Math.max(asymmetry,q.clone().multiply(mirror).distanceTo(mate.points[i]))});
  }
  assert.ok(S.volume(mesh.toNonIndexed())>0,p.id);
  // Every edge of a closed orientable mesh appears twice in opposite directions.
  const edges=new Map(), ix=mesh.index.array;
  for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
    const a=ix[i+j],b=ix[i+(j+1)%3],k=Math.min(a,b)*100000+Math.max(a,b);
    const old=edges.get(k)||[0,0];old[0]++;old[1]+=Math.sign(a-b);edges.set(k,old);
  }
  for(const [n,b] of edges.values())assert.ok(n===2&&b===0,p.id);
  const sheet=S.sectionSheet(row), restored=S.readSectionSheet(C.clone(sheet),p.id);
  p.drawing.forEach((a,i)=>a.forEach((v,j)=>near(v,restored[i][j],1e-6)));
}
console.log('Neutral mirror residual (mm)',asymmetry);
assert.ok(asymmetry<.01);
const cad=S.sectionSheet(base.parts.get('Lhumerus'));
cad.items.find(e=>e.id===cad.sectionSource.tracks[0][1]).p[2][1]-=4;
const profile=S.readSectionSheet(cad,'Lhumerus');
near(profile[2][1],base.parts.get('Lhumerus').profile[2][1]+4);
assert.throws(()=>S.readSectionSheet(cad,'Lradius'));
const changed=A.defaults();
changed.edits.Lhumerus={profile};
changed.edits.Lbiceps={guides:[[0,0,0],[1,2,3],[0,0,0],[0,0,0]]};
const moved=A.build(JSON.parse(JSON.stringify(changed)));
near(moved.parts.get('Lhumerus').interpolate(profile[2][0])[0],profile[2][1]);
near(moved.parts.get('Lbiceps').points[2].distanceTo(base.parts.get('Lbiceps').points[2]),Math.sqrt(14));
const lengths={};
function inspect(model,exact=false){
  let worst=0;
  for(const {mesh,p,points,length} of model.rows){
    assert.ok(Number.isFinite(length)&&length>0,p.id);
    assert.ok(mesh.attributes.position.array.every(Number.isFinite));
    if(p.kind!=='muscle')continue;
    for(const i of [0,-1]){
      const b=model.parts.get(p.path.at(i).on);
      assert.equal(b.p.kind,'bone');
      if(!exact)continue;
      // Independent check against every triangle of the parent bone.
      const tri=new THREE.Triangle(), tmp=new V(),g=b.mesh,ix=g.index.array,pos=g.attributes.position;
      let best=Infinity;
      for(let k=0;k<ix.length;k+=3){
        tri.a.fromBufferAttribute(pos,ix[k]);tri.b.fromBufferAttribute(pos,ix[k+1]);tri.c.fromBufferAttribute(pos,ix[k+2]);
        tri.closestPointToPoint(points.at(i),tmp);
        best=Math.min(best,tmp.distanceTo(points.at(i)));
      }
      worst=Math.max(best,worst);
    }
  }
  if(exact){assert.ok(worst<1e-5); console.log('208 attachments, maximum distance to parent mesh (mm)',worst)}
}
inspect(base,true);
for(const value of [0,45,90,120]){
  const d=A.defaults();d.values.Lelbow=value;d.values.Lknee=value;
  const m=A.build(d);
  lengths[value]=['Lbiceps','Ltriceps','Lrectus','Lbifem'].map(key=>m.parts.get(key).length);
  near(m.parts.get('Rbiceps').length,base.parts.get('Rbiceps').length);
  inspect(m,value===90);
}
console.log('Elbow and knee sweeps',lengths);
assert.ok(lengths[90][0]<lengths[0][0]&&lengths[90][1]>lengths[0][1]);
assert.ok(lengths[90][2]>lengths[0][2]&&lengths[90][3]<lengths[0][3]);
const longer=A.defaults();longer.values.arm+=30;
const grown=A.build(longer), delta=k=>grown.parts.get(k).points[0].distanceTo(base.parts.get(k).points[0]);
near(delta('Lhumerus'),0);near(delta('Lradius'),30);near(delta('Lfinger3_2'),30);
near(delta('Rfemur'),0);
longer.values.bone=123;longer.values.thigh=390;longer.values.Lhip=60;longer.values.Lelbow=112;
longer.edits.Lbiceps={anchors:[{on:'Lscapula',t:.076,angle:63},{on:'Lradius',t:.18,angle:236}]};
inspect(A.build(longer),true);
for(const [key,,initial,min,max] of [...A.specs,...A.pose]){
  for(const v of [min,max]){
    const d=A.defaults();d.values[key]=v;inspect(A.build(d));
  }
  assert.equal(doc.values[key],initial);
}
for(const k of [3,4]){
  const d=A.defaults();
  for(const spec of [...A.specs,...A.pose])d.values[spec[0]]=spec[k];
  inspect(A.build(d),true);
}
for(const bad of [
  d=>d.values.arm=-1,d=>d.values.Rhip=999,d=>d.edits.x={},
  d=>d.edits.Lbiceps={profile:[[0,20,2],[.8,1,2],[.6,2,1],[1,1,1]]},
  d=>d.edits.Lbiceps={anchors:[{on:'Lbiceps',t:.1,angle:0},{on:'Lradius',t:.1,angle:0}]},
]){
  const d=A.defaults();bad(d);assert.throws(()=>A.build(d));
}
const small={format:'AltSpice-Sections-1',params:'L=10\nD=L/2',
  frames:[{id:'hand',parent:'base',origin:[0,'L',0]},{id:'base',origin:[0,0,0]}],
  parts:[{id:'cap',frame:'hand',profile:[[0,1,1],[1,1,1]],path:[{on:'post',t:1,angle:0},[0,2,0]]},
    {id:'post',frame:'base',profile:[[0,'D','D'],[1,2,2]],path:[[0,0,0],[0,'L',0]]}]};
near(S.buildSections(small).parts.get('post').length,10);
small.frames[1].parent='hand';assert.throws(()=>S.buildSections(small));delete small.frames[1].parent;
small.parts[1].path[0]={on:'cap',t:0,angle:0};assert.throws(()=>S.buildSections(small));
const rows=base.exportRows();
const glb=S.glb(rows), dv=new DataView(glb.buffer);
assert.equal(dv.getUint32(8,true),glb.byteLength);
const payload=JSON.parse(new TextDecoder().decode(glb.slice(20,20+dv.getUint32(12,true))));
assert.equal(payload.nodes.length,310);
for(const id of ['Lhumerus','Lbiceps','Rfemur','T4','Lrib7','Lstapes']){
  const [r]=base.exportRows([base.parts.get(id)]);r.g.computeBoundingBox();
  const transfer=S.sectionPart(base,id);
  const [res]=S.build(JSON.parse(JSON.stringify(transfer)));
  const pos=r.g.attributes.position,actual=res.g.attributes.position;
  assert.equal(actual.count,pos.count);
  pos.array.forEach((x,i)=>near(x,actual.array[i],.00025));
  const cad=S.drawing([r]);C.valid(cad);assert.ok(C.writeDXF(cad,cad.items).includes('ENTITIES'));
}
console.log('Assembly, profiles, pose, CAD and GLB checks passed.');

const part=S.part('sections',1);
part.profile='0,D,D 0.5,D/2,D/2 1,D,D';
const run=D=>S.volume(S.build({format:'AltSpice-3D-1',parts:[part],params:'D='+D})[0].g);
near(run(12)/run(6),4);
