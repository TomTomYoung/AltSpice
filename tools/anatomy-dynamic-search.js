'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
if(!global.THREE)global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-export','solid-sections',
  'skull-vault','skull-base','skull-face','solid-skull','solid-fields','solid-ends','solid-teeth','anatomy-bite',
  'solid-muscle','anatomy-detail','anatomy-bones','anatomy','anatomy-skin','anatomy-envelope','anatomy-tissue',
  'sewing','sewing-drape','anatomy-avatar','sewing-walk','anatomy-fabric','anatomy-dress','anatomy-actions',
  'anatomy-impact','anatomy-impact-view','anatomy-active','anatomy-nodal','anatomy-dynamic','anatomy-spatial','anatomy-drive-hints','anatomy-spatial-view'])require('../'+f);
const A=AltSolid.anatomy,P=A.physique,B=P.spatial,V=THREE.Vector3,d=A.defaults();
d.tissue={style:'dress'};
Object.assign(d.values,{turn:-12,shoulders:331,chest:252,depth:172,hips:178,muscle:87,bone:94,Lraise:16,Rraise:16});
const model=A.build(d,'skin');
const {Worker,isMainThread,parentPort}=require('node:worker_threads');
const straight=process.argv.includes('--straight'),m=B.prepare(d,{dynamic:true,straight},model);
if(!isMainThread){
  const s=B.simulation(m,true);
  parentPort.on('message',({x,recover})=>{
    const plan=x.plan.slice(),debug={};plan.goal=x.goal;
    try{
      const r=s.run(plan,{...B.precise,follow:recover?B.precise.follow:0,debug});
      const score=P.dynamic.score(m,r);
      parentPort.postMessage({score,power:r?.power,peak:r?.peak,hit:r?.hit,debug,
        feasible:!!(recover&&r&&B.admissible(m,r)&&B.returned(r)),minJ:r?.solid.minJ});
    }catch(e){parentPort.postMessage({score:-1,error:e.message})}
  });
}else{
  const seed=Number(process.env.SEED||56329),n=Number(process.env.POPULATION||10);
  const generations=Number(process.env.GENERATIONS||4),out=process.env.OUTPUT||'dynamic-plan.json';
  assert.ok(n>=4&&generations>=1);
  const workers=Array.from({length:+process.env.WORKERS||3},()=>new Worker(__filename));
  const prior=process.env.PRIOR;
  if(prior)m.prior=JSON.parse(fs.readFileSync(prior,'utf8')).best.x;
  const evo=P.dynamic.population(m,seed),log=[];
  let randomSeed=seed;
  const uniform=()=>((randomSeed=(Math.imul(1664525,randomSeed)+1013904223)>>>0)/4294967296);
  function local(x,i){
    const h=i%3===0?.025:i%3===1?.08:.16;
    const jitter=(v,k)=>v+h*(uniform()-.5)*[.16,.18,.42][k];
    const plan=x.plan.map(a=>a[2]?a.map(jitter):[a[0]+.08*(uniform()-.5),a[1],uniform()<.04?h*.02*uniform():0]);
    const goal=x.goal.map((v,j)=>v+h*(uniform()-.5)*[.08,.1,65,.6,10,.3][j]);
    return evo.bounded({plan,goal});
  }
  function batch(input,recover=false){
    let k=0;const dest=[];
    async function next(w){
      while(k<input.length){
        const i=k++,x=input[i];
        const result=await new Promise((res,rej)=>{
          function fail(e){w.off('message',pass);rej(e)}
          function pass(value){w.off('error',fail);res(value)}
          w.once('error',fail);w.once('message',pass);w.postMessage({x,recover});
        });
        dest[i]={x,...result};
        console.log(log.length+i,recover?'return':'impact',result.score,result.error||'',result.feasible);
      }
    }
    return Promise.all(workers.map(next)).then(()=>{log.push(...dest);return dest});
  }
  const save=best=>fs.writeFileSync(out,JSON.stringify({straight,seed,n,generations,best,log}));
  (async()=>{
    let pop=await batch(Array.from({length:n},(_,i)=>prior&&i?local(evo.initial(0),i):evo.initial(i)));
    save(null);
    for(let g=0;g<generations;g++){
      const next=await batch(pop.map((_,i)=>prior?(i%2?local(pop[i].x,i):local(pop.reduce((a,b)=>a.score>b.score?a:b).x,i)):evo.child(pop,i,g)));
      pop=pop.map((p,i)=>next[i].score>p.score?next[i]:p);
      save(null);
    }
    const ranked=log.filter(a=>a.score>0).sort((a,b)=>b.score-a.score);
    for(let i=0;i<ranked.length;i+=workers.length){
      const results=await batch(ranked.slice(i,i+workers.length).map(a=>a.x),true);
      const best=results.find(a=>a.feasible);
      if(best){save(best);console.log('selected',best.power,best.peak);return}
    }
    throw Error('No admissible recovery');
  })().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>workers.forEach(w=>w.terminate()));
}
