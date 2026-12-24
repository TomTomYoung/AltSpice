'use strict';
const assert=require('node:assert/strict');
require('../parser');
require('../parameter-engine');
require('../parameter-integration');
const S=require('../simulation');
const solver=require('../learning-solver');
const {list}=require('../circuit-lessons');

// Magnitudes before the change (e74b9ae), at 1 ms for RC/RL, 5 ms for
// rectifiers, middle frequency for AC, operating point otherwise.
const baseline={
  divider:[1.59863945578,2.5,3.4375],
  load:[0.416666666667,1.66666666667,2.38095238095],
  led:[1.92315087308,1.90252189264,1.86573199697],
  bridge:[2.36842105263,2.5,2.61904761905],
  charge:[4.39097929126,3.15144393835,1.82304752563],
  coil:[0.040296469425,0.0286494903487,0.0169597962777],
  lowpass:[0.959055444966,0.846733015965,0.586134308876],
  highpass:[0.283218384787,0.532018044501,0.810213905064],
  resonance:[0.113913792576,0.311919685804,0.957622095196],
  half:[2.3230804886,4.30711216762,7.2934887401],
  full:[1.66343910419,3.62316938285,6.59220704725],
  invert:[0.19999600008,0.439985920451,0.939946423054],
  noninvert:[0.39999200016,0.639979520655,1.1399350237],
};
// ngspice 44.2, max step 1 us. See tools/compare-smoothing.py.
const reference=[
  {ripple:1.741359,peak:0.014682,late:0.011159,volts:[0.102200,1.491235,3.616048,3.001386,2.337482,2.115041,3.334738,3.616048,2.583317,2.337482]},
  {ripple:0.550545,peak:0.068754,late:0.026811,volts:[0.043725,1.415515,3.579580,3.450871,3.272111,3.203227,3.273236,3.579581,3.342476,3.272111]},
  {ripple:0.130348,peak:0.319899,late:0.037928,volts:[0.012934,1.336587,3.513371,3.513407,3.473708,3.460370,3.414294,3.518621,3.491971,3.476134]}
];
const close=(x,y,tol)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y+' tolerance '+tol);
const signal=(r,name)=>r.series.find(s=>s.name===name).values.map(z=>z[0]);
function setup(text) {
  const net=S.inspect(text);
  return [net.body,S.settings(net,net.mode,S.defaults(net,net.mode))];
}
function checkTrace(r,q,i) {
  const trace=solver.explain(r,q,i);
  trace.x.forEach((v,j)=>assert.deepEqual(v,r.series[j].values[i]));
  assert.ok(trace.residual.every(v=>v<1e-9));
  if (r.model.diodes.length && q.mode!=='ac') {
    assert.ok(trace.check.ratio<=1);
    assert.ok(trace.iterations.at(-1).change<1e-10);
  }
  return trace;
}
function checkBridge(r,q,k) {
  const ref=reference[k], C=[10,47,220][k]*1e-6;
  const a=signal(r,'V(A)'), b=signal(r,'V(B)'), out=signal(r,'V(OUT)');
  const iv=signal(r,'I(V1)'), ic=signal(r,'I(C1)');
  const diode=v=>1e-14*Math.expm1(v/(8.617333262145e-5*300.15));
  assert.equal(r.axis.length,2001);
  assert.equal(r.axis.at(-1),q.stop);
  assert.ok(r.stats.maxPass<=8);
  assert.ok(r.steps.some(s=>s.count>2));
  for (const [i,t] of r.axis.entries()) {
    close(t,i*50e-6,1e-15);
    close(a[i]-b[i],5*Math.sin(2*Math.PI*50*t),1e-11);
    // The matched bridge also fixes the common mode, even at zero crossing.
    close(a[i]+b[i],out[i],1e-10);
    const d1=diode(a[i]-out[i]), d2=diode(b[i]-out[i]);
    close(d1+iv[i],diode(-a[i]),1e-12);
    close(d2-iv[i],diode(-b[i]),1e-12);
    close(d1+d2,out[i]/1000+ic[i],1e-12);
    if (i) {
      const {h,previous}=r.steps[i];
      assert.ok(h>0 && h<=q.step*0.501);
      close(ic[i],C*(out[i]-previous[r.model.names.indexOf('V(OUT)')][0])/h,1e-12);
    }
  }
  [1,2,5,7.5,10,81,84,85,89,100].forEach((ms,j)=>close(out[ms*20],ref.volts[j],0.0015));
  const tail=out.slice(1600);
  close(Math.max(...tail)-Math.min(...tail),ref.ripple,0.002*ref.ripple);
  close(Math.max(...ic),ref.peak,0.003*ref.peak);
  close(Math.max(...ic.slice(1600)),ref.late,0.007*ref.late);
  for (const i of [0,[149,140,150][k],200,ic.indexOf(Math.max(...ic)),2000]) {
    const trace=checkTrace(r,q,i);
    if (i) assert.equal(trace.h,r.steps[i].h);
  }
}

async function main() {
  for (const {id,cases} of list) for (const [k,c] of cases.entries()) {
    const [body,q]=setup(c.netlist);
    if (id==='npn'||id==='mos') {
      await assert.rejects(solver.solve(body,q),/独自計算の対象外/);
      continue;
    }
    const r=await solver.solve(body,q);
    for (const s of r.series) assert.ok(s.values.every(v=>v.every(Number.isFinite)));
    if (id==='smooth') checkBridge(r,q,k);
    else {
      const name=({bridge:'V(B)',coil:'I(L1)'})[id]||'V(OUT)';
      const i=q.mode==='tran'?100:Math.floor(r.axis.length/2);
      close(Math.hypot(...r.series.find(s=>s.name===name).values[i]),baseline[id][k],1e-9);
      checkTrace(r,q,i);
    }
  }
  // Move the output node ahead of both input nodes and rename everything.
  const [body,q]=setup(list.find(l=>l.id==='smooth').cases[2].netlist);
  const shuffled=('C8 Z 0 220u\n'+body.replace(/^C1 .*\n/m,'')).replaceAll('OUT','Z')
    .replace(/\bA\b/g,'LEFT').replace(/\bB\b/g,'RIGHT').replace('V1','V7');
  const short={...q,stop:0.010017};
  const r=await solver.solve(shuffled,short);
  checkTrace(r,short,200);
  checkTrace(r,short,r.axis.length-1);
  close(signal(r,'V(Z)')[200],reference[2].volts[4],0.0015);
  assert.ok(r.steps.at(-1).h<9e-6);
  const rl='V1 X 0 SIN(0 1 100)\nR1 X Y 100\nL1 Y 0 10m\nD1 0 Y DX\n.model DX D';
  const coil=await solver.solve(rl,{...q,stop:0.001});
  checkTrace(coil,q,20);
  close(signal(coil,'I(L1)')[20],0.00535,0.00005);
  const edge='V1 x 0 PULSE(0 5 0 1n 1n 1m 2m)\nR1 x y 1k\nC1 y 0 1n\nD1 0 y DX\n.model DX D';
  await assert.rejects(solver.solve(edge,{...q,stop:q.step}),/時間刻みの誤差/);
  await assert.rejects(solver.solve(body,q,AbortSignal.abort()),/中止/);
  await assert.rejects(solver.solve('V1 A B 1\nC1 A 0 1u\nD1 A B DX\n.model DX D',{mode:'op'}),/ピボット/);
  await assert.rejects(solver.solve('V1 A 0 12\nD1 A 0 DX\n.model DX D (N=10)',{mode:'op'}),/100回/);
  console.log('39 baseline probes, 3 smoothing waveforms, 6 unsupported models and additional checks: OK');
}
main().catch(err=>{console.error(err);process.exitCode=1;});
