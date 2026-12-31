'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
if (!global.THREE) global.THREE=vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'),'utf8')+';THREE');
for(const f of ['cad-geometry','cad-io','solid-core','solid-cut','solid-params','solid-drawing',
    'solid-export','solid-sections','skull-vault','skull-base','skull-face','solid-skull',
  'solid-fields','solid-ends','solid-teeth','anatomy-bite','solid-muscle','anatomy-detail','anatomy-bones','anatomy'])require('../'+f);
const S=AltSolid,A=S.anatomy;
const near=(a,b,eps=1e-4)=>assert.ok(Math.abs(a-b)<=eps,a+' != '+b);
if(require.main===module)runSuite(A.build(A.defaults()));
module.exports=runSuite;

function runSuite(base){
  const doc=A.defaults();
  require('../anatomy-fem');
  const F=S.fem;
  function run(model,options){
    const res=F.solve(model,options);
    assert.equal(res.teeth.size,32);
    assert.ok(res.error<1e-5);
    let lower=0,upper=0;
    for(const t of res.teeth.values()){
      assert.ok(t.mesh.min>0&&t.mesh.residual<1e-7);
      assert.ok(Number.isFinite(t.tilt)&&t.load>=0);
      if(t.num<30)upper+=t.load;else lower+=t.load;
      // Recover reactions in the local tooth frame. Check both forces and
      // moments about the neck against the opposing grid tractions.
      for(let i=0;i<6;i++){
        let f=0;
        for(let j=0;j<6;j++)f+=t.mesh.K[i*6+j]*t.q[j]*t.E*t.k;
        if(i<3)near(f,t.normal.getComponent(i)*t.load*(t.num<30?1:-1),1e-5);
        else near(f*10*t.k,t.moment.getComponent(i-3),2e-4);
      }
      for(const k in F.metrics){
        const peak=t.field.peak[k];
        assert.ok(Number.isFinite(peak.value)&&peak.value>=0);
        if(!peak.value)continue;
        assert.equal(peak.value,t.field[k][peak.id]);assert.ok(F.location(t,peak.id).length>3);
      }
    }
    near(upper,res.total,1e-7);near(lower,res.total,1e-7);
    return res;
  }
  function audit({index,n,x,cells,grad}){
    // Check connectivity and the linear patch test on every volume element.
    const edges=new Set();
    for(let j=0;j<index.length;j+=3)for(let i=0;i<3;i++){
      const a=index[j+i],b=index[j+(i+1)%3],id=a*n+b;
      assert.ok(!edges.has(id),'non-manifold edge');edges.add(id);
    }
    const boundary=Array.from(edges).filter(id=>!edges.has(id%n*n+Math.floor(id/n)));
    for(const id of boundary)assert.ok(x[id%n].y> -1.01,'unexpected hole');
    assert.equal(n-(edges.size+boundary.length)/2+index.length/3,1);
    const m=new Float64Array(9);
    for(let j=0,h=0;j<cells.length;j+=4,h+=13){
      m.fill(0);
      for(let l=0;l<4;l++){
        const p=x[cells[j+l]];
        for(let a=0;a<3;a++)for(let b=0;b<3;b++)m[3*a+b]+=p.getComponent(a)*grad[h+3*l+b];
      }
      for(let i=0;i<9;i++)if(Math.abs(m[i]-(i%4===0?1:0))>1e-9)assert.fail('linear patch');
    }
  }
  const paired=require('./skull-mirror');
  const symmetric=run(paired(base));
  const normal=run(base),t16=normal.teeth.get(16);
  assert.ok(normal.total>0&&t16.tilt>0);
  const seen=new Set();
  for(const t of normal.teeth.values()){
    if(!seen.has(t.mesh)){audit(t.mesh);seen.add(t.mesh)}
    const reference=symmetric.teeth.get(t.num),other=symmetric.teeth.get(t.num+(t.num%20<10?-10:10));
    near(reference.tilt,other.tilt,.001);near(reference.load,other.load,.001);
  }
  const fine=run(base,{fine:true});
  assert.ok(fine.count>1.6*normal.count);
  for(const t of fine.teeth.values())if(!seen.has(t.mesh)){audit(t.mesh);seen.add(t.mesh)}
  near(normal.total,fine.total,.2);
  near(t16.tilt,fine.teeth.get(16).tilt,.02);
  const change=(values={},bite=doc.bite,edits=doc.edits)=>A.build({...doc,values:{...doc.values,...values},bite,edits});
  const idle=run(change({},{right:0,left:0}));
  assert.equal(idle.total,0);
  for(const t of idle.teeth.values()){
    assert.equal(t.tilt,0);assert.equal(t.field.peak.vm.value,0);
  }
  assert.equal(run(change({opening:8})).total,0);
  const pos=change({slide:1}),neg=change({slide:-1});
  const actual=run(pos),reverse=run(neg);
  assert.ok(actual.total>0&&reverse.total>0);
  const slide=run(paired(pos,neg)),opposite=run(paired(neg,pos));
  near(slide.total,opposite.total,.001);
  assert.ok(Math.abs(slide.teeth.get(16).tilt-t16.tilt)>.05);
  near(slide.teeth.get(26).tilt,opposite.teeth.get(16).tilt,.001);
  const raised=run(change({},doc.bite,{tooth16:{tooth:{seat:.07}}}));
  assert.ok(raised.teeth.get(16).load>t16.load);
  const elastic=run(change({},doc.bite,{tooth16:{pdl:{modulus:1.8}}}));
  assert.ok(elastic.teeth.get(16).tilt<t16.tilt);
  const thick=run(change({},doc.bite,{tooth16:{pdl:{middle:.3}}}));
  assert.ok(thick.teeth.get(16).mesh.vol>t16.mesh.vol);
  const weak=run(change({},{right:3,left:3}));
  console.log('3D FEM',normal.count,fine.count,'elements, 16 tilt',t16.tilt,'force',normal.total,'3% strain',weak.maxStrain);
  if(process.env.FEM_EXPORT){
    const folder=process.env.FEM_EXPORT;
    for(const [label,result] of Object.entries({normal,fine,slide,opposite,raised,weak,idle})){
      const csv=['FDI,load_N,tilt_deg,direction,distal_deg,buccal_deg,axial_rotation_deg,peak_MPa,p95_MPa,peak_site,peak_x_mm,peak_y_mm,peak_z_mm,strain_norm,elements'];
      for(const [n,t] of result.teeth){
        const p=t.field.peak.vm;
        csv.push([n,t.load,t.tilt,t.direction,t.dx,t.dz,t.twist,p.value,F.percentile(t,'vm'),F.location(t,p.id),
          ...(p.id<0?['','','']:F.centroid(t.mesh,p.id).multiplyScalar(t.k).toArray()),t.field.maxStrain,t.mesh.cells.length/4].join(','));
      }
      fs.writeFileSync(folder+'/'+label+'.csv','\ufeff'+csv.join('\r\n'));
    }
    const {mesh,field,q,E}=t16;
    fs.writeFileSync(folder+'/16.json',JSON.stringify({x:mesh.x.map(v=>v.toArray()),cells:[...mesh.cells],q:[...q],E,
      nu:mesh.nu,K:[...mesh.K],u:[...field.dis],stress:[...field.tensor]}));
  }
}
