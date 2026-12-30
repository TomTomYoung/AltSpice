'use strict';
// Generate the reference table with Node, using the same solver as the live lab.
const fs=require('node:fs');
for(const f of ['lock-models','lock-contact','lock-dynamics'])require('../'+f);
const D=globalThis.LockDynamics;
const cases=[['base',{}],['fine',{hz:4000}],['return',{},true],['low',{mu:.15}],['high',{mu:.35}]];
const rows=[];
const name=process.argv[2];
for(const [label,opt,reverse=false] of cases){
  for(let n=1;n<=6;n++)for(const revised of [false,true]){
    const r=D.run(n,{...opt,revised},reverse);
    const f=(x,k=5)=>+x.toPrecision(k);
    const x={label,n,revised,mu:r.opts.mu,hz:r.opts.hz,reverse,valid:r.valid,
      unlock:reverse?null:r.valid?r.unlock:null,
      lock:!r.valid||!r.open.clear?null:r.lock,hold:r.lock?r.holds:null,
      openMM:f(r.open.overlap),closeMM:f(r.closed.overlap),holdMM:f(r.final.overlap),
      massG:f(r.outputMass*1000),maxN:f(r.peakDrive),lossMJ:f(r.loss*1000),
      normalNs:f(r.totalImpulse),frictionNs:f(r.frictionImpulse+r.guideImpulse),
      intrusionMM:f(r.maxPen),residualMS:f(r.residual)};
    rows.push(x);
    console.log(label,n,revised?'B':'A',x.valid,x.unlock,x.lock,x.hold,x.openMM,x.closeMM,x.holdMM,x.intrusionMM,x.residualMS);
  }
}
const csv=[Object.keys(rows[0]).join(','),...rows.map(x=>Object.values(x).join(','))].join('\n')+'\n';
if(name)fs.writeFileSync(name,csv);
else console.log(csv);
