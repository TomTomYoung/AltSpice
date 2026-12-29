'use strict';
// Optionally pass the Model directory from the private LH-187 kit.
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
require('../cad-geometry');
require('../cad-io');
const S=require('../sewing'), B=require('../sewing-cloth');
assert.throws(()=>B.readLH('v 0 0 0'));
function verify(b,material){
  const m=B.measurements(b),r=S.pattern(m);
  assert.equal((r.p[1][0]-m.dart)*4,m.waist+m.easeW);
  assert.equal(B.course(r.p,m.length),r.p.at(-2)[0]);
  const c=B.cloth(b,m,material);
  assert(c.stats().seam>120);
  for(let i=0;i<180;i++) c.step();
  const s=c.stats();
  assert.equal(s.seam,0);
  assert(s.peak<.16 && s.clearance>0);
  assert(c.nodes.every(n=>[n.x,n.y,n.z].every(Number.isFinite)));
  const before=c.nodes.at(-1).x;
  for(let i=0;i<24;i++)c.step(3200);
  assert(Math.abs(c.nodes.at(-1).x-before)>.1);
  console.log(b.name,material,m.waist,m.hip,m.length,s);
}
for(const material of ['cotton','silk','denim'])verify(B.form(),material);
if(process.argv[2]){
  const dir=process.argv[2];
  for(const file of fs.readdirSync(dir).filter(p=>/^LH0[1-5]-[FM]-187\.obj$/.test(p))){
    verify(B.readLH(fs.readFileSync(path.join(dir,file),'utf8'),file),'cotton');
  }
}
