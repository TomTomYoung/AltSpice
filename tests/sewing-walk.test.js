'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
globalThis.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
require('../cad-geometry');require('../cad-io');
require('../sewing');require('../sewing-top');require('../sewing-cloth');require('../sewing-walk');
assert.throws(()=>SewWalk.readGLB(new ArrayBuffer(20),'bad input'));
if(process.argv.length<3)console.log('Optional input: Game/LH01-F-187.glb');
for(const file of process.argv.slice(2)){
  const binary=fs.readFileSync(file);
  const b=SewWalk.readGLB(binary.buffer.slice(binary.byteOffset,binary.byteOffset+binary.length),file);
  const m={...AltCloth.measurements(b),...SewTop.measure(b)};
  assert.equal(b.motion.frames.length,60);
  assert(Math.abs(b.motion.frames[0][2]-b.motion.frames[30][2])>40);
  const suit=SewWalk.outfit(b,m,'cotton');
  for(let i=0;i<100;i++)suit.step(0,true);
  assert(suit.pose.phase>0);
  assert(Math.abs(suit.vertices[0][2]-b.vertices[0][2])>1);
  assert.equal(suit.top.stats().gap,0);
  assert.equal(suit.skirt.stats().seam,0);
  assert(suit.skirt.nodes.every(a=>[a.x,a.y,a.z].every(Number.isFinite)));
  for(let i=0;i<42;i++)suit.step(0,false);
  assert.equal(suit.pose,null);
  assert.deepEqual(suit.vertices,b.vertices);
  console.log(file,'Walk, seams, return to rest OK');
}
