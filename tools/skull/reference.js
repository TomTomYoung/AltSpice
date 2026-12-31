const fs=require('fs'), vm=require('vm');
vm.runInThisContext(fs.readFileSync('three.r160.js','utf8'));
for (let f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-export','solid-sections','skull-vault','skull-base','skull-face','solid-skull',
  'solid-fields','solid-ends','solid-teeth','anatomy-bite','solid-muscle','anatomy-detail','anatomy-bones','anatomy']) if(fs.existsSync(f+".js"))require(process.cwd()+'/'+f)
const S=AltSolid,A=S.anatomy,d=A.defaults(),model=A.build(d),mtx=model.frames.get('skull').clone().invert()
let obj={};
for(const {p,mesh,dental} of model.rows) {
 if(!A.skullBone(p)&&!p.tooth)continue;
 let g=mesh.clone().applyMatrix4(mtx),a=g.attributes.position
 obj[p.id]=[Array.from(a.array),Array.from(g.index.array)]
}
fs.writeFileSync(process.argv[2],JSON.stringify(obj));
