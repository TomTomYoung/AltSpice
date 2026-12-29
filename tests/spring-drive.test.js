'use strict';
const assert=require('node:assert/strict');
const A=require('../spring-core'),D=require('../spring-drive');
const main=A.bind(A.spec('main'),require('../spring-main'));
const hair=A.bind(A.spec('hair',{t:.043651}),require('../spring-hair'));
const ratios=D.train([[56,14],[48,12],[50,10],[50,10]]);
assert.deepEqual(ratios,[1,-4,16,-80,400]);
assert.throws(()=>D.train([[5,0]]));
const p={main,hair,I:3.1e-10,J:6.81e-9,ratio:400};
const d=D.defaults;
assert(D.contact(0,-1,d).gap===0);
assert.equal(D.contact(0,.8,d).mode,'clear');
assert.equal(D.contact(Math.PI/d.teeth,1,d).side,-1);
const at=D.contact(.02,.01,d);
assert.equal(at.mode,'lift');
for(const [axis,u,v] of [['a',1,0],['b',0,1]]){
  const h=1e-6;
  const gap=x=>D.contact(.02+x*u,.01+x*v,d).gap;
  assert(Math.abs((gap(h)-gap(-h))/(2*h)-at[axis])<1e-7);
}
const control=D.run({...p,wind:0});
assert(control.samples.every(s=>s.p===0 && s.hit===0));
const standard=D.run(p), fine=D.run({...p,substeps:1000});
assert.equal(standard.events.length,8);
assert.equal(fine.events.length,8);
for(const [j,e] of standard.events.entries()) {
  assert.equal(e.side,j%2?1:-1);
  assert(Math.abs(fine.events[j].t-e.t)<2e-5);
}
assert(standard.worst<1e-6);
const end=standard.samples.at(-1);
assert(Math.abs(end.left-(2.2-8*Math.PI/15/400))<1e-9);
assert(end.loss>0&&end.collision>0);
assert(Math.abs(end.residual)<2e-8);
assert(Math.abs(D.potential(main,2.2)*1000-main.energy(2.2))<.000045);
assert.throws(()=>D.run({...p,geometry:{...d,teeth:16}}));
console.log('Drive: alternating pallet contacts, unpowered control, spring work and convergence OK');
