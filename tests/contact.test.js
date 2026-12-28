'use strict';
const assert = require('node:assert/strict');
if (!global.AltSolid) {
  global.THREE = require('node:vm').runInThisContext(
    require('node:fs').readFileSync(require.resolve('../three.r160.js'), 'utf8') + ';THREE');
  require('../cad-geometry');
  require('../solid-core');
}
for (const mod of ['solid-contact', 'escapement-models', 'escapement-map']) require('../' + mod);
const S = AltSolid, {gjk, sweep, step, impact, vertices} = S.contact;
function near(a,b,tol=1e-6){assert.ok(Math.abs(a-b)<tol,a+' vs '+b)}
function box(x,y=0,z=0,w=1,d=1,h=1) {
  return Array.from({length:8},(_,i)=>[x+(i&1?w:-w),y+(i&2?d:-d),z+(i&4?h:-h)]);
}
const A = box(0);
near(gjk(A,box(3)).distance,1);
near(gjk(A,box(3,4)).distance,Math.sqrt(5));
near(gjk(A,box(-1.9)).depth,.1);
near(gjk(A,box(2)).depth,0);
near(gjk(A,A).depth,2);
const fast=sweep(A,box(18),[6400,0,0],.02);
assert(fast.hit);near(fast.t,.0025,1e-10);
assert(!sweep(A,box(18),[-100,0,0],1).hit);
assert(!sweep(A,box(18),[100,0,0],.15).hit);
const spin=sweep(box(0,0,0,3,.1,.1),box(0,2,0,.1,.1,.1),[0,0,0],1,[0,0,Math.PI]);
assert(spin.hit);near(spin.t,Math.atan2(1.9,.1)*2/Math.PI-.5,2e-6);
const slide={mass:[1,1],v:[.3,-1],force:[0,0],dt:.1,contacts:[{N:[0,1],T:[1,0],mu:.2}]};
near(step(slide).v[0],.1);
near(step({...slide,v:[-.3,-1]}).v[0],-.1);
near(step({...slide,v:[.1,-1]}).v[0],0);
near(step({...slide,v:[.1,1]}).impulses[0].normal,0);
near(step({...slide,contacts:[{N:[0,1],gap:.04}]}).v[1],-.4);
const pair={mass:[1,1,.02],v:[.3,-1,1],force:[0,-9.81,0],dt:.01,
  contacts:[-.2,.2].map(x=>({N:[0,1,x],T:[1,0,.015],mu:.2}))};
for(const fixed of [false,true]) {
  const r=step({...pair,joints:fixed?[{row:[1,0,0]}]:[]});
  near(r.impulses[0].normal+r.impulses[1].normal,1.0981);
  near(r.v[0],fixed?0:.08038);near(r.v[1],0);near(r.v[2],0);
  for (const p of r.impulses)assert(Math.abs(p.tangent)<=.2*p.normal+1e-10);
}
const u=impact(),v=impact({n:32});
near(v.peak/u.peak,1,.001);near(v.error,0,.0002);
assert(v.bounce<1&&v.loss>0&&v.peak>40&&v.peak<42);
near(impact({damping:0}).error,0,.001);
for(const [i,{m,doc}] of S.verges.entries()){
  const rows=S.build(JSON.parse(JSON.stringify(doc)));
  const points=id=>vertices(rows.find(a=>a.p.id===id).g);
  const tooth=points(11),pallet=points(27);
  assert(gjk(tooth,pallet).distance>0);
  near(Math.max(...tooth.map(v=>v[1])),86.5*m.scale,1e-5);
  near(Math.max(...tooth.map(v=>v[2])),m.H-m.tipgap,1e-5);
  const r=S.vergeMap.analyze(m);
  assert(r.stable&&r.sensitivity<1e-4&&r.delta<1e-5);
  near(r.period,[3.689149,1.061015,.382242][i],.000002);
  near(r.lambda,[.146727,.953759,.877467][i],.00002);
  assert.equal(r.recover,[3,83,31][i]);
  assert.equal(r.trace.filter(a=>a.phase==='受け').length,2);
  near(r.trace.at(-1).b-r.trace[0].b,2*Math.PI/15);
  assert.throws(()=>S.vergeMap.analyze(m,{T:m.weak}),/静止摩擦/);
  assert.throws(()=>S.vergeMap.analyze(m,{offset:5*m.scale}),/届きません/);
  const rough=S.vergeMap.analyze(m,{mu:.35});
  assert(rough.stable&&rough.period<r.period);
}
console.log('GJK/EPA, rotating CCD, contact MLCP, bar FEM and three clock return maps OK');
