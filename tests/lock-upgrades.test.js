'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8'));
for(const f of ['cad-geometry','solid-core','solid-cut','solid-params','solid-export',
  'solid-assembly','solid-physics','lock-models','lock-contact','lock-dynamics','lock-lab'])require('../'+f);
const D=globalThis.LockDynamics,L=globalThis.AltLocks;
const csv=fs.readFileSync(require.resolve('../docs/lock-upgrade-trials.csv'),'utf8').trim().split(/\r?\n/);
const keys=csv.shift().split(',');
const records=csv.map(line=>{
  const cells=line.split(',');
  assert.equal(cells.length,keys.length);
  return Object.fromEntries(keys.map((k,i)=>[k,cells[i]]));
});
assert.equal(records.length,39);
assert.equal(new Set(records.map(r=>r.n+'-'+r.label)).size,39);
function close(a,b,tol=.0001){assert.ok(Math.abs(a-b)<tol,a+' vs '+b);}
const base=L.plate;
L.plate=(n,t)=>{assert.equal(t,0);return {parts:base(n,0).parts};};
assert.throws(()=>D.run(2,{improved:true}));
assert.throws(()=>D.run(7,{improved:true}));
assert.throws(()=>D.run(5,{improved:true,omitDog:true}));
let poses=0;
function checkPose(r,i){
  const simulation=D.pose(r,i);
  const input={n:r.n,simulation};
  const cad=AltCAD.valid(L.cad(input)).items.filter(p=>p.k==='poly');
  const solids=AltSolid.build(L.solid(input));
  assert.equal(cad.length,simulation.length);
  assert.equal(solids.length,simulation.length);
  solids.forEach(({g,p},j)=>{
    assert.equal(p.name,simulation[j].name);
    assert.ok(AltSolid.volume(g)>0);
    const xs=cad[j].p.map(v=>v[0]-15-400/3),ys=cad[j].p.map(v=>185/3+39-v[1]);
    for(const k of ['min','max']){
      close(g.boundingBox[k].x,Math[k](...xs));
      close(g.boundingBox[k].y,Math[k](...ys));
    }
    g.dispose();
  });
  poses++;
}
for(const row of records){
  const n=+row.n;
  const control=['noDog','noDogReturn','noDrive'].includes(row.label);
  const reverse=row.reverse==='true';
  const overload=row.label==='overload';
  assert.equal(row.valid,'true');
  assert.equal(row.unlock,reverse?'':String(!control));
  assert.equal(row.lock,control?(reverse?'false':''):'true');
  assert.equal(row.hold,control?'':String(!overload));
  if(!overload&&!control)assert.ok(+row.minHoldMM>0);
  if(n===4||n===5)assert.equal(row.seated,String(!overload));
  if(n===6)assert.equal(row.inputs,'鍵 Y / 鍵 X');
  if(row.label==='base')close(+row.holdMM,LockLab.upgraded[n-1],.005);
  // Fast checks by default. To replay the entire 39-run matrix pass --all.
  if(!process.argv.includes('--all')&&!['base','high','overload','noDog','noDogReturn','noDrive',
      'highFine','highMesh'].includes(row.label))continue;
  const opts={improved:true,hz:+row.hz,mu:+row.mu,segments:+row.segments||12,
    iterations:+row.maxIterations/(n===3?2:1),force:+row.capN,load:+row.loadN,
    omitDog:row.omitDog==='true'};
  const r=D.run(n,opts,reverse);
  assert.ok(r.valid&&r.maxPen<.05&&r.residual<.02);
  assert.ok(r.peakDrive<=opts.force+1e-8);
  assert.equal(r.unlock,row.unlock==='true');
  assert.equal(r.lock,row.lock==='true');
  assert.equal(r.holds,row.hold==='true');
  for(const [slot,k] of [['open','openMM'],['closed','closeMM'],['final','holdMM']])close(r[slot].overlap,+row[k]);
  if(row.label==='base')for(const i of [0,38,58,95,130,182,245,259,310,340])checkPose(r,i);
  if(n===3&&opts.mu===.35){
    // Confirm the actual spring and tool contacts and clearance beyond the
    // chamfer. Inspect the tip itself, not only the axial travel of the fitting.
    if(!reverse){
      assert.ok(r.open.overlap< -25);
      assert.ok(Object.keys(r.events).some(k=>k.includes('匙の先')&&k.includes('板ばね')));
    }
    for(const suffix of ['上','下']){
      const name='板ばね '+suffix;
      assert.ok(Object.keys(r.events).some(k=>k.includes(name)&&k.includes('筒口')));
      const leaf=D.pose(r,r.frames.length-1).find(p=>p.name===name);
      const tip=leaf.points[opts.segments+1];
      assert.ok(tip[0]>339.94&&Math.abs(tip[1]-215)>31);
    }
  }
  if(n===4||n===5){
    const axis=r.axes.indexOf('止め具 Y');
    assert.ok(axis>0);
    assert.ok(Math.abs(r.open.q[axis])>.003);
    assert.ok(Math.abs(r.closed.q[axis])<.0001);
    assert.equal(r.seated,!overload);
    assert.ok(Object.keys(r.events).some(k=>k.includes('止め具')&&k.includes(n===4?'止め溝 右':'止め溝 左')));
    if(!overload)assert.ok(r.minOverlap>20&&r.maxRise<=.10);
  }
  if(n===6){
    assert.deepEqual(r.inputs,['鍵 Y','鍵 X']);
    const model=D.build(n,true,12,true,opts.omitDog);
    const teeth=model.assigned.filter(([p])=>/^鍵の(押し歯|送り歯)/.test(p.name));
    assert.equal(teeth.length,opts.omitDog?2:3);
    assert.ok(teeth.every(([,body])=>body===model.key));
    assert.ok(r.frames.filter(f=>f.t>2.76).every(f=>f.drive===0));
    if(control){
      assert.ok(Math.abs(r.closed.mm-r.frames[0].mm)<.001);
      if(opts.omitDog)assert.ok(!Object.keys(r.events).some(k=>k.includes('送り歯')));
    }else{
      const contact=i=>Object.entries(r.events).find(([k])=>k.includes('送り歯')&&k.includes('受け爪 '+i))?.[1];
      if(!reverse){
        assert.ok(contact(1).impulse>0&&contact(1).t<r.open.t);
        assert.ok(r.open.mm< -30);
      }
      assert.ok(contact(2).impulse>0&&contact(2).until<r.closed.t);
      for(const i of [1,2])assert.ok(Object.keys(r.events).some(k=>k.includes('押し歯 '+i)&&k.includes('レバー '+i)));
    }
  }
}
console.log('C series: '+records.length+' results checked, '+poses+' CAD/solid comparisons; '+(process.argv.includes('--all')?'full':'targeted')+' replay passed.');
