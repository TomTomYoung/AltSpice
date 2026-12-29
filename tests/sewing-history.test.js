'use strict';
// This exercises the same path as the fitting room, without a WebGL context.
// Pass --walk for two complete 1.2 s cycles per outfit.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
globalThis.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
require('../cad-geometry');require('../sewing-walk');
const F=require('../sewing-form'),W=require('../sewing-wardrobe');
require('../sewing-drape');require('../sewing-proxy');
const ticks=process.argv.includes('--walk')?144:4;
let total=0,contacts={body:0,layers:0,self:0};
assert.equal(W.catalog.length,18);
for(let id=1;id<=18;id++){
 const sim=W.assemble(id),d=sim.drape;
 const vertices=sim.panels.reduce((n,p)=>n+p.xyz.length,0);
 total+=sim.panels.length;
 assert.equal(W.catalog[id-1].id,id);
 assert.ok(d.count<vertices*.15);
 for(let i=0;i<ticks;i++){
   sim.update(F.pose(i/72%1,1,id),1/60);
   const label=id+' / '+i;
   assert.equal(d.ticks,i+1,label);
   for(let k in contacts)contacts[k]+=d.contacts.counts[k];
   for(let v of d.delta)assert.ok(Number.isFinite(v)&&Math.abs(v)<200,label);
   for(let b of sim.binding){
      const a=b.out;
      for(let j=0;j<a.length;j++)if(!Number.isFinite(a[j]))assert.fail(label+' nonfinite position');
   }
 }
 console.log(id,W.catalog[id-1].title,sim.panels.length,d.count,vertices,d.ticks)
}
assert.equal(total,189);
for(let amount of Object.values(contacts))assert.ok(amount>0);
console.log(total+' panels, '+(ticks*18)+' steps',contacts);
