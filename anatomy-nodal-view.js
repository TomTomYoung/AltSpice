// Show the actual nodal solution. The body overlay is in transported
// coordinates, the inspector unwraps the route to expose the end faces.
(function(P){
  'use strict';
  const F=P.nodal,cache=new WeakMap();
  function material(m,r,j){
    let record=cache.get(m);
    if(!record){
      record={base:P.spatial.system(m),meshes:new Map()};
      cache.set(m,record);
    }
    if(!record.meshes.has(j)){
      const o=F.build(m.muscles[j],r.solid.stations[j][8][0],P.activeSolids);
      F.setup(o,j,record.base.points,record.base.R);
      if(r.solid.dynamic){P.dynamic.thicken(o,m);P.dynamic.prepare(o)}
      record.meshes.set(j,o);
    }
    return record.meshes.get(j);
  }
  function load(o,s,j){
    o.u.set(s.nodes.u.subarray(189*j,189*(j+1)));
    if(o.dynamic)o.u.set(s.nodes.outer.subarray(162*j,162*(j+1)),189);
    F.evaluate(o,s.solidFrame[12*j+10],true);
  }
  function overlay(m,r,s,j,b,project,add){
    const o=material(m,r,j);
    load(o,s,j);
    if(o.dynamic){
      // Use the actual projected configuration, not a later skeleton substep.
      const q=108*j;
      o.frame.set(s.nodes.pose.subarray(q,q+81));o.centres.set(s.nodes.pose.subarray(q+81,q+108));
      P.dynamic.embed(o);
      for(let n=0;n<9;n++)for(let k=0;k<21;k++)
        o.world[21*n+k]=o.spatial[39*n+k]+s.nodes.shift[27*j+3*n+k%3];
    }else{F.locate(o,b.points,b.R);F.transform(o)}
    const points=o.ref.map((_,i)=>project(new THREE.Vector3().fromArray(o.world,3*i)).join(','));
    for(let n=0;n<96;n++){
      const face=o.faces[n],v=o.stress[3*(n>>1)+(n%2?1:0)];
      add('polygon',{points:face.ids.map(i=>points[i]).join(' '),stroke:'#ffe7b8','stroke-width':.46,
        fill:P.activeView.ink(v),'fill-opacity':.43});
    }
  }
  function draw(c,o,s,j,roll=.32,layer='stress'){
    load(o,s,j);
    const {u}=o,X=o.X3||o.X,W=c.width,H=c.height,ctx=c.getContext('2d');
    const a=Math.cos(roll),b=Math.sin(roll);
    ctx.fillStyle='#10293f';ctx.fillRect(0,0,W,H);
    let radius=0;
    for(let i=0;i<189;i+=3)radius=Math.max(radius,Math.hypot(X[i]+u[i],X[i+1]+u[i+1]));
    const h=W*.82/Math.max(o.L,s.solidFrame[12*j+11]),v=Math.min(3*h,.247*H/radius);
    const pos=(x,y,z)=>[.09*W+h*z+.17*v*(b*x+a*y),H*.45-v*(a*x-b*y),b*x+a*y];
    const points=[];
    for(let i=0;i<X.length;i+=3)points.push(pos(X[i]+u[i],X[i+1]+u[i+1],X[i+2]+u[i+2]));
    if(o.dynamic&&layer==='fascia'){
      for(let i=1;i<63;i++)if(i%7)points[i]=points[62+i-Math.floor(i/7)];
    }
    const faces=o.faces.map((f,k)=>({k,depth:f.ids.reduce((z,i)=>z+points[i][2],0),ids:f.ids}));
    faces.sort((x,y)=>x.depth-y.depth);
    for(const {k,ids} of faces){
      const t=k<96?3*(k>>1)+(k%2?1:0):k%2?128+3*((k-96)>>1):3*((k-96)>>1);
      ctx.beginPath();
      for(const id of ids)ctx.lineTo(points[id][0],points[id][1]);
      ctx.closePath();
      ctx.fillStyle=layer==='fascia'&&k>=96?'#497385':P.activeView.ink(layer==='fascia'?o.membrane[k]:o.stress[t]);
      ctx.fill();ctx.lineWidth=1;ctx.strokeStyle='#def3ef9e';ctx.stroke();
    }
    if(layer!=='fascia'){
      ctx.lineWidth=1.6;ctx.strokeStyle='#fff6cebd';
      for(const {a:p,b:q} of o.bundles){
        const drawPoint=r=>pos(F.fibrePoint(r,u,0),F.fibrePoint(r,u,1),F.fibrePoint(r,u,2));
        const l=drawPoint(p),n=drawPoint(q);
        if(l[2]+n[2]<0)continue;
        ctx.beginPath();ctx.moveTo(l[0],l[1]);ctx.lineTo(n[0],n[1]);ctx.stroke();
      }
    }
    for(let i=0;i<63;i++){
      const p=points[i];ctx.fillStyle=(!o.dynamic||layer!=='fascia')&&(i<7||i>=56)?'#ffd18d':'#f1ffff';
      ctx.beginPath();ctx.arc(p[0],p[1],i%7?1.7:2.3,0,2*Math.PI);ctx.fill();
    }
    ctx.fillStyle='#e4f8f9';ctx.font='21px system-ui,sans-serif';ctx.textAlign='left';ctx.fillText('起始',16,27);
    ctx.textAlign='right';ctx.fillText('停止',W-16,27);
    ctx.textAlign='center';ctx.fillText(layer==='fascia'?(o.dynamic?'立体筋膜の相当応力　MPa':'筋膜の応力ノルム　MPa'):'基質・腱の相当応力　MPa',W/2,27);
    for(let i=0;i<=100;i++){
      ctx.fillStyle=P.activeView.ink(10**(-3+i/20));ctx.fillRect((.07+.0085*i)*W,H-50,.0085*W+1,12);
    }
    ctx.fillStyle='#daf0ff';ctx.font='19px system-ui,sans-serif';
    for(let i=0;i<=5;i++)ctx.fillText(['0.001','0.01','0.1','1','10','100'][i],(.07+.17*i)*W,H-12);
    ctx.textAlign='left';
  }
  P.nodalView={material,draw,overlay,load};
})(AltSolid.anatomy.physique);
