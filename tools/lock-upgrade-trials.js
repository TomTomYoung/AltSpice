'use strict';
// Generate the C-series results with exactly the browser's integration code.
const fs=require('node:fs');
for(const f of ['lock-models','lock-contact','lock-dynamics'])require('../'+f);
const D=globalThis.LockDynamics;
const cases=[
  ['base',{}],['fine',{hz:4000}],['return',{},true],
  ['low',{mu:.15}],['high',{mu:.35}],['highFine',{mu:.35,hz:4000}],
  ['highReturn',{mu:.35},true]
];
const extra={
  3:[['highQuarter',{mu:.35,hz:8000}],['highMesh',{mu:.35,segments:24}],
    ['highMeshFine',{mu:.35,segments:24,hz:4000}],['highIterations',{mu:.35,iterations:64}]],
  4:[['overload',{load:5}],['frictionless',{mu:0}]],
  5:[['overload',{load:5}],['frictionless',{mu:0}]],
  6:[['noDog',{omitDog:true}],['noDogReturn',{omitDog:true},true],['noDrive',{force:0}]]
};
const rows=[];
const fmt=v=>+v.toPrecision(7);
for(let n=3;n<=6;n++){
  for(const [label,opts,reverse=false] of [...cases,...extra[n]]){
    const r=D.run(n,{...opts,improved:true},reverse);
    const {mu,hz,segments,iterations,omitDog,force,load}=r.opts;
    const record={label,n,mu,hz,segments:n===3?segments:null,maxIterations:iterations*(n===3?2:1),
      reverse,omitDog,capN:force,loadN:load,inputs:r.inputs.join(' / '),valid:r.valid,
      unlock:reverse||!r.valid?null:r.unlock,lock:r.valid&&r.open.clear?r.lock:null,hold:r.lock?r.holds:null,
      openMM:fmt(r.open.overlap),closeMM:fmt(r.closed.overlap),holdMM:fmt(r.final.overlap),
      minHoldMM:r.lock?fmt(r.minOverlap):null,seated:r.lock?r.seated:null,
      maxRiseMM:r.seated===null||!r.lock?null:fmt(r.maxRise),
      strokeMM:fmt(r.open.mm),maxDriveN:fmt(r.peakDrive),frictionMJ:fmt(r.loss*1000),
      maxPenMM:fmt(r.maxPen),residualMS:fmt(r.residual),
      pairs:Object.keys(r.events).filter(k=>k.includes('送り歯')).join(' / ')||null};
    rows.push(record);
    console.error(n,label,record.valid,record.unlock,record.lock,record.hold,record.seated,record.holdMM);
  }
}
const csv=[Object.keys(rows[0]).join(','),...rows.map(r=>Object.values(r).join(','))].join('\n')+'\n';
if(process.argv[2])fs.writeFileSync(process.argv[2],csv);
else process.stdout.write(csv);
