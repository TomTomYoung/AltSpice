'use strict';
const assert=require('node:assert/strict');
module.exports=function checkMechanics(base){
  const S=AltSolid,A=S.anatomy,B=S.bite,V=THREE.Vector3;
  const near=(x,y,t=2e-5)=>assert.ok(Math.abs(x-y)<t,x+' vs '+y);
  const baseline=B.solve(base);
  assert.equal(base.ligaments.size,32);
  assert.equal(base.parts.size,374);
  assert.equal(B.support.length,8);
  let faces=0;
  for(const [n,node] of base.ligaments){
    assert.equal(node.p.id,'pdl'+n);
    assert.equal(node.tooth,base.parts.get('tooth'+n));
    assert.ok(base.graph.get('pdl'+n).includes(node.tooth.p.id));
    const {material:m,mesh}=node,ix=mesh.index.array,edges=new Map();
    assert.ok(m.A>20&&m.K>0&&m.B>0);
    assert.ok(S.volume(mesh.toNonIndexed())>1);
    faces+=ix.length/3;
    assert.ok(mesh.attributes.position.array.every(Number.isFinite));
    assert.equal(mesh.attributes.position.count-ix.length/6,2);
    for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
      const a=ix[i+j],b=ix[i+(j+1)%3],key=Math.min(a,b)*1e5+Math.max(a,b);
      const prev=edges.get(key)||[0,0];prev[0]++;prev[1]+=Math.sign(a-b);edges.set(key,prev);
    }
    for(const [count,sign] of edges.values())assert.ok(count===2&&!sign,n+' open edge');
    const t=baseline.teeth.get(n),local=B.membrane(node,0,true),loaded=B.membrane(node,t.d,true);
    const a=local.attributes.position,b=loaded.attributes.position,sz=m.base.count;
    const pt=i=>new V().fromBufferAttribute(a,i);
    let support=0;
    for(let i=0;i<sz;i++){
      near(pt(i).distanceTo(pt(i+sz)),m.t[i]/m.k);
      near(pt(i).distanceTo(new V().fromBufferAttribute(b,i)),t.d/m.k);
      near(pt(i+sz).distanceTo(new V().fromBufferAttribute(b,i+sz)),0);
      support+=B.traction(t,i)*m.base.area[i]*m.k**2;
    }
    near(support,t.load);
  }
  function balance(f){
    assert.ok(f.error<.0001);
    const {sys,teeth,pulls,q}=f;
    for(const upper of [false,true]){
      const half=[...teeth.values()].filter(t=>t.node.p.upper===upper);
      near(half.reduce((sum,t)=>sum+t.load,0),f.total);
      near(half.reduce((sum,t)=>sum+t.contact,0),f.area);
    }
    for(const t of teeth.values()){
      assert.ok(t.load>=0&&t.d>=-1e-7);
      near(t.load,t.force);
    }
    near(f.patches.reduce((s,p)=>s+p.p*sys.oc.step**2,0),f.total);
    near(f.pairs.reduce((s,p)=>s+p.load,0),f.total);
    if(!f.warnings.includes('顎の移動上限')){
      near(pulls.reduce((s,p)=>s+p.f*p.a,0),sys.drive.close*q[0]+f.moment);
      near(pulls.reduce((s,p)=>s+p.f*p.b,0),sys.drive.roll*q[1]+f.rollMoment);
    }
  }
  const config=(bite={},values={},edits={})=>{
    const d=A.defaults();d.bite=bite;Object.assign(d.values,values);d.edits=edits;
    return A.build(JSON.parse(JSON.stringify(d)));
  };
  const run=(...args)=>{const f=B.solve(config(...args));balance(f);return f};
  balance(baseline);
  assert.ok(baseline.total>0&&baseline.area>0&&baseline.peak>0);
  near(run({left:0,right:0}).total,0);
  near(run({},{opening:15}).total,0);
  const left=run({left:80,right:0}),right=run({left:0,right:80});
  assert.ok(left.teeth.get(26).load>left.teeth.get(16).load);
  assert.ok(right.teeth.get(16).load>right.teeth.get(26).load);
  const paired=require('./skull-mirror');
  near(B.solve(paired(config({left:80,right:0}))).teeth.get(26).load,
    B.solve(paired(config({left:0,right:80}))).teeth.get(16).load,.001);
  const full=run({left:100,right:100});
  assert.ok(full.total>baseline.total);
  near(run({},{turn:31,twist:22}).total,baseline.total,.001);
  const stiff=run({},{},{tooth16:{pdl:{modulus:2.5}}});
  const soft=run({},{},{tooth16:{pdl:{modulus:.2}}});
  assert.ok(soft.teeth.get(16).d>stiff.teeth.get(16).d);
  assert.ok(soft.teeth.get(16).load<stiff.teeth.get(16).load);
  assert.equal(soft.teeth.get(26).node.p.params.modulus,.9);
  const changed=run({},{},{tooth16:{tooth:{r0:15}}});
  assert.ok(changed.teeth.get(16).area>baseline.teeth.get(16).area);
  const resized=run({},{},{Lmasseter:{muscle:{width:22}}});
  assert.ok(resized.pulls[1].f>resized.pulls[0].f);
  assert.throws(()=>config({right:-1}));
  assert.throws(()=>config({},{},{tooth16:{pdl:{middle:0}}}));
  const cycle=B.solve(base,true);cycle.forEach(balance);
  assert.equal(cycle.length,41);
  assert.ok(cycle[8].teeth.get(16).d<cycle[20].teeth.get(16).d);
  near(cycle[28].total,0);
  assert.ok(cycle[40].teeth.get(16).d<cycle[28].teeth.get(16).d);
  const visc=B.solve(config({},{},{tooth16:{pdl:{tau:.6}}}),true);
  assert.ok(visc[8].teeth.get(16).d<cycle[8].teeth.get(16).d);
  for(const [mode,count] of [['joint',39],['load',32],['root',2],['layer',1]]){
    const out=B.display(base,baseline,16,mode);
    assert.equal(out.rows.length,count);
    for(const r of out.rows)assert.ok(r.mesh.attributes.position.array.every(Number.isFinite));
  }
  if(process.env.PDL_SWEEP){
    let count=0;
    for(const [n,ref] of base.ligaments)for(const [key,,,lo,hi] of B.support)for(const x of [lo,hi]){
      const doc=A.defaults();doc.edits[ref.p.parent]={pdl:{[key]:x}};
      const m=B.bind({frames:base.frames,parts:new Map(base.parts),rows:base.rows,graph:new Map()},doc);
      const node=m.ligaments.get(n);
      assert.equal(node.p.params[key],x);
      assert.ok(node.material.K>0&&node.mesh.attributes.position.array.every(Number.isFinite));
      if(key==='hard')assert.notEqual(node.material.B,ref.material.B);
      else if(key!=='tau')assert.notEqual(node.material.K,ref.material.K);
      count++;
    }
    assert.equal(count,512);console.log('Ligament parameter bounds',count);
  }
  console.log('32 closed membranes, 41 equilibria, contact action-reaction, passivity, laterality, creep and release OK',faces);
};
