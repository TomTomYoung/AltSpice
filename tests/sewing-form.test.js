'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
globalThis.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
const F=require('../sewing-form'),form=F.create(),{meta}=form;
assert.equal(meta.fingers,10);assert.ok(meta.vertices>20000);
form.group.traverse(o=>{if(o.geometry){assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));assert.ok(o.geometry.index.array.every(i=>i<o.geometry.attributes.position.count))}});
for(let i=0;i<=60;i++){
 const frames=F.pose(i/60,1);form.apply(frames);
 const feet=['L','R'].map(k=>new THREE.Vector3(0,0,0).applyMatrix4(frames[k+'Foot']).y);
 assert.ok(Math.abs(Math.min(...feet))<.01);
}
console.log(meta);form.dispose()
