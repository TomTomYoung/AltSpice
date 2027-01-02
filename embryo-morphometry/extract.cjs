/* Recompute baseline from an unmodified AltSpice checkout. Usage: node extract.cjs ../AltSpice */
'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
process.chdir(__dirname)
const dir=path.resolve(process.argv[2]||'..'),blobs={}
for(const name of ['reference','model','late','view']){
 const p=path.join(dir,'embryo-'+name+'.js'), b=fs.readFileSync(p)
 blobs[path.basename(p)]=crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')
 if(name!='view')require(p)
}
const sim=FlyModel.build({comparison:true}),r=sim.solve(),ev=r.late.events,{pos,rings}=sim.mesh
const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)),sub=(a,b)=>a.map((v,i)=>v-b[i]),len=a=>a.slice(1).reduce((s,p,i)=>s+Math.hypot(...sub(p,a[i])),0)
const fixed=(k,v)=>typeof v==='number'?+v.toFixed(6):v
const st=t=>sim.state(t)
function meshData(s){return {v:Array.from(s.tissue),f:Array.from(s.net.tris)}}
function shape(s,inc=3) {
 const points=[]
 for(let j=0;j<rings.length;j+=inc) {
  const {ids}=rings[j],n=ids.length
  points.push(seq(18,k=>{const a=ids[Math.round(k*n/18)%n]*3;return Array.from(s.tissue.slice(a,a+3))}))
 }
 return points
}
// Replicate exactly the selection of the two boundaries in embryo-view.js.
function gap(t){
 const s=st(ev.open+t),sides=[[],[]]
 for(const {ids} of rings){
  const edge=[null,null]
  for(const i of ids)if(!s.skin[i]){
   const j=i*3,l=pos[j+2]>0?1:0
   if(edge[l]===null||Math.abs(pos[j+2])>Math.abs(pos[edge[l]+2]))edge[l]=j
  }
  if(edge.includes(null))continue
  edge.forEach((j,k)=>sides[k].push(Array.from(s.tissue.slice(j,j+3))))
 }
 const p=sides[0].concat(sides[1].reverse()), extent=j=>p.length?Math.max(...p.map(v=>v[j]))-Math.min(...p.map(v=>v[j])):0
 return {t,w:extent(0),h:extent(2),p,gap:s.late.gap}
}
function track(t,key){
 const s=st(t),obj=s.organs.filter(o=>o.key===key),paths=obj.map(o=>o.path)
 const out={t,len:paths.reduce((v,p)=>v+len(p),0),width:obj[0].width,paths}
 if(key==='gut'){out.sep=Math.hypot(...sub(paths[0].at(-1),paths[1][0]));out.amount=s.late.gut}
 else {
  // Eight visible side branch origins on one side. Split the rendered polyline at these u's.
  const p=paths[0],arc=[0];for(let j=1;j<p.length;j++)arc.push(arc.at(-1)+Math.hypot(...sub(p[j],p[j-1])))
  const at=j=>{const a=(.19+.084*j-.13)/.77*64,i=Math.floor(a);return arc[i]+(a-i)*(arc[i+1]-arc[i])}
  out.seg=seq(7,j=>at(j+1)-at(j));out.branches=s.organs.filter(o=>o.key==='branch').map(o=>[o.path[0],o.path.at(-1)])
 }
 return out
}
const V=s=>FlyModel.volume(s.tissue,s.net.tris)
const data={blobs,ev,v240:V(st(240)),v180:V(st(180)),volEarly:r.mech.map(s=>s.vol),
 g:seq(174,i=>FlyLate.at(r.late,ev.turn+i).retract),gp:seq(121,i=>FlyLate.at(r.late,ev.turn+i*(ev.retraction-ev.turn)/120).retract),
 d:seq(187,gap),m:seq(151,i=>track(650+i,'gut')),t:seq(121,i=>track(660+i,'trachea')),
 vols:seq(161,i=>{const t=240+5*i;return [t,V(st(t))]}),
 grid:seq(19,i=>shape(st(ev.turn+i*10)))}
console.log({...ev},data.v180,data.v240,data.vols.filter((_,i)=>i%12==0))
console.log([0,53,103,153,185].map(i=>[i,data.d[i].w,data.d[i].h,data.d[i].gap]))
console.log([30,75,120].map(i=>[data.m[i].amount,data.m[i].len,data.m[i].sep]),data.t[120].seg)
fs.writeFileSync('data/baseline.json',JSON.stringify(data,fixed))
if(process.argv.includes('--meshes')){fs.mkdirSync('temp',{recursive:true});for(let t=180;t<=960;t+=(t<240?1:5))fs.writeFileSync('temp/old'+t+'.json',JSON.stringify(meshData(st(t))))}
