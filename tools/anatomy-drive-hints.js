'use strict';
// Recompute one warm-start candidate per mode. No precomputed data loaded.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-export','solid-sections',
  'skull-vault','skull-base','skull-face','solid-skull','solid-fields','solid-ends','solid-teeth','anatomy-bite',
  'solid-muscle','anatomy-detail','anatomy-bones','anatomy','anatomy-skin','anatomy-impact','anatomy-spatial'])require('../'+f);
const A=AltSolid.anatomy,B=A.physique.spatial,d=A.defaults();
d.tissue={style:'dress'};
Object.assign(d.values,{turn:-12,shoulders:331,chest:252,depth:172,hips:178,muscle:87,bone:94,Lraise:16,Rraise:16});
const plans=[false,true].map(straight=>{
  const m=B.prepare(d,{straight});
  let best,total=0;
  for(let i=0;i<8;i++){
    const trial=B.optimize({...m,prior:best?.plan,seed:56329+total});
    total+=trial.count;
    if(!best||trial.power>best.power)best=trial;
  }
  console.log(straight?'straight':'free',total,best.power);
  return best.plan;
});
const rows=B.prepare(d).muscles.map(({id},i)=>'  '+id+':'+JSON.stringify(plans.map(p=>p[i].map(x=>Math.round(x*100000)))));
fs.writeFileSync(path.resolve(__dirname,'../anatomy-drive-hints.js'),
  '// Generated with node tools/anatomy-drive-hints.js. One candidate per mode.\n'+
  '// [start (s), duration (s), amplitude] scaled by 100000. No poses or target powers.\n'+
  'AltSolid.anatomy.physique.spatial.hints={\n'+rows.join(',\n')+'\n};\n');
