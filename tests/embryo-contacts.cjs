// Binary stream for the repository's triangle SAT tester. Only intermediate
// buffers are kept in memory. Invoked by embryo_contacts.py.
'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict');
for(const id of ['reference','model','late','local'])require('../embryo-'+id+'.js');
function write(buf){
  const b=Buffer.from(buf.buffer,buf.byteOffset,buf.byteLength);
  let pos=0;while(pos<b.length)pos+=fs.writeSync(1,b,pos,b.length-pos);
}
// The muscle/nerve tracts are display lines. Enclose each in an auxiliary
// 10-sided 3D tube with the rendered diameter (minimum 0.25 µm).
function sweep(o){
  const v=[],f=[],K=10;
  for(let i=0;i<o.path.length;i++){
    const [x,y,z]=o.path[i],r=Math.max(.125,o.width/2);
    for(let j=0;j<K;j++){
      const phi=j*2*Math.PI/K;
      v.push(x,y+r*Math.cos(phi),z+r*Math.sin(phi));
      const a=i*K+j,b=i*K+(j+1)%K;
      if(i)f.push(a-K,b-K,a,b-K,b,a);
    }
  }
  const end=v.length/3-K;
  for(let j=1;j<K-1;j++)f.push(0,j+1,j,end,end+j,end+j+1);
  return {v,f};
}
function send(s){
  const meshes=[{v:s.tissue,f:s.net.tris},...(s.organs||[]).map(o=>o.mesh||sweep(o))];
  const V=meshes.reduce((n,o)=>n+o.v.length,0),F=meshes.reduce((n,o)=>n+o.f.length,0);
  const v=new Float64Array(V),f=new Int32Array(F);
  let i=0,j=0;
  for(const m of meshes){
    v.set(m.v,i);
    for(const id of m.f)f[j++]=i/3+id;
    i+=m.v.length;
  }
  assert.ok(v.every(Number.isFinite));
  write(new Int32Array([V/3,F/3]));write(v);write(f);
}
const [outfile,step,...params]=process.argv.slice(2),args=params.map(Number);
const sim=FlyModel.build(),r=sim.solve(...args),{events,end}=r.late;
const start=r.mech.at(-1),f=start.net.tris,ref=FlyLocal.layer(start.pos,f,r.mesh.normal);
const times=new Set([240,440,560,602.25,660,680,770,780,...Object.values(events),end]);
for(let t=180;t<=end;t+=t<240?1:+step)times.add(t);
if(events.breach)for(let t=events.breach;t<=events.hatch;t+=.5)times.add(t);
const rows=[];
for(let t of [...times].sort((a,b)=>a-b)){
  const s=sim.state(t,...args);
  send(s);
  const local=t<240?{}:FlyLocal.inspect(s.tissue,f,ref,s.normals);
  rows.push({t,relativeError:t<240?null:Math.abs(s.relativeVolume-1),...local});
}
fs.writeFileSync(outfile,JSON.stringify(rows));
