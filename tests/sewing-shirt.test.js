'use strict';
const assert=require('node:assert/strict');
const C=require('../cad-geometry');require('../cad-io');
const S=require('../sewing'),T=require('../sewing-top'),B=require('../sewing-cloth'),L=require('../sewing-shirt');
const m={...S.defaults,...T.defaults,...L.defaults};
for(let size=-2;size<=2;size++){
  const s=S.grade(m,size),d=L.draft(s),g=d.g;
  assert(Math.abs(S.len(g.cap)-g.hole)<1e-6);
  assert(Math.abs(g.cap[20][0]*2-g.w)<1e-6);
  for(const back of [false,true]){
    const piece=T.draft(T.graded(s),back);
    assert(Math.abs(2*S.len(piece.p.slice(25,36))-g.hole)<1e-6);
  }
  assert(S.tiles(d.items).length);
  assert(C.writeDXF(S.documentFor(d.items),d.items).includes('LWPOLYLINE'));
}
assert.throws(()=>L.block({...m,cuff:900}));
const body=B.form(),top=L.attach(body,m,'cotton',T.mesh(body,m,'cotton'));
assert.equal(top.bindings.length,42);
for(let i=0;i<18;i++)top.step(100);
assert.equal(top.stats().gap,0);
assert(top.nodes.every(p=>[p.x,p.y,p.z].every(Number.isFinite)));
console.log('5 sleeve sizes, cap to armscye, mirrored seams, marks, DXF, A4 and moving cloth OK');
