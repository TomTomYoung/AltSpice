// Collision geometry follows exactly the pose matrices used by the display form.
// Cloth self and cross-panel contacts share the existing closest-feature solver.
(function(root,T){
'use strict';
const {abs,max,min,sqrt}=Math;
function bodies(frames){
 const result=[];
 function capsule(name,a,b,r,R=r,limb=false){
   const u=new T.Vector3(...a).applyMatrix4(frames[name]),v=new T.Vector3(...b).applyMatrix4(frames[name]).sub(u),m=max(r,R);
   result.push({u,v,r,R,limb,den:1/max(1,v.lengthSq()),x0:u.x+min(0,v.x)-m,x1:u.x+max(0,v.x)+m,
     y0:u.y+min(0,v.y)-m,y1:u.y+max(0,v.y)+m,z0:u.z+min(0,v.z)-m,z1:u.z+max(0,v.z)+m})
 }
 capsule('root',[-70,880,-5],[70,880,-5],113);
 capsule('chest',[0,994,0],[0,1080,0],111,103);
 capsule('chest',[0,1100,0],[0,1270,0],103,129);
 capsule('chest',[-100,1312,-6],[100,1312,-6],91);
 for(let s of [-1,1]){
   let k=s===1?'L':'R',x=89*s;
   capsule(k+'Thigh',[x,838,0],[x,672,1],106,94);
   capsule(k+'Thigh',[x,672,1],[x,471,0],94,59);
   capsule(k+'Shin',[x,471,0],[x,350,-12],59,72);
   capsule(k+'Shin',[x,350,-12],[x,81,0],72,37);
   capsule(k+'Foot',[x,50,-15],[x,34,126],45,42);
   capsule(k+'Arm',[s*171,1304,-5],[s*238,1220,-5],70,64,true);
   capsule(k+'Arm',[s*238,1220,-5],[s*342,1105,-6],64,43,true);
   capsule(k+'Fore',[s*342,1105,-6],[s*494,903,-6],51,28,true);
   capsule(k+'Fore',[s*494,903,-6],[s*561,797,-3],30,34,true)
 }
 return result
}
function project(points,shapes){
 let hits=0;
 for(let cap of shapes){
   const {u,v,r,R,den,x0,x1,y0,y1,z0,z1}=cap;
   for(let i=0;i<points.length;i++){
     const p=points[i];
     if(!p.w||p.y<y0||p.y>y1||p.x<x0||p.x>x1||p.z<z0||p.z>z1)continue;
     let x=p.x-u.x,y=p.y-u.y,z=p.z-u.z,t=min(1,max(0,(x*v.x+y*v.y+z*v.z)*den));
     x-=t*v.x;y-=t*v.y;z-=t*v.z;
     const radius=r+t*(R-r),d2=x*x+y*y+z*z;
     if(d2>=radius*radius)continue;
     let d=sqrt(d2);if(d<1e-6){x=0;y=0;z=1;d=1}
     const f=min(radius-d,32)/d;
     p.x+=x*f;p.y+=y*f;p.z+=z*f;
     // Transport most of the normal correction into the previous position.
     p.px+=x*f*.88;p.py+=y*f*.88;p.pz+=z*f*.88;hits++
   }
 }
 return hits
}
function create(d){
 const nodes=d.samples.map((q,i)=>({x:0,y:0,z:0,px:0,py:0,pz:0,w:q.mobility,part:q.part})),faces=[];
 for(let k=0;k<d.faces.length;k+=3)faces.push([d.faces[k],d.faces[k+1],d.faces[k+2]]);
 const counts={body:0,layers:0,self:0},flags={body:true,layers:true,self:true};
 const classify=(p,a,b,c)=>p.part===a.part||p.part===b.part||p.part===c.part?'self':'layers';
 const separate=SewWalk.selfContact({nodes,faces,cellSize:62,filter(p,a,b,c){
   return flags[classify(p,a,b,c)]
 },onHit(p,a,b,c){counts[classify(p,a,b,c)]++}},4.5);
 function reset(){counts.body=counts.layers=counts.self=0}
 function solve(frames){
   reset();
   const x=d.x,v=d.prev;
   for(let j=0,i=0;j<nodes.length;j++,i+=3){
     const p=nodes[j];p.x=x[i];p.y=x[i+1];p.z=x[i+2];p.px=v[i];p.py=v[i+1];p.pz=v[i+2]
   }
   const shapes=flags.body?bodies(frames):[];
   if(flags.body)counts.body=project(nodes,shapes);
   if(flags.layers||flags.self)separate();
   if(flags.body)counts.body+=project(nodes,shapes);
   for(let j=0,i=0;j<nodes.length;j++,i+=3){
     const p=nodes[j];
     x[i]=p.x;x[i+1]=max(3,p.y);x[i+2]=p.z;v[i]=p.px;v[i+1]=p.py;v[i+2]=p.pz
   }
 }
 // Precompute front / back clearances of the moving leg capsules every 5 mm.
 // Use the signed side of the rest skirt to recover a missed fast crossing.
 function envelope(bindings,frames){
   let side=[-1,1].map(s=>{
     const values=new Float32Array(188*3);
     for(let k=0;k<188;k++)values[3*k]=-10000;
     const L=s<0?'R':'L';
     for(let [bone,y,z,r] of [['Thigh',855,0,119],['Thigh',780,0,115],['Thigh',665,0,105],['Thigh',570,0,87],['Shin',471,0,77],['Shin',350,-12,85],['Shin',244,-9,64],['Shin',130,0,54],['Foot',62,8,58],['Foot',35,112,53]]){
       const v=new T.Vector3(89*s,y,z).applyMatrix4(frames[L+bone]);
       for(let j=0;j<188;j++){
         const dy=(j*5-v.y)/1.65;
         if(abs(dy)>r)continue;
         const h=sqrt(r*r-dy*dy);
         values[3*j]=max(values[3*j],v.z+h);values[3*j+1]=min(values[3*j+1],v.z-h);
         values[3*j+2]=s*89
       }
     }
     // A long layered hem cannot follow the abrupt step at the top of each toe.
     // Propagate clearance both ways in height before resampling separate grids.
     if(d.look===6||d.look===10){
       const slope=3.2;
       for(let i=3;i<values.length;i+=3){
         values[i]=max(values[i],values[i-3]-slope);
         values[i+1]=min(values[i+1],values[i-2]+slope)
       }
       for(let i=values.length-6;i>=0;i-=3){
         values[i]=max(values[i],values[i+3]-slope);
         values[i+1]=min(values[i+1],values[i+4]+slope)
       }
     }
     return values
   });
   for(let index=0;index<bindings.length;index++){
     let b=bindings[index],part=d.panels[index];
     const v=b.out;
     for(let j=0;j<v.length;j+=3){
       if(v[j+1]>918||b.flags[j/3])continue;
       v[j+1]=max(5,v[j+1]);if(abs(v[j])>243)continue;
       let y=v[j+1]/5,k=Math.floor(y)*3,t=y-Math.floor(y),front=b.rest[j+2]>0;
       for(let a of side){
         const x=abs(v[j]-a[k+2]);if(x>143||a[k]<-500)continue;
         const m=k+(front?0:1),boundary=a[m]+(a[m+3]-a[m])*t;
         let w=min(1,max(0,(144-x)/64));w=w*w*(3-2*w);
         let separation=d.look===6?10*(part.layer-1):0;
         if((d.look===6||d.look===10)&&front){
           if(part.name.includes('左'))separation+=8;
           if(part.name.includes('衿'))separation+=4
         }else if(d.look===14&&front)separation+=j/v.length*12;
         const sideSign=front?1:-1;
         const depth=boundary+sideSign*(separation-x*x*.0024);
         const dz=(depth-v[j+2])*sideSign;
         // Smooth maximum prevents coincident layers at the edge of the envelope.
         if(dz>-30)v[j+2]+=w*sideSign*(dz>30?dz:(dz+30)**2/120)
       }
     }
   }
 }
 return {solve,reset,counts,flags,envelope}
}
root.SewProxy={bodies,project,create};if(typeof module!=='undefined')module.exports=root.SewProxy
})(globalThis,THREE);
