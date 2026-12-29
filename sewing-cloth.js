// Two panels cut from the skirt block. Positions in mm, time in seconds.
(function(root,C,S){
  'use strict';
  const {check,sub,cross,dist,mix}=C;
  const tau=2*Math.PI;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
  const slices=128;
  function hull(points){
    points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    function half(list){
      const h=[];
      for(const p of list){
        while(h.length>1 && cross(sub(h.at(-1),h.at(-2)),sub(p,h.at(-1)))<=1e-6) h.pop();
        h.push(p);
      }
      return h.slice(0,-1);
    }
    return [...half(points),...half(points.reverse())];
  }
  function section(body,y) {
    const pts=[];
    for(const [i,j] of body.edges){
      const a=body.vertices[i],b=body.vertices[j];
      if((a[1]>y)===(b[1]>y)) continue;
      const u=(y-a[1])/(b[1]-a[1]);
      pts.push([a[0]+u*(b[0]-a[0]),a[2]+u*(b[2]-a[2])]);
    }
    const poly=hull(pts);
    check(poly.length>2,'腰の断面を検出できません。LH 187 頂点版の OBJ を指定してください。');
    const length=poly.reduce((a,p,i)=>a+dist(p,poly[(i+1)%poly.length]),0);
    const rays=Float64Array.from(seq(slices,i=>{
      const t=tau*i/slices,dir=[Math.sin(t),Math.cos(t)];
      let r=0;
      for(let j=0;j<poly.length;j++){
        const a=poly[j],v=sub(poly[(j+1)%poly.length],a),den=cross(dir,v);
        if(Math.abs(den)<1e-9) continue;
        const u=cross(a,dir)/den;
        if(u>=-1e-6&&u<=1.000001) r=Math.max(r,cross(a,v)/den);
      }
      return r;
    }));
    return {rays,length,poly};
  }
  function prepare(body) {
    const links=new Set();
    body.edges=[];
    for(const f of body.faces){
      if(f.some(i=>body.arm(i))) continue;
      for(let j=0;j<3;j++){
        const a=f[j],b=f[(j+1)%3],key=Math.min(a,b)*10000+Math.max(a,b);
        if(!links.has(key)){body.edges.push([a,b]);links.add(key);}
      }
    }
    const waist=section(body,body.belt);
    let hip={length:0};
    for(let y=body.belt-body.span*.35;y>=body.belt-body.span*1.45;y-=2){
      const p=section(body,y);
      if(p.length>hip.length) hip={...p,y};
    }
    body.waist=waist;
    body.hip=hip;
    const step=4, top=body.belt+step;
    const atlas=seq(Math.floor((top-6)/step)+1,i=>section(body,top-i*step).rays);
    // Cover sharp points between cloth vertices. Each sample guards its adjacent
    // angular sectors and 8 mm above and below (roughly half a mesh cell).
    const envelope=atlas.map((row,k)=>row.map((r,i)=>{
      for(let j=Math.max(0,k-2);j<=Math.min(k+2,atlas.length-1);j++){
        const a=atlas[j];
        r=Math.max(r,a[i],a[(i+1)%slices],a[(i+slices-1)%slices]);
      }
      return r;
    }));
    body.bound=(x,y,z,safe=false)=>{
      const u=clamp((top-y)/step,0,atlas.length-1.001);
      const row=u|0, table=safe?envelope:atlas, a=table[row],b=table[row+1];
      const t=(Math.atan2(x,z)/tau+1)*slices%slices,i=t|0,j=(i+1)%slices;
      const r=a[i]+(a[j]-a[i])*(t-i),s=b[i]+(b[j]-b[i])*(t-i);
      return r+(s-r)*(u-row);
    };
    return body;
  }
  function readLH(text,name='LH'){
    check(text.length<120000,'LH-187-Kit の Model フォルダから OBJ を開いてください。');
    const vertices=[],faces=[];
    for(const line of text.split(/\r?\n/)){
      const [tag,...a]=line.trim().split(/\s+/);
      if(tag==='v'){
        check(a.length===3&&a.every(x=>Number.isFinite(+x)&&Math.abs(+x)<3));
        vertices.push(a.map(x=>+x*1000));
      }
      if(tag==='f'){
        const f=a.map(s=>Number(s.split('/')[0])-1);
        check((f.length===3||f.length===4)&&f.every(x=>Number.isInteger(x)&&x>=0&&x<187));
        for(let j=2;j<f.length;j++) faces.push([f[0],f[j-1],f[j]]);
      }
    }
    check(vertices.length===187&&faces.length===370,'LH-187-Kit の Model フォルダから OBJ を開いてください。');
    const belt=vertices[27][1],span=belt-vertices[17][1];
    check(span>=50&&span<=300&&belt>=350&&belt<=1400&&vertices[104][1]>belt+300);
    return prepare({name,vertices,faces,belt,span,height:vertices[104][1],
      arm:i=>(i>=45&&i<78)||i>=139&&i<172});
  }
  function form(){
    const vertices=[],faces=[];
    const rings=[[1,80,53],[320,117,79],[680,149,101],[870,175,119],[950,158,109],
      [1060,126,93],[1180,151,102],[1280,157,110],[1350,193,82],[1400,62,54],[1465,51,46]];
    const N=24;
    rings.forEach(([y,a,b],i)=>{
      for(let j=0;j<N;j++){
        const t=tau*j/N,k=N*i+j,l=N*i+(j+1)%N;
        vertices.push([a*Math.sin(t),y,b*Math.cos(t)]);
        if(i) faces.push([k-N,l-N,k],[l-N,l,k]);
      }
    });
    return prepare({name:'トルソー',vertices,faces,belt:1060,span:190,height:1465,arm:()=>false});
  }
  function measurements(b){
    const rise=Math.round(b.belt-b.hip.y);
    const waist=Math.ceil(b.waist.length),hip=Math.ceil(b.hip.length);
    return {...S.defaults,waist,hip,rise,length:Math.round(b.belt*.56),easeW:44,easeH:74,
      depth:Math.round(.6*rise),dart:clamp(Math.round((hip-waist)*.072),0,24),
      flare:Math.round(.13*b.belt),hem:Math.round(.027*b.belt)};
  }
  // Convert a piecewise-linear seam to a regular mesh by intersecting each horizontal course.
  function course(p,y){
    for(let i=2;i<p.length-1;i++){
      const a=p[i-1],b=p[i];
      if(b[1]>=y-1e-6) return mix(a,b,(y-a[1])/(b[1]-a[1]))[0];
    }
    throw Error('型紙の高さを確認してください。');
  }
  function beltCurve(body,side,width,cols){
    const points=seq(129,i=>{
      const t=(i/64-.5)*Math.PI,a=Math.sin(t),b=Math.cos(t);
      const r=body.bound(a,body.belt,b)+5;
      return [a*r,b*r];
    });
    const lengths=[0];
    for(let i=1;i<points.length;i++) lengths.push(lengths[i-1]+dist(points[i-1],points[i]));
    const scale=Math.max(1,2*width/lengths.at(-1));
    return seq(cols+1,i=>{
      const middle=lengths[32];
      const goal=(middle+lengths.at(-1)*(side===1?i/(2*cols)-.25: .75-i/(2*cols))+lengths.at(-1))%lengths.at(-1);
      let j=1;
      while(j<128&&lengths[j]<goal) j++;
      return C.mul(mix(points[j-1],points[j],(goal-lengths[j-1])/(lengths[j]-lengths[j-1])),scale);
    });
  }
  function cloth(body,m,material='cotton'){
    const pattern=S.panel(m), p=pattern.points;
    const cols=32, rows=clamp(Math.round(m.length/19),16,42);
    const stride=cols+1,n=stride*(rows+1);
    const nodes=[],links=[],seams=[],faces=[],band=[],hem=[];
    const [stretch,bend,friction,drag]={
      cotton:[.88,.16,.38,.981],silk:[.75,.035,.17,.989],denim:[.98,.48,.58,.971]
    }[material];
    const dx=body.waist.rays[32],dz=(body.waist.rays[0]+body.waist.rays[64])/2;
    const pivot=(body.waist.rays[0]-body.waist.rays[64])/2;
    // Equal distances along an ellipse, from the left seam through centre to the right.
    const angles=[-Math.PI/2],arc=[0];
    for(let i=1;i<=256;i++){
      const t=-Math.PI/2+Math.PI*i/256;
      angles.push(t);
      arc.push(arc[i-1]+Math.hypot(dx*Math.cos(t),dz*Math.sin(t))*Math.PI/256);
    }
    const theta=seq(cols+1,i=>{
      const u=arc.at(-1)*i/cols;
      let j=1;
      while(j<256&&arc[j]<u)j++;
      return angles[j-1]+(angles[j]-angles[j-1])*(u-arc[j-1])/(arc[j]-arc[j-1]);
    });
    function link(i,j,k,kind){
      const a=nodes[i],b=nodes[j];
      // Across a closed dart only the sewn span counts. Along a grain line
      // outside it, restore the original flat coordinates for the rest length.
      const du=(a.dartSide===b.dartSide)?a.flat-b.flat:a.u-b.u;
      links.push({a,b,k,kind,len:Math.hypot(du,a.v-b.v)});
    }
    for(let panel=0;panel<2;panel++){
      const side=panel?-1:1;
      const rim=beltCurve(body,side,(m.waist+m.easeW)/2,cols);
      for(let j=0;j<=rows;j++){
        const v=m.length*j/rows, dart=m.dart*Math.max(0,1-v/m.depth);
        const width=course(p,v)-dart;
        const t=j/rows, h=body.belt-v*.966;
        for(let i=0;i<=cols;i++){
          const id=nodes.length,q=theta[i],f=i/cols*2-1;
          const u=f*width;
          const k=(width*2)/arc.at(-1);
          // Keep the opening outside the body even when a user selects an undersize block.
          const wave=(Math.cos(8*q)+.42*Math.sin(5*q))*Math.pow(t,1.7)*Math.min(23,m.flare*.19);
          const x=(dx*k+wave)*Math.sin(q),z=side*(dz*k+wave)*Math.cos(q)+pivot;
          const scale=Math.max(1,(body.bound(x,h,z)+5)/Math.max(1,Math.hypot(x,z)));
          const X=j?x*scale:rim[i][0],Z=j?z*scale:rim[i][1];
          nodes.push({x:X,y:h,z:Z+side*65,px:X,py:h,pz:Z+side*65,ax:X,az:Z,u,v,side,w:j?1:0});
          const dartSide=Math.abs(f)*100>=m.dartAt?Math.sign(f):0;
          nodes[id].dartSide=dartSide;
          nodes[id].flat=u+dartSide*dart;
          if(j){
            const anchor=nodes[panel*n+i];
            nodes[id].anchor=anchor;
            nodes[id].reach=Math.hypot(nodes[id].flat-anchor.flat,v)*1.008;
          }
          if(i) link(id-1,id,stretch,'weft');
          if(j) link(id-stride,id,stretch,'warp');
          if(i>1) link(id-2,id,bend,'bend');
          if(j>1) link(id-2*stride,id,bend,'bend');
          if(i&&j){
            link(id-stride-1,id,.32,'shear');
            link(id-stride,id-1,.32,'shear');
            const a=id-stride-1,b=id-stride,c=id-1;
            const tris=panel?[[a,b,c],[c,b,id]]:[[a,c,b],[c,id,b]];
            faces.push(...tris);
            if(j===1) band.push(...tris);
            if(j===rows) hem.push(...tris);
          }
          if(panel&&(i===0||i===cols)) seams.push([nodes[id-n],nodes[id]]);
        }
      }
    }
    let time=0;
    const dt=1/120;
    function stitch(gap){
      for(const [a,b] of seams){
        const x=(a.x+b.x)/2,y=(a.y+b.y)/2,z=(a.z+b.z)/2;
        a.x=b.x=x;a.y=b.y=y;
        a.z=z+gap;b.z=z-gap;
      }
    }
    function step(wind=0,pose=null){
      time+=dt;
      const gap=65*Math.max(0,1-time/.52)**2;
      for(const a of nodes){
        if(!a.w){if(pose) pose.anchor(a,gap);else {a.x=a.ax;a.y=body.belt;a.z=a.az+a.side*gap;}continue;}
        const {x,y,z}=a;
        const gust=wind*dt*dt*(1+.25*Math.sin(time*5+a.u*.01));
        a.x+=(x-a.px)*drag+gust;
        a.y+=(y-a.py)*drag-9810*dt*dt;
        a.z+=(z-a.pz)*drag+gust*.3;
        a.px=x;a.py=y;a.pz=z;
      }
      for(let it=0;it<6;it++){
        for(const {a,b,k,len} of links){
          const w=a.w+b.w;
          if(!w) continue;
          const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
          const d=Math.sqrt(x*x+y*y+z*z)||1e-6;
          const l=(d-len)/d*k/w;
          a.x+=x*l*a.w;a.y+=y*l*a.w;a.z+=z*l*a.w;
          b.x-=x*l*b.w;b.y-=y*l*b.w;b.z-=z*l*b.w;
        }
        for(const a of nodes) if(a.w){
          // Limit accumulated extension along the grain from the fixed waistband.
          const q=a.anchor,xx=a.x-q.x,yy=a.y-q.y,zz=a.z-q.z;
          const reach=Math.sqrt(xx*xx+yy*yy+zz*zz);
          if(reach>a.reach){
            const k=a.reach/reach;
            a.x=q.x+xx*k;a.y=q.y+yy*k;a.z=q.z+zz*k;
          }
          if(pose){
            const x=a.x,z=a.z;
            pose.lower(a);
            if(it===5&&(x!==a.x||z!==a.z)){
              a.px+=(a.x-a.px)*friction;a.py+=(a.y-a.py)*friction;a.pz+=(a.z-a.pz)*friction;
            }
            a.y=clamp(a.y,4,pose.height+2);
            continue;
          }
          const r=Math.sqrt(a.x*a.x+a.z*a.z)||.001;
          const limit=body.bound(a.x,a.y,a.z,true)+6;
          if(r<limit){
            a.x*=limit/r;a.z*=limit/r;
            if(it===5){
              a.px+=(a.x-a.px)*friction;
              a.py+=(a.y-a.py)*friction;
              a.pz+=(a.z-a.pz)*friction;
            }
          }
          a.y=clamp(a.y,4,body.belt+2);
        }
        stitch(gap);
      }
    }
    function stats(){
      const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
      let peak=0,avg=0,count=0;
      for(const {a,b,len,kind} of links) if(kind==='warp'||kind==='weft'){
        const strain=Math.max(0,distance(a,b)/len-1);
        peak=Math.max(peak,strain);avg+=strain;count++;
      }
      const clearance=Math.min(...nodes.map(a=>Math.hypot(a.x,a.z)-body.bound(a.x,a.y,a.z)));
      return {time,peak,mean:avg/count,clearance,seam:Math.max(...seams.map(([a,b])=>distance(a,b)))};
    }
    return {nodes,faces,band,hem,seams,step,stats,cols,rows,stitch,resume(t){time=t;}};
  }
  const api={readLH,measurements,form,cloth,course};
  root.AltCloth=api;
  if(typeof module!=='undefined') module.exports=api;
})(globalThis,globalThis.AltCAD,globalThis.AltSew);
