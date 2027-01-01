'use strict'
process.chdir(__dirname)
const fs=require('node:fs'),p=require('./data/pixels.json')
const {g,d,m,t,dTest}=p
const scale=([a,b],x,y)=>h=>x+(y-x)*(h-a)/(b-a)
const G=g.x.map(scale(g.x01,0,100))
const D=[d.x,d.y].map(pairs=>pairs.map(a=>a?100*(a[1]-a[0])/d.scale100:null))
const M=[m.yL.map(scale(m.yL1_3,1,3)),...['yV','yA'].map(key=>m[key].map(scale(m.yA1_14,1,1.4)))]
const T=[14,16].map(s=>[t['yL'+s].map(scale(t.y15_30,15,30)),t['yD'+s].map(scale(t.y0_40,0,40)),t['yC'+s].map(scale(t.y0_600,0,600))])
const save=(k,o)=>fs.writeFileSync('data/'+k+'.json',JSON.stringify(o,(k,v)=>typeof v==='number'?+v.toFixed(6):v,2)+'\n')
save('calibrate',{g:{t0:440,duration:120,s:[G[0],G[6],G[12]]},
 d:{start:602.25,wStart:225,hStart:D[1][0],switchW:190,v1:.64,v2:1.88},
 m:{start:680,duration:90,Lmid:M[0][3],Lend:M[0][6],Vend:M[1][6],foldMin:m.onsetX.map(scale(m.x0_90,0,90))},
 t:{start:660,duration:120,fit:T.map(s=>s.slice(0,2).map(a=>a.filter((_,i)=>i%2===0)))}})
save('holdout',{g:G.map((x,i)=>i%6===0?null:x),d:{times:d.times.slice(0,3),WH:D.map(a=>a.slice(0,3))},m:M.map((a,j)=>a.map((v,i)=>i===0||j===0&&(i===3||i===6)||j===1&&i===6?null:v)),t:T.map(s=>s.map((a,j)=>a.map((v,i)=>j!==2&&i%2===0?null:v)))})
save('external',{d:{dt:dTest.dtSeconds/60,edges:dTest.edges.map(e=>e.map(r=>r.map(v=>v*50/dTest.scale50)))},t:{metamere:6,length:32.7,lengthSpread:1.1,nL:4,diameter:6.2,diameterSpread:.36,nD:9}})
