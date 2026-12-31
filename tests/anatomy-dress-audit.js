'use strict';
// Independent mesh audit. Broad-phase the rendered skirt then test both
// sets of edges against opposite triangles. Count crossed face pairs once.
// Coincident seams, coplanar touches and the sewn waistband are excluded.
function audit(body,detail=false){
  const skirt=body.rows.find(r=>r.p.id==='look_skirt');
  const {n}=skirt.chart,cut=2*6*n;
  const pos=skirt.mesh.attributes.position.array,ix=skirt.mesh.index.array;
  const grid=new Map(),seen=new Int32Array(ix.length),contacts={skin:0,self:0,layers:0};
  let stamp=0;
  const {min,max,floor,abs}=Math;
  function cross(p,a,b,q,i,j,k){
    const ax=p[a],ay=p[a+1],az=p[a+2],x=p[b]-ax,y=p[b+1]-ay,z=p[b+2]-az;
    const ux=q[j]-q[i],uy=q[j+1]-q[i+1],uz=q[j+2]-q[i+2];
    const vx=q[k]-q[i],vy=q[k+1]-q[i+1],vz=q[k+2]-q[i+2];
    const dx=y*vz-z*vy,dy=z*vx-x*vz,dz=x*vy-y*vx;
    const det=ux*dx+uy*dy+uz*dz;
    if(abs(det)<1e-8)return false;
    const A=ax-q[i],B=ay-q[i+1],C=az-q[i+2],s=(A*dx+B*dy+C*dz)/det;
    if(s<0||s>1)return false;
    const X=B*uz-C*uy,Y=C*ux-A*uz,Z=A*uy-B*ux;
    const t=(x*X+y*Y+z*Z)/det;
    if(t<0||s+t>1)return false;
    const w=(vx*X+vy*Y+vz*Z)/det;
    return w>1e-5&&w<.99999;
  }
  function shared(a,b){
    return a===b||abs(a-b)===n&&floor(a/(n+1))===floor(b/(n+1));
  }
  function add(row,kind){
    const p=row.mesh.attributes.position.array,idx=row.mesh.index.array,box=skirt.mesh.boundingBox;
    if(!box.intersectsBox(row.mesh.boundingBox))return;
    for(let t=kind==='build'?cut:0;t<idx.length;t+=3){
      const a=3*idx[t],b=3*idx[t+1],c=3*idx[t+2];
      const y0=min(p[a+1],p[b+1],p[c+1]),y1=max(p[a+1],p[b+1],p[c+1]);
      if(y0>box.max.y||y1<box.min.y)continue;
      const x0=min(p[a],p[b],p[c]),x1=max(p[a],p[b],p[c]),z0=min(p[a+2],p[b+2],p[c+2]),z1=max(p[a+2],p[b+2],p[c+2]);
      stamp++;
      for(let x=floor(x0/36);x<=floor(x1/36);x++)for(let y=floor(y0/36);y<=floor(y1/36);y++)for(let z=floor(z0/36);z<=floor(z1/36);z++){
        const key=x*262144+y*512+z,others=grid.get(key);
        if(kind==='build'){
          if(others)others.push(t);else grid.set(key,[t]);
          continue;
        }
        if(!others)continue;
        for(const h of others){
          if(seen[h]===stamp)continue;
          seen[h]=stamp;
          if(kind==='self'&&(t>=h||[idx[t],idx[t+1],idx[t+2]].some(v=>shared(v,ix[h])||shared(v,ix[h+1])||shared(v,ix[h+2]))))continue;
          const i=ix[h]*3,j=ix[h+1]*3,k=ix[h+2]*3;
          if(max(pos[i],pos[j],pos[k])<x0||min(pos[i],pos[j],pos[k])>x1||
            max(pos[i+1],pos[j+1],pos[k+1])<y0||min(pos[i+1],pos[j+1],pos[k+1])>y1||
            max(pos[i+2],pos[j+2],pos[k+2])<z0||min(pos[i+2],pos[j+2],pos[k+2])>z1)continue;
          if(cross(p,a,b,pos,i,j,k)||cross(p,b,c,pos,i,j,k)||cross(p,c,a,pos,i,j,k)||
             cross(pos,i,j,p,a,b,c)||cross(pos,j,k,p,a,b,c)||cross(pos,k,i,p,a,b,c)){
            contacts[kind]++;
            if(detail){
              const id=row.p.id+':'+floor(h/(n*6));
              contacts[id]=(contacts[id]||0)+1;
            }
          }
        }
      }
    }
  }
  add(skirt,'build');add(skirt,'self');
  for(const row of body.rows){
    if(row.p.id.startsWith('skin_'))add(row,'skin');
    if(/^look_(bodice|sleeve[LR]|belt|neckline)$/.test(row.p.id))add(row,'layers');
  }
  return contacts;
}
module.exports=audit;
