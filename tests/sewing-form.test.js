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

// Top and shorts replace skin faces in the bone meshes. Hiding a garment must
// never reveal a second mesh underneath. Test both legs and both torso regions.
{
 const model=F.create(),parts=new Set(),palette=new THREE.Color();
 let vertices=0,triangles=0;
 model.group.traverse(o=>{
   if(!o.isMesh)return;
   const {position,color}=o.geometry.attributes;
   vertices+=position.count;triangles+=o.geometry.index.count/3;
   const region=o.parent.name;
   if(!['chest','root','LThigh','RThigh'].includes(region))return;
   parts.add(region);
   assert.ok(o.visible&&o.material.opacity===1&&!o.material.transparent);
   if(region==='root'){assert.equal(o.material.color.getHex(),0x172e49);return}
   assert.ok(color&&color.count===position.count&&o.material.vertexColors);
   const swatches=new Set();
   for(let i=0;i<position.count;i++){
     const rgb=palette.fromBufferAttribute(color,i).getHex(),y=position.getY(i);
     swatches.add(rgb);
     if(region==='chest'?y<1000||y>1160&&y<1210:y>680)assert.notEqual(rgb,0xc78b62);
   }
   for(const rgb of [0xc78b62,0x172e49,0x82e1cf,0x14787f])assert.ok(swatches.has(rgb));
 });
 assert.equal(parts.size,4);
 assert.equal(vertices,model.meta.vertices);
 assert.equal(triangles,model.meta.triangles);
 model.dispose()
}
