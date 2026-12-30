'use strict';
// Run with node tests/locks.test.js from the AltSpice root.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'), 'utf8'));
for (const f of ['cad-geometry','solid-core','solid-cut','solid-params','solid-export',
                 'solid-assembly','solid-physics','lock-models','lock-history']) require('../'+f+'.js');

const L = globalThis.AltLocks;
assert.equal(LockHistory.length,10);
assert.equal(L.names.length,6);
let count=0;
for (const [i,chapter] of LockHistory.entries()) {
  const n=i+1;
  assert.ok(chapter.sources.length);
  assert.ok(chapter.sources.every(([,s])=>new URL(s).protocol==='https:'));
  assert.ok(LockHistory[chapter.related-1] && chapter.related!==n);
  assert.equal(chapter.choices.length,2);
  if(n>6) {
    assert.equal(chapter.flow.length,3);
    assert.equal(L.route('solid','#solid-lock'+n+'-500-0'),null);
    assert.equal(L.route('cad','#cad-lock'+n+'-500-0'),null);
    assert.throws(()=>L.solid({n,t:0,bad:false}));
    assert.throws(()=>L.cad({n,t:0,bad:false}));
    continue;
  }
  assert.equal(chapter.name,L.names[i]);
  for(const bad of [false,true]){
    let previous=0;
    for(let step=0;step<=1000;step++){
      const t=step/1000, m=L.plate(n,t,bad);
      assert.ok(Number.isFinite(m.travel) && m.travel>=previous && m.travel<=1);
      if(bad || !m.ready || t<=.66)assert.equal(m.travel,0);
      if(t===1)assert.equal(m.open,!bad);
      if(step>=660)assert.equal(m.ready,!bad);
      if(m.travel>0) {
        if(n<=2) assert.ok(m.parts.filter(p=>p.name.startsWith('落とし')).every(p=>Math.max(...p.points.map(v=>v[1]))<=170));
        if(n===3) assert.ok(m.check<=30);
        if(n===4) assert.ok(m.check<=193);
        if(n===5) assert.ok(m.check>=81);
        if(n===6) assert.ok(m.check<=5);
      }
      previous=m.travel;
      if(step%20!==0)continue;
      const r={n,t,bad};
      for(const mode of ['cad','solid']){
        const hash='#'+mode+'-lock'+n+'-'+step+'-'+Number(bad);
        assert.deepEqual(L.route(mode,hash),r);
      }
      const drawing=AltCAD.valid(L.cad(r));
      const contours=drawing.items.filter(p=>p.k==='poly');
      const shapes=AltSolid.build(L.solid(r));
      assert.equal(shapes.length,contours.length);
      assert.equal(shapes.length,m.parts.length);
      shapes.forEach(({g,p},j)=>{
        assert.equal(p.name,m.parts[j].name);
        assert.ok(AltSolid.volume(g)>0);
        const expected=contours[j].p;
        const box=g.boundingBox;
        const xs=expected.map(([x])=>x-15-400/3), ys=expected.map(([,y])=>185/3-y+39);
        for(const delta of [box.min.x-Math.min(...xs),box.max.x-Math.max(...xs),
                           box.min.y-Math.min(...ys),box.max.y-Math.max(...ys)]) {
          assert.ok(Math.abs(delta)<.0001, 'CAD and 3D front projection differ');
        }
        g.dispose();
      });
      count++;
    }
  }
}
for(const hash of ['#cad-lock0-1-0','#cad-lock1-1001-1','#solid-lock1-0-0','#cad-lock2-20-2','#cad-lock1-3-0?'])
  assert.equal(L.route('cad',hash),null);
console.log('10 chapters, 12012 motion samples and '+count+' CAD / solid comparisons passed.');
