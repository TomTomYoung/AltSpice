'use strict';
const assert=require('node:assert/strict');
globalThis.THREE={};
require('../cad-geometry');require('../cad-io');require('../sewing');
require('../sewing-top');require('../sewing-cloth');require('../sewing-walk');
const point=(x,y,z,w=1)=>({x,y,z,w,px:x,py:y,pz:z});
// One continuous strip, doubled back over its fixed first two rows.
const nodes=[],faces=[];
for(const [x,z] of [[0,0],[16,0],[32,0],[40,6],[26,5],[10,1]]){
  for(const y of [0,14])nodes.push(point(x,y,z,x===10?1:0));
  const i=nodes.length-4;
  if(i>=0)faces.push([i,i+1,i+2],[i+1,i+2,i+3]);
}
const solve=SewWalk.selfContact({nodes,faces});
assert(solve()>0);
assert.equal(nodes[10].z,3);
assert.equal(nodes[11].z,3);
assert.equal(nodes[0].z,0);
assert.equal(solve(),0);
const a=point(0,0,0),b=point(12,0,0),c=point(0,12,0),p=point(3,3,.8);
const folded={nodes:[a,b,c,p],faces:[[0,1,2]]};
assert.equal(SewWalk.selfContact({...folded,seams:[[a,p]]})(),0);
assert.equal(SewWalk.selfContact(folded)(),1);
assert(a.z<0&&b.z<0&&c.z<0&&p.z>.8);
const m=AltCloth.form(),r=SewWalk.outfit(m,{...AltCloth.measurements(m),...SewTop.measure(m)},'cotton');
for(let i=0;i<70;i++)r.step();
assert.equal(r.top.stats().gap,0);assert.equal(r.skirt.stats().seam,0);
r.step(0,false,1,true,false);
assert.equal(r.folds,0);
console.log('Folded strip 1 → 3 mm, seam exclusion, fixed vertices, two-way response, toggle OK');
