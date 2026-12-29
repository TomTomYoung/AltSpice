'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
globalThis.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
const F=require('../sewing-form'),W=require('../sewing-wardrobe');require('../sewing-drape');
for(let id=1;id<=18;id++){
 const sim=W.assemble(id),d=sim.drape,N=sim.panels.reduce((a,p)=>a+p.xyz.length,0);
 assert.ok(d.count<N*.15);assert.ok(d.faces.length>0);
 for(let j=0;j<24;j++)sim.update(F.pose(j/72,1,id),1/60,true);
 assert.equal(d.ticks,24);
 const peak=d.delta.reduce((a,v)=>Math.max(a,Math.abs(v)),0);
 assert.ok(peak>.02&&peak<100,id+' peak '+peak);
 const frozen=d.delta.slice();sim.update(F.pose(23/72,1,id),.1,false);
 assert.deepEqual(frozen,d.delta);
 d.configure({active:false});sim.update(F.pose(0,0,0),1/60);
 assert.ok(sim.binding.every(b=>b.rest.every((v,i)=>Math.abs(v-b.out[i])<.002)));
 d.configure({active:true,wind:-2});sim.update(F.pose(0,0,0),1/30);
 assert.equal(d.ticks,2);assert.ok(d.x.every(Number.isFinite));
 console.log(id,d.count,N,peak.toFixed(2))
}
