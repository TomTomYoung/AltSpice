'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
if(!global.THREE)global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-export','solid-sections',
  'skull-vault','skull-base','skull-face','solid-skull','solid-fields','solid-ends','solid-teeth','anatomy-bite',
  'solid-muscle','anatomy-detail','anatomy-bones','anatomy','anatomy-skin','anatomy-envelope','anatomy-tissue',
  'sewing','sewing-drape','anatomy-avatar','sewing-walk','anatomy-fabric','anatomy-dress','anatomy-actions',
  'anatomy-impact','anatomy-impact-view','anatomy-active','anatomy-nodal','anatomy-dynamic','anatomy-spatial','anatomy-drive-hints','anatomy-dynamic-hints','anatomy-spatial-view'])require('../'+f);
const A=AltSolid.anatomy,P=A.physique,B=P.spatial,V=THREE.Vector3,d=A.defaults();
d.tissue={style:'dress'};
Object.assign(d.values,{turn:-12,shoulders:331,chest:252,depth:172,hips:178,muscle:87,bone:94,Lraise:16,Rraise:16});
const model=A.build(d,'skin');
const near=(x,y,tol=1e-7)=>assert.ok(Math.abs(x-y)<tol,x+' != '+y);
const F=P.dynamic,N=P.nodal,straight=process.argv.includes('--straight');
const stable=process.argv.includes('--stable');
const m=B.prepare(d,{straight,dynamic:true,driveSet:stable?1:0},model);
assert.equal(m.optimized.plan.length,104);
m.certify=true;
if(process.argv.includes('--refine'))m.solidStep=.002;
const sim=B.simulation(m,true),solids=sim.b.tissue.solids;
assert.equal(solids.length,104);
for(const o of solids){
  assert.equal(o.tets.length,432);
  assert.equal(o.u.length,351);
  assert.ok(o.dynamic.mass.every(a=>a>0));
  const faces=new Map();
  for(const el of o.tets){
    assert.ok(el.V>0);
    for(const j of el.ids){
      const f=el.ids.filter(k=>k!==j).sort((a,b)=>a-b).join(',');
      faces.set(f,(faces.get(f)||0)+1);
    }
  }
  assert.ok([...faces.values()].every(n=>n===1||n===2));
  assert.equal([...faces.values()].filter(n=>n===1).length,132);
  const x=o.u;
  for(let i=0;i<x.length;i++)x[i]=.0007*Math.sin(7*i);
  const drive=.22*o.row.force;
  N.evaluate(o,drive,true);
  const g=o.grad.slice(),h=1e-5;
  for(const i of [24,81,147,189,202,253,316,349]){
    const a=x[i];
    x[i]=a+h;const plus=N.evaluate(o,drive);
    x[i]=a-h;const minus=N.evaluate(o,drive);
    x[i]=a;near(g[i],(plus-minus)/(2*h),3e-5);
  }
  const ke=o.dynamic.commit(o);
  assert.ok(ke>0);
  near(o.dynamic.v[220],x[220]/o.dynamic.dt);
  o.grad.fill(0);o.dynamic.inertia(o);
  near(o.grad[220],-o.dynamic.mass[220]*o.dynamic.v[220]/o.dynamic.dt,1e-11);
}
// A pair of separated endpoint meshes that trade places in one step
// must not pass the continuous test.
const pair=solids.slice(0,2);
for(const [k,o] of pair.entries()){
  o.past.fill(k*10);o.spatial.fill((1-k)*10);
  o.prior.fill(k*10);o.boxes3.fill((1-k)*10);
}
assert.throws(()=>F.verify(pair,new Map()),/再検査/);
const copy={...m,fixed:{2:[.1,.3,.4]}};
const evo=F.population(copy),pool=Array.from({length:6},(_,i)=>({x:evo.initial(i),score:i}));
for(let i=0;i<6;i++){
  const child=evo.child(pool,i,0);
  assert.deepEqual(child.plan[2],copy.fixed[2]);
  assert.ok(child.plan.every(a=>a[0]>=0&&a[0]<=.32&&a[1]>=.04&&a[1]<=.355&&a[2]>=0&&a[2]<=1));
}
const plan=m.optimized.plan.slice();plan.goal=m.optimized.goal;
const refine=process.argv.includes('--refine'),debug={};
let r=sim.run(plan,{...B.precise,debug,record:!refine});
const failed=!r;
if(failed&&refine&&!stable){
  console.log('Recovery rejected',debug);
  r=sim.run(plan,{...B.precise,follow:0});
  assert.ok(r);

}
assert.ok(r&&B.admissible(m,r));
const s=r.solid;
console.log(JSON.stringify({straight,step:s.dt,power:r.power,peak:r.peak,hit:r.hit,
  returned:!failed&&B.returned(r),deviation:r.deviation,hand:failed?null:r.returnHand,base:failed?null:r.returnBase,
  angle:failed?null:r.returnAngle,velocity:failed?null:r.returnVelocity,speed:failed?null:r.returnSpeed,...s,stations:undefined}));
assert.equal(s.certified,104*103*32*s.steps);
assert.ok(s.dynamic&&s.error<.25&&s.minJ>0&&s.peakE>0&&s.contacts>0);
assert.equal(s.fasciaTets,29952);
assert.equal(s.free,32136);
if(stable)assert.ok(B.returned(r));
if(r.samples.length){
  assert.ok(B.returned(r));
  const frames=new Set(r.samples.map(a=>a.nodes));
  assert.equal(frames.size,s.steps);
  for(const f of frames){
    assert.equal(f.outer.length,162*104);
    assert.ok(f.outer.every(Number.isFinite)&&f.kinetic.every(x=>x>=0));
  }
  near(r.joints.gap,0);near(r.joints.slip,0);
}
