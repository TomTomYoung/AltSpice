'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
if(!global.THREE)global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-export','solid-sections',
  'skull-vault','skull-base','skull-face','solid-skull','solid-fields','solid-ends','solid-teeth','anatomy-bite',
  'solid-muscle','anatomy-detail','anatomy-bones','anatomy','anatomy-skin','anatomy-envelope','anatomy-tissue',
  'sewing','sewing-drape','anatomy-avatar','sewing-walk','anatomy-fabric','anatomy-dress','anatomy-actions',
  'anatomy-impact','anatomy-impact-view','anatomy-spatial','anatomy-drive-hints','anatomy-spatial-view'])require('../'+f);
const A=AltSolid.anatomy,P=A.physique,B=P.spatial,V=THREE.Vector3,d=A.defaults();
d.tissue={style:'dress'};
Object.assign(d.values,{turn:-12,shoulders:331,chest:252,depth:172,hips:178,muscle:87,bone:94,Lraise:16,Rraise:16});
const model=A.build(d,'skin'),m=B.prepare(d),b=B.system(m);
const near=(x,y,tol=1e-7)=>assert.ok(Math.abs(x-y)<tol,x+' != '+y);
assert.equal(m.nodes.length,45);
assert.equal(m.muscles.length,104);
assert.deepEqual(m.muscles.map(p=>p.id).sort(),model.rows.filter(p=>p.p.muscle).map(p=>p.p.id).sort());
const idle=m.muscles.map(()=>[0,.2,0]);
near(b.ground[1]+b.ground[4],9.81*m.mass);
for(let step=0;step<100;step++){
  b.forward();b.inertia();b.floor();b.drive(idle,step*.002,.002);b.step(.002,0);
}
b.q.forEach((x,i)=>near(x,m.q0[i]));
b.q[1]+=.025;b.forward();b.floor();b.ground.forEach(x=>near(x,0));
b.reset();b.v[0]=3;b.forward();b.floor();
assert.ok(b.foot.every(a=>a.forces[3]<0&&a.forces[6]===1));
// Drive each muscle in isolation. Other activities must remain zero. Test
// virtual work and ensure each independent force reaches a moving coordinate.
for(let i=0;i<104;i++){
  const commands=idle.slice();commands[i]=[0,.2,.95];
  b.reset();b.forward();b.inertia();b.floor();b.drive(commands,.07,.002);
  assert.equal(b.tension.filter(x=>x>0).length,1);
  assert.ok(b.tension[i]>0);
  const row=m.muscles[i];
  for(const [j,lever] of row.levers)near(b.f[j]+b.bias[j],lever*b.tension[i]);
  b.step(.002,0);
  assert.ok(row.levers.some(([j])=>Math.abs(b.v[j])>1e-8),row.id);
}
for(const straight of [false,true]){
  const params=B.prepare(d,{straight}),out=B.optimize(params),sim=B.simulation(params);
  assert.ok(out.valid>0&&out.power>0&&out.peak>0&&out.work>0);
  assert.ok(B.admissible(params,out)&&out.approach>0);
  assert.equal(out.plan.length,104);
  near(out.approach,out.contributions.reduce((a,b)=>a+b));
  const fine=sim.run(out.plan,{dt:.00025,sub:.00003125,modes:204});
  for(const key of ['power','peak','impulse','maxDent'])near(fine[key]/out[key],1,.03);
  const samples=out.samples.filter(s=>s.length),start=new V().fromArray(samples[0].hand);
  const hit=samples.find(s=>s.t===out.hit),line=new THREE.Line3(start,new V().fromArray(hit.hand));
  let dist=0,swing=0,side=0,force=0;
  for(let n=0;n<samples.length;n++){
    const s=samples[n],p=new V().fromArray(s.hand);
    if(s.t<=out.hit)dist=Math.max(dist,p.distanceTo(line.closestPointToPoint(p,true,new V())));
    assert.ok(s.tension.every(x=>Number.isFinite(x)&&x>=0));
    assert.ok(s.length.every(x=>x>0));
    assert.ok(s.active.every(x=>x>=0&&x<=1));
    assert.equal(s.pads.length,12);
    force+=s.force*B.precise.sub;
    for(const pad of s.pads){
      assert.ok(pad[4]>=0&&Math.hypot(pad[3],pad[5])<=pad[4]*params.friction+1e-7);
      if(pad[1]>.00001)near(pad[4],0);
    }
    for(let k=0;k<2;k++){
      const cop=B.pressure(s,k);near(cop.y,s.ground[k*3+1]);
    }
    if(n%43===0){
      const {posed,v}=B.rig(model,d,params,s.q);
      const hand=new V(0,-v.hand*.9,0).applyMatrix4(posed.frames.get('Rpalm'));
      near(hand.distanceTo(p.multiplyScalar(1000)),0);
      swing=Math.max(swing,Math.abs(s.q[1]-params.q0[1]));
      side=Math.max(side,Math.abs(s.q[0]));
    }
  }
  near(force,out.impulse);
  assert.ok(swing>.0001&&side>.0001);
  near(out.deviation,dist);
  if(straight)assert.ok(dist<=.010&&out.back<=.006&&out.lateral<=.055);
  const body=B.surface(model,d,params,out,hit,true,false,{},0,7);
  assert.ok(body.rows.every(row=>row.mesh.attributes.position.array.every(Number.isFinite)));
  assert.equal(body.fabric.inside,0);
  console.log(straight?'straight':'free',out.count,Math.round(out.power),'W',Math.round(out.peak),'N',dist*1000,'mm');
}
// A high-inertia case used to lose the straight solution in coarse ranking.
{
  const doc=structuredClone(d);doc.values.muscle=150;
  const params=B.prepare(doc,{straight:true,friction:1,bagMass:65,stiffness:180});
  let progress=0;
  const r=B.optimize(params,n=>{assert.ok(n>progress);progress=n});
  assert.ok(B.admissible(params,r)&&r.power>0&&r.count>=progress&&r.count<=986);
  console.log('straight at upper slider bounds',r.count,Math.round(r.power),'W',1000*r.deviation,'mm');
}
if(process.argv.includes('--sweep'))for(const [id] of P.presets)for(const straight of [false,true]){
  const doc=structuredClone(d);P.preset(doc,id);
  const params=B.prepare(doc,{straight}),out=B.optimize(params);
  assert.ok(B.admissible(params,out)&&out.power>0);
  console.log(id,straight?'straight':'free',Math.round(out.power),out.deviation*1000);
}
console.log('All 104 actuators, support, 3D motion and trajectory constraints passed');
