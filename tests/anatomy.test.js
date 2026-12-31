'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
if (!global.THREE) global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-drawing',
    'solid-export','solid-sections','skull-vault','skull-base','skull-face','solid-skull',
  'solid-fields','solid-ends','solid-teeth','anatomy-bite','solid-muscle','anatomy-detail','anatomy-bones','anatomy'])require('../'+f);
const S=AltSolid,C=AltCAD,A=S.anatomy,V=THREE.Vector3;
const near=(a,b,eps=1e-4)=>assert.ok(Math.abs(a-b)<=eps,a+' != '+b);
const doc=A.defaults(), base=A.build(doc);
const bones=base.rows.filter(r=>r.p.kind==='bone'), muscles=base.rows.filter(r=>r.p.kind==='muscle');
assert.equal(bones.length,206);
assert.equal(bones.filter(r=>['脊柱','胸郭','頭頸部'].includes(r.p.region)).length,80);
assert.equal(muscles.length,104);
assert.equal(base.graph.size,base.frames.size+374);
const mirror=new V(-1,1,1);
let asymmetry=0;
const onHead=p=>p.kind==='muscle'&&p.path.some(a=>a.on&&A.skullBone(base.parts.get(a.on).p));
for(const row of base.rows){
  const {p,mesh}=row;
  if(p.side==='L'&&!p.tooth){
    const mate=base.parts.get('R'+p.id.slice(1));
    row.points.forEach((q,i)=>{
      const gap=q.clone().multiply(mirror).distanceTo(mate.points[i]);
      if(onHead(p)&&p.path[i].on&&A.skullBone(base.parts.get(p.path[i].on).p))assert.ok(gap<4,p.id);
      else asymmetry=Math.max(asymmetry,gap);
    });
  }
  assert.ok(S.volume(mesh.toNonIndexed())>0,p.id);
  // Every edge of a closed orientable mesh appears twice in opposite directions.
  const edges=new Map(), ix=mesh.index.array;
  for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
    const a=ix[i+j],b=ix[i+(j+1)%3],k=Math.min(a,b)*100000+Math.max(a,b);
    const old=edges.get(k)||[0,0];old[0]++;old[1]+=Math.sign(a-b);edges.set(k,old);
  }
  for(const [n,b] of edges.values())assert.ok(n===2&&b===0,p.id);
  const sheet=S.sectionSheet(row), restored=S.readSectionSheet(C.clone(sheet),p.id);
  p.drawing.forEach((a,i)=>a.forEach((v,j)=>near(v,restored[i][j],1e-6)));
}
console.log('Neutral mirror residual (mm)',asymmetry);
assert.ok(asymmetry<.01);
const cad=S.sectionSheet(base.parts.get('Lhumerus'));
cad.items.find(e=>e.id===cad.sectionSource.tracks[0][1]).p[2][1]-=4;
const profile=S.readSectionSheet(cad,'Lhumerus');
near(profile[2][1],base.parts.get('Lhumerus').profile[2][1]+4);
assert.throws(()=>S.readSectionSheet(cad,'Lradius'));
const changed=A.defaults();
changed.edits.Lhumerus={profile};
changed.edits.Lbiceps={guides:[[0,0,0],[1,2,3],[0,0,0],[0,0,0]]};
const moved=A.build(JSON.parse(JSON.stringify(changed)));
near(moved.parts.get('Lhumerus').interpolate(profile[2][0])[0],profile[2][1]);
near(moved.parts.get('Lbiceps').points[2].distanceTo(base.parts.get('Lbiceps').points[2]),Math.sqrt(14));
const lengths={};
function inspect(model,exact=false){
  let worst=0;
  for(const {mesh,p,points,length} of model.rows){
    assert.ok(Number.isFinite(length)&&length>0,p.id);
    assert.ok(mesh.attributes.position.array.every(Number.isFinite));
    if(p.kind!=='muscle')continue;
    for(const i of [0,-1]){
      const b=model.parts.get(p.path.at(i).on);
      assert.equal(b.p.kind,'bone');
      if(!exact)continue;
      // Independent check against every triangle of the parent bone.
      const tri=new THREE.Triangle(), tmp=new V(),g=b.mesh,ix=g.index.array,pos=g.attributes.position;
      let best=Infinity;
      for(let k=0;k<ix.length;k+=3){
        tri.a.fromBufferAttribute(pos,ix[k]);tri.b.fromBufferAttribute(pos,ix[k+1]);tri.c.fromBufferAttribute(pos,ix[k+2]);
        tri.closestPointToPoint(points.at(i),tmp);
        best=Math.min(best,tmp.distanceTo(points.at(i)));
      }
      worst=Math.max(best,worst);
    }
  }
  if(exact){assert.ok(worst<1e-5); console.log('208 attachments, maximum distance to parent mesh (mm)',worst)}
}
inspect(base,true);
for(const value of [0,45,90,120]){
  const d=A.defaults();d.values.Lelbow=value;d.values.Lknee=value;
  const m=A.build(d);
  lengths[value]=['Lbiceps','Ltriceps','Lrectus','Lbifem'].map(key=>m.parts.get(key).length);
  near(m.parts.get('Rbiceps').length,base.parts.get('Rbiceps').length);
  inspect(m,value===90);
}
console.log('Elbow and knee sweeps',lengths);
assert.ok(lengths[90][0]<lengths[0][0]&&lengths[90][1]>lengths[0][1]);
assert.ok(lengths[90][2]>lengths[0][2]&&lengths[90][3]<lengths[0][3]);
const longer=A.defaults();longer.values.arm+=30;
const grown=A.build(longer), delta=k=>grown.parts.get(k).points[0].distanceTo(base.parts.get(k).points[0]);
near(delta('Lhumerus'),0);near(delta('Lradius'),30);near(delta('Lfinger3_2'),30);
near(delta('Rfemur'),0);
longer.values.bone=123;longer.values.thigh=390;longer.values.Lhip=60;longer.values.Lelbow=112;
longer.edits.Lbiceps={anchors:[{on:'Lscapula',t:.076,angle:63},{on:'Lradius',t:.18,angle:236}]};
inspect(A.build(longer),true);
for(const [key,,initial,min,max] of [...A.specs,...A.pose]){
  for(const v of [min,max]){
    const d=A.defaults();d.values[key]=v;inspect(A.build(d));
  }
  assert.equal(doc.values[key],initial);
}
for(const k of [3,4]){
  const d=A.defaults();
  for(const spec of [...A.specs,...A.pose])d.values[spec[0]]=spec[k];
  inspect(A.build(d),true);
}
for(const bad of [
  d=>d.values.arm=-1,d=>d.values.Rhip=999,d=>d.edits.x={},
  d=>d.edits.Lbiceps={profile:[[0,20,2],[.8,1,2],[.6,2,1],[1,1,1]]},
  d=>d.edits.Lbiceps={anchors:[{on:'Lbiceps',t:.1,angle:0},{on:'Lradius',t:.1,angle:0}]},
]){
  const d=A.defaults();bad(d);assert.throws(()=>A.build(d));
}
const small={format:'AltSpice-Sections-1',params:'L=10\nD=L/2',
  frames:[{id:'hand',parent:'base',origin:[0,'L',0]},{id:'base',origin:[0,0,0]}],
  parts:[{id:'cap',frame:'hand',profile:[[0,1,1],[1,1,1]],path:[{on:'post',t:1,angle:0},[0,2,0]]},
    {id:'post',frame:'base',profile:[[0,'D','D'],[1,2,2]],path:[[0,0,0],[0,'L',0]]}]};
near(S.buildSections(small).parts.get('post').length,10);
small.frames[1].parent='hand';assert.throws(()=>S.buildSections(small));delete small.frames[1].parent;
small.parts[1].path[0]={on:'cap',t:0,angle:0};assert.throws(()=>S.buildSections(small));
const rows=base.rows.map(r=>({p:r.p,g:r.mesh}));
const glb=S.glb(rows), dv=new DataView(glb.buffer);
assert.equal(dv.getUint32(8,true),glb.byteLength);
const payload=JSON.parse(new TextDecoder().decode(glb.slice(20,20+dv.getUint32(12,true))));
assert.equal(payload.nodes.length,342);
let triangles=0;
for(const [i,mesh] of payload.meshes.entries()){
  const primitive=mesh.primitives[0],indices=payload.accessors[primitive.indices];
  assert.equal(indices.count,rows[i].g.index.count);
  assert.equal(indices.componentType,5125);
  assert.equal(payload.accessors[primitive.attributes.POSITION].count,rows[i].g.attributes.position.count);
  triangles+=indices.count/3;
}
console.log('GLB triangles / bytes', triangles,glb.byteLength);
for(const id of ['Lhumerus','Lbiceps','Rfemur','T4','Lrib7','Lstapes']){
  const [r]=base.exportRows([base.parts.get(id)]);r.g.computeBoundingBox();
  const transfer=S.sectionPart(base,id);
  const [res]=S.build(JSON.parse(JSON.stringify(transfer)));
  const pos=r.g.attributes.position,actual=res.g.attributes.position;
  assert.equal(actual.count,pos.count);
  pos.array.forEach((x,i)=>near(x,actual.array[i],.00025));
  const cad=S.drawing([r]);C.valid(cad);assert.ok(C.writeDXF(cad,cad.items).includes('ENTITIES'));
}
console.log('Assembly, profiles, pose, CAD and GLB checks passed.');

const part=S.part('sections',1);
part.profile='0,D,D 0.5,D/2,D/2 1,D,D';
const run=D=>S.volume(S.build({format:'AltSpice-3D-1',parts:[part],params:'D='+D})[0].g);
near(run(12)/run(6),4);

// References to the underlying mesh are intentional. A selected node must never
// mutate a previously displayed model when the user edits the design.
assert.equal(bones.filter(r=>r.p.sculpt.field).length,206);
assert.equal(bones.reduce((n,r)=>n+r.p.shapeSpecs.length,0),2794);
const detailed=bones.filter(r=>r.p.sculpt.detail);
assert.equal(detailed.length,157);
assert.equal(detailed.reduce((n,r)=>n+r.p.shapeSpecs.length,0),2314);
for(const r of detailed){
  assert.ok(r.landmarks.length>=2,r.p.id);
  for(const point of r.landmarks)assert.ok(point.point.toArray().every(Number.isFinite));
}
for(const id of ['Lstapes','Lrib1','Rclavicle','Rtoe4_2','Lcarp7','Ltars1','sphenoid']){
  const part=base.parts.get(id),[item]=base.exportRows([part]);
  item.g.computeBoundingBox();
  const draft=S.drawing([item]);
  assert.deepEqual(A.readBoneSheet(C.clone(draft),part.p),{});
  const [key,,initial,lo,hi]=part.p.shapeSpecs.at(-1);
  const entry=draft.boneSheet.fields.find(f=>f.key===key);
  const cell=draft.items.find(e=>e.id===entry.entity);
  const value=initial===hi?lo:hi;
  cell.text=String(value);
  assert.equal(A.readBoneSheet(draft,part.p)[key],value);
  cell.text=String(hi+1);
  assert.throws(()=>A.readBoneSheet(draft,part.p));
  assert.throws(()=>A.readBoneSheet(draft,base.parts.get('Rstapes').p));
  item.g.dispose();
}
for(const r of bones){
  const p=r.p;
  assert.ok(p.shapeSpecs.length>=5,p.id);
  assert.equal(new Set(p.shapeSpecs.map(s=>s[0])).size,p.shapeSpecs.length);
  for(const [k,,v] of p.shapeSpecs)assert.equal(p.sculpt.params[k],v);
}
for(const [key,holes] of [['Lpelvis',1],['Lumb3',1],['C2',3],['sacrum',8],['occipital',1],['Lfemur',0],['Lstapes',1],['ethmoid',8],['sphenoid',6],['Lmaxilla',1],['Rcarp7',0]]){
  const g=base.parts.get(key).mesh;
  near(1-(g.attributes.position.count-g.index.count/6)/2,holes);
}
const override=A.defaults();
override.edits={
  Lfemur:{shape:{lengthOffset:25,headDia:56,incline:135,version:26}},
  Lradius:{shape:{lengthOffset:-15,shaftDia:17}},
  Lfinger2_0:{shape:{segment:125}},Lpelvis:{shape:{hole:30}},
  Lumb3:{shape:{canalWidth:25}},Lrib6:{shape:{fall:10,turn:14}}
};
const modified=A.build(JSON.parse(JSON.stringify(override)));
inspect(modified,true);
const shift=(key,i=0)=>modified.parts.get(key).points[i].distanceTo(base.parts.get(key).points[i]);
near(shift('Ltibia'),25);
near(shift('Ltars0'),25);
near(shift('Rtars0'),0);
near(shift('Lulna',modified.parts.get('Lulna').points.length-1),15);
near(shift('Lcarp0'),15);
near(shift('Rcarp0'),0);
near(modified.parts.get('Lfinger2_0').length-base.parts.get('Lfinger2_0').length,69*.25);
assert.equal(base.parts.get('Lfemur').p.sculpt.params.headDia,46);
assert.equal(modified.parts.get('Rfemur').p.sculpt.params.headDia,46);
assert.equal(modified.parts.get('Lfemur').p.sculpt.params.headDia,56);
const solid=S.sectionPart(modified,'Lfemur'),[femur]=S.build(C.clone(solid));
near(S.volume(femur.g),S.volume(modified.parts.get('Lfemur').mesh.toNonIndexed()),2);
const rail=solid.parts[0].path.split(' ');
rail[rail.length-1]=rail.at(-1).split(',').map((x,i)=>i===1?Number(x)-40:x).join(',');
solid.parts[0].path=rail.join(' ');
assert.ok(S.volume(S.build(solid)[0].g)>S.volume(femur.g));
for(const shape of [{headDia:80},{headDia:null},{unknown:1},{lengthOffset:41}]){
  const d=A.defaults();d.edits.Lfemur={shape};assert.throws(()=>A.build(d));
}
console.log('Bone landmarks, holes, independent lengths, local shape edits and 3D transfer OK');

// Optional parameter sweep. Visit every control with all other controls of the
// same part at their defaults. Stagger length controls so child geometry is
// measured independently of any translation inherited from a parent.
if(process.env.ANATOMY_SWEEP==='1'){
  const batches=new Map();
  for(const {p} of bones){
    let j=0;
    for(const spec of p.shapeSpecs){
      const key=spec[0];
      const batch=key==='lengthOffset'?key+p.id.slice(1):
        key==='segment'?key+p.id.split('_')[1]:j++;
      if(!batches.has(batch))batches.set(batch,[]);
      batches.get(batch).push([p.id,spec]);
    }
  }
  let checked=0;
  for(const jobs of batches.values())for(const end of [3,4]){
    const d=A.defaults();
    for(const [id,spec] of jobs)d.edits[id]={shape:{[spec[0]]:spec[end]}};
    const result=A.build(d);
    for(const [id,spec] of jobs){
      const a=base.parts.get(id).mesh.attributes.position.array;
      const b=result.parts.get(id).mesh.attributes.position.array;
      const name=id+' / '+spec[0]+' = '+spec[end];
      assert.ok(b.every(Number.isFinite),name);
      if(spec[end]!==spec[2])assert.ok(a.length!==b.length||b.some((x,i)=>Math.abs(x-a[i])>.0001),name);
      checked++;
    }
  }
  console.log('Bone parameter bounds checked',checked);
}

// Inspect the actual tendon cap vertices against the parent triangles. Test both
// margins plus the centre, after simultaneous skeleton edits and joint changes.
function attachmentAudit(model){
  let count=0,worst=0;
  for(const {p,rings,mesh,sides,muscle:m} of model.rows){
    if(!m)continue;
    const pos=mesh.attributes.position;
    near(m.prox+m.belly+m.dist,model.parts.get(p.id).length);
    for(const i of [0,1]){
      const bone=model.parts.get(p.path.at(-i).on).mesh,start=rings.at(-i).start;
      for(const j of [start,start+sides/2,pos.count-2+i]){
        const q=new V().fromBufferAttribute(pos,j);
        const distance=q.distanceTo(S.nearest(bone,q));
        worst=Math.max(worst,distance);
        assert.ok(distance<.00015,p.id+' tendon margin '+distance);
        count++;
      }
    }
  }
  assert.equal(count,624);
  console.log('Tendon contact samples / worst gap (mm)',count,worst);
}
attachmentAudit(base);
const flexed=A.defaults();
Object.assign(flexed.values,{Lelbow:90,Lknee:90});
const bent=A.build(flexed);
const mm=(model,key='Lbiceps')=>model.parts.get(key).muscle;
for(const key of ['prox','dist','rest'])near(mm(bent)[key],mm(base)[key]);
assert.ok(mm(bent).peak.h>mm(base).peak.h);
assert.ok(mm(bent,'Ltriceps').peak.h<mm(base,'Ltriceps').peak.h);
assert.ok(mm(bent,'Lrectus').peak.w<mm(base,'Lrectus').peak.w);
assert.ok(mm(bent,'Lbifem').peak.w>mm(base,'Lbifem').peak.w);
near(mm(bent,'Rbiceps').peak.h,mm(base,'Rbiceps').peak.h);
assert.ok(mm(bent).strands[0].at(-1).distanceTo(mm(base).strands[0].at(-1))>5);
console.log('Biceps belly length, maximum diameter',...[base,bent].map(r=>[mm(r).belly,mm(r).peak.w,mm(r).peak.h]));
Object.assign(flexed.values,{arm:348,shin:462,turn:31,twist:18,Rhip:56,Lankle:18,Rwrist:40});
flexed.edits.Lradius={shape:{lengthOffset:20,shaftDia:18}};
flexed.edits.Lfemur={shape:{lengthOffset:14}};
const combined=A.build(flexed);
attachmentAudit(combined);
assert.ok(mm(combined).rest>mm(base).rest+40);
let bundles=0;
for(const row of muscles){
  const {muscle:m,p}=row;
  assert.equal(p.muscleSpecs.length,19);
  assert.equal(m.strands.length,p.muscle.params.count);
  assert.equal(row.landmarks.length,5);
  bundles+=m.strands.length;
  const layers=S.muscleLayers(row);
  assert.equal(layers.length,m.strands.length+m.septa.length+2);
  for(const {mesh} of [...layers,...S.muscleShell(row)]){
    assert.ok(mesh.attributes.position.array.every(Number.isFinite));
    assert.ok(mesh.attributes.normal.array.every(Number.isFinite));
    assert.ok(mesh.index.count>0);
  }
  if(p.side==='L'){
    const right=mm(base,'R'+p.id.slice(1));
    m.strands.forEach((s,i)=>s.forEach((v,j)=>near(v.clone().multiply(mirror).distanceTo(right.strands[i][j]),0,onHead(p)?4:.001)));
  }
}
assert.equal(bundles,1990);
const sample=combined.parts.get('Lbiceps');
const [sheetRow]=combined.exportRows([sample]);
sheetRow.g.computeBoundingBox();
const drawing=S.drawing([sheetRow]);
const field=k=>drawing.items.find(e=>e.id===drawing.muscleSheet.fields.find(s=>s.key===k).entity);
field('count').text='25';field('prox').text='11';field('width').text='43';field('start').text='11.5';
const custom=C.clone(flexed);
custom.edits.Lbiceps=A.readMuscleSheet(drawing,sample.p);
const edited=A.build(custom);
near(mm(edited).prox/mm(edited).rest,.11);
assert.equal(mm(edited).strands.length,25);
assert.ok(mm(edited).peak.w>mm(combined).peak.w+7);
assert.ok(edited.parts.get('Lbiceps').points[0].distanceTo(sample.points[0])>1);
assert.throws(()=>A.readMuscleSheet(drawing,combined.parts.get('Rbiceps').p));
for(const wrong of ['25.2','100','a']){field('count').text=wrong;assert.throws(()=>A.readMuscleSheet(drawing,sample.p))}
const [solidMuscle]=S.build(C.clone(S.sectionPart(edited,'Lbiceps')));
near(S.volume(solidMuscle.g),S.volume(edited.parts.get('Lbiceps').mesh.toNonIndexed()),2);
console.log('104 muscle recipes, 1990 bundles, drawing edits, closed tendons and neutral frames OK');

if(process.env.MUSCLE_SWEEP==='1'){
  let controls=0;
  for(let j=0;j<19;j++)for(const end of [3,4]){
    const d=A.defaults();
    // A pose is necessary for the shortening-response control to take effect.
    if(j===13)for(const [k,,,lo,hi] of A.pose)d.values[k]=.7*hi+.3*lo;
    for(const {p} of muscles){
      const spec=p.muscleSpecs[j],v=spec[end];
      if(j<4){
        const anchors=C.clone([p.path[0],p.path.at(-1)]);
        anchors[j>>1][j%2?'angle':'t']=j%2?v:v/100;
        d.edits[p.id]={anchors};
      }else d.edits[p.id]={muscle:{[spec[0]]:v}};
    }
    const result=A.build(d);
    for(const {p} of muscles){
      const r=result.parts.get(p.id),spec=p.muscleSpecs[j];
      assert.equal(r.p.muscle.params[spec[0]],spec[end]);
      assert.ok(r.mesh.attributes.position.array.every(Number.isFinite));
      for(const path of r.muscle.strands)for(const point of path)assert.ok(Number.isFinite(point.lengthSq()));
      assert.ok(r.muscle.belly>0);
      if(j>=14)for(const l of S.muscleLayers(r))assert.ok(l.mesh.attributes.position.array.every(Number.isFinite));
      controls++;
    }
  }
  console.log('Muscle bounds checked',controls);
}

// Inspect both sides of the calvaria after a shared contour change, including
// the original version 1 document which has no contour controls.
const cranial=bones.filter(r=>A.skullBone(r.p));
assert.equal(cranial.length,22);
require('../skull-drawing');
assert.equal(new Set(cranial.map(r=>S.skullData[r.p.id].fma)).size,22);
for(const row of cranial){
  const {p}=row,field=p.sculpt.field;
  const drawing=S.skull.sheet(base,row);
  assert.equal(drawing.skullSheet.sections.length,3);
  assert.ok(drawing.skullSheet.sections[0].length>0,p.id);
  assert.ok(!drawing.items.some(i=>i.text?.includes('交差しません')),p.id);
  assert.deepEqual(A.readBoneSheet(JSON.parse(JSON.stringify(drawing)),p),{});
  const neutral=S.skull.mesh(field);
  for(const [key,,,lo,hi] of p.shapeSpecs.slice(-3)){
    for(const value of [lo,hi]){
      const edited=S.skull.mesh({...field,params:{...field.params,[key]:value}});
      const a=edited.attributes.position.array,b=neutral.attributes.position.array;
      assert.ok(a.every(Number.isFinite)&&a.some((x,i)=>Math.abs(x-b[i])>.01),p.id+' '+key);
      assert.deepEqual(edited.index.array,neutral.index.array);edited.dispose();
    }
  }
  neutral.dispose();
}
// The default head route must not build hidden regions. Then request the
// entire assembly, checking graph, part identity and full mesh precision.
{
  const source=A.design(A.defaults());
  const count=new Map(),shape=S.shapeSections;
  let partial;
  try{
    S.shapeSections=(row,recipe,matrix)=>{
      const k=recipe.field?.atlas||'other';
      count.set(k,(count.get(k)||0)+1);
      return shape(row,recipe,matrix);
    };
    partial=S.buildSections(source,null,p=>!A.skullBone(p)&&!p.tooth);
    assert.equal(partial.rows.length,342);
    assert.equal(count.size,22);
    assert.equal(count.has('other'),false);
    for(const r of partial.rows){
      assert.equal(r,partial.parts.get(r.p.id));
      assert.deepEqual(partial.graph.get(r.p.id),base.graph.get(r.p.id));
    }
    assert.equal(count.has('other'),false);
    const femur=partial.parts.get('Lfemur');
    assert.deepEqual(femur.mesh.attributes.position.array,base.parts.get('Lfemur').mesh.attributes.position.array);
    assert.equal(count.get('other'),1);
    assert.equal(femur.mesh,partial.parts.get('Lfemur').mesh);
    assert.equal(count.get('other'),1);
  }finally{S.shapeSections=shape}
  const headOnly=A.build(A.defaults(),'head');
  for(const {p,mesh} of headOnly.rows){
    const ref=base.parts.get(p.id);
    assert.deepEqual(mesh.attributes.position.array,ref.mesh.attributes.position.array);
    assert.deepEqual(mesh.index.array,ref.mesh.index.array);
    assert.deepEqual(mesh.attributes.normal.array,ref.mesh.attributes.normal.array);
  }
  console.log('Lazy head assembly, graph and complete mesh equivalence OK');
}
const legacy=A.defaults();
for(const [key] of A.skull)delete legacy.values[key];
const oldHead=A.build(legacy);
for(const {p,mesh} of cranial){
  assert.deepEqual(oldHead.parts.get(p.id).mesh.attributes.position.array,mesh.attributes.position.array);
}
const vaultIds=['frontal','Lparietal','Rparietal','occipital','Ltemporal','Rtemporal'];
for(const [key,,def,lo,hi] of A.skull){
  const invalid=A.defaults();
  invalid.values[key]=hi+1;
  assert.throws(()=>A.design(invalid));
  for(const value of [lo,hi]){
    const doc=A.defaults();doc.values[key]=value;
    const source=A.design(doc);source.parts=source.parts.filter(p=>vaultIds.includes(p.id));
    const m=S.buildSections(source);
    let delta=0;
    for(const {mesh,p} of m.rows){
      const arr=mesh.attributes.position.array,ref=base.parts.get(p.id).mesh;
      assert.equal(mesh.index.count,ref.index.count);
      assert.ok(arr.every(Number.isFinite));
      for(let j=0;j<arr.length;j++)delta=Math.max(delta,Math.abs(arr[j]-ref.attributes.position.array[j]));
    }
    assert.ok(delta>.2,key+' '+value);
  }
}
const customHead=A.defaults();
Object.assign(customHead.values,{head:113,crown:16,temple:14,rear:17,nape:19,turn:39,twist:-16});
customHead.edits.Lparietal={shape:{wall:11}};
const headAssembly=A.build(customHead);
attachmentAudit(headAssembly);
for(const id of ['frontal','Lparietal','Rtemporal','occipital','Lnasal','Rmaxilla','jaw']){
  const [r]=headAssembly.exportRows([headAssembly.parts.get(id)]);
  r.g.computeBoundingBox();
  const cad=S.drawing([r]);
  assert.deepEqual(A.readBoneSheet(cad,r.p),customHead.edits[id]?.shape||{});
  const [solid]=S.build(C.clone(S.sectionPart(headAssembly,id)));
  const actual=solid.g.attributes.position.array;
  assert.equal(actual.length,r.g.attributes.position.array.length);
  r.g.attributes.position.array.forEach((x,i)=>near(x,actual[i],.00025));
}
console.log('Skull assembly, contour bounds, legacy input, attachment motion and 3D transfer OK');

// Each permanent tooth is one watertight part (edge pairing is checked above).
const dentition=base.rows.filter(r=>r.p.tooth);
assert.equal(dentition.length,32);
assert.equal(dentition.reduce((n,r)=>n+r.p.toothSpecs.length,0),494);
for(const {p,mesh,dental} of dentition){
  const {parent,number,upper,params}=p.tooth;
  assert.ok(base.graph.get(p.id).includes(parent));
  assert.equal(base.parts.get(parent).p.frame,p.frame);
  assert.equal(mesh.attributes.position.count-mesh.index.count/6,2);
  assert.equal(p.frame,upper?'skull':'mandible');
  const roots=Object.keys(params).filter(k=>/^r\d$/.test(k));
  assert.equal(roots.length,(upper?[1,1,1,2,1,3,3,3]:[1,1,1,1,1,2,2,2])[number%10-1]);
  assert.ok(dental.pins.length>=roots.length+1);
  // Sample the interior of every neutral root from neck to tip. Ray parity
  // detects an unsupported molar even when the tooth and bone boxes overlap.
  const parentMesh=new THREE.Mesh(base.parts.get(parent).mesh,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  const tips=dental.pins.filter(pin=>pin.point.y<0);
  assert.equal(tips.length,roots.length);
  for(const tip of tips)for(const depth of [.2,.4,.6,.8,.95]){
    const origin=tip.point.clone().multiplyScalar(depth).applyMatrix4(dental.mat);
    const ray=new THREE.Raycaster(origin,new V(.81,.0957,-.27).normalize());
    assert.equal(ray.intersectObject(parentMesh,false).length%2,1,p.id+' '+tip.name+' '+depth);
  }
  parentMesh.material.dispose();
  const opposite=base.parts.get('tooth'+(number+(p.side==='L'?(upper?-10:10):(upper?10:-10))));
  assert.equal(opposite.dental.local,dental.local);
  assert.notEqual(opposite.p.tooth.params,params);
  const other=opposite.mesh.attributes.position.array;
  mesh.attributes.position.array.forEach((x,i)=>near(x,i%3?other[i]:-other[i]));
}
const closed=S.teeth.occlusion(base);
assert.ok(closed.min>0&&closed.min<.1);
assert.equal(closed.contacts.length,12);
assert.equal(closed.overlaps.length,0);
const jawDoc=A.defaults();
Object.assign(jawDoc.values,{opening:15,advance:1,slide:2});
const opened=A.build(jawDoc),openGap=S.teeth.occlusion(opened);
assert.ok(openGap.min>3&&openGap.contacts.length===0&&openGap.overlaps.length===0);
assert.ok(opened.parts.get('Lmasseter').points.at(-1).distanceTo(base.parts.get('Lmasseter').points.at(-1))>2);
for(const {p,mesh} of dentition){
  const next=opened.parts.get(p.id).mesh;
  if(p.tooth.upper)assert.deepEqual(next.attributes.position.array,mesh.attributes.position.array);
  else assert.ok(next.boundingBox.min.y<mesh.boundingBox.min.y);
}
const pressed=A.defaults();pressed.values.lift=.5;
const pressure=S.teeth.occlusion(A.build(pressed));
assert.equal(pressure.overlaps.length,12);
near(pressure.min,closed.min-.5);
pressed.values.lift=closed.min;
near(S.teeth.occlusion(A.build(pressed)).min,0);
const turned=A.defaults();Object.assign(turned.values,{turn:51,twist:-20,head:109});
near(S.teeth.occlusion(A.build(turned)).min,closed.min*1.09);
const editedTooth=A.defaults(),tooth=base.parts.get('tooth16');
const ts=S.drawing(base.exportRows([tooth]));
const tc=ts.toothSheet.fields.find(f=>f.key==='height');
ts.items.find(e=>e.id===tc.entity).text='8.6';
editedTooth.edits.tooth16={tooth:A.readToothSheet(ts,tooth.p)};
assert.throws(()=>A.readToothSheet(ts,base.parts.get('tooth26').p));
const changedTeeth=A.build(editedTooth);
const more=S.teeth.occlusion(changedTeeth);
assert.ok(more.overlaps.some(q=>q.a===16&&q.b===46));
assert.deepEqual(changedTeeth.parts.get('tooth26').mesh.attributes.position.array,
  base.parts.get('tooth26').mesh.attributes.position.array);
const expanding=A.defaults();
expanding.edits.jaw={shape:{wide:112}};
expanding.edits.Rmaxilla={shape:{alveolar:15}};
const widened=A.build(expanding);
assert.ok(widened.parts.get('tooth48').points[0].x<base.parts.get('tooth48').points[0].x-2);
assert.ok(widened.parts.get('tooth11').points[0].z>base.parts.get('tooth11').points[0].z+2);
for(const [model,id] of [[widened,'tooth48'],[opened,'tooth36'],[changedTeeth,'tooth16']]){
  const [solid]=S.build(C.clone(S.sectionPart(model,id))),[original]=model.exportRows([model.parts.get(id)]);
  const a=solid.g.attributes.position.array,b=original.g.attributes.position.array;
  assert.equal(a.length,b.length);
  a.forEach((v,i)=>near(v,b[i],.00025));
}
const oldDentition=A.defaults();
for(const [k] of S.teeth.motion)delete oldDentition.values[k];
near(S.teeth.occlusion(A.build(oldDentition)).min,closed.min);
editedTooth.edits.tooth16.tooth.r2=-1;
assert.throws(()=>A.build(editedTooth));
if(process.env.TOOTH_SWEEP){
  let checks=0;
  for(const {p,mesh} of dentition){
    for(const [key,,,lo,hi] of p.toothSpecs)for(const value of [lo,hi]){
      const doc=A.defaults();
      doc.edits[p.id]={tooth:{[key]:value}};
      const source=A.design(doc);
      source.parts=source.parts.filter(x=>x.id===p.id||x.id===p.tooth.parent);
      const g=S.buildSections(source).parts.get(p.id).mesh;
      assert.ok(g.attributes.position.array.every(Number.isFinite));
      assert.ok(g.attributes.position.array.some((v,i)=>Math.abs(v-mesh.attributes.position.array[i])>.001),p.id+' '+key);
      checks++;
    }
  }
  assert.equal(checks,988);
  console.log('Tooth parameter bounds checked',checks);
}
console.log('FDI teeth, opposing crowns, hinge, contact, interference and drawing edits passed');
require('./bite-mechanics.js')(base);
require('./anatomy-fem.test.js')(base);
require('./anatomy-physique.test.js');
require('./anatomy-tissue.test.js');
require('./anatomy-actions.test.js');
require('./anatomy-impact.test.js');
require('./anatomy-spatial.test.js');
