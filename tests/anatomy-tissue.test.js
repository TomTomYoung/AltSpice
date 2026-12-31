'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
if(!global.THREE)global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-export','solid-sections',
  'skull-vault','skull-base','skull-face','solid-skull','solid-fields','solid-ends','solid-teeth','anatomy-bite',
  'solid-muscle','anatomy-detail','anatomy-bones','anatomy','anatomy-skin','anatomy-envelope','anatomy-tissue',
  'sewing','sewing-drape','anatomy-avatar','sewing-walk','anatomy-fabric','anatomy-dress','anatomy-actions','anatomy-motion'])require('../'+f);
const A=AltSolid.anatomy,P=A.physique;
function valid(body){
  for(const row of body.rows){
    const m=row.mesh;
    for(const k of ['position','normal'])assert.ok(m.attributes[k].array.every(Number.isFinite),row.p.id);
    if(row.vertexRGB)assert.equal(row.vertexRGB.length,m.attributes.position.array.length);
    assert.ok(m.index.array.every(i=>i<m.attributes.position.count));
  }
  for(const p of body.parts.values()){
    assert.ok(p.fatDepth.every((x,i)=>x>=0&&x>=.149*p.fat[i]));
    assert.ok(p.delta.every((x,i)=>x>=p.support[i]-1e-4));
  }
}
// Check in world space, independently of assignment. Use a lower bound
// for both triangle planes of a sector, never bilinear interpolation.
function inside(g,x,y,z){
  const m=g.inv,n=g.n;
  const v=(m[1]*x+m[5]*y+m[9]*z+m[13])/g.step-g.start,j=Math.floor(v);
  if(j<0||(j+1)*n>=g.data.length)return false;
  const u=m[0]*x+m[4]*y+m[8]*z+m[12],w=m[2]*x+m[6]*y+m[10]*z+m[14];
  const i=(Math.floor(Math.atan2(w,u)*n/(2*Math.PI))+n)%n,a=j*n+i,b=j*n+(i+1)%n;
  const r=Math.min(g.data[a],g.data[b],g.data[a+n],g.data[b+n])*Math.cos(Math.PI/n);
  return r*r>=u*u+w*w;
}
function verify(model,g){
  const frames=new Map(g.pieces.map(s=>[s.id,s]));
  let vertices=0,faces=0,checks=0;
  for(const {p,mesh} of model.rows){
    if(p.kind!=='bone'&&p.kind!=='muscle')continue;
    const pos=mesh.attributes.position.array,ix=mesh.index.array;
    let prev=frames.get(p.frame);
    function check(x,y,z){
      checks++;
      if(prev&&inside(prev,x,y,z))return;
      for(const s of g.pieces)if(inside(s,x,y,z)){prev=s;return}
      assert.fail(p.id+' outside backing '+[x,y,z]);
    }
    for(let i=0;i<pos.length;i+=3)check(pos[i],pos[i+1],pos[i+2]);
    for(let i=0;i<ix.length;i+=3){
      const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3;
      check((pos[a]+pos[b]+pos[c])/3,(pos[a+1]+pos[b+1]+pos[c+1])/3,(pos[a+2]+pos[b+2]+pos[c+2])/3);
    }
    vertices+=pos.length/3;faces+=ix.length/3;
  }
  assert.equal(g.info.vertices,vertices);
  assert.equal(g.info.triangles,faces);
  assert.equal(g.info.parts,310);
  console.log('Bone and muscle vertices + centroids enclosed',checks);
}
const d=A.defaults();
assert.equal(P.tissue(d).style,'form');
assert.throws(()=>A.design({...d,tissue:{style:'other'}}));
assert.throws(()=>A.design({...d,tissue:{softness:0}}));
assert.throws(()=>A.design({...d,tissue:{flare:176}}));
for(const preset of ['standard','heavy','slim']){
  const d=A.defaults();
  P.preset(d,preset);d.values=P.gesture(d,'bend',.5);
  if(preset==='heavy'){
    Object.assign(d.values,{Lknee:125,Lhip:95,twist:-32,Lraise:0,Lswing:-30,Lelbow:130,turn:-65});
    Object.assign(d.physique,{fat:65,limb:180,hip:180,belly:190});
  }
  if(preset==='slim'){
    Object.assign(d.values,{Lknee:125,Lhip:95,twist:32,Lraise:105,Lswing:95,Lelbow:130,turn:65,bone:125,muscle:150});
    d.physique.fat=0;
    for(const [key] of P.areas)P.regionScale(d.physique,key,'L',175);
  }
  const model=A.build(d,'skin'),guard=P.envelope.enclose(model,P.settings(d).skin);
  verify(model,guard);
  const body=P.solveSkin(model,d,{guard,heat:true});
  valid(body);
  assert.equal(body.rows.length,20);
  assert.ok(body.stats.indent>1);
  assert.equal(body.stats.fatLoss>0,preset!=='slim');
  if(preset==='standard'){
    for(const id of ['Lupper','Lthigh']){
      const a=body.parts.get(id);
      for(const upper of [true,false])assert.ok(a.rings.some(r=>(r.t<1)===upper&&
        a.compression.slice(r.k,r.k+a.n).some(x=>x>1)),id+' bilateral contact');
      assert.ok(a.delta.some(x=>x>.1),'redistribution');
    }
    const soft=P.solveSkin(model,{...d,tissue:{softness:180}},{guard});
    const taut=P.solveSkin(model,{...d,tissue:{tension:180}},{guard});
    assert.notDeepEqual(soft.parts.get('Lupper').p,body.parts.get('Lupper').p);
    assert.notDeepEqual(taut.parts.get('Lupper').p,body.parts.get('Lupper').p);
  }
  const sport=P.solveSkin(model,{...d,tissue:{style:'sport'}},{guard});
  const dress=P.solveSkin(model,{...d,tissue:{style:'dress'}},{guard});
  valid(dress);
  assert.ok(dress.pattern.outline.length>3&&dress.drape.nodes>10&&dress.drape.steps>0);
  assert.ok(dress.rows.some(r=>r.p.id==='look_skirt'));
  assert.ok(!sport.rows.some(r=>r.p.id==='look_skirt'));
  for(const id of ['torso','Rthigh','Lthigh']){
    const kit=sport.parts.get(id).row.vertexRGB;
    assert.ok(kit.includes(P.colors.navy[0]));
    assert.deepEqual(kit,dress.parts.get(id).row.vertexRGB);
  }
}
d.tissue={style:'dress'};
const ref=A.build(d,'skin'),cloth={};
let previous;
for(const t of [0,.12,.25,.5,.74,.9]){
  const values=P.gesture(d,'walk',t),doc={...d,values},model=P.posed(ref,values,false),other=A.build(doc,'skin');
  for(const [name,f] of model.frames)assert.deepEqual(f.elements,other.frames.get(name).elements,name);
  const frame=P.solveSkin(model,doc,{fast:true,cloth,dt:.05});
  valid(frame);
  if(previous){
    assert.ok(frame.drape.steps>previous.drape.steps);
    assert.notDeepEqual(frame.rows.at(-1).mesh.attributes.position.array,previous.rows.at(-1).mesh.attributes.position.array);
  }
  previous=frame;
}
console.log('Two-layer contact, guards, fixed sports kit and moving skirt OK');
