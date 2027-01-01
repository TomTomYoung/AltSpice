// Export a sample scene, or any audited even time (minutes) in [440,960].
'use strict'
const fs=require('fs')
process.chdir(__dirname)
const t=Number(process.argv[2]??740)
if(!(t>=440&&t<=960&&t%2===0))throw Error('Choose one of the 261 audit times.')
const M=require('./geometry.js')(require('./data/calibrate.json'),require('./data/baseline.json').v240)
const body=M.surface(t)
let obj=['# AltSpice late geometry. Coordinates in micrometres. +x posterior, +y dorsal.','mtllib tissues.mtl'],offset=1
function add(name,m){
 obj.push('o '+name,'usemtl '+name)
 for(let i=0;i<m.v.length;i+=3)obj.push('v '+m.v.slice(i,i+3).map(x=>x.toFixed(7)).join(' '))
 for(let i=0;i<m.f.length;i+=3)obj.push('f '+m.f.slice(i,i+3).map(x=>offset+x).join(' '))
 offset+=m.v.length/3
}
add('envelope',body)
if(t>=680)add('gut',M.lumen(t-680).mesh)
if(t>=660){add('trunk_R',M.trachea(t-660,1).mesh);add('trunk_L',M.trachea(t-660,-1).mesh)}
if(t>=604&&t<602.25+M.end){
 const p=M.dorsal(t-602.25,body.factor).p
 obj.push('o dorsal_contour','usemtl dorsal_contour')
 p.forEach(a=>obj.push('v '+a.map(x=>x.toFixed(7)).join(' ')))
 obj.push('l '+p.map((_,i)=>i+offset).join(' ')+' '+offset)
}
fs.mkdirSync('scene',{recursive:true})
fs.writeFileSync('scene/embryo-'+t+'.obj',obj.join('\n')+'\n')
fs.writeFileSync('scene/tissues.mtl','newmtl envelope\nKd 0.33 0.64 0.75\nd 0.14\nnewmtl gut\nKd 0.10 0.64 0.53\nnewmtl trunk_R\nKd 0.85 0.52 0.24\nnewmtl trunk_L\nKd 0.85 0.52 0.24\nnewmtl dorsal_contour\nKd 0.80 0.24 0.15\n')
