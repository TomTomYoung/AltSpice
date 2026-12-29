'use strict';
const assert=require('node:assert/strict');
const C=require('../cad-geometry');
require('../cad-io');
const S=require('../sewing');
const base=S.pattern(S.defaults);
assert.equal(Math.min(...base.cut.map(a=>a[0])),0);
assert.equal(Math.min(...base.cut.map(a=>a[1])),-10);
assert.equal(Math.max(...base.cut.map(a=>a[1])),590);
const d=S.documentFor(base.items);
assert(C.writeDXF(d,d.items).includes('LWPOLYLINE'));
const arc={k:'bezier',p:[[10,0],[10,5.52285],[5.52285,10],[0,10]]};
const curve=S.chain([arc]);
for(const p of S.pattern({...S.defaults,allow:2,flip:true},curve).cut) assert(Math.abs(C.norm(p)-12)<.05);
const joined=S.chain([arc,{k:'line',p:[[0,0],[10,0]]},{k:'line',p:[[0,10],[0,0]]}]);
assert(joined.closed);
assert.throws(()=>S.offset([[0,0],[10,10],[0,10],[10,0]],true,[1,1,1,1]));
assert.throws(()=>S.chain([]));
assert.throws(()=>S.chain([arc,{k:'line',p:[[1,1],[3,5]]}]));
assert.equal(S.documentFor(S.pattern({...S.defaults,allow:2},curve).items,C.empty()).items.length,1);
console.log('Sewing contours OK');
assert(base.items.some(e=>e.text==='地の目'));
assert(base.items.some(e=>e.text==='わ裁ち'));
assert(base.items.some(e=>e.text==='合印'));
const split=S.pattern({...S.defaults,fold:false,dart:0,grain:false});
assert.equal(Math.min(...split.cut.map(a=>a[0])),-10);
assert(!split.items.some(e=>e.layer===3||e.text==='地の目'));
assert.equal(C.valid(JSON.parse(JSON.stringify(d))).items.length,base.items.length);
console.log('Pattern marks OK');
for (const dart of [0,12,24]){
  const s={...S.defaults,waist:740,hip:960,rise:195,dart};
  const {p}=S.pattern(s);
  assert.equal((p[1][0]-dart)*4,760);
  assert.equal(p.find(q=>q[1]===195)[0]*4,1008);
  assert.equal(p.at(-2)[0]*4,1320);
}
assert.throws(()=>S.pattern({...S.defaults,length:200}));
console.log('Measurement drafting OK');
for(let i=-2;i<=2;i++){
  const m=S.grade({...S.defaults,stepH:32,stepL:5},i);
  const r=S.pattern(m);
  assert.equal((r.p[1][0]-m.dart)*4,720+i*40);
  assert.equal(r.p.at(-2)[0]*4,1280+i*32);
  assert.equal(r.p.at(-1)[1],560+i*5);
  assert.equal(Math.min(...r.cut.map(a=>a[1])),-10);
}
assert.throws(()=>S.grade({...S.defaults,waist:310},-2));
console.log('Five grades OK');
