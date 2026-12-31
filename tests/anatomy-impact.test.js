'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
if(!global.THREE)global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-export','solid-sections',
  'skull-vault','skull-base','skull-face','solid-skull','solid-fields','solid-ends','solid-teeth','anatomy-bite',
  'solid-muscle','anatomy-detail','anatomy-bones','anatomy','anatomy-skin','anatomy-envelope','anatomy-tissue',
  'sewing','sewing-drape','anatomy-avatar','sewing-walk','anatomy-fabric','anatomy-dress','anatomy-actions',
  'anatomy-impact','anatomy-impact-view'])require('../'+f);
const A=AltSolid.anatomy,P=A.physique,I=P.impact,V=THREE.Vector3;
const near=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<tol,x+' != '+y);
const rod=[['arm',.02,1e9]],area=.02**2*Math.PI;
near(I.beam([[0,0],[1,0]],1,0,rod).compliance,1/(1e9*area),1e-12);
const bent=I.beam([[0,0],[0,.5],[0,1]],1,0,rod.concat(rod));
near(bent.compliance,1/(3*1e9*area*.02**2/4),1e-12);
near(bent.loads.arm.moment,1);
const d=A.defaults();d.tissue={style:'dress'};
Object.assign(d.values,{turn:-12,shoulders:331,chest:252,depth:172,hips:178,muscle:87,bone:94,Lraise:16,Rraise:16});
const m=I.prepare(d),r=I.optimize(m),model=A.build(d,'skin');
assert.equal(m.muscles.length,11);
assert.equal(r.bag.basis.length,204);
assert.equal(I.run(m,r.bag,r.plan.map(()=>[0,.16,0])),null);
assert.equal(I.run({...m,bagZ:3},r.bag,r.plan),null);
assert.ok(r.valid>0&&r.count>1600&&r.power>0&&r.hit<r.powerT&&r.powerT<r.exit);
assert.ok(r.maxSwing>0&&r.work>0&&r.maxDent>0&&r.maxDent<m.radius);
near(r.contributions.reduce((a,b)=>a+b),r.approach);
const h=.0000625;
near(r.samples.reduce((a,s)=>a+s.force*h,0),r.impulse);
near(r.samples.reduce((a,s)=>a+s.watts*h,0),r.work);
assert.ok(r.work>m.bagMass*9.81*(1.22-Math.sqrt(1.22**2-r.maxSwing**2)));
for(const k of ['拳','手首','肘','肩']){
  const a=r.frame.loads[k];
  near(Math.hypot(a.axial,a.shear),1);
  assert.ok(a.stress>0&&a.displacement>0);
}
const finer=I.run(m,r.bag,r.plan,{dt:.000125,sub:h/2});
for(const key of ['peak','power','impulse','maxDent'])near(finer[key]/r[key],1,.02);
const patch=I.field(r.bag,r.samples.find(s=>s.t===r.dentT).y);
near(patch[12*32],r.maxDent);
for(let i=1;i<16;i++)near(patch[12*32+i],patch[13*32-i]);
for(const s of r.samples){
  assert.ok(s.force>=0&&Number.isFinite(s.x));
  if(!s.active)continue;
  assert.ok(s.active.every(a=>a>=0&&a<=1));
  assert.ok(s.tension.every(a=>a>=0));
  assert.ok(Math.hypot(s.ground,s.turn/(.217*m.leg/.835))<=m.mass*9.81*m.friction+1e-8);
  if(s.t<r.hit)near(s.force,0);
}
for(const s of r.samples.filter((s,j)=>j%50===0)){
  const {v,posed,h}=I.rig(model,d,s.q),g=I.geometry(m,s.q);
  const p=new V(0,-.9*v.hand,0).applyMatrix4(posed.frames.get('Rpalm'));
  near(p.distanceTo(new V(g.x*1000,h,g.z*1000)),0);
  for(const [side,k] of [['L',1],['R',-1]]){
    const foot=new V().setFromMatrixPosition(posed.frames.get(side+'sole'));
    near(foot.distanceTo(new V(k*v.hips/2,v.foot*.76,k*m.leg*143)),0);
  }
}
// Sampling inside a single 60 Hz cloth interval must not inject motion.
const cloth={},strike=r.samples.find(s=>s.t===r.peakT);
const initial=I.surface(model,d,m,r,strike,false,false,cloth,0);
const x0=cloth.sim.x.slice();
for(let i=0;i<4;i++){
  const skin=I.surface(model,d,m,r,strike,true,true,cloth,.001);
  assert.equal(skin.drape.steps,initial.drape.steps);
  assert.deepEqual(cloth.sim.x,x0);
  assert.equal(skin.fabric.inside,0);
}
const change=structuredClone(d);change.values.muscle=110;
const muscles=I.prepare(change).muscles;
assert.ok(muscles.every((u,i)=>u.force>m.muscles[i].force));
const variants=process.argv.includes('--sweep')?P.presets.map(a=>a[0]):['athletic'];
for(const key of variants){
  const doc=structuredClone(d);P.preset(doc,key);
  const next=I.prepare(doc),trial=I.optimize(next);
  assert.notDeepEqual(trial.plan,r.plan);
  assert.ok(trial.power>0&&trial.peak>0);
  console.log('impact',key,Math.round(trial.power),'W',Math.round(trial.peak),'N');
}
console.log('Impact FEM, muscle actuation, convergence and grounded poses passed',r.count,r.power,r.peak);
