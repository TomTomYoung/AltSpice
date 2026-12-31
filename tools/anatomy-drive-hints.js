'use strict';
// Refresh the muscle burst candidates for the two tasks.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-export','solid-sections',
  'skull-vault','skull-base','skull-face','solid-skull','solid-fields','solid-ends','solid-teeth','anatomy-bite',
  'solid-muscle','anatomy-detail','anatomy-bones','anatomy','anatomy-skin','anatomy-impact','anatomy-spatial'])require('../'+f);
const A=AltSolid.anatomy,B=A.physique.spatial,d=A.defaults();
d.tissue={style:'dress'};
Object.assign(d.values,{turn:-12,shoulders:331,chest:252,depth:172,hips:178,muscle:87,bone:94,Lraise:16,Rraise:16});
// Improve and recheck a previously searched population member. No pose
// samples or computed forces are written to the application.
require('../anatomy-drive-hints.js');
const model=A.build(d,'skin'),rounds=Number(process.argv[2]||2);
if(!Number.isInteger(rounds)||rounds<1)throw Error('positive round count required');
const plans=[false,true].map(straight=>{
  const m=B.prepare(d,{straight},model);
  let best,total=0;
  for(let i=0;i<rounds;i++){
    const trial=B.optimize({...m,prior:best,seed:56329+total});
    total+=trial.count;
    if(!best||trial.power>best.power)best=trial;
  }
  console.log(straight?'straight':'free',total,best.power);
  return {goal:best.goal,bursts:Object.fromEntries(m.muscles.map((u,i)=>[u.id,best.plan[i]]))};
});
const rows=JSON.stringify(plans).replaceAll('],"','],\n"');
fs.writeFileSync(path.resolve(__dirname,'../anatomy-drive-hints.js'),
  '// Only feed-forward search variables. All trajectories are solved at runtime.\n'+
  'AltSolid.anatomy.physique.spatial.routeHints='+rows+';\n');
