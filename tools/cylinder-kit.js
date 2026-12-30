'use strict';
// node tools/cylinder-kit.js <new directory>
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=process.argv[2];
if(!root)throw Error('出力先に新しいディレクトリを指定してください。');
fs.mkdirSync(root);
vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8'));
for(const name of ['cad-geometry','solid-core','solid-cut','solid-params','solid-export','solid-assembly',
    'solid-physics','lock-cylinder','lock-cylinder-model','lock-cylinder-ui'])require('../'+name);
const D=globalThis.LockCylinder;
for(const file of ['CYLINDERS.md','cylinder-trials.csv'])
  fs.copyFileSync(path.join(__dirname,'../docs',file),path.join(root,file));
for(const n of [7,8]){
  const name='CY-0'+n,dir=path.join(root,name);
  fs.mkdirSync(dir);
  function write(suffix,data){fs.writeFileSync(path.join(dir,name+'-'+suffix),data,{flag:'wx'});}
  const r=D.run(n);
  if(!r.valid||!r.unlock||!r.holds)throw Error('動作確認に失敗しました。');
  write('A3.svg',D.sheet(r.m,r.inserted));
  write('CAD.json',JSON.stringify(D.cad(r.m,r.inserted)));
  D.trace(r,(header,rows)=>write('motion.csv','\ufeff'+[header,...rows].map(a=>a.join(',')).join('\r\n')));
  for(const [label,frame,cut] of [['full',r.inserted,false],['section',r.inserted,true],
      ['open',r.open,true],['locked',r.final,true]]){
    const doc=D.solid(r.m,frame,cut);
    const rows=AltSolid.build(doc);
    write(label+'.glb',Buffer.from(AltSolid.glb(rows)));
    write(label+'-3D.json',JSON.stringify(doc));
    rows.forEach(({g})=>g.dispose());
  }
  console.log(name+' written');
}
