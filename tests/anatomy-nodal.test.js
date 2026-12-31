'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
if(!global.THREE)global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-export','solid-sections',
  'skull-vault','skull-base','skull-face','solid-skull','solid-fields','solid-ends','solid-teeth','anatomy-bite',
  'solid-muscle','anatomy-detail','anatomy-bones','anatomy','anatomy-skin','anatomy-envelope','anatomy-tissue',
  'sewing','sewing-drape','anatomy-avatar','sewing-walk','anatomy-fabric','anatomy-dress','anatomy-actions',
  'anatomy-impact','anatomy-impact-view','anatomy-active','anatomy-nodal','anatomy-spatial','anatomy-drive-hints','anatomy-spatial-view'])require('../'+f);
const A=AltSolid.anatomy,P=A.physique,B=P.spatial,V=THREE.Vector3,d=A.defaults();
d.tissue={style:'dress'};
Object.assign(d.values,{turn:-12,shoulders:331,chest:252,depth:172,hips:178,muscle:87,bone:94,Lraise:16,Rraise:16});
const model=A.build(d,'skin');
const near=(x,y,tol=1e-7)=>assert.ok(Math.abs(x-y)<tol,x+' != '+y);
const F=P.nodal,params=B.prepare(d,{nodal:true},model),system=B.system(params,true);
const {solids,ribbons}=system.tissue;
assert.equal(solids.length,104);
assert.ok(ribbons.length>0);
const key=ids=>ids.slice().sort((a,b)=>a-b).join(',');
for(const o of solids){
  assert.equal(o.ref.length,63);
  assert.equal(o.sheet.length,96);
  assert.equal(o.tets.length,144);
  const facets=new Map(),used=new Set();
  for(const e of o.tets){
    const ids=e.ids.map(i=>i/3);
    for(const id of ids){
      used.add(id);
      const k=key(ids.filter(i=>i!==id));
      facets.set(k,(facets.get(k)||0)+1);
    }
  }
  assert.equal(used.size,63);
  for(const f of o.faces){
    assert.equal(facets.get(key(f.ids)),1);
    facets.delete(key(f.ids));
  }
  for(const n of facets.values())assert.equal(n,2);
  const drive=.35*o.row.force;
  near(F.evaluate(o,0),0);
  // A non-affine perturbation of every free coordinate. Check work against
  // the energy gradient for a tendon, belly and sheath in each solid.
  for(let i=21;i<168;i++)o.u[i]=.004*Math.sin(i*23+.7);
  F.evaluate(o,drive);
  const g=o.grad.slice(),h=1e-5;
  for(const k of [22,30,64,87,94,113,144,167]){
    const a=o.u[k];
    o.u[k]=a+h;const plus=F.evaluate(o,drive);
    o.u[k]=a-h;const minus=F.evaluate(o,drive);
    o.u[k]=a;near((plus-minus)/(2*h),g[k],2e-5);
  }
  o.u.fill(0);
  F.equilibrium(o,o.L,drive,50,.00001);
  assert.ok(o.minJ>0&&o.T>0&&o.peak>0&&o.residual<.05,o.row.id);
  assert.ok(o.u.slice(0,21).every(x=>x===0)&&o.u.slice(168).every(x=>x===0));
}
const out=new Float64Array(6);
near(F.closest([0,0,0,1,0,0,0,1,0],[0,1,2],.25,.5,2,out),4);
near(out[0],.25);near(out[1],.25);near(out[2],.5);
for(const o of solids)F.transform(o);
const {a,b}=ribbons[0];
F.contact(a,b,1);
F.contact(b,a,1);
assert.ok(a.pairs+b.pairs>0);
for(let k=0;k<3;k++){
  let sum=0;
  for(let i=k;i<a.force.length;i+=3)sum+=a.force[i]+b.force[i];
  near(sum,0);
}
for(const straight of [false,true]){
  const m=B.prepare(d,{straight,nodal:true},model);
  const plan={...m.warm.plan,goal:m.warm.goal};
  function run(step){
    m.solidStep=step;
    const r=B.simulation(m).run(plan,{...B.precise,record:true});
    assert.ok(B.returned(r)&&B.admissible(m,r));
    const {joints:j,solid:s}=r;
    near(j.gap,0,1e-11);near(j.slip,0,1e-11);
    assert.ok(j.all>j.pre&&j.pre>0);
    near(j.pre,j.loss.reduce((a,b)=>a+b,0));
    assert.deepEqual([s.nodes,s.free,s.elements,s.faces],[6552,15288,14976,11232]);
    assert.equal(s.membranes,9984+s.bridges);
    assert.ok(s.contacts>0&&s.contactPeak>0&&s.fasciaPeak>0&&s.energy>0);
    assert.ok(s.minJ>.5&&s.error<.1);
    const states=new Set(r.samples.map(x=>x.nodes));
    assert.equal(states.size,s.steps);
    for(const state of states){
      assert.equal(state.u.length,19656);
      assert.equal(state.extra.length,312);
      assert.ok(state.u.every(Number.isFinite)&&state.extra.every(Number.isFinite));
    }
    console.log({straight,step,power:r.power,peak:r.peak,loss:j.pre,minJ:s.minJ,error:s.error});
    return r.power;
  }
  const watts=run(.004);
  near(watts,straight?947.4:1289.9,2);
  if(process.argv.includes('--refine'))near(run(.002)/watts,1,.005);
}
if(process.argv.includes('--sweep'))for(const [id] of P.presets)for(const straight of [false,true]){
  const doc=structuredClone(d);P.preset(doc,id);
  const m=B.prepare(doc,{straight,nodal:true}),r=B.optimize(m);
  assert.ok(B.admissible(m,r)&&B.returned(r)&&r.solid.minJ>0);
  console.log(id,straight,r.power,r.solid.minJ);
}
