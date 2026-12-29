'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
globalThis.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
require('../cad-geometry');require('../sewing-walk');
const F=require('../sewing-form'),W=require('../sewing-wardrobe');
require('../sewing-drape');const C=require('../sewing-proxy');
const pose=F.pose();
const p={x:0,y:1100,z:80,px:0,py:1100,pz:80,w:1};
assert.ok(C.project([p],C.bodies(pose))>0);assert.ok(p.z>=102);
for(let same of [true,false]){
 const d={x:Float32Array.from([0,0,0,30,0,0,0,30,0,5,5,1]),samples:[0,0,0,same?0:1].map((part,i)=>({part,mobility:i===3?1:0})),faces:[0,1,2]};
 d.prev=d.x.slice();
 const c=C.create(d);c.flags.body=false;
 const key=same?'self':'layers';c.flags[key]=false;c.solve(pose);assert.equal(d.x[11],1);
 c.flags[key]=true;c.solve(pose);assert.equal(c.counts[key],1);assert.equal(d.x[11],4.5)
}
for(let id of [2,6,10,11,14,18]){
 const a=W.assemble(id),d=a.drape;
 for(let i=0;i<12;i++)a.update(F.pose(i/72,1,id),1/60);
 assert.ok(d.x.every(Number.isFinite));assert.ok(d.delta.every(x=>Math.abs(x)<200));
 console.log(id,d.count,d.contacts.counts)
}
// A fixed point above an almost fully pinned edge used to throw the opposite
// vertex thousands of millimetres outside the spatial grid in a single solve.
{
 const nodes=[[0,0,0,0],[100,0,0,0],[0,100,0,1],[20,.002,1,0]].map(([x,y,z,w])=>({x,y,z,w,px:x,py:y,pz:z}));
 assert.equal(SewWalk.selfContact({nodes,faces:[[0,1,2]]},3)(),1);
 assert.ok(nodes[2].z<0&&nodes[2].z>=-6.00001);
 assert.equal(nodes[3].z,1);
}
