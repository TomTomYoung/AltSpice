'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
require('../embryo-reference.js');
require('../embryo-model.js');
const M=globalThis.FlyModel,R=globalThis.FlyReference,sim=M.build();
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
assert.equal(hash(R.dna),'03fc73560a6fcb214842fa725db81f9fb432ded726258d71fb3287dbf0c4821c');
assert.equal(R.dna.length,13150);
assert.equal(hash(M.product.peptide),'457dcceabe7366ed51135a8eb85a9bbfbf17d928078f96c069007a8a0aeedd70');
assert.deepEqual([R.bcd.length,R.eve.length,R.rna.length],[99,99,58]);
assert.ok(Math.abs(M.product.delay-2.21242424)<1e-7);
assert.equal(sim.mesh.tris.length/3,2*M.N-4);
assert.equal(sim.mesh.pairs.length/4,3*M.N-6);
assert.deepEqual(M.starts.map(t=>sim.state(t).count),[1,2,4,8,16,32,64,128,256,380,760,1520,3039,6078]);
for(let t=0;t<=240;t++){
  const s=sim.state(t);
  assert.ok(s.e.every(x=>Number.isFinite(x)&&x>=0&&x<=1));
  assert.ok(s.b.every(x=>Number.isFinite(x)&&x>=0));
  for(let i=0;i<s.count*3;i+=3) {
    assert.ok(Math.hypot(s.core[i]/M.A,s.core[i+1]/M.B,s.core[i+2]/M.B)<1.001,'nucleus outside shell at '+t);
  }
}
assert.equal(Math.max(...sim.state(120+M.product.delay-.1).e),0);
assert.ok(Math.max(...sim.state(124).e)>0);
assert.equal(sim.state(150).h,6);
assert.equal(sim.state(180).h,35);
const peaks=a=>Array.from(a,(_,i)=>i).filter(i=>a[i]>.25&&a[i]>a[i-1]&&a[i]>a[i+1]);
const frame=sim.state(166), before=frame.core.slice(), e=frame.e.slice();
assert.deepEqual(peaks(e).map(i=>i+35.5),[39.5,48.5,56.5,63.5,71.5,79.5]);
assert.equal(peaks(M.eve).length,7);
assert.equal(sim.state(180).inv,0);
const bottom=sim.state(200,1).inv;
assert.ok(bottom>40&&bottom<50);
assert.equal(sim.state(200,0).inv,0);
assert.equal(sim.state(200,.5).inv,bottom/2);
assert.notEqual(sim.state(100,1,50).b[50],sim.state(100,1,400).b[50]);
assert.deepEqual(sim.state(166).core,before);
assert.deepEqual(sim.state(166).e,e);
assert.throws(()=>sim.state(10,1,800));
console.log('OK: DNA and peptide, profiles, geometry, 241 minutes, delay, 6 peaks, mechanics, rewind');
