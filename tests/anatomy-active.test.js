'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
if(!global.THREE)global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-export','solid-sections',
  'skull-vault','skull-base','skull-face','solid-skull','solid-fields','solid-ends','solid-teeth','anatomy-bite',
  'solid-muscle','anatomy-detail','anatomy-bones','anatomy','anatomy-skin','anatomy-envelope','anatomy-tissue',
  'sewing','sewing-drape','anatomy-avatar','sewing-walk','anatomy-fabric','anatomy-dress','anatomy-actions',
  'anatomy-impact','anatomy-impact-view','anatomy-active','anatomy-spatial','anatomy-drive-hints','anatomy-spatial-view'])require('../'+f);
const A=AltSolid.anatomy,P=A.physique,B=P.spatial,V=THREE.Vector3,d=A.defaults();
d.tissue={style:'dress'};
Object.assign(d.values,{turn:-12,shoulders:331,chest:252,depth:172,hips:178,muscle:87,bone:94,Lraise:16,Rraise:16});
const model=A.build(d,'skin');
const near=(x,y,tol=1e-7)=>assert.ok(Math.abs(x-y)<tol,x+' != '+y);
const mat=P.activeSolids;
let discrepancy=0,peakResidual=0;
const params=B.prepare(d,{nonlinear:true},model);
const sys=B.system(params,true),assembly=sys.tissue;
assert.equal(assembly.stats().elements,14976);
assert.ok(assembly.neighbors.length>0);
assert.equal(assembly.sites.length,312);
for(let i=0;i<104;i++){
  const row=params.muscles[i],L=1000*sys.rest[i],o=mat.build(row,L);
  near(o.t[0].elements.length+o.t[1].elements.length+o.belly.length,144);
  const drive=.6*row.force;
  near(mat.solve(o,L,0),0,1e-6);near(o.J,1);
  const force=mat.solve(o,L,drive);
  assert.ok(force>0&&o.h>0&&o.minJ>0&&o.error<2e-7);
  assert.ok(mat.endStress(o,0)>0&&mat.endStress(o,1)>0);
  const {out,fibres}=mat.field(o,L,drive,o.x,o.y,o.h);
  assert.ok(out.length===144&&out.every(v=>v>=0&&Number.isFinite(v)));
  assert.ok(fibres.length===72&&fibres.every(a=>Math.abs(Math.hypot(...a)-1)<1e-10));
  // Independent energy differences at a non-equilibrium, deformed state.
  const u=[.024,-.019,.11];o.load=.63;
  function energy(a){assert.ok(mat.evaluate(o,L*.985,drive,...a,true));return o.W}
  energy(u);const residual=o.residual;
  for(let k=0;k<3;k++){
    const a=u.slice(),b=u.slice(),h=1e-6;
    a[k]+=h;b[k]-=h;
    const derivative=(energy(a)-energy(b))/(2*h);
    const error=Math.abs(derivative-residual[k])/Math.max(1,Math.abs(residual[k]));
    discrepancy=Math.max(discrepancy,error);assert.ok(error<.0001);
  }
  o.load=0;
  mat.solve(o,.95*L,drive);
  assert.ok((1+o.x)*(1+o.y)>1&&o.minJ>0);
  peakResidual=Math.max(peakResidual,o.error);
}
console.log('energy gradient',discrepancy,'equilibrium residual',peakResidual);
for(const straight of [false,true]){
  const m=B.prepare(d,{straight,nonlinear:true},model);
  const plan=m.warm.plan;plan.goal=m.warm.goal;
  const sim=B.simulation(m),r=sim.run(plan,{...B.precise,record:true});
  assert.ok(r&&B.returned(r)&&B.admissible(m,r));
  assert.ok(r.solid.minJ>0&&r.solid.contactPeak>0&&r.solid.fasciaPeak>0);
  assert.ok(r.solid.steps>1500&&r.solid.gapError<.01);
  assert.ok(r.samples.every(s=>s.solidFrame.length===1248&&s.solidFrame.every(Number.isFinite)));
  assert.ok(r.samples.filter(s=>s.t<=0).every(s=>Math.hypot(...s.q.map((x,j)=>x-m.q0[j]))<1e-6));
  for(let j=0;j<6;j++)near(sim.b.tissue.reactions[j],0,1e-8);
  const legacy=B.simulation(m,false).run(plan,B.precise);
  assert.ok(legacy&&!legacy.solid&&Math.abs(legacy.power-r.power)>1);
  console.log(straight?'straight':'free',r.power,r.peak,r.solid.minJ);
  if(process.argv.includes('--refine')){
    for(const extra of [{sectors:12},{solidStep:.0005},{compression:0},{fascia:0}]){
      const alt=B.simulation({...m,...extra}).run(plan,B.precise);
      assert.ok(alt&&B.returned(alt)&&B.admissible(m,alt));
      if(extra.compression===0)near(alt.solid.contactPeak,0);
      else if(extra.fascia===0)near(alt.solid.fasciaPeak,0);
      else for(const key of ['power','peak','maxDent','impulse'])near(alt[key]/r[key],1,.01);
      assert.ok(Math.abs(alt.power-r.power)>1e-4);
      console.log(extra,alt.power,alt.peak);
    }
  }
}
if(process.argv.includes('--sweep'))for(const [id] of P.presets)for(const straight of [false,true]){
  const doc=structuredClone(d);P.preset(doc,id);
  const m=B.prepare(doc,{straight,nonlinear:true}),out=B.optimize(m);
  assert.ok(B.admissible(m,out)&&B.returned(out)&&out.solid.minJ>0);
  console.log(id,straight,out.solid.runs,out.power);
}
