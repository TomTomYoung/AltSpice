'use strict'
const fs=require('fs'),assert=require('node:assert/strict')
process.chdir(__dirname)
const load=k=>require('./data/'+k+'.json'), C=load('calibrate'), B=load('baseline')
const factory=require('./geometry.js'), M=factory(C,B.v240),hi=factory(C,B.v240,2)
const P=load('pixels'),H=load('holdout'),E=load('external')
const {abs,sqrt,min,max,round,PI}=Math, sum=a=>a.reduce((a,b)=>a+b,0),mean=a=>sum(a)/a.length
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const csv=(name,head,rows)=>fs.writeFileSync('results/'+name+'.csv','\uFEFF'+[head,...rows].map(row=>row.map(x=>typeof x==='number'?+x.toFixed(8):x).join(',')).join('\n')+'\n')
const rows=[]
function write(group,metric,coord,unit,source,split,obs,old,model,note=''){
 if(![obs,model].every(Number.isFinite)||old!=null&&!Number.isFinite(old))throw Error(metric)
 rows.push({group,metric,coord,unit,source,split,obs,old:old??null,model,dOld:old==null?null:old-obs,dNew:model-obs,note})
}
const G=P.g.t.map((t,i)=>H.g[i]??C.g.s[i/6])
const proxy=z=>G[0]+(G.at(-1)-G[0])*z
for(let i=0;i<G.length;i++){
 const t=i*10,x=M.surface(C.g.t0+t),v=50+x.v[3*x.mark]/5
 for(const [key,vs] of [['tip',B.g],['tipPhase',B.gp]])write('GB',key,t,'pp','GB1',i%6?'within':'fit',G[i],proxy(vs[t]),v,'linear proxy for legacy')
}
for(let j=0;j<2;j++)H.d.times.forEach((t,i)=>{
 const k=j?'h':'w'
 write('DC',k,t,'um','DC1',i?'sameStudy':'anchor',H.d.WH[j][i],B.d[t][k],M.dorsal(t)[k],'image example')
})
// Project x,z into a common frame. Centre by box midpoints, no independent rescaling.
// Polygon intersection integrates intervals over scan lines. No external packages.
const {centre,contour,iou}=require('./shape.cjs')
const ep=E.d.edges.map(e=>centre(e.map(([x,y])=>[x,y]).concat(e.slice().reverse().map(([x,_,z])=>[x,z]))))
const span=(p,j)=>max(...p.map(x=>x[j]))-min(...p.map(x=>x[j]))
const h0=span(ep[0],1),bt=B.d.findIndex(x=>x.h<=h0),mt=M.end*(1-h0/C.d.hStart)
const align=(offset,origin)=>({old:origin+round(offset),model:mt+offset})
const external=ep.map((p,i)=>{
 const tm=align(i*E.d.dt,bt),o=contour(B.d[tm.old]),n=contour(M.dorsal(tm.model))
 const old=iou(p,o),model=iou(p,n)
 write('DC','externalW',i*E.d.dt,'um','DC2','external',span(p,0),span(o,0),span(n,0))
 write('DC','externalH',i*E.d.dt,'um','DC2',i?'external':'registration',span(p,1),span(o,1),span(n,1))
 write('DC','IoU',i*E.d.dt,'ratio','DC2','external',1,old,model,'height registered at frame b')
 return {p,o,n,tm,old,model,obsW:span(p,0),obsH:span(p,1),fine:iou(p,n,.05)}
})
const gut=[]
for(let i=0;i<7;i++){
 const t=i*15,l=M.lumen(t),coarse=hi.lumen(t)
 const obs=H.m.map((a,j)=>a[i]??(i===0?1:j===1?C.m.Vend:i===3?C.m.Lmid:C.m.Lend))
 const old=B.m[t+30].len/B.m[30].len
 ;['L','V','A'].forEach((key,j)=>write('MG',key,t,'ratio','MG1',i===0?'anchor':H.m[j][i]==null?'fit':'within',obs[j],j===0?old:null,l[key],j===0?'legacy=sum of visible paths excluding break':''))
 gut.push({t,obs,old,L:l.L,V:l.V,A:l.A,Afine:coarse.A,raw:l.raw,corrected:l.vol,sep:B.m[t+30].sep})
}
const shift=[-30,0,30].map(delta=>[delta,mean(gut.filter((r,i)=>H.m[0][i]!=null).map(r=>abs(r.obs[0]-B.m[30+delta+r.t].len/B.m[30+delta].len)))])
const tube=[]
for(let s=0;s<=1;s++){
 const t=120*s,l=M.trachea(t),obs=H.t[s].map((a,j)=>a.map((v,i)=>v??C.t.fit[s][j][i/2]))
 for(const [j,key] of ['seg','D','area'].entries())for(let i=0;i<9;i++){
  const v=j===0?B.t[t].seg[i]:null
  write('TR',key,(s?16:14)+'/'+(i+1),j?'um2':'um','TR1',H.t[s][j][i]==null?'fit':'within',obs[j][i],v,l[key][i],j?'':'legacy branch interval index is a proxy')
 }
 tube.push({t,obs,seg:l.seg,D:l.D,area:l.area,diam:l.diam,old:B.t[t].seg})
}
const tubeRatios=['seg','D','area'].map((k,j)=>({key:k,obs:[1.137,4,2.2][j],model:sum(tube[1][k])/sum(tube[0][k]),old:j===0?sum(tube[1].old)/sum(tube[0].old):null}))
const ti=E.t.metamere-1
write('TR','metamereL',6,'um','TR2','external',E.t.length,B.t.at(-1).seg[ti],tube[1].seg[ti],'metamere vs branch interval proxy')
write('TR','metamereD',6,'um','TR2','external',E.t.diameter,null,tube[1].diam[ti],'legacy stroke width is not a lumen diameter')
function metrics(group,metric,split='within',paired=false){
 const r=rows.filter(x=>x.group===group&&x.metric===metric&&x.split===split&&(!paired||x.old!=null))
 const stat=k=>{const d=r.map(x=>x[k]).filter(Number.isFinite);return d.length?{n:d.length,mae:mean(d.map(abs)),rmse:sqrt(mean(d.map(a=>a*a))),bias:mean(d)}:null}
 return {group,metric,split,paired,old:stat('dOld'),model:stat('dNew')}
}
const summary=[metrics('GB','tip'),metrics('GB','tipPhase'),metrics('DC','w','sameStudy'),metrics('DC','h','sameStudy'),metrics('DC','externalW','external'),...['L','V','A'].map(k=>metrics('MG',k)),metrics('TR','seg','within',true),...['seg','D','area'].map(k=>metrics('TR',k))]
const scan=(filename)=>fs.readFileSync('results/'+filename+'.csv','utf-8').trim().split(/\r?\n/).slice(1).map(l=>l.split(',').map(Number))
const contact=['old','new'].map(key=>{
 const a=scan('contact-'+key);assert.equal(a.length,key==='new'?261:205)
 assert(a.every(r=>r[3]===0&&r[5]===0))
 return {key,count:a.length,tests:sum(a.map(r=>r[4])),hits:sum(a.map(r=>r[3])),deg:sum(a.map(r=>r[5])),minArea:min(...a.map(r=>r[6]))}
})
const vv=scan('volumes')
const volume={err:max(...vv.map(r=>r[2])),gutErr:max(...vv.map(r=>r[5])),maxQ:max(...vv.map(r=>r[8])),old960:B.vols.find(r=>r[0]===960)[1]/B.v240-1,oldEarly:max(...B.volEarly.map(v=>abs(v-1))),base:B.v240}
assert(volume.maxQ<1&&volume.err<1e-9)
const summaryAll={summary,contact,volume,external,gut,tube,tubeRatios,shift,g:G,oldProxy:B.g.map(proxy),phaseProxy:B.gp.map(proxy),Mend:M.end,change:M.change,power:M.power,gutPower:M.gutPower}
fs.writeFileSync('results/summary.json',JSON.stringify(summaryAll,null,2))
csv('comparison',Object.keys(rows[0]),rows.map(Object.values))
csv('errors',['group','metric','set','paired_only','n_old','mae_old','rmse_old','n_new','mae_new','rmse_new'],summary.map(x=>[x.group,x.metric,x.split,x.paired,x.old?.n,x.old?.mae,x.old?.rmse,x.model.n,x.model.mae,x.model.rmse]))
csv('dorsal-contours',['frame','source','x_um','z_um'],external.flatMap((r,i)=>['p','o','n'].flatMap(k=>r[k].map(p=>[i,k,...p]))))
csv('baseline-volume',['time_min','volume_um3','change_from_240'],B.vols.map(([t,v])=>[t,v,v/B.v240-1]))
console.log({contact,volume,shift,tubeRatios,external:external.map(({tm,old,model,fine})=>({tm,old,model,fine})),fineA:gut.at(-1).Afine})
