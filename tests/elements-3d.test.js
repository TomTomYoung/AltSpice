const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
for(const name of ['three.r160','cad-geometry','solid-core','solid-cut','solid-params','solid-export','elements/limits','elements/core'])vm.runInThisContext(fs.readFileSync(name+'.js','utf8'));
let count=0;
function check(p,r,full){
 const d=design(p,r),rows=AltSolid.build(JSON.parse(JSON.stringify(d)));
 for(const row of rows){assert(AltSolid.volume(row.g)>0);row.g.dispose()}
 if(full){
   const models3=models(p,r);for(const row of models3)assert(AltSolid.volume(row.g)>0);
   const bytes=AltSolid.glb(models3);assert.equal(Buffer.from(bytes).readUInt32LE(8),bytes.length);
   for(const row of models3)row.g.dispose()
 }
 count++;
}
for(let p=0;p<3;p++)for(const country of [false,true])for(const [i,t] of choices(p,country)){
 for(let f of t.dual?[false,true]:[false]){
  const r=calc(p,{...start[p],len:3*t.d},i,f,country);
  try{check(p,r,t.d<6||i===1||i===4)}
  catch(e){console.error(t.name,p);throw e}
 }
}
for(let z=18;z<=48;z+=2)for(let m of [1,4,12]){
 const r=gears({...start[3],m,z1:z,z2:66-z},m===12);
 assert(r.eps>1&&r.eps<2);check(3,r,z===22);
}
console.log('JSON & 3D cases',count)
