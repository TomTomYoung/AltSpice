'use strict';
const fs=require('node:fs');
require('../lock-cylinder');
const D=globalThis.LockCylinder;
const cases={
  base:{},fine:{hz:10000},low:{mu:.15},high:{mu:.35},highFine:{mu:.35,hz:10000},
  soft:{k:.16},stiff:{k:.32},return:{reverse:true},returnHigh:{reverse:true,mu:.35},
  wrong:{wrong:true},wrongFine:{wrong:true,hz:10000},wrongHigh:{wrong:true,mu:.35},
  free:{mu:0},noPush:{force:0},noTorque:{torque:0}
};
const rows=[];
for(const n of [7,8])for(const [label,options] of Object.entries(cases)){
  const r=D.run(n,options),o=r.o;
  const f=x=>+x.toPrecision(7);
  const row={n,label,mu:o.mu,k_N_mm:o.k,hz:o.hz,wrong:o.wrong,reverse:o.reverse,
    maxInputN:o.force,torqueLimitNm:o.torque,loadN:o.load,valid:r.valid,
    unlock:!o.reverse&&r.valid?r.unlock:null,relock:r.valid&&r.open.overlap<0?r.lock:null,
    hold:r.lock?r.holds:null,blockedPins:r.inserted?.remaining??null,angleDeg:f(r.open.angle*180/Math.PI),
    openMM:f(r.open.overlap),returnMM:f(r.closed.overlap),holdMM:f(r.final.overlap),
    minHoldMM:r.lock?f(r.minHold):null,peakPushN:f(r.peakForce),peakTorqueNm:f(r.peakTorque),
    maxCompressionMM:f(r.maxCompression),lossMJ:f(1000*r.friction),intrusionMM:f(r.maxPen),
    residualMS:f(r.residual),peakPair:r.worst};
  rows.push(row);
  console.error(n,label,row.valid,row.unlock,row.relock,row.hold,row.openMM,row.holdMM);
}
const csv=[Object.keys(rows[0]).join(','),...rows.map(r=>Object.values(r).join(','))].join('\n')+'\n';
if(process.argv[2])fs.writeFileSync(process.argv[2],csv);
else process.stdout.write(csv);
