'use strict'
process.chdir(__dirname)
const fs=require('fs'),P=require('./data/pixels.json'),S=require('./results/summary.json'),C=require('./data/calibrate.json'),B=require('./data/baseline.json'),M=require('./geometry.js')(C,B.v240)
const {min,max,round,abs}=Math
const {centre,span,iou,contour}=require('./shape.cjs')
const rows=[]
for(const q of [-2,-1,0,1,2]){
 const frames=P.dTest.edges.map(e=>centre(e.map(([x,y],i)=>[x,y-(i&&i<e.length-1?q:0)]).concat(e.map(([x,_,z],i)=>[x,z+(i&&i<e.length-1?q:0)]).reverse()).map(p=>p.map(y=>y*50/P.dTest.scale50))))
 const h=span(frames[0],1),bt=B.d.findIndex(x=>x.h<=h),mt=M.end*(1-h/C.d.hStart)
 const i=bt+round(P.dTest.dtSeconds/60),j=mt+P.dTest.dtSeconds/60
 rows.push([q,h,bt,mt,i,j,iou(frames[1],contour(B.d[i])),iou(frames[1],contour(M.dorsal(j)))])
}
fs.writeFileSync('results/registration.csv',['edge_shift_px,initial_height,old_t0,new_t0,old_t1,new_t1,old_iou1,new_iou1',...rows.map(a=>a.join(','))].join('\n')+'\n')
const m=S.gut.at(-1),d=3*.4/315
console.log(rows, m.A,m.Afine,abs(m.A-m.Afine),m.A/m.obs[2]-1)
