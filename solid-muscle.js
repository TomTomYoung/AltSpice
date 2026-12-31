// Each side owns its drawing. These are schematic design choices, not measured anatomy.
(function(S,T,C){
  'use strict';
  const {check}=C, {Vector3:V}=T, radians=Math.PI/180;
  const modes={strap:'平行',spindle:'紡錘',fan:'扇状',uni:'単羽状',bi:'二羽状',multi:'多羽状',segments:'分節'};
  // Family, proximal/distal free length (% of neutral arc), two footprint spans,
  // tendon thickness, belly peak station, fullness, torsion, transverse response,
  // fibre inclination, number of representative bundles, bow, bundle diameter.
  const designs={
    masseter:['multi',9,7,16,19,2,52,82,8,70,22,24,7,1.6],
    scm:['strap',12,8,11,12,3,46,75,32,80,4,12,6,1.5],
    splenius:['fan',8,12,21,13,3,43,76,-18,82,8,16,11,1.8],
    trap:['fan',5,11,23,22,3,54,74,21,73,14,21,9,2.2],
    trapLow:['fan',6,15,32,15,2,38,69,-21,71,18,22,12,2],
    lat:['fan',7,11,39,13,4,39,65,61,85,17,27,15,2.6],
    erector:['strap',13,7,24,14,4,45,81,9,76,3,18,6,2.4],
    pec:['fan',4,13,48,16,5,34,71,47,86,22,26,15,2.8],
    pecTop:['fan',6,12,32,14,4,38,75,28,83,15,17,13,2],
    abs:['segments',9,5,24,31,3,54,86,3,76,2,16,4,2.8],
    oblique:['strap',7,18,19,39,3,48,85,-16,73,15,22,7,2.4],
    serratus0:['strap',6,5,13,12,2,52,78,9,61,5,9,4,1.4],
    serratus1:['strap',5,6,14,11,2,51,80,13,65,6,10,6,1.4],
    serratus2:['strap',5,8,15,10,2,48,81,17,67,7,11,7,1.4],
    serratus3:['strap',7,9,16,9,2,43,82,20,69,8,12,8,1.4],
    deltoid:['multi',8,13,32,13,4,47,78,12,91,25,30,9,2.5],
    deltoidA:['spindle',7,12,19,10,3,42,65,18,88,8,15,10,2.2],
    deltoidP:['spindle',6,14,26,11,3,46,69,-17,87,9,17,8,2.1],
    biceps:['spindle',19,15,7,10,4,56,52,24,98,5,16,13,2.3],
    bicepsShort:['spindle',11,16,11,9,4,52,55,14,96,6,14,11,2.1],
    brachialis:['uni',5,10,27,13,5,54,72,-10,93,16,21,8,2],
    triceps:['bi',9,18,13,19,5,48,61,-15,95,14,26,8,2.6],
    tricepsLat:['uni',7,16,19,17,4,43,69,-21,91,17,20,7,2.3],
    tricepsMed:['uni',5,12,17,14,4,49,74,17,89,19,18,6,2.1],
    brachioradialis:['spindle',6,28,14,7,3,36,58,21,87,4,13,10,1.8],
    pronator:['spindle',12,9,8,13,3,47,59,-22,85,8,12,7,1.7],
    flexR:['uni',8,39,7,6,3,38,64,14,87,13,17,8,1.7],
    flexU:['bi',7,30,9,8,3,39,68,-12,88,16,20,10,1.8],
    extR:['spindle',6,36,12,6,3,37,61,-18,84,7,13,7,1.9],
    extU:['uni',9,34,8,6,3,42,68,19,89,15,16,9,1.8],
    inter0:['bi',5,18,8,5,1.6,41,72,9,85,17,14,6,1],
    inter1:['bi',6,16,7,4,1.5,46,69,6,86,19,14,7,1],
    inter2:['bi',6,17,7,4,1.4,48,67,-6,84,18,12,6,.9],
    inter3:['bi',7,19,6,4,1.3,44,64,-9,82,16,12,5,.9],
    gluteus:['strap',6,12,43,29,6,47,80,-23,90,13,30,14,3.8],
    gluteusM:['fan',7,14,37,16,5,39,75,18,88,21,22,11,3],
    adductor:['fan',11,8,14,34,4,59,68,19,88,13,21,13,2.5],
    sartorius:['strap',5,10,11,12,3,44,87,48,76,2,11,3,1.4],
    rectus:['bi',12,15,14,23,5,47,62,11,97,16,30,9,3.2],
    vastLat:['uni',6,11,32,19,5,46,74,-24,93,20,27,11,3.4],
    vastMed:['uni',5,9,21,22,5,68,59,23,95,33,26,13,3],
    vastInt:['bi',5,14,31,18,4,44,78,6,91,14,24,6,2.9],
    bifem:['bi',13,18,16,12,5,44,59,-16,95,16,28,10,2.9],
    semiT:['spindle',10,31,13,8,4,42,57,19,97,6,16,8,2.4],
    semiM:['uni',22,12,17,21,4,57,65,15,92,17,22,12,2.6],
    gastroM:['uni',6,35,21,14,6,39,65,-17,96,24,26,12,2.8],
    gastroL:['uni',7,37,19,13,6,36,63,13,93,21,24,10,2.6],
    soleus:['multi',5,26,28,15,6,41,79,-8,94,28,36,8,2.6],
    tibialis:['bi',6,32,17,9,4,34,67,22,89,14,24,7,2.2],
    fibLong:['uni',6,44,14,7,3,36,66,-27,86,15,19,9,1.9],
    footAb:['spindle',9,20,12,7,3,46,58,-13,84,7,12,7,1.5],
    toeExt:['uni',8,33,9,5,2,39,61,17,86,13,14,6,1.2]
  };
  function muscleDesign(p,id,edit){
    const [mode,prox,dist,from,to,thick,peak,full,twist,gain,angle,count,bow,dia]=designs[id];
    const w=Math.max(...p.base.map(a=>a[1])), h=Math.max(...p.base.map(a=>a[2]));
    const a=p.path[0],b=p.path.at(-1);
    const specs=p.muscleSpecs=[
      ['start','起始位置',+(100*a.t).toFixed(6),0,100,'%'],['az','起始方位',a.angle,-360,360,'°'],
      ['end','停止位置',+(100*b.t).toFixed(6),0,100,'%'],['bz','停止方位',b.angle,-360,360,'°'],
      ['from','起始幅',from,1,70,'mm'],['to','停止幅',to,1,70,'mm'],
      ['prox','起始腱長率',prox,1,32,'%'],['dist','停止腱長率',dist,1,50,'%'],
      ['thick','腱厚',thick,.3,12,'mm'],
      ['width','筋腹幅',w,2,180,'mm'],['height','筋腹厚',h,2,110,'mm'],
      ['peak','最大断面位置',peak,15,85,'%'],['full','筋腹の丸み',full,25,95,'%'],
      ['gain','短縮時の膨らみ',gain,0,120,'%'],['twist','ねじれ',twist,-90,90,'°'],
      ['angle','線維傾斜',angle,0,55,'°'],['count','表示束数',count,6,48,'本'],
      ['bow','線維の湾曲',bow,-25,25,'%'],['dia','束径',dia,.3,7,'mm']
    ];
    const params=Object.fromEntries(specs.map(([k,,v])=>[k,v]));
    if(edit.muscle!==undefined){
      check(edit.muscle&&typeof edit.muscle==='object'&&!Array.isArray(edit.muscle));
      for(const [k,v] of Object.entries(edit.muscle)){
        const spec=specs.slice(4).find(a=>a[0]===k);
        check(spec&&Number.isFinite(v)&&v>=spec[3]&&v<=spec[4]&&(k!=='count'||Number.isInteger(v)),
          '筋の形状設定を確認してください　'+k);
        params[k]=v;
      }
    }
    p.muscle={mode,name:modes[mode],params,base:p.base,side:p.side==='L'?1:-1};
    p.steps=40;p.sides=24;
  }

  function stations(recipe,L){
    const p=recipe.params, scale=Math.min(recipe.rest/L/100,.76/(p.prox+p.dist));
    const a=p.prox*scale,b=1-p.dist*scale,c=a+(b-a)*p.peak/100;
    const extra=recipe.endsPlan?[.07,.16,.29,.42,.64,.78,.9,.96].flatMap(u=>[a*u,1-(1-b)*u]):[];
    return [a,b,c,a/2,(1+b)/2,...extra,...(recipe.mode==='segments'?[.25,.5,.75].map(f=>a+f*(b-a)):[])];
  }
  const clamp=(v,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v));
  const mix=(u,v,t)=>u+(v-u)*t;
  function shapeMuscle(row,source,bones){
    const {params:p,mode,side,base,rest}=source, {mesh,rings,sides,length:L}=row;
    check(Object.hasOwn(modes,mode)&&[1,-1].includes(side)&&Number.isFinite(rest)&&rest>0&&
      Object.values(p).every(Number.isFinite)&&Number.isInteger(p.count)&&p.count>=6&&p.count<=48&&
      p.prox>0&&p.dist>0&&p.width>0&&p.height>0&&p.thick>0&&p.peak>0&&p.peak<100,'筋の設計値を確認してください。');
    const [a,b,c]=stations(source,L),restBelly=rest*(1-(p.prox+p.dist)/100),belly=L*(b-a);
    const response=clamp((restBelly/belly)**(p.gain/200),.62,1.65);
    const m=row.muscle={a,b,c,rest,belly,restBelly,prox:a*L,dist:(1-b)*L,response};
    const bulk=source.bulk??1;
    check(Number.isFinite(bulk)&&bulk>=.55&&bulk<=1.75,'筋腹の部位倍率を確認してください。');
    const reference=S.sectionCurve(base),position=mesh.attributes.position;
    const contacts=[], color=[],red=new T.Color(source.color),white=new T.Color('#f6e8cd');
    const ringAt=t=>rings.reduce((l,r)=>Math.abs(l.t-t)<Math.abs(r.t-t)?l:r);
    for(const ring of rings){
      const {t,center,start}=ring, [bw,bh]=reference(t);
      const ws=ring.w/bw,hs=ring.h/bh;
      const u=clamp((t-a)/(b-a)),k=p.peak/100;
      const envelope=Math.sin(Math.PI*.5*(u<=k?u/k:(1-u)/(1-k)))**((113-p.full)/75);
      const band=mode==='segments'&&u>.1&&u<.9?Math.exp(-(((u*4-Math.round(u*4))/.084)**2)):0;
      const tendon=mix(p.from,p.to,u);
      const neck=Math.min(p.width*.79,tendon*.82+p.width*.08);
      const footprint=t<a?mix(p.from,neck,t/a):t>b?mix(neck,p.to,(t-b)/(1-b)):neck;
      const w=ws*mix(footprint,p.width*response*bulk,envelope)*(1-.12*band);
      const h=hs*mix(p.thick*(1+.38*Math.sin(Math.PI*u)),p.height*response*bulk,envelope)*(1-.38*band);
      const angle=side*p.twist*radians*t,co=Math.cos(angle),si=Math.sin(angle);
      const x=ring.x.clone().multiplyScalar(co).addScaledVector(ring.y,si);
      const y=ring.y.clone().multiplyScalar(co).addScaledVector(ring.x,-si);
      const fade=Math.max(band,1-clamp(Math.min(u,1-u)*24));
      Object.assign(ring,{x,y,w,h,fade});
      const rgb=red.clone().lerp(white,fade).toArray();
      // The two margins and centre of the insertion touch the triangulated bone.
      // Blend their offsets over the end cap instead of moving the whole tendon.
      let margins;
      if(!source.endsPlan&&(t===0||t===1)){
        margins=[-1,1].map((sign,j)=>{
          const target=center.clone().addScaledVector(x,w*.5*sign);
          if(bones)return S.nearest(bones[t],target);
          const q=source.contacts[t][j],anchor=source.ends[t];
          check([q,anchor].every(a=>a.length===3&&a.every(Number.isFinite)));
          return new V(...q).sub(new V(...anchor)).add(center);
        });
        contacts.push(margins.map(q=>q.toArray()));
      }
      for(let i=0;i<sides;i++){
        const phi=i*2*Math.PI/sides,d=Math.cos(phi);
        const q=center.clone();
        if(margins)q.lerp(margins[+(d>0)],Math.abs(d));
        else q.addScaledVector(x,w*.5*d);
        q.addScaledVector(y,h*.5*Math.sin(phi));
        position.setXYZ(start+i,q.x,q.y,q.z);
        color.push(...rgb);
      }
    }
    color.push(...white.toArray(),...white.toArray());
    mesh.setAttribute('color',new T.Float32BufferAttribute(color,3));
    mesh.computeVertexNormals();mesh.computeBoundingBox();
    m.recipe={...source,contacts,ends:[rings[0].center.toArray(),rings.at(-1).center.toArray()]};
    row.landmarks=[['起始',0],['起始腱',a/2],['筋腹',c],['停止腱',(b+1)/2],['停止',1]]
      .map(([name,t])=>({name,point:ringAt(t).center}));
    m.i=rings.indexOf(ringAt(a));m.j=rings.indexOf(ringAt(b));
    m.peak=ringAt(c);
    if(source.endsPlan)S.ends.tendons(row,source,bones);
    const hand=source.hand;
    // Interpolate between transported cross-sections. Coordinates are fractions
    // of the local radii, so the fibre paths deform with the same sections.
    function at(u,x,y){
      const t=mix(a,b,u);
      const j=Math.max(1,rings.findIndex(r=>r.t>=t-1e-9));
      function point(r){
        return r.center.clone().addScaledVector(r.x,r.w*.5*x*hand).addScaledVector(r.y,r.h*.5*y*hand*side);
      }
      return point(rings[j-1]).lerp(point(rings[j]),clamp((t-rings[j-1].t)/(rings[j].t-rings[j-1].t)));
    }
    const rail=(fn,n=24)=>Array.from({length:n+1},(_,i)=>fn(i/n));
    const strands=m.strands=[],septa=m.septa=[];
    const pennate=['uni','bi','multi'].includes(mode);
    const axes=mode==='uni'?[.78]:mode==='multi'?[-.46,.46]:[0];
    const slope=Math.tan(p.angle*radians)*response*restBelly/belly;
    if(pennate){
      const half=mode==='uni'?1.54:mode==='multi'?.39:.82;
      const n=mode==='uni'?1:axes.length*2;
      const run=clamp(half*m.peak.w*.5/(Math.max(.001,slope)*belly),.075,.94);
      const spread=Math.min(half,2*run*belly*slope/m.peak.w);
      const start=(j,sgn)=>axes[j]+sgn*spread;
      for(const [j,x] of axes.entries()){
        septa.push(rail(t=>at(t,x,0)));
        for(const sign of mode==='uni'?[-1]:[-1,1])
          septa.push(rail(t=>at(t,start(j,sign),0)));
      }
      for(let i=0;i<p.count;i++){
        const j=i%n,index=mode==='uni'?0:Math.floor(j/2),sign=j%2?1:-1;
        const slot=(Math.floor(i/n)+.5)/Math.ceil((p.count-j)/n);
        const u=(1-run)*slot;
        strands.push(rail(t=>at(u+run*t,mix(start(index,sign),axes[index],t),
          Math.sin(Math.PI*t)*(p.bow*.02+(i%3-1)*.11)),14));
      }
    }else{
      for(let i=0;i<p.count;i++){
        const f=(i+.5)/p.count,z=2*f-1,depth=Math.sin(i*2.39996)*.65*Math.sqrt(1-z*z);
        const spread=Math.tanh(slope*belly/m.peak.w*.5);
        strands.push(rail(t=>{
          const s=Math.sin(Math.PI*t),fan=mode==='fan'?(p.from>p.to?t:1-t):0;
          const x=z*(.82-fan*(.3+.38*spread))+.15*Math.tanh(slope*3)*(2*t-1);
          const y=depth*(.48+.52*s)+p.bow*.015*s*(i%2?1:-1);
          const scale=Math.max(1,Math.hypot(x,y)/.94);
          return at(t,x/scale,y/scale);
        },36));
      }
      if(mode==='segments')for(const u of [.25,.5,.75])septa.push(rail(t=>at(u,1.84*t-.92,0)));
    }
  }

  // Copy a closed sub-sweep and cap its cut surface. The exposed tendons and
  // the external envelope consequently have identical surface vertices.
  function sleeve(row,start,end){
    if(row.muscle.sweep)return S.ends.envelope(row,start,end);
    const {rings,mesh,sides:n}=row,g=new T.BufferGeometry();
    const pos=Array.from(mesh.attributes.position.array.slice(start*n*3,(end+1)*n*3));
    const ix=Array.from(mesh.index.array.slice(start*n*6,end*n*6),v=>v-start*n);
    for(const i of [start,end]){
      const c=pos.length/3;
      pos.push(...rings[i].center.toArray());
      for(let k=0;k<n;k++){
        const x=(i-start)*n+k,y=(i-start)*n+(k+1)%n;
        ix.push(c,i===end?x:y,i===end?y:x);
      }
    }
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ix);
    g.computeVertexNormals();g.computeBoundingBox();
    return g;
  }
  function muscleShell(row){
    const {muscle:m,p}=row;
    return [[0,m.i,'起始腱'],[m.i,m.j,'筋腹'],[m.j,row.rings.length-1,'停止腱']].map(([a,b,name],i)=>{
      const mesh=sleeve(row,a,b);
      if(i===1){
        const color=row.mesh.attributes.color.array.slice(row.sides*a*3,row.sides*(b+1)*3);
        const attr=new Float32Array(color.length+6);attr.set(color);attr.fill(1,color.length);
        mesh.setAttribute('color',new T.Float32BufferAttribute(attr,3));
      }
      return {mesh,p:{...p,name:p.name+' / '+name,finish:{...p.finish,color:i===1?p.finish.color:'#f6e8cd'}}};
    });
  }
  function muscleLayers(row){
    const {p,muscle:m}=row;
    if(m.layers)return m.layers;
    const layers=m.layers=[];
    function add(mesh,name,color,rgb){
      layers.push({mesh,p:{...p,name:p.name+' / '+name,finish:{...p.finish,color}},rgb});
    }
    const tendon=(mesh,name)=>add(mesh,name,'#f6e8cd',[246,232,205]);
    tendon(sleeve(row,0,m.i),'起始腱');tendon(sleeve(row,m.j,row.rings.length-1),'停止腱');
    const d=m.recipe.params.dia;
    function bundle(points,diam){
      const path=points.filter((v,i)=>!i||v.distanceTo(points[i-1])>.0001);
      return S.sections(path,[[0,diam*.57,diam*.57],[.32,diam,diam],[.68,diam,diam],[1,diam*.57,diam*.57]],
        row.rings[m.i].x,8,points.length-1).mesh;
    }
    m.septa.forEach((path,i)=>tendon(bundle(path,d*.86),'腱膜 '+(i+1)));
    m.strands.forEach((path,i)=>add(bundle(path,d),'線維束 '+(i+1),i%2?'#dc5243':'#f08768',
      i%2?[220,82,67]:[240,135,104]));
    return layers;
  }
  Object.assign(S,{muscleDesign,muscleStations:stations,shapeMuscle,muscleLayers,muscleShell});
})(AltSolid,THREE,AltCAD);
