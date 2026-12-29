'use strict';
const assert = require('node:assert/strict');
const A = require('../spring-core');
const near = (x,y,tol=1e-9) => assert.ok(Math.abs(x-y)<tol, x+' vs '+y);
near(A.polar([[-1,-1],[1,-1],[1,1],[-1,1]],3), 8*7800e-15,1e-19);
for (const kind of ['main','hair']) {
  const s=A.spec(kind), data=require('../spring-'+kind), m=A.bind(s,data);
  assert.equal(m.torque(0),0);
  assert.equal(m.energy(0),0);
  assert.throws(()=>m.center(4.41));
  const profile=A.neutral(s);
  if (globalThis.AltSolid) {
    const S=AltSolid;
    assert.equal(S.spring,A);
    const g=S.make({...S.part('extrude',1),profile:profile.map(p=>p.join(',')).join(' '),height:s.b});
    near(S.volume(g)/(data.arc*s.b*s.t),1,.005);
  }
  let work=0;
  for(let j=0;j<89;j++){
    const q=(j-s.zero)/20, pts=m.center(q);
    near(pts[0][0],s.inner*Math.cos(q),6e-6);
    near(pts[0][1],-s.inner*Math.sin(q),6e-6);
    near(pts.at(-1)[0],s.outer);
    if(j) {
      assert.ok(data.t[j]>data.t[j-1]);
      work+=(data.t[j]+data.t[j-1])*.025;
    }
    near(work,m.energy(q)-data.u[0],.000045);
  }
  if(kind==='main'){
    near(m.torque(2.2),1.1058623);
    assert.equal(data.touch.findIndex(row=>row.length),75);
    assert.throws(()=>A.spec('main',{t:.13}));
    assert.throws(()=>m.torque(-.01));
  }else{
    assert.ok(m.torque(-2.2)<0);
    assert.ok(data.gap.every(g=>g>0));
    near(A.bind(A.spec('hair',{t:.072}),data).torque(2)*8,m.torque(2));
  }
}
console.log('Spring geometry, inertia and torque work passed.');
