'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
require('../embryo-reference.js');
require('../embryo-model.js');
require('../embryo-late.js');
require('../embryo-audit.js');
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

const r=sim.solve(),a=FlyAudit.audit(r);
assert.ok(sim.state(150).h>5&&sim.state(150).h<6);
assert.ok(sim.state(180).h>34.5);
const frame=sim.state(166), before=frame.core.slice(),e=frame.e.slice();
assert.equal(sim.state(180).inv,0);
assert.ok(a.inv>52&&a.inv<55&&a.ap>28&&a.ap<32);
assert.ok(a.swaps>100&&a.vol<4.5);
assert.equal(a.b.n,99);assert.equal(a.e.n,58);
assert.ok(a.b.rmse<.05&&a.e.rmse<.20&&a.peak.n===6&&a.peak.mae<=1);
assert.equal(a.rows.find(x=>x.name.includes('20分')).low,1.8*32);
assert.ok(a.rows.every(x=>Number.isFinite(x.value)&&Number.isFinite(x.delta)&&FlyAudit.refs[x.source]));
// Closed, orientable mesh without inverted faces relative to the initial grid.
function geometry(t,force=1){
  const s=sim.state(t,force), p=s.tissue, tri=s.net.tris, edges=new Set();
  for(let k=0;k<tri.length;k+=3){
    for(let j=0;j<3;j++){
      const a=tri[k+j],b=tri[k+(j+1)%3],id=a*M.N+b;
      assert.ok(!edges.has(id));edges.add(id);
    }
    const i=3*tri[k],j=3*tri[k+1],l=3*tri[k+2];
    const normal=(p,k)=>{
      const a=(k+1)%3,b=(k+2)%3;
      return (p[j+a]-p[i+a])*(p[l+b]-p[i+b])-(p[j+b]-p[i+b])*(p[l+a]-p[i+a]);
    };
    let sign=0;
    for(let d=0;d<3;d++)sign+=normal(p,d)*normal(sim.mesh.pos,d);
    assert.ok(sign>0,'inverted triangle '+k/3+' at '+t);
  }
  for(const id of edges)assert.ok(edges.has(id%M.N*M.N+Math.floor(id/M.N)));
}
for(const t of [180,192,200,220,240])geometry(t);
const edge=sim.state(240).tissue.slice(),next=sim.state(240.00001);
assert.ok(next.tissue.every((x,j)=>Math.abs(x-edge[j])<.001));
assert.equal(r.late.frames[0].band,a.ap);
const ev=r.late.events;
const events=['turn','retraction','open','closed','twitch','wave','air','breach','hatch'];
events.forEach((v,i)=>assert.ok(ev[v]>(i?ev[events[i-1]]:240)));
assert.equal(sim.state(ev.hatch).late.exit,1);
assert.ok(sim.state(ev.hatch-.125).late.exit<1);
assert.equal(sim.state(ev.closed).late.gap,0);
assert.ok(sim.state((ev.closed+ev.open)/2).skin.some(x=>x===0));
assert.ok(sim.state(ev.hatch).tissue.every((v,j)=>j%3||v<-250));
for(let t=241;t<=r.late.end;t++){
  const x=sim.state(t);
  assert.ok(x.tissue.every(Number.isFinite));
  assert.ok(x.organs.every(o=>o.path.every(p=>p.every(Number.isFinite))));
  for(const name of ['seg','retract','zip','gut','muscle','nerve','coord','air','open','work','exit']){
    assert.ok(x.late[name]>=0&&x.late[name]<=1);
    assert.ok(x.late[name]>=r.late.frames[t-241][name]);
  }
}
assert.ok(FlyAudit.transfer(r,r).every(x=>x.delta===0));
assert.deepEqual(sim.state(166).core,before);
assert.deepEqual(sim.state(166).e,e);
console.log('PASS reference, 241 early states, full minute trajectory, 4h boundary, event thresholds, rewind');
const results=[];
function variant(force=1,D=210,flow=1){
  const x=sim.solve(force,D,flow),au=FlyAudit.audit(x);
  const changes=FlyAudit.transfer(r,x);
  results.push({D,force,flow,events:x.late.events,changes,validation:au});
  console.log({D,force,flow,inv:au.inv,ap:au.ap,swaps:au.swaps,hatch:au.hatch});
  return changes.map(q=>q.delta);
}
variant();
for(const D of [50,400]){
  const changes=variant(1,D);
  assert.equal(changes[0],0);
  for(const d of changes.slice(1))assert.ok(d!=null&&Math.abs(d)>1e-7);
}
const noFlow=variant(1,210,0);
for(const d of noFlow.slice(0,9))assert.ok(Math.abs(d)>1e-7);
for(const force of [0,.5,1.1]){
  const changes=variant(force);
  assert.ok(changes.slice(0,6).every(x=>x===0));
  assert.ok(Math.abs(changes[6])>1);
  if(force<1){
    assert.equal(changes.at(-1),null);
    assert.equal(sim.solve(force).late.end,1440);
    assert.ok(sim.state(1440,force).late.exit<1);
  }
  for(const t of [180,192,200,220,240])geometry(t,force);
}
assert.deepEqual(sim.state(166).core,before);
assert.deepEqual(sim.state(166).e,e);
assert.throws(()=>sim.state(10,1,800));
assert.throws(()=>sim.solve(-.1));
const refined=FlyAudit.audit(M.build({step:.125}).solve());
assert.ok(Math.abs(refined.inv-a.inv)<.2&&Math.abs(refined.ap-a.ap)<.02);
const refinement={step_min:.125,inv_diff_um:refined.inv-a.inv,ap_diff_um:refined.ap-a.ap,hatch_diff_min:refined.hatch-a.hatch};
console.log('PASS causal tests, mesh connectivity, half-step comparison',refinement);
if(process.argv.includes('--json')){
  require('node:fs').writeFileSync('docs/embryo-validation.json',JSON.stringify({sources:FlyAudit.refs,refinement,results},null,2)+'\n');
}
