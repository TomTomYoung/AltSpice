'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8'));
for(const f of ['cad-geometry','solid-core','solid-cut','solid-params','solid-export','solid-assembly',
                'solid-physics','lock-models','lock-contact','lock-dynamics','lock-lab'])require('../'+f);
const C=globalThis.LockContact,D=globalThis.LockDynamics,L=globalThis.AltLocks;
function close(x,y,tol=1e-9){assert.ok(Math.abs(x-y)<tol,x+' differs from '+y);}

// A sliding block on a flat surface. Compare against Coulomb friction, including
// zero friction, sticking, and two parts that overlap only in the front projection.
function block(mu,speed,z){
  const x=C.axis('x'),y=C.axis('y'),box=C.body('box',x,y),floor=C.body('ground');
  const a={name:'block',points:[[0,0],[30,0],[30,30],[0,30]],z,depth:30,material:'鋼'};
  const b={...a,name:'floor',points:[[-90,30],[180,30],[180,60],[-90,60]],z:0};
  C.attach(box,a);close(x.m,7850e-6);
  close(C.properties(a,[15,15]).inertia,x.m*.01*.01/6,1e-12);
  x.v=speed;
  y.F=x.m*C.gravity;
  const dt=.0005;
  const w=C.world([x,y],[...C.collider(box,a),...C.collider(floor,b)],[],mu,dt,32);
  for(let i=0;i<20;i++){
    const r=w.step();
    assert.ok(r.friction<=mu*r.normal+1e-12);
  }
  close(x.v,z>=30?speed:Math.max(0,speed-mu*C.gravity*20*dt));
  close(y.v,z>=30?C.gravity*20*dt:0);
}
block(0,.3,0);block(.25,.3,0);block(.25,.01,0);block(.35,.3,30);
assert.throws(()=>D.run(7));assert.throws(()=>D.run(2,{mu:-1}));
assert.throws(()=>D.settings({force:NaN}));

// Never use the illustrative animation or its ready flag as a motion source.
const plate=L.plate;
L.plate=(n,t)=>{assert.equal(t,0);return {parts:plate(n,0).parts};};
const csv=fs.readFileSync(require.resolve('../docs/lock-trials.csv'),'utf8').trim().split(/\r?\n/);
const keys=csv.shift().split(',');
const table=csv.map(s=>Object.fromEntries(s.split(',').map((v,i)=>[keys[i],v])));
assert.equal(table.length,60);
const ref=(n,rev,k)=>table.find(r=>r.n==n&&r.revised===String(rev)&&r.label===k);
const verdict=r=>[r.valid,r.unlock,r.lock,r.hold];
let count=0;
for(let n=1;n<=6;n++){
  const source=plate(n,0).parts, model=D.build(n);
  const rest=model.snapshot();
  assert.equal(source.length,rest.length);
  source.forEach((p,i)=>{
    assert.equal(rest[i].name,p.name);
    assert.equal(rest[i].z,p.z);assert.equal(rest[i].depth,p.depth);
    const pts=rest[i].points;
    const orig=pts.length===p.points.length?pts:[pts[0],pts[1],pts[13],pts[14],pts[26]];
    p.points.forEach(([x,y],j)=>{close(x,orig[j][0]);close(y,orig[j][1]);});
  });
  const a=ref(n,false,'base'),ar=ref(n,false,'return'),b=ref(n,true,'base');
  assert.deepEqual(LockLab.benchmark[n-1],
    [a.unlock==='true',ar.lock==='true',b.unlock==='true'&&b.lock==='true',b.hold==='true']);
  for(const revised of [false,true]){
    const exp=ref(n,revised,'base');
    assert.deepEqual(verdict(exp),verdict(ref(n,revised,'fine')));
    const r=D.run(n,{revised});
    assert.equal(r.valid,true);
    assert.equal(r.unlock,exp.unlock==='true');
    assert.equal(r.lock,exp.lock==='true');
    assert.equal(r.holds,exp.hold==='true');
    assert.equal(r.cycle,revised||n===6);
    assert.equal(r.frames.length,341);
    close(r.open.overlap,+exp.openMM,.001);
    close(r.closed.overlap,+exp.closeMM,.001);
    close(r.final.overlap,+exp.holdMM,.001);
    assert.ok(r.totalImpulse>0&&r.loss>0&&r.peakDrive<=12.00001);
    for(const f of r.frames){
      assert.ok(f.q.every(Number.isFinite));
      if(f.point)assert.ok(f.point.every(Number.isFinite));
    }
    for(const i of [0,65,130,250,310,340]){
      const simulation=D.pose(r,i);
      const data={n,simulation};
      const drawing=AltCAD.valid(L.cad(data));
      const contours=drawing.items.filter(p=>p.k==='poly');
      const solids=AltSolid.build(L.solid(data));
      assert.equal(contours.length,simulation.length);
      assert.equal(solids.length,simulation.length);
      solids.forEach(({g,p},j)=>{
        assert.equal(p.name,simulation[j].name);
        assert.ok(AltSolid.volume(g)>0);
        const xs=contours[j].p.map(v=>v[0]-15-400/3),ys=contours[j].p.map(v=>185/3+39-v[1]);
        for(const k of ['min','max']){
          close(g.boundingBox[k].x,Math[k](...xs),.0001);
          close(g.boundingBox[k].y,Math[k](...ys),.0001);
        }
        g.dispose();
      });
      count++;
    }
    if(!revised&&!r.unlock){
      const rev=D.run(n,{},true);
      assert.ok(rev.valid&&rev.open.clear);
      assert.equal(rev.lock,ar.lock==='true');
    }
  }
}
assert.ok(!D.run(4,{revised:true,force:0}).unlock);
const free=D.run(5,{revised:true,mu:0});
close(free.loss,0);close(free.frictionImpulse,0);close(free.guideImpulse,0);
assert.ok(!D.run(3,{revised:true,mu:.35}).valid);
console.log('6 mechanisms, 12 continuous trials, independent closing, friction controls and '+count+' CAD/3D poses passed.');
