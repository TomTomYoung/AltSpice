'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
if(!global.THREE)global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-export','solid-sections',
  'skull-vault','skull-base','skull-face','solid-skull','solid-fields','solid-ends','solid-teeth','anatomy-bite',
  'solid-muscle','anatomy-detail','anatomy-bones','anatomy','anatomy-skin','anatomy-envelope','anatomy-tissue',
  'sewing','sewing-drape','anatomy-avatar','sewing-walk','anatomy-fabric','anatomy-dress','anatomy-actions','anatomy-motion'])require('../'+f);
const A=AltSolid.anatomy,P=A.physique;
const audit=require('./anatomy-dress-audit');
const full=process.argv.includes('--audit');
function design(id){
  const d=A.defaults();d.tissue={style:'dress'};
  if(id==='alchan')Object.assign(d.values,{turn:-12,shoulders:331,chest:252,depth:172,hips:178,muscle:87,bone:94,Lraise:16,Rraise:16});
  else P.preset(d,id);
  return d;
}
function compare(d){
  const plans=P.punches(d),m=A.build(d,'skin');
  assert.ok(plans.count>plans.lineCount&&plans.lineCount>0&&plans.power.peak>=plans.straight.peak);
  for(const mode of ['power','straight']){
    const plan=plans[mode];
    const p0=plan.path[0];
    for(let i=0;i<=32;i++){
      const v=P.gesture(d,mode,(.62+plan.duration*i/32)/plan.period);
      const pose=P.posed(m,v);
      const p=new THREE.Vector3(0,-.9*v.hand,0).applyMatrix4(pose.frames.get('Rpalm')).multiplyScalar(.001);
      assert.ok(p.distanceTo(plan.path[i])<1e-7,mode+' motion does not match power calculation');
      if(mode==='straight')assert.ok(Math.hypot(p.x-p0.x,p.y-p0.y)<1e-6,'line deviation');
      assert.ok(v.grip>99.99);
    }
    assert.equal(Math.max(...plan.curve),plan.peak);
  }
  return plans;
}
const ref=design('alchan'),plans=compare(ref);
const plus=design('alchan');plus.values.muscle=125;
assert.ok(compare(plus).power.peak>plans.power.peak);
const single=design('alchan');single.edits.Rtriceps={muscle:{width:62}};
assert.ok(P.punches(single).caps[3].area>plans.caps[3].area);
const seated=P.gesture(ref,'sit',.5),crouch=P.gesture(ref,'squat',.5);
assert.equal(seated.stool,1);
assert.equal(seated.Lhip,90);
assert.ok(crouch.Lknee>seated.Lknee&&crouch.riseY<seated.riseY);
assert.ok(P.gesture(ref,'jump',.475).riseY>210);
assert.ok(P.gesture(ref,'run',.25).Lhip>P.gesture(ref,'walk',.25).Lhip);
assert.throws(()=>A.design({...ref,values:{...ref.values,pivot:99}}));
// A folded patch must trigger vertex-to-face corrections, even if the
// production garment clears the whole cycle without a self contact.
{
  const fake={width:()=>180,data:{length:300}};
  const state=P.fabricTools.topology([],12,10,fake);
  for(const p of state.nodes){
    p.x=p.px=p.i*25;p.y=p.py=p.j*25;p.z=p.pz=0;
  }
  const p=state.nodes[9*12+7];
  p.x=p.px=80;p.y=p.py=86;p.z=p.pz=1;
  assert.ok(state.contact()[0]>0);
}
function run(id,mode,m,d){
  const period=P.period(d,mode),steps=full?(id==='alchan'?Math.ceil(period*60):36):4;
  const cloth={},s={id,mode,frames:steps+1,skin:0,self:0,layers:0,inside:0,over:0,edges:0,points:0,max:0,proximity:0};
  for(let i=0;i<=steps;i++){
    const v=P.gesture(d,mode,i/steps),posed=P.posed(m,v),doc={...d,values:v};
    if(i===Math.floor(steps/2)){
      const saved=A.build(JSON.parse(JSON.stringify(doc)),'skin');
      for(const [name,f] of posed.frames)assert.ok(f.elements.every((x,j)=>Math.abs(x-saved.frames.get(name).elements[j])<1e-6),name);
    }
    const b=P.solveSkin(posed,doc,{fast:true,cloth,dt:period/steps});
    const g=b.fabric,actual=audit(b);
    for(const k of ['skin','self','layers'])s[k]+=actual[k];
    for(const k of ['edges','points','inside','over'])s[k]+=g[k];
    s.max=Math.max(s.max,g.maxStrain);
    s.proximity+=g.remLayers+g.remSelf;
    const {mesh,chart}=b.rows.find(r=>r.p.id==='look_skirt');
    const p=mesh.attributes.position.array;
    assert.ok(p.every(Number.isFinite));
    for(let j=0;j<=chart.h;j++)for(let k=0;k<3;k++){
      const l=3*j*(chart.n+1)+k;
      assert.equal(p[l],p[l+3*chart.n]);
    }
  }
  return s;
}
const results=[];
for(const id of full?['alchan','standard','slim','athletic','heavy']:['alchan']){
  const d=design(id),m=A.build(d,'skin');
  for(const mode of Object.keys(P.modes)){
    const s=run(id,mode,m,d);
    if(full)console.log(JSON.stringify(s));
    results.push(s);
  }
}
const failures=results.filter(s=>s.inside+s.over+s.skin+s.self+s.layers);
assert.deepEqual(failures,[]);
if(!full)console.log('Joint motion, closed fist, straight path, power search and skirt constraints OK');
