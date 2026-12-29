'use strict';
const assert=require('node:assert/strict');
const C=require('../cad-geometry');
require('../cad-io');
const S=require('../sewing'),B=require('../sewing-cloth'),T=require('../sewing-top');
const m={...S.defaults,...T.defaults};
for(let i=-2;i<=2;i++){
  const s=T.graded(S.grade(m,i));
  const a=T.block(s),b=T.block(s,true);
  assert.deepEqual(a.p.slice(24,-1),b.p.slice(24,-1));
  assert(a.depth>b.depth);
  assert.equal(a.c*4,s.chest+s.easeC);
  for(const back of [false,true]){
    const d=T.draft(s,back);
    assert.equal(Math.min(...d.cut.map(p=>p[0])),0);
    assert(S.tiles(d.items).length>0);
    assert(C.writeDXF(S.documentFor(d.items),d.items).includes('LWPOLYLINE'));
  }
}
assert.throws(()=>T.block({...m,neck:390}));
const body=B.form(),top=T.mesh(body,m,'cotton');
assert.equal(top.faces.length,top.rows*top.cols*4);
assert(top.seams.every(([a])=>a.j===0||a.j>=top.ar));
for(let i=0;i<15;i++)top.step();
assert.equal(top.stats().gap,0);
assert(top.nodes.every(n=>[n.x,n.y,n.z].every(Number.isFinite)));
assert.equal(top.nodes[top.nodes.length-1].v,m.topLength);
console.log('Front/back drafting, shoulder seams, armholes and mesh OK');
