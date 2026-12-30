'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8'));
for(const name of ['cad-geometry','solid-core','solid-cut','solid-export','lock-cylinder','lock-cylinder-model'])
  require('../'+name);
const D=globalThis.LockCylinder,S=globalThis.AltSolid,T=globalThis.THREE;
const close=(a,b,eps=1e-4)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);
const [header,...lines]=fs.readFileSync(require.resolve('../docs/cylinder-trials.csv'),'utf8').trim().split(/\r?\n/);
const records=lines.map(line=>{
  const data=line.split(',');
  return Object.fromEntries(header.split(',').map((k,i)=>[k,data[i]]));
});
assert.equal(records.length,30);
assert.throws(()=>D.run(8,{reverse:true,wrong:true}));
assert.throws(()=>D.run(7,{k:-1}));
let poses=0,trials=0;
function checkPose(r,f,section){
  const m=r.m,doc=AltCAD.valid(D.cad(m,f)),sheet=D.sheet(m,f);
  assert.equal(doc.paper,'A3');
  assert.equal(doc.items.filter(e=>e.k==='dim').length,5);
  assert.ok(sheet.includes('420mm')&&!/NaN|undefined/.test(sheet));
  const rows=S.build(D.solid(m,f,section)).filter(x=>!x.hidden);
  assert.equal(rows.filter(x=>x.p.type==='sweep').length,m.pins.length);
  for(const {g} of rows){
    g.computeBoundingBox();
    assert.ok(S.volume(g)>0);
  }
  const geom=name=>rows.find(x=>x.p.name===name).g;
  close(geom('閂の先').boundingBox.min.z,m.tail+f.mm);
  const shaft=geom('偏心ピン').boundingBox.getCenter(new T.Vector3());
  close(shaft.y,m.throw*Math.cos(f.angle),.01);
  close(shaft.z,m.throw*Math.sin(f.angle),.01);
  if(!section&&f===r.inserted){
    // Check the actual CSG surface in each pocket, including both dimples.
    const material=new T.MeshBasicMaterial({side:T.DoubleSide});
    for(const [i,p] of m.pins.entries()){
      const j=m.xs.indexOf(p.x),key=geom(m.dimple?'鍵身 '+(j+1):'鍵身');
      const mesh=new T.Mesh(key,material);
      for(const dx of [0,(m.rim+m.flat)*.5]){
        const ray=new T.Raycaster(new T.Vector3(f.key+p.x+dx,p.sign*31,.0001),new T.Vector3(0,-p.sign,0));
        const hit=ray.intersectObject(mesh,false)[0];
        assert.ok(hit);
        close(hit.point.y*p.sign,m.edge-m.pockets[j].depth*(dx===0?1:.5),.001);
      }
      const box=geom('下ピン '+p.id).boundingBox;
      close((p.sign>0?box.min.y:-box.max.y),f.pins[i].h,.001);
      close(D.support(m,p.x).height,m.edge-m.pockets[j].depth);
    }
    material.dispose();
  }
  const bytes=S.glb(rows);
  assert.equal(Buffer.from(bytes).subarray(0,4).toString(),'glTF');
  rows.forEach(({g})=>g.dispose());
  poses++;
}
for(const row of records){
  const n=+row.n,wrong=row.wrong==='true',reverse=row.reverse==='true';
  const blocked=wrong||['noPush','noTorque'].includes(row.label);
  assert.equal(row.valid,'true');
  assert.equal(row.unlock,reverse?'':String(!blocked));
  assert.equal(row.relock,blocked?'':'true');
  assert.equal(row.hold,blocked?'':'true');
  if(!process.argv.includes('--all')&&!['base','high','return','wrong','noPush','noTorque'].includes(row.label))continue;
  const r=D.run(n,{wrong,reverse,hz:+row.hz,mu:+row.mu,k:+row.k_N_mm,force:+row.maxInputN,
    torque:+row.torqueLimitNm,load:+row.loadN});
  trials++;
  assert.equal(r.valid,true);
  assert.equal(r.frames.length,reverse?211:341);
  assert.equal(r.unlock,!blocked&&!reverse);
  assert.equal(r.lock,!blocked);
  assert.equal(r.holds,!blocked);
  close(r.open.overlap,+row.openMM);
  close(r.closed.overlap,+row.returnMM);
  close(r.final.overlap,+row.holdMM);
  close(r.maxPen,+row.intrusionMM);
  close(r.friction*1000,+row.lossMJ,.002);
  assert.ok(r.peakForce<=r.o.force+1e-7&&r.peakTorque<=r.o.torque+1e-7);
  for(const e of Object.values(r.events))assert.ok(e.friction<=r.o.mu*e.normal+1e-7);
  if(r.o.mu===0)close(r.friction,0);
  if(!blocked){
    assert.equal(r.open.remaining,0);
    assert.ok(r.final.remaining>0&&r.minHold>7&&r.final.key+r.m.length<=0);
    assert.ok(r.events['偏心ピン × 施錠側'].normal>0);
    if(!reverse)assert.ok(r.events['偏心ピン × 解錠側'].normal>0);
    for(const p of r.m.pins)assert.ok(r.events['鍵 × 下ピン '+p.id].normal>0);
  }else{
    close(r.open.mm,0);
    if(wrong){
      assert.equal(r.open.remaining,n===7?1:2);
      assert.ok(r.open.angle>0&&r.open.angle<.02);
      assert.ok(Object.keys(r.events).some(k=>k.includes('穴壁')));
    }
  }
  if(row.label==='base'||row.label==='wrong')checkPose(r,r.inserted,false);
  if(row.label==='base'){
    checkPose(r,r.open,false);checkPose(r,r.open,true);checkPose(r,r.final,true);
  }
}
console.log(trials+' dynamic trials, '+poses+' CAD/solid/GLB poses, key cuts and paired pocket depths passed.');
