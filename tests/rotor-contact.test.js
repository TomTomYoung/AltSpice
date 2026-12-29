'use strict';
const assert=require('node:assert/strict');
const {polygon,move,detect,resolve}=require('../rotor-contact');
const rect=[[0,0],[2,0],[2,1],[0,1]];
const A=polygon(rect,[0,0]),B=polygon([[1.9,.2],[1.9,.8],[3,.8],[3,.2]],[3,1.5]);
const distance=()=>detect(A,B,.5);
const c=distance();
assert(Math.abs(c.gap+.1)<1e-12);
assert(Math.abs(c.n-1)<1e-12 && Math.abs(c.m)<1e-12);
assert(Math.abs(detect(B,A).gap-c.gap)<1e-12);
for(const [p,k] of [[A,'a'],[B,'b']]){
 const d=h=>{move(p,h);return distance().gap};
 // Flat contact has a set of possible normals / support points. Central
 // differencing recovers the midpoint derivative for this symmetric patch.
 assert(Math.abs((d(1e-7)-d(-1e-7))/2e-7-c[k])<1e-6);
 move(p,0);
}
assert(!detect(A,polygon(rect.map(([x,y])=>[x+2.5,y]),[3,0])));
assert.throws(()=>polygon([[0,0],[1,0],[.2,.2],[0,1]],[0,0]));
assert.throws(()=>polygon([[0,0],[1,0],[1,0]],[0,0]));
const I=[2,5],q=[0,0],v=[-2,-1];
const ke=()=>.5*(I[0]*v[0]**2+I[1]*v[1]**2);
let E=ke();
assert(resolve(c,0,1,q,v,I)>0);
assert(ke()<E);
assert(Math.abs(c.a*v[0]+c.b*v[1])<1e-12);
assert(Math.abs(c.gap+c.a*q[0]+c.b*q[1])<1e-12);
assert.equal(resolve(c,0,1,[0,0],[2,1],I),0);
console.log('Rotors: separating axes, normal moment arms, position and impact OK');
