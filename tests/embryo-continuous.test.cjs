'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {centre,contour,iou,span}=require('../embryo-morphometry/shape.cjs');
const C=require('../embryo-morphometry/data/calibrate.json');
const H=require('../embryo-morphometry/data/holdout.json');
const E=require('../embryo-morphometry/data/external.json');
for(const k of ['reference','model','calibration','late','local'])require('../embryo-'+k+'.js');
assert.deepEqual(C,FlyCalibration);
const sim=FlyModel.build(),r=sim.solve(),ev=r.late.events;
const legacy=FlyModel.build({comparison:true});
const old=legacy.solve();
assert.equal(old.late.events.turn,411.25);
assert.equal(old.late.events.closed,787.375);
assert.equal(legacy.state(740).organs.filter(o=>o.key==='gut').length,2);
assert.ok(r.late.coupling);
function distance(a,b){
  assert.equal(a.length,b.length);
  let max=0,sum=0;
  for(let j=0;j<a.length;j+=3){
    const q=(a[j]-b[j])**2+(a[j+1]-b[j+1])**2+(a[j+2]-b[j+2])**2;
    max=Math.max(max,q);sum+=q;
  }
  return {max:Math.sqrt(max),rms:Math.sqrt(sum*3/a.length)};
}
const s240=sim.state(240),f=s240.net.tris;
for(const t of [0,70,120,128,166,180,205,239.99,240]){
  const a=sim.state(t),b=legacy.state(t);
  for(const k of ['b','e','wall','core','tissue'])assert.deepEqual(a[k],b[k],k+' '+t);
}
assert.equal(f,r.mech[60].net.tris);
assert.deepEqual(s240.tissue,r.mech[60].pos);
for(let i=0;i<FlyModel.N;i++){
  const ap=50+r.early.base[i*3]/5;
  assert.ok(Math.abs(FlyModel.sample(s240.b,ap)-s240.material.b[i])<1e-7);
  assert.ok(Math.abs((ap<35.5||ap>92.5?0:FlyModel.sample(s240.e,ap-35.5))-s240.material.e[i])<1e-9);
}
function checkBoundary(t,name){
  const h=1e-5,left=sim.state(t-h),right=sim.state(t+h),mid=sim.state(t);
  const entry={name,t,halfWidth:h};
  for(const key of ['tissue','core']){
    entry[key]=distance(left[key],right[key]);
    assert.ok(entry[key].max<.01,JSON.stringify(entry));
  }
  if(t>=240){
    assert.equal(right.net.tris,f);
    const a=t===240?mid:left;
    entry.organs=a.organs.filter(o=>o.mesh).map((o,i)=>distance(o.mesh.v,right.organs[i].mesh.v));
    assert.ok(entry.organs.every(q=>q.max<.01),JSON.stringify(entry));
    assert.ok(Math.abs(mid.relativeVolume-1)<1e-6);
    assert.ok(Math.abs(mid.material.b[25]-right.material.b[25])<1e-6);
  }
  return entry;
}
const bounds=Object.entries({cellular:128,fold:180,transfer:240,...ev}).map(([k,t])=>checkBoundary(t,k));
assert.ok(distance(sim.state(905).organs[0].mesh.v,sim.state(905.5).organs[0].mesh.v).rms>.01);
assert.ok(distance(sim.state(1000).organs[1].mesh.v,sim.state(1001).organs[1].mesh.v).rms>.01);
assert.equal(sim.state(ev.hatch).late.exit,1);
assert.ok(sim.state(ev.hatch).organs.every(o=>o.path.every(p=>p[0]<-250)));
assert.deepEqual(sim.state(240).core,s240.core);
const stats=(arr,fn)=>{
  const d=arr.map((v,i)=>v==null?null:Math.abs(fn(i)-v)).filter(v=>v!=null);
  return {n:d.length,mae:d.reduce((s,x)=>s+x,0)/d.length};
};
// Use the actual displayed coordinates. Register the first height only.
const ext=E.d.edges.map(e=>centre(e.map(([x,y])=>[x,y]).concat(e.slice().reverse().map(([x,_,z])=>[x,z]))));
const target=span(ext[0],1);
const at=t=>contour({p:sim.state(t).dorsal});
let lo=ev.open,hi=ev.closed;
for(let k=0;k<22;k++){
  const mid=(lo+hi)*.5;
  if(span(at(mid),1)>target)lo=mid;else hi=mid;
}
const reg=(lo+hi)*.5,second=at(reg+E.d.dt);
const observed={dorsal:{registeredAt:reg,iou:iou(ext[1],second),fine:iou(ext[1],second,.05)},
  band:stats(H.g,i=>sim.state(ev.turn+10*i).tip)};
const guts=Array.from({length:7},(_,i)=>sim.state(ev.midgut+15*i).organs[0]);
for(const [j,k] of ['length','vol','area'].entries()){
  observed[k]={...stats(H.m[j],i=>guts[i][k]/guts[0][k]),end:guts.at(-1)[k]/guts[0][k]};
}
const shape=require('../embryo-morphometry/geometry.js')(C,s240.enclosed);
const tr=sim.state(ev.expanded).organs[1],idx=E.t.metamere-1;
const {mesh,path}=tr,center=mesh.rings[6*idx+3];
const diameter=distance(mesh.v.slice(3*center,3*center+3),mesh.v.slice(3*(center+mesh.K/2),3*(center+mesh.K/2)+3)).max;
observed.trachea={length:shape.length(path.slice(idx*6,idx*6+7)),diameter};
assert.ok(observed.dorsal.iou>.76&&Math.abs(observed.dorsal.iou-observed.dorsal.fine)<1e-4);
assert.ok(observed.band.mae<2.5&&observed.length.mae<.09&&observed.vol.mae<.08);
assert.ok(Math.abs(observed.trachea.length-E.t.length)<6&&Math.abs(diameter-E.t.diameter)<1.2);
console.log('Re-evaluated',observed);
// Deliberately perturb a calibrated dimension while holding the early state
// fixed. A display-only attachment cannot pass these causal tests.
function sensitivity(target,key,factor){
  const saved=target[key];
  try{
    target[key]*=factor;
    const l=FlyLate.integrate(r);
    return {hatch:l.events.hatch,air:l.events.air,load:l.frames.at(-1).gutLoad,conductance:l.frames.at(-1).conductance};
  }finally{target[key]=saved;}
}
const testGut=sensitivity(C.m,'Vend',1.10),testTrachea=sensitivity(C.t.fit[1][1],0,.7);
assert.notEqual(testGut.hatch,ev.hatch);assert.equal(testGut.air,ev.air);
assert.notEqual(testTrachea.air,ev.air);assert.notEqual(testTrachea.hatch,ev.hatch);
const times=[240,340,440,560,720,900,1100,ev.hatch];
const control=times.map(t=>sim.state(t));
const variants=[];
for(const args of [[1,50,1],[1,400,1],[1,210,0],[.65,210,1],[0,210,1],[1.1,210,1]]){
  const result=sim.solve(...args),q=result.late;
  const changes=times.map((t,i)=>{
    const a=control[i],b=sim.state(t,...args);
    assert.equal(b.net.tris,result.mech[60].net.tris);
    // Compare body coordinates without the overall emergence translation.
    const shift=b.tissue.map((x,j)=>x-(j%3?0:(b.late?.offset||0)-(a.late?.offset||0)));
    const delta=distance(shift,a.tissue);
    const parts=a.organs.slice(0,3).map((o,k)=>{
      const v=b.organs[k].mesh.v;
      return distance(v.map((x,j)=>x-(j%3?0:(b.late?.offset||0)-(a.late?.offset||0))),o.mesh.v).rms;
    });
    assert.ok(delta.rms>1e-7&&parts.every(x=>x>1e-7));
    const state=FlyLate.at(q,t);
    assert.ok(Math.abs(b.relativeVolume-1)<1e-6);
    return {t,actualTime:b.t,surface:delta.rms,gut:parts[0],left:parts[1],right:parts[2],air:state.air};
  });
  if(!args[0])assert.ok(!q.events.hatch&&q.end===1440&&q.frames.at(-1).exit<1);
  variants.push({params:args,events:q.events,changes});
}
assert.deepEqual(sim.state(720).tissue,control[4].tissue);
const result={events:ev,observed,bounds,variants,testGut,testTrachea};
console.log('PASS continuity, comparison isolation, propagation, two organ interventions',testGut,testTrachea);
if(process.argv.includes('--json'))fs.writeFileSync(require('node:path').join(__dirname,'../docs/embryo-continuous.json'),JSON.stringify(result,(k,v)=>typeof v==='number'?+v.toPrecision(9):v,2)+'\n');
