'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
if (!global.THREE) global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-drawing',
    'solid-export','solid-sections','skull-vault','skull-base','skull-face','solid-skull',
  'solid-fields','solid-ends','solid-teeth','anatomy-bite','solid-muscle','anatomy-detail','anatomy-bones','anatomy'])require('../'+f);
require('../anatomy-body-fem');
const S=AltSolid,B=S.bodyFEM,A=S.anatomy,V=THREE.Vector3;
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,a+' != '+b);
// Manufactured uniform strain (isotropic traction with free lateral faces).
const nodes=Array.from({length:8},(_,i)=>new V(i&1,(i>>1)&1,(i>>2)&1));
const mesh={nodes,h:new V(1,1,1),world:new THREE.Matrix4(),bricks:[{ids:nodes.map((_,i)=>i),E:1000,fraction:1}]};
B.elements(mesh,0);
const fixed=Int32Array.from(nodes,p=>p.x?-1:0),f=new Float64Array(24);
for(const t of mesh.bricks[0].tets){
  const top=t.filter(i=>nodes[i].x);
  if(top.length===3)for(const i of top)f[3*i]+=1/6;
}
const x=B.assembly(mesh,fixed,f),r=B.recover(mesh,x,fixed,f);
for(let i=0;i<8;i++){
  near(x[i*3],nodes[i].x*.001);near(x[i*3+1],0);near(x[i*3+2],0);
}
for(const s of r.fields.vm)near(s,1);
near(r.reactions[0].x,-1);near(r.energy,.0005);near(r.residual,0);
console.log('Uniaxial patch, strain energy and reaction OK');
const d=A.defaults(),model=A.build(d),rows=model.rows.filter(r=>r.ends);
const settings=Object.fromEntries(rows.filter(r=>!r.muscle).map(r=>[r.p.id,{linked:true,load:0}]));
const study=B.study(model,settings);
function audit(a){
  assert.ok(a.residual<1e-6&&a.imbalance<1e-6&&a.moment<1e-4,a.row.p.id+' equilibrium');
  assert.ok(a.tensor.every(Number.isFinite));
  assert.ok(Math.abs(a.mesh.volume/a.mesh.exact-1)<.08,a.row.p.id+' volume');
  assert.ok(a.maxMove>0&&a.energy>0,a.row.p.id+' no response');
}
const muscle=model.parts.get('Lbiceps'),bone=model.parts.get('Lfemur');
for(const row of [muscle,bone]){
  const a=B.solve(row),b=B.solve(row,{active:.02,load:2}),zero=B.solve(row,{active:0,load:0});
  const fine=B.solve(row,{fine:true});
  audit(a);audit(fine);
  near(b.maxMove,a.maxMove*2);near(b.energy,a.energy*4);near(b.peak.vm.value,a.peak.vm.value*2);
  near(zero.maxMove,0);near(zero.peak.vm.value,0);
  assert.ok(fine.centers.length>a.centers.length);
  console.log(row.p.id,'standard vs fine',...[a,fine].map(q=>[q.centers.length,q.maxMove,q.peak.vm.value,B.summary(q).p95.vm]));
}
const direct=[],linked=[];
for(const row of [...rows.filter(r=>r.muscle),...rows.filter(r=>!r.muscle)]){
  const a=row.muscle?study(row):B.solve(row);
  audit(a);
  const rec=B.summary(a);
  direct.push(rec);
  if(row.muscle){
    near(a.reactions[0].clone().add(a.reactions[1]).length(),0);
    near(a.patch[0].area,row.ends[0].foot.area);
  }else{
    near(rec.reaction,1);
    if(!rows.some(r=>r.muscle&&[0,1].some(i=>r.p.path.at(-i).on===row.p.id)))continue;
    const coupled=study(row);audit(coupled);
    const net=new V(),moment=new V(),origin=coupled.patch[0].center;
    for(const f of coupled.pulls){
      net.add(f.vector);
      moment.add(f.couple).add(f.patch.center.clone().sub(origin).cross(f.vector));
    }
    near(net.add(coupled.reactions[0]).length(),0,1e-6);
    near(moment.add(coupled.moments[0]).length(),0,1e-4);
    linked.push(B.summary(coupled));
  }
}
assert.equal(direct.length,310);assert.equal(linked.reduce((s,q)=>s+q.links,0),208);
const max=(a,f)=>Math.max(...a.map(f)),all=direct.concat(linked);
console.log({parts:direct.length,linked:linked.length,elements:direct.reduce((s,q)=>s+q.count,0),
  residual:max(all,q=>q.residual),imbalance:max(all,q=>q.imbalance),moment:max(all,q=>q.moment),
  volumeError:max(all,q=>Math.abs(1-q.ratio)),maxStrain:max(all,q=>q.maxStrain)});
if(process.env.BODY_REPORT)fs.writeFileSync(process.env.BODY_REPORT,JSON.stringify({direct,linked},null,2));
d.values.Lelbow=90;
const bent=A.build(d).parts.get('Lbiceps');
assert.ok(Math.abs(B.solve(bent).maxMove-B.solve(muscle).maxMove)>1e-6);
console.log('Transfer balance, 310 parts, 208 footprints, pose, zero and linear scaling OK.');
