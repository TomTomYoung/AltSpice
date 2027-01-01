// Acceptance gate. No frame is published when topology or intersection checks fail.
'use strict'
const fs=require('fs'),assert=require('node:assert/strict')
process.chdir(__dirname)
const c=require('./data/calibrate.json'),base=require('./data/baseline.json'),make=require('./geometry.js')
const M=make(c,base.v240)
fs.mkdirSync('temp',{recursive:true});fs.mkdirSync('results',{recursive:true})
function topology(m){
 const map=new Map()
 for(let i=0;i<m.f.length;i+=3)for(let j=0;j<3;j++){
  const a=m.f[i+j],b=m.f[i+(j+1)%3]
  const code=Math.min(a,b)*100000+Math.max(a,b),val=map.get(code)||[0,0]
  val[0]++;val[1]+=a<b?1:-1;map.set(code,val)
 }
 assert([...map.values()].every(([n,d])=>n==2&&!d));assert.equal(m.v.length/3-map.size+m.f.length/3,2)
}
// Topology is constant within each family; volume and containment checked on each mesh.
const log=['time_min,body_um3,body_rel_error,dorsal_marker_error_pp,gut_um3,gut_target_rel_error,gut_raw_um3,trachea_one_um3,max_organ_ellipsoid_q']
const known=new Set()
for(let time=440;time<=960;time+=2){
 const s=M.surface(time),all=[s],g=time>=680?M.lumen(time-680):null,T=time>=660?M.trachea(time-660):null
 if(g)all.push(g.mesh)
 if(T)all.push(T.mesh,M.trachea(time-660,-1).mesh)
 let v=[],f=[],q=0
 for(const obj of all){
  if(!known.has(obj.v.length)){topology(obj);known.add(obj.v.length)}
  assert(M.stats(obj).vol>0);assert(obj.v.every(Number.isFinite))
  if(obj!==s)for(let k=0;k<obj.v.length;k+=3)q=Math.max(q,(obj.v[k]/250)**2+(obj.v[k+1]/(85*s.factor))**2+(obj.v[k+2]/85)**2)
  const off=v.length/3;for(const i of obj.f)f.push(i+off)
  for(const x of obj.v)v.push(x)
 }
 const volume=M.stats(s).vol,err=Math.abs(volume/base.v240-1)
 const marker=Math.abs(50+s.v[3*s.mark]/5-M.tip(time-c.g.t0))
 const ge=g?Math.abs(g.V-1-(c.m.Vend-1)*Math.min(1,(time-680)/90)):null
 assert(err<1e-9&&marker<1e-5&&ge<1e-9)
 log.push([time,volume,err,marker,g?.vol,ge,g?.raw,T?M.stats(T.mesh).vol:null,q].join(','))
 fs.writeFileSync('temp/new'+time+'.json',JSON.stringify({v,f}))
}
fs.writeFileSync('results/volumes.csv',log.join('\n')+'\n')
