'use strict';
const assert=require('node:assert/strict');
const C=require('../cad-geometry');require('../cad-io');
const S=require('../sewing'),T=require('../sewing-top'),B=require('../sewing-cloth');
const L=require('../sewing-shirt'),P=require('../sewing-trousers');
globalThis.THREE={};require('../sewing-walk');
const m={...S.defaults,...T.defaults,...L.defaults,...P.defaults};
for(let size=-2;size<=2;size++){
  const s=S.grade(m,size),a=P.draft(s),b=P.draft(s,true);
  assert(b.g.left[0][1]<a.g.left[0][1]);
  assert.deepEqual(a.g.right,b.g.right);
  assert.deepEqual(a.g.left.slice(a.g.fork),b.g.left.slice(b.g.fork));
  for(const d of [a,b]){
    const g=d.g;
    assert(Math.abs(C.dist(g.left[0],g.right[0])*4-s.waist-s.easeW)<1e-4);
    assert.equal(g.uv(0,g.rows)[1],m.seatDepth+m.inseam+size*m.stepL);
    assert(S.tiles(d.items).length);
    assert(C.writeDXF(S.documentFor(d.items),d.items).includes('LWPOLYLINE'));
  }
}
assert.throws(()=>P.block({...m,inseam:-90},false));
const b=B.form(),out=SewWalk.outfit(b,m,'cotton');
assert.equal(out.skirt.parts.length,4);
for(let j=0;j<22;j++)out.step(800);
assert.equal(out.skirt.stats().seam,0);
assert.equal(out.top.stats().gap,0);
assert(out.skirt.nodes.every(p=>[p.x,p.y,p.z].every(Number.isFinite)));
assert(out.skirt.parts[0].at(0,out.skirt.rows).x>out.skirt.parts[2].at(0,out.skirt.rows).x);
console.log('Four panels, back rise, side / crotch / inseams, 5 sizes, two legs, DXF and A4 OK');
