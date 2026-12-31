'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
if(!global.THREE)global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-export','solid-sections',
  'skull-vault','skull-base','skull-face','solid-skull','solid-fields','solid-ends','solid-teeth','anatomy-bite',
  'solid-muscle','anatomy-detail','anatomy-bones','anatomy','anatomy-skin'])require('../'+f);
const A=AltSolid.anatomy,P=A.physique,V=THREE.Vector3;
const skin=d=>P.surface(A.build(d,'skin'),d);
const row=(body,id)=>body.rows.find(x=>x.p.id==='skin_'+id).mesh;
const pointCloud=(body,id)=>row(body,id).attributes.position.array;
const girth=(body,i=1)=>body.sections[i].mm;
const d=A.defaults(),ref=skin(d),members=A.design(d).parts.filter(p=>p.kind==='muscle');
assert.equal(members.length,104);
assert.equal(d.physique,undefined);
const ids=P.areas.flatMap(([, ,group])=>group.split(' ').flatMap(id=>['L'+id,'R'+id]));
assert.deepEqual(ids.sort(),members.map(p=>p.id).sort());
const same=(a,b)=>assert.ok(Math.abs(a-b)<1e-4,a+' != '+b);
function checkMesh({mesh:g,p},topology){
  const a=new V(),b=new V(),c=new V(),pos=g.attributes.position,ix=g.index.array,edges=new Map();
  assert.ok(pos.array.every(Number.isFinite)&&g.attributes.normal.array.every(Number.isFinite));
  let volume=0;
  for(let i=0;i<ix.length;i+=3){
    a.fromBufferAttribute(pos,ix[i]);b.fromBufferAttribute(pos,ix[i+1]);c.fromBufferAttribute(pos,ix[i+2]);
    const face=b.sub(a).cross(c.sub(a));
    assert.ok(face.lengthSq()>1e-10,p.id+' triangle '+i/3);
    volume+=a.dot(face)/6;
    if(topology)for(let j=0;j<3;j++){
      const u=ix[i+j],v=ix[i+(j+1)%3],k=Math.min(u,v)*pos.count+Math.max(u,v);
      edges.set(k,(edges.get(k)||0)+(u<v?1:-1));
    }
  }
  assert.ok(volume>0,p.id+' inverted');
  if(topology){
    assert.equal(edges.size,ix.length/2);
    assert.ok([...edges.values()].every(x=>x===0));
  }
}
for(const [id] of P.presets){
  const q=A.defaults();P.preset(q,id);
  const body=skin(q);
  assert.equal(body.rows.length,20);
  body.rows.forEach(r=>checkMesh(r,id==='standard'));
  same(row(body,'head').boundingBox.max.y,body.height);
  same(row(body,'Lsole').boundingBox.min.y,0);
  for(const s of body.sections){
    // The same 88 vertices occur on the displayed mesh at this level.
    const x=pointCloud(body,'torso'),y=q.values.thigh+q.values.shin+76*q.values.foot/100+s.t*q.values.torso;
    const first=x.findIndex((v,i)=>i%3===1&&Math.abs(v-y)<.001);
    assert.ok(first>0);
    const ring=s.outlines[2];
    let length=0;
    for(let j=0;j<ring.length;j++){
      same(x[first-1+j*3],ring[j].x);same(x[first+1+j*3],ring[j].z);
      length+=ring[j].distanceTo(ring[(j+1)%ring.length]);
    }
    same(length,s.mm);
  }
  if(id==='heavy')assert.ok(girth(body)>girth(ref)+250);
  if(id==='slim')assert.ok(girth(body)<girth(ref));
  if(id==='athletic')assert.ok(girth(body,0)>girth(ref,0));
  if(id==='tall')assert.ok(body.height>ref.height+200);
  if(id==='short')assert.ok(body.height<ref.height-150);
}
const poseDoc=A.defaults();
for(const target of [145,200,168.8]){
  P.setHeight(poseDoc.values,target);
  assert.ok(Math.abs(P.height(poseDoc.values)-target*10)<.51);
}
const peak=(m,id)=>m.parts.get(id).muscle.peak.w;
const arm0=A.build(d,'skin'),l0=peak(arm0,'Lbiceps'),r0=peak(arm0,'Rbiceps');
const q=d.physique=P.defaults();
P.regionScale(q,'arm','L',140);
assert.equal(q.regions.arm.R,140);
const both=A.build(d,'skin');
same(peak(both,'Lbiceps'),l0*1.4);same(peak(both,'Rbiceps'),r0*1.4);
q.linked=false;
P.regionScale(q,'arm','R',100);
const one=A.build(d,'skin'),outer=P.surface(one,d);
same(peak(one,'Lbiceps'),l0*1.4);same(peak(one,'Rbiceps'),r0);
assert.deepEqual(pointCloud(outer,'Rupper'),pointCloud(ref,'Rupper'));
assert.notDeepEqual(pointCloud(outer,'Lupper'),pointCloud(ref,'Lupper'));
assert.deepEqual(pointCloud(outer,'Lthigh'),pointCloud(ref,'Lthigh'));
for(const [key] of P.areas){
  const t=A.defaults();t.physique=P.defaults();
  P.regionScale(t.physique,key,'L',132);
  const changed=skin(t);
  assert.ok(changed.rows.some((r,i)=>r.mesh.attributes.position.array.some((v,j)=>
    Math.abs(v-ref.rows[i].mesh.attributes.position.array[j])>.005)),key);
  for(const p of A.design(t).parts.filter(p=>p.kind==='muscle'))same(p.muscle.bulk??1,p.area===key?1.32:1);
}
q.belly=180;assert.ok(girth(skin(d))>girth(ref));
q.belly=100;q.skin=5;assert.ok(girth(skin(d))>girth(ref));
q.fat=0;const lean=skin(d);
for(const s of lean.sections)assert.deepEqual(s.outlines[0],s.outlines[1]);
d.values.Lelbow=90;d.values.Lhip=60;
const posed=skin(d);
assert.notDeepEqual(pointCloud(posed,'Lpalm'),pointCloud(lean,'Lpalm'));
assert.notDeepEqual(pointCloud(posed,'Lsole'),pointCloud(lean,'Lsole'));
assert.deepEqual(pointCloud(posed,'Rsole'),pointCloud(lean,'Rsole'));
const round=JSON.parse(JSON.stringify(d));
assert.deepEqual(skin(round).sections,posed.sections);
round.physique.fat=-1;assert.throws(()=>A.design(round));
q.regions.leg.R=200;assert.throws(()=>A.design(d));
console.log('104 muscles, independent sides, six presets, closed skin, girths, pose and design round trip passed');
