'use strict';
// Linear edge / triangle test independent of the runtime's convex proxy.
// Samples poses, not continuous collision detection or coplanar overlap.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
globalThis.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
require('../cad-geometry');require('../cad-io');
require('../sewing');require('../sewing-top');require('../sewing-cloth');require('../sewing-shirt');require('../sewing-trousers');require('../sewing-walk');
function mesh(points,faces){
  const vertices=points.map(p=>new THREE.Vector3(p.x,p.y,p.z));
  return faces.map(f=>{
    const t=f.map(i=>vertices[i]);
    return {t,box:new THREE.Box3().setFromPoints(t)};
  });
}
const ray=new THREE.Ray(),hit=new THREE.Vector3();
function crosses(t,u){
  for(let i=0;i<3;i++){
    const a=t[i],b=t[(i+1)%3];
    ray.origin.copy(a);
    ray.direction.subVectors(b,a).normalize();
    if(ray.intersectTriangle(u[0],u[1],u[2],false,hit)&&hit.distanceToSquared(a)<=a.distanceToSquared(b))return true;
  }
  return false;
}
function count(a,b){
  let total=0;
  // Conservative vertical broad phase, one bin per 25 mm.
  const groups=new Map();
  for(const q of b){
    for(let j=Math.floor(q.box.min.y/25);j<=Math.floor(q.box.max.y/25);j++){
      if(!groups.has(j))groups.set(j,[]);
      groups.get(j).push(q);
    }
  }
  for(const p of a){
    for(let j=Math.floor(p.box.min.y/25);j<=Math.floor(p.box.max.y/25);j++){
      for(const q of groups.get(j)||[]){
        if(q.last===p)continue;
        q.last=p;
        if(p.box.intersectsBox(q.box)&&(crosses(p.t,q.t)||crosses(q.t,p.t)))total++;
      }
    }
  }
  return total;
}
const dummy=mesh([{x:0,y:0,z:0},{x:1,y:0,z:0},{x:0,y:1,z:0},
  {x:.1,y:.1,z:-1},{x:.1,y:.1,z:1},{x:2,y:0,z:1}],[[0,1,2],[3,4,5]]);
assert.equal(count([dummy[0]],[dummy[1]]),1);
if(process.argv.length===2)console.log('Optional input: Game/LH01-F-187.glb');
const suit=process.argv.includes('--tailor');
for(const file of process.argv.slice(2).filter(s=>s!=='--tailor')){
  const buf=fs.readFileSync(file);
  const body=SewWalk.readGLB(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),file);
  const m={...AltCloth.measurements(body),...SewTop.measure(body)};
  if(suit)Object.assign(m,SewShirt.measure(body),SewTrousers.measure(body));
  const run=on=>{
    const o=SewWalk.outfit(body,m,'cotton');
    let total=0;
    for(let i=1;i<=236;i++){
      o.step(0,true,1,on);
      if(i<120||i%4)continue;
      const t=mesh(o.top.nodes,o.top.faces),s=mesh(o.skirt.nodes,o.skirt.faces);
      total+=count(t,s);
      if(on){
        const b=mesh(o.vertices.map(([x,y,z])=>({x,y,z})),body.faces);
        assert.equal(count(b,t),0,'body / top at step '+i);
        assert.equal(count(b,s),0,'body / skirt at step '+i);
      }
    }
    return total;
  };
  const on=run(true);
  assert.equal(on,0);
  console.log(file,'on',on);
  if(!suit&&/LH01-F-187\.glb$/i.test(file)){
    const off=run(false);
    assert(off>on);console.log(file,'off',off);
  }
}
