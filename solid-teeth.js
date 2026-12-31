// Permanent dentition. FDI quadrant + position. Local axes: distal, occlusal, buccal.
// Dimensions in mm at head scale 100%. The two sides share templates, never edits.
(function(S,T,C){
  'use strict';
  const {check}=C,V=T.Vector3,M=T.Matrix4,rad=Math.PI/180;
  const motion=[['opening','開口角',0,0,32,'°',.5],['slide','下顎の左右',0,-6,6,'mm',.1],
    ['advance','下顎の前後',0,-4,8,'mm',.1],['lift','下顎の上下',0,-4,3,'mm',.01]];
  const names=['中切歯','側切歯','犬歯','第一小臼歯','第二小臼歯','第一大臼歯','第二大臼歯','第三大臼歯（親知らず）'];
  // MD, BL, crown, root lengths, cusp relief above fossa, arch tangent, neck level.
  const upper=[
    [8.6,7,10.5,[13],[],5,9.5],[6.6,6.4,9,[13.3],[],22,8.35],
    [7.6,8,10.1,[16.5],[2.4],44,9.13],[7.1,9.2,8.6,[14,13.2],[2.15,1.85],63,7.66],
    [6.8,9,8.2,[14.3],[1.95,1.75],74,7.34],[10.3,11.5,7.6,[13,12,14],[1.9,1.6,2.05,1.55],81,7.08],
    [9.8,11,7.1,[12.5,11.8,13.5],[1.85,1.5,2,1.12],86,6.58],
    [9,10.2,6.8,[11,10.6,12],[1.7,1.35,1.8],89,6.25]];
  const lower=[
    [5.4,6,9,[12.5],[],4,8.6],[5.95,6.4,9.5,[13.5],[],17,9.1],
    [6.95,7.5,10.8,[16],[2.25],37,9.92],[7,7.8,8.5,[14],[2.5,.92],60,7.60],
    [7.2,8.3,8,[14.5],[2,1.7,1.42],72,7.15],[11,10.5,7.7,[14.2,13],[1.85,1.73,2,1.86,1.37],80,7.17],
    [10.3,10,7.3,[13.5,12.8],[1.8,1.65,1.95,1.8],85,6.78],
    [10,9.6,7,[12,11],[1.7,1.5,1.8,1.6,1.24],88,6.45]];
  const clamp=x=>Math.min(1,Math.max(0,x));
  function type(num){
    const q=Math.floor(num/10),i=num%10,up=q<=2,side=q===1||q===4?-1:1;
    check(Number.isInteger(num)&&q>=1&&q<=4&&i>=1&&i<=8);
    const arch=up?upper:lower,[w,d,h,roots,cusps,angle,neck]=arch[i-1];
    const inside=up?'口蓋':'舌';
    let tips=[],fork=[[0,0,'歯根']];
    if(i===3)tips=[[-.115,.24,'犬歯尖頭']];
    if(i===4||i===5)tips=[[-.08,.53,'頬側咬頭'],[.07,-.51,inside+'側咬頭']];
    if(!up&&i===5)tips=[[-.03,.52,'頬側咬頭'],[-.34,-.46,'近心舌側咬頭'],[.43,-.43,'遠心舌側咬頭']];
    if(i>=6){
      tips=[[-.48,.48,'近心頬側咬頭'],[.41,.43,'遠心頬側咬頭'],
        [-.37,-.5,'近心'+inside+'側咬頭'],[.48,-.42,'遠心'+inside+'側咬頭']];
      if(cusps.length===5){tips[1][0]=.15;tips.push([.7,.12,'遠心咬頭'])}
      if(cusps.length===3){tips.pop();tips[2][0]=-.08}
      fork=up?[[-.5,.38,'近心頬側根'],[.48,.34,'遠心頬側根'],[-.05,-.56,'口蓋根']]:
        [[-.5,0,'近心根'],[.51,0,'遠心根']];
    }else if(up&&i===4)fork=[[0,.44,'頬側根'],[0,-.44,'口蓋根']];
    const specs=[['width','歯冠幅',w,w-1.5,w+1.5],['depth','歯冠厚',d,d-1.5,d+1.5],
      ['height','歯冠高',h,h-2,h+2],['neck','歯頸部幅率',i<4?69:77,60,92,'%']];
    tips.forEach((p,j)=>specs.push(['c'+j,p[2],cusps[j],.5,3.2]));
    if(i<3)specs.push(['edge','切縁の厚さ',up?1.25:1,.6,2.1],['slope','遠心隅角の丸み',i===2?.9:.5,.1,1.5]);
    if(i<=3)specs.push(['ridge','舌面隆線',up?.85:.48,.1,1.4]);
    else specs.push(['groove','裂溝の深さ',i===4?.34:.48,0,1],['span','咬頭間隔率',100,72,125,'%']);
    fork.forEach((p,j)=>specs.push(['r'+j,p[2]+'長',roots[j],roots[j]-3,roots[j]+3]));
    if(fork.length>1)specs.push(['spread','歯根の開き',i===8?84:110,78,136,'%']);
    specs.push(['diam','歯根径率',100,80,115,'%'],['bend','根尖の遠心湾曲',i===8?1.5:.8,-1.4,2.5],
      ['seat','萌出方向の移動',0,-2,2],['incline','頬側傾斜',0,-15,15,'°'],['twist','歯軸回転',0,-25,25,'°']);
    return {i,q,up,side,arch,tips,fork,specs,angle,neck,h,cusps};
  }
  function paramsFor(t,edit={}){
    const params={};
    check(edit&&typeof edit==='object'&&!Array.isArray(edit));
    for(const [key,title,v,lo,hi] of t.specs){
      const x=Object.hasOwn(edit,key)?edit[key]:v;
      check(Number.isFinite(x)&&x>=lo&&x<=hi,title+' は '+lo+'〜'+hi+' です。');
      params[key]=x;
    }
    check(Object.keys(edit).every(k=>Object.hasOwn(params,k)),'歯の設定項目を確認してください。');
    return params;
  }
  function placement(t,p,head,jaw){
    // Walk the unedited arch. A wider crown does not silently move its neighbours.
    let x=0,z=t.up?88:85.8;
    for(let j=0;j<t.i;j++){
      const [w,,,,,a]=t.arch[j],l=(w+[.34,1,1.28,1,.52,.42,.38,.34][j])*(j===t.i-1?.5:1);
      x+=l*Math.cos(a*rad);z-=l*Math.sin(a*rad);
    }
    if(!t.up){
      z+=(jaw.chin-89)*clamp((z-52)/32);
      x+=(jaw.ramus-102)*.24*clamp((80-z)/38);
    }else z+=(jaw.alveolar-12)*clamp((z-58)/28);
    const c=Math.cos(t.angle*rad),s=Math.sin(t.angle*rad),a=t.side,u=t.up?-1:1;
    const mat=new M().makeBasis(new V(a*c,0,-s),new V(0,u,0),new V(a*s,0,c))
      .multiply(new M().makeRotationX(p.incline*rad)).multiply(new M().makeRotationY(p.twist*rad))
      .setPosition(a*x,u*(-t.neck+p.seat),z);
    return mat.premultiply(new M().makeScale(head,head,head));
  }
  function add(parts,frames,doc){
    const v=doc.values,k=v.head/100,joints={};
    for(const [key,title,def,lo,hi] of motion){
      const a=Object.hasOwn(v,key)?v[key]:def;
      check(Number.isFinite(a)&&a>=lo&&a<=hi,title+' は '+lo+'〜'+hi+' です。');
      joints[key]=a;
    }
    const jaw=parts.find(p=>p.id==='jaw'),jp=jaw.sculpt.params;
    jaw.frame='mandible';
    const {opening,slide,advance,lift}=joints;
    const pivot=new V(0,(jp.height-12)*k,16*k),turn=new M().makeRotationX(opening*rad);
    const origin=pivot.clone().sub(pivot.applyMatrix4(turn)).add(new V(slide,lift,advance));
    frames.push({id:'mandible',parent:'skull',origin:origin.toArray(),rotation:[opening,0,0],label:'下顎頭間軸'});
    for(let q=1;q<=4;q++)for(let i=1;i<=8;i++){
      const number=10*q+i,id='tooth'+number,t=type(number),side=t.side<0?'R':'L',upper=t.up;
      const parent=upper?side+'maxilla':'jaw',bone=parts.find(a=>a.id===parent);
      const params=paramsFor(t,doc.edits[id]?.tooth),matrix=placement(t,params,k,bone.sculpt.params);
      const root=Math.max(...t.fork.map((_,j)=>params['r'+j])),height=params.height;
      const point=y=>new V(0,y,0).applyMatrix4(matrix).toArray();
      const path=[point(-root),point(height)],axis=new V(1,0,0).transformDirection(matrix).toArray();
      const profile=[[0,.1,.1],[root/(height+root),params.neck/100,.78],[.86,1,1],[1,.7,.26]]
        .map(([a,w,d])=>[a,w*k*params.width,d*k*params.depth]);
      const name=number+' '+(upper?'上顎':'下顎')+(side==='L'?'左':'右')+names[i-1];
      parts.push({id,name,kind:'tooth',region:upper?'上顎歯列':'下顎歯列',side,frame:upper?'skull':'mandible',
        profile,base:profile,drawing:profile,axis,path,sides:16,steps:16,finish:{color:'#fff7e7',metal:0,gloss:.42},
        tooth:{number,upper,parent,params,matrix:matrix.toArray()},toothSpecs:t.specs});
    }
  }

  // One implicit solid. Crown height is an envelope of cutting edge / cusp
  // slopes and marginal ridges. Branches merge into a common cervical trunk.
  function sampleTooth(t,p){
    const {i,tips,fork,up}=t,a=p.width*.5,b=p.depth*.5,h=p.height,neck=p.neck*.01;
    const peak=tips.map(([x,z,name],j)=>[x*(p.span||100)/100,z*(p.span||100)/100,name,p['c'+j]]);
    const fossa=h-Math.max(...t.cusps),multi=fork.length>1;
    const roots=fork.map(([x,z,name],j)=>[x*a*p.spread*.01||0,z*b*p.spread*.01||0,name,p['r'+j]]);
    const len=Math.max(...roots.map(r=>r[3])),sx=multi?(fork[0][0]===0?.57:.36):neck*.94;
    const sz=multi?(fork[0][1]===0?.66:.37):.73;
    const markers=[];
    const sq=x=>x*x;
    const merge=(a,b,k)=>Math.min(a,b)-sq(Math.max(0,k-Math.abs(a-b)))/4/k;
    const radius=(u,v,n)=>n===2?Math.hypot(u,v):Math.pow(Math.abs(u)**n+Math.abs(v)**n,1/n);
    const n=i===1?3.1:i===2?2.55:i<=5?2.25:up?2.65:3.15;
    function top(u,v){
      if(i<3)return h-p.slope*(u>0?1:.46)*u**4;
      if(i===3)return fossa+p.c0-.76*p.c0*Math.abs(u+.115)*(u<-.115?1.15:.94)-.9*sq(v-.24);
      const r=radius(u,v,n);
      let y=fossa+.48*Math.exp(-sq((r-.75)/.19))-.85*sq(Math.max(0,r-.7)*3.4);
      for(const [x,z,,height] of peak){
        const dx=(u-x)*(i<6?1.13:1.46),dz=(v-z)*1.29;
        const l=Math.sqrt(dx*dx+dz*dz+.0064)-.08;
        y=-merge(-y,-fossa-height+2.65*l,.36);
      }
      const fissure=v-.055*Math.sin(5*u)-(i===4&&!up?-.18:0);
      const longitudinal=Math.exp(-sq(fissure/.088)-sq(u/.64));
      const transverse=i<5||i===5&&up?0:Math.exp(-sq((u-.1*v)/.08)-sq(v/.68))*(i===5?clamp(-5*v):1);
      if(up&&i===6)y+=.33*Math.exp(-sq((v-u)/.21)-sq(u/.48));
      return y-p.groove*Math.max(longitudinal,transverse);
    }
    if(i<3)markers.push(['切縁',0,h,b*.24]);
    else for(const [x,z,name] of peak)markers.push([name,a*x,top(x,z),b*z]);
    for(const [x,z,name,length] of roots)markers.push([name+'尖',x+p.bend,-length,z]);
    // The roof is independent of y. Reuse its exact samples across every
    // horizontal layer in the current z slice, including all fissures.
    let slice=-1;
    const heights=[];
    function at(x,y,z,column,layer){
      let out=1e3;
      if(y<.6){
        const l=Math.max(-y,0);
        for(const [dx,dz,,length] of roots){
          const t=clamp(l/length),spread=.43+.57*t;
          const taper=(1-.54*t-.31*t**4)*p.diam*.01;
          const rx=a*sx*taper,rz=b*sz*taper;
          const u=(x-dx*spread-p.bend*t*t)/rx,v=(z-dz*spread)/rz;
          const tube=(Math.sqrt(u*u+v*v)-1)*Math.min(rx,rz);
          const branch=-merge(-tube,length-l,.45);
          out=merge(out,Math.max(branch,y+.35),.36);
        }
      }
      if(y< -3.6)return out;
      const t=clamp(y/h),belly=Math.sin(t*(i<4?1.63:2.06));
      let rx=neck+(1-neck)*belly,rz=.78+.22*Math.sin(t*2.73),mid=0;
      if(i<=3){
        const front=.24;
        const taper=t**(i===3?2.45:1.68);
        mid=front*t+.08*Math.sin(Math.PI*t);
        rz=rz*(1-taper)+(i===3?.25:p.edge/p.depth)*taper;
        if(z<mid*b)rz+=p.ridge/b*(Math.exp(-sq((t-.29)/.14))+.6*sq(x/a)*Math.sin(t*Math.PI));
      }else{
        rz*=1-.072*x/a;
        mid=(up&&i>=6?-.105:.035)*x/a;
        rx*=1+(i===4&&!up?.19:.059)*z/b;
        if(up&&i===8)rx*=1+.18*z/b;
      }
      const u=x/a,v=z/b,r=radius(u/rx,(v-mid)/rz,n);
      const flank=(r-1)*Math.min(a*rx,b*rz);
      if(layer!==slice){slice=layer;heights.length=0}
      const roof=y<1?-6:y-(column==null?top(u,v):(heights[column]??=top(u,v)));
      const crown=-merge(-flank,-roof,i<3?.32:.65);
      const trunk=-merge(-crown,y+(multi?2.75:1.6),multi?2.35:1.35);
      return merge(out,trunk,.92);
    }
    const w=Math.max(a*1.32,Math.abs(p.bend)+a*.85)+.8,bound=b*1.28+.9;
    return {markers,at,low:[-w,-len-1.1,-bound],high:[w,h+3.8,bound]};
  }
  const cache=new Map();
  function shape(row,recipe,frame){
    const t=type(recipe.number),p=paramsFor(t,recipe.params),m=recipe.matrix;
    check(Array.isArray(m)&&m.length===16&&m.every(Number.isFinite));
    const mat=frame.clone().multiply(new M().fromArray(m));
    const {seat,incline,twist,...size}=p,key=JSON.stringify([t.i,t.up,size]);
    if(!cache.has(key)){
      const sample=sampleTooth(t,p);
      const g=S.fieldMesh({sample,ops:[],step:t.i>=6?.32:.285,holes:0});
      S.fieldNormals(g);
      const pins=sample.markers.map(([name,...point])=>({name,point:S.nearest(g,new V(...point))}));
      if(cache.size>=56)cache.delete(cache.keys().next().value);
      cache.set(key,{g,pins});
    }
    const {g,pins}=cache.get(key);
    const mesh=g.clone().applyMatrix4(mat);
    if(mat.determinant()<0){
      const ix=mesh.index.array;
      for(let i=0;i<ix.length;i+=3)[ix[i],ix[i+1]]=[ix[i+1],ix[i]];
    }
    mesh.computeBoundingBox();
    row.mesh.dispose();row.mesh=mesh;row.dental={local:g,pins,mat};
    row.landmarks=pins.map(({name,point})=>({name,point:point.clone().applyMatrix4(mat)}));
  }

  // Orthographic depth envelopes in the skull frame. Compare opposing crowns at
  // the same X,Z sample. No bounding boxes or prescribed antagonists in the test.
  function occlusion(model){
    const inv=model.frames.get('skull').clone().invert(),scale=model.parts.get('tooth11').dental.mat.getMaxScaleOnAxis();
    const step=.16*scale;
    // Extend the sampling domain for non-standard jaw and section settings.
    const bounds=new T.Box3();
    for(const r of model.rows)if(r.dental)
      bounds.union(r.dental.local.boundingBox.clone().applyMatrix4(inv.clone().multiply(r.dental.mat)));
    const front=Math.max(102*scale,bounds.max.z+step),mid=Math.ceil(Math.max(320,1-bounds.min.x/step,1+bounds.max.x/step));
    const w=2*mid,h=Math.ceil(Math.max(560,1+(front-bounds.min.z)/step));
    check(w*h<4e6,'歯列が咬合図の作図範囲を超えています。');
    const layers=[1,-1].map(sign=>({sign,depth:new Float32Array(w*h).fill(Infinity),id:new Uint8Array(w*h)}));
    for(const {p,dental} of model.rows){
      if(!p.tooth)continue;
      const {number,upper}=p.tooth,{depth,id,sign}=layers[upper?0:1];
      const m=inv.clone().multiply(dental.mat).elements,g=dental.local;
      const a=g.attributes.position.array,tri=g.index.array,q=new Float32Array(a.length);
      for(let j=0;j<a.length;j+=3){
        const x=a[j],y=a[j+1],z=a[j+2];
        q[j]=mid+(m[0]*x+m[4]*y+m[8]*z+m[12])/step;
        q[j+1]=sign*(m[1]*x+m[5]*y+m[9]*z+m[13]);
        q[j+2]=(front-m[2]*x-m[6]*y-m[10]*z-m[14])/step;
      }
      for(let j=0;j<tri.length;j+=3){
        const A=tri[j]*3,B=tri[j+1]*3,D=tri[j+2]*3;
        if(Math.max(a[A+1],a[B+1],a[D+1])<0)continue;
        const x=q[A],z=q[A+2],b=q[B],c=q[B+2],d=q[D],e=q[D+2];
        const u=b-x,v=c-z,s=d-x,t=e-z,det=u*t-v*s;
        if(Math.abs(det)<1e-8)continue;
        const right=Math.min(w-1,Math.max(x,b,d)),bottom=Math.min(h-1,Math.max(z,c,e));
        for(let r=Math.max(0,Math.ceil(Math.min(z,c,e)));r<=bottom;r++)
          for(let l=Math.max(0,Math.ceil(Math.min(x,b,d)));l<=right;l++){
            const f=((l-x)*t-(r-z)*s)/det,k=((r-z)*u-(l-x)*v)/det;
            if(f<0||k<0||f+k>1)continue;
            const index=r*w+l,y=q[A+1]*(1-f-k)+q[B+1]*f+q[D+1]*k;
            if(y<depth[index]){depth[index]=y;id[index]=number}
          }
      }
    }
    const [top,bottom]=layers,byPair=new Map(),gaps=new Float32Array(w*h);
    for(let j=0;j<w*h;j++){
      const a=top.id[j],b=bottom.id[j],gap=gaps[j]=top.depth[j]+bottom.depth[j];
      if(!a||!b)continue;
      const key=a*100+b,pair=byPair.get(key);
      if(!pair||pair.gap>gap)byPair.set(key,{a,b,gap,x:j%w,y:Math.floor(j/w)});
    }
    const pairs=[...byPair.values()].sort((a,b)=>a.gap-b.gap);
    const classify=g=>g<-.03?'overlap':g<=.12?'contact':'free';
    return {step,w,h,mid,front,top,bottom,gaps,pairs,classify,min:pairs[0]?.gap??Infinity,
      contacts:pairs.filter(p=>classify(p.gap)==='contact'),overlaps:pairs.filter(p=>classify(p.gap)==='overlap')};
  }
  S.teeth={sampleTooth,motion,type,add,shape,occlusion};
})(AltSolid,THREE,AltCAD);
