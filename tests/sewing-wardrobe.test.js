'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
globalThis.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
require('../cad-geometry');require('../cad-io');require('../sewing');
const F=require('../sewing-form'),W=require('../sewing-wardrobe');
let parts=0;
for(let id=1;id<=18;id++){
 let a=W.assemble(id),b=W.draft(id,false),ps=a.panels,d=W.cad(ps);
 assert.equal(ps.length,b.length);
 assert.equal(d.items.filter(e=>e.k==='poly').length,ps.length);
 assert.equal(AltCAD.readDXF(AltCAD.writeDXF(d,d.items)).doc.items.length,d.items.length);
 parts+=ps.length;
 a.update(F.pose(.1,1,id));
 ps.forEach((p,i)=>{
   assert.equal(p.name,b[i].name);
   assert.equal(p.xy.length,p.xyz.length);
   assert.ok(p.idx.length>b[i].idx.length);
   assert.ok(a.binding[i].out.every(Number.isFinite))
 });
 console.log(id,ps.length,ps.reduce((s,p)=>s+p.idx.length/3,0))
}
assert.equal(parts,189);
