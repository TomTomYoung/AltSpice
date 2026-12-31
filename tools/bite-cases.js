'use strict';
// Run in a new output directory. The same solver runs in the anatomy editor.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-export','solid-sections',
  'skull-vault','skull-base','skull-face','solid-skull',
  'solid-fields','solid-ends','solid-teeth','anatomy-bite','solid-muscle','anatomy-detail','anatomy-bones','anatomy'])require('../'+f);
const S=AltSolid,A=S.anatomy,B=S.bite;
const write=(file,data)=>fs.writeFileSync(file,data,{flag:'wx'});
const csv=(file,rows)=>write(file,'\ufeff'+rows.map(row=>row.join(',')).join('\r\n'));
fs.mkdirSync('Cases');
const summary=[['条件','時刻_s','右咬筋_N','左咬筋_N','右短縮_mm','左短縮_mm','総咬合力_N','接触組数','接触面積_mm2','ピーク接触圧_MPa','残差_N','注意']];
const teeth=[['条件','時刻_s','FDI','歯名','荷重_N','沈み込み_um','歯根膜支持力_N','片顎負担率_pct','歯根膜面積_mm2','接触面積_mm2','最大接触圧_MPa','初期剛性_N毎mm','対合歯']];
const pairs=[['条件','時刻_s','上顎','下顎','力_N','面積_mm2','最大接触圧_MPa']];
function record(name,f){
  const time=f.time??'静的',[r,l]=f.pulls;
  assert.ok(f.error<1e-4);
  summary.push([name,time,r.f,l.f,r.shortening,l.shortening,f.total,f.pairs.length,f.area,f.peak,f.error,f.warnings.join(' / ')]);
  for(const [n,t] of f.teeth){
    assert.ok(Math.abs(t.load-t.force)<1e-4);
    teeth.push([name,time,n,t.node.tooth.p.name,t.load,t.d*1000,t.force,f.total?100*t.load/f.total:0,
      t.area,t.contact,t.peak,t.node.material.K,[...t.opposing.keys()].join(' / ')]);
  }
  for(const p of f.pairs)pairs.push([name,time,p.u,p.l,p.load,p.area,p.peak]);
}
for(const [name,right,left,E,opening] of [
  ['01-balanced',60,60],['02-rest',0,0],['03-right',80,0],['04-left',0,80],
  ['05-full',100,100],['06-soft16',60,60,.2],['07-stiff16',60,60,2.5],['08-open',60,60,null,15]
]){
  const d=A.defaults();d.bite={right,left};
  if(E)d.edits.tooth16={pdl:{modulus:E}};
  if(opening)d.values.opening=opening;
  write('Cases/'+name+'.json',JSON.stringify(d,null,2));
  const model=A.build(d),f=B.solve(model);
  record(name,f);
  console.log(name,f.total.toFixed(3),f.teeth.get(16).load.toFixed(3),(f.teeth.get(16).d*1000).toFixed(3));
  if(name==='01-balanced'){
    for(const step of B.solve(model,true))record('01-cycle',step);
    const components=[...model.rows.filter(r=>r.p.tooth),...model.ligaments.values()];
    const sample=S.glb(components.map(B.exportRow));
    const glb=new DataView(sample.buffer);
    assert.equal(JSON.parse(new TextDecoder().decode(sample.slice(20,20+glb.getUint32(12,true)))).nodes.length,64);
    write('Teeth-and-PDL.glb',sample);
  }
}
assert.equal(teeth.length,49*32+1);
csv('Summary.csv',summary);
csv('Per-tooth.csv',teeth);
csv('Contacts.csv',pairs);
