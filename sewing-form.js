// Sculpted fitting form. Units are millimetres, Y up, front +Z.
(function(root,T){
'use strict';
const {PI,sin,cos,abs,exp,sqrt,min,max}=Math,tau=2*PI,G=(x,m,r)=>exp(-(((x-m)/r)**2)),clamp=x=>max(0,min(1,x));
const V=(...p)=>new T.Vector3(...p),M=()=>new T.Matrix4(),tr=(...p)=>M().makeTranslation(...p);
function joint(parent,origin,rx=0,ry=0,rz=0){
 return parent.clone().multiply(tr(...origin)).multiply(M().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ'))).multiply(tr(...origin.map(v=>-v)));
}
function pose(phase=0,amount=0,look=0){
 const t=phase*tau,A=amount,swing=sin(t),wide=look===11||look===12,wideSleeve=look===6||look===10;
 // Foot contact lasts half a stride. Two-link IK keeps the support sole at y=0.
 const lift=(-28+5*cos(2*t))*A,shift=20*A*sin(t);
 const root=tr(shift,lift,0);
 const chest=joint(root,[0,970,0],-.018*A,.102*swing*A,.024*A*sin(t));
 const frames={root,chest,head:joint(chest,[0,1430,0],.014*A,-.069*A*swing,-.018*A*sin(t))};
 for(let s of [-1,1]){
   const k=s===1?'L':'R',swingTime=(phase+(s<0?.5:0)+1)%1,contact=swingTime<.5,
   h=contact?0:sin((swingTime-.5)*tau)**2,step=(contact?1-4*swingTime:-cos((swingTime-.5)*tau))*182*A;
   let dy=790+lift-(wide||wideSleeve?58:78)*h*A,dz=step,dist=Math.hypot(dy,dz,shift),bend=Math.acos(min(1,dist/790));
   const hip=joint(root,[s*89,866,0],0,0,-Math.atan2(shift,dy));
   const upper=joint(hip,[s*89,866,0],-Math.atan2(dz,dy)-bend);
   const lower=joint(upper,[s*89,471,0],2*bend);
   frames[k+'Thigh']=upper;frames[k+'Shin']=lower;
   const heel=V(s*89,76,0).applyMatrix4(lower);
   frames[k+'Foot']=joint(tr(heel.x-s*89,heel.y-76,heel.z),[s*89,76,0],.23*h*A);
   const armSwing=s*cos(t)*A,arm=joint(chest,[s*171,1302,0],(wide?.045:wideSleeve?.15:.32)*armSwing,0,-s*(wide?0:A*(wideSleeve?.095:look===16?.17:.285)));
   frames[k+'Arm']=arm;
   // Flex about an axis perpendicular to the rest forearm.
   const pivot=[s*342,1105,-6],a=wide?1.33+.07*armSwing:A*(.18-.10*armSwing);
   const fore=arm.clone().multiply(tr(...pivot)).multiply(M().makeRotationAxis(V(-.8,-.6*s,0),a)).multiply(tr(...pivot.map(x=>-x)));
   frames[k+'Fore']=fore;
 }
 return frames
}
function create(){
 const group=new T.Group(),nodes={},meta={fingers:0,regions:[],vertices:0,triangles:0},materials=new Map();
 const skin=0xc78b62,warm=0xc3845b,lid=0xbd7455,lip=0x9e5344,hair=0x282634,brow=0x402e30,dark=0x291c22;
 // The kit replaces the covered surface of the form. There is no second
 // skin mesh underneath it, no garment visibility flag and no extra solver.
 const navy=0x172e49,ink=0x102039,teal=0x14787f,mint=0x82e1cf;
 const kitMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,side:T.DoubleSide});
 materials.set('kit',kitMaterial);
 function panelColors(g,paint,n){
   // Split only colour boundaries, keeping the pre-split normals continuous.
   const positions=[],normals=[],colors=[],indices=[],seen=new Map(),color=new T.Color();
   const {position,normal}=g.attributes,ix=g.index.array;
   for(let i=0;i<ix.length;i+=6){
     const q=i/6,c=paint(q%n,Math.floor(q/n),n);
     color.setHex(c);
     for(let j=i;j<i+6;j++){
       const src=ix[j],key=src*0x1000000+c;
       if(!seen.has(key)){
         seen.set(key,colors.length/3);
         positions.push(position.getX(src),position.getY(src),position.getZ(src));
         normals.push(normal.getX(src),normal.getY(src),normal.getZ(src));
         colors.push(color.r,color.g,color.b)
       }
       indices.push(seen.get(key))
     }
   }
   for(const [name,a] of Object.entries({position:positions,normal:normals,color:colors}))
     g.setAttribute(name,new T.Float32BufferAttribute(a,3));
   g.setIndex(indices)
 }
 let bone;
 function region(name){bone=new T.Group();bone.name=name;bone.matrixAutoUpdate=false;group.add(bone);nodes[name]=bone;meta.regions.push(name)}
 function surface(name,n,m,fn,c,loop=true){
   const pts=[],ix=[],N=loop?n:n+1;
   for(let j=0;j<=m;j++)for(let i=0;i<N;i++)pts.push(...fn(i/n,j/m));
   for(let j=0;j<m;j++)for(let i=0;i<n;i++){
     let k=j*N+i,l=j*N+(i+1)%N;ix.push(k,k+N,l,l,k+N,l+N)
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex(ix);g.computeVertexNormals();
   if(typeof c==='function'){panelColors(g,c,n);c='kit'}
   if(!materials.has(c))materials.set(c,new T.MeshStandardMaterial({color:c,roughness:.69,side:T.DoubleSide}));
   const o=new T.Mesh(g,materials.get(c));o.name=name;bone.add(o);
   meta.vertices+=g.attributes.position.count;meta.triangles+=ix.length/3;return o
 }
 function oval(name,x,y,z,a,b,d,c=skin,n=20,m=12){
   surface(name,n,m,(u,v)=>[x+a*sin(tau*u)*sin(PI*v),y+b*cos(PI*v),z+d*cos(tau*u)*sin(PI*v)],c)
 }
 // Cubic Hermite interpolation along measured sections.
 function sample(rows,t){
   let k=t*(rows.length-1),j=min(rows.length-2,Math.floor(k)),r=k-j;
   const a=rows[max(0,j-1)],b=rows[j],c=rows[j+1],d=rows[min(rows.length-1,j+2)];
   return b.map((p,i)=>p+(c[i]-p)*r*r*(3-2*r)+.5*r*(1-r)*((1-r)*(c[i]-a[i])-r*(d[i]-p)))
 }
 function pipe(name,rows,c,n=12,m=16){
   surface(name,n,m,(u,v)=>{
     let [x,y,z,r,h=r]=sample(rows,v),P=V(...sample(rows,min(1,v+.001))),D=P.sub(V(...sample(rows,max(0,v-.001)))).normalize();
     let X=D.clone().cross(abs(D.z)<.88?V(0,0,1):V(1,0,0)).normalize(),Z=X.clone().cross(D);
     return V(x,y,z).addScaledVector(X,cos(tau*u)*r).addScaledVector(Z,sin(tau*u)*h).toArray()
   },c)
 }
 function section(name,rows,n,m,detail,c=skin,fit){
   surface(name,n,m,(u,v)=>{
    const a=u*tau,[t,e]=fit?fit(a,Math.round(v*m)):[v,0];
    let [y,w,d,z=0,x=0]=sample(rows,t); w+=e;d+=e;
    return detail(x+w*sin(a),y,z+d*cos(a),a,v)},c)
 }
 // Align rows with the scoop neckline, armholes, elastic and waistband.
 // The trim has a raised edge, so it is visible even from the side.
 function torsoFit(a,j){
   const c=abs(cos(a)),hole=sqrt(max(.003,1-(c/.435)**2));
   const scoop=(cos(a)>0?1.62:1.17)*clamp((c-.53)/.47)**1.75;
   const edge=2.38+scoop;
   const seam=6.35-.55*sin(a)**4, inset=c<.435?0:2.6;
   const stops=[[0,0,0],[18,edge-.07,0],[19,edge,1],[20,edge+.1,3.6],[21,edge+.18,3],
     [24,4.35-1.49*hole,2.5],[25,4.35-1.42*hole,inset],[33,4.35+1.23*hole,inset],
     [34,4.35+1.34*hole,2.4],[40,seam,2.7],[41,seam+.07,3.1],[43,6.6,2.8],[44,6.69,3.5],[46,7.02,3.5],[47,7.07,0],
     [56,8.39,0],[57,8.43,3.6],[58,8.51,3.6],[61,8.96,3.3],[62,9.04,2.7],[84,12,2.7]];
   for(let k=1;k<stops.length;k++){
     const [y,t,r]=stops[k];
     if(j<=y){
       const [x,s,q]=stops[k-1],w=(j-x)/(y-x);
       return [(s+(t-s)*w)/12,q+(r-q)*w]
     }
   }
 }
 function topColor(i,j,n){
   if(j<19||j>=47&&j<57)return skin;
   if(j>=24&&j<34&&abs(cos(tau*(i+.5)/n))<.435)return skin;
   if(j===19||j===43||j===57)return mint;
   if(j===20||j===40||j===61)return teal;
   if(j>=44&&j<47||j>=58&&j<61)return ink;
   if(j<40&&abs(cos(tau*(i+.5)/n))<.39)return teal;
   return navy
 }
 region('chest');
 section('Torso • clavicles, pectorals, serratus, obliques',[
 [1476,43,46,-4],[1423,47,52,-6],[1390,79,70,-8],[1365,165,89,-7],[1315,182,106,-8],[1260,153,120,0],[1210,147,116,1],[1145,131,99,-1],[1060,119,93,-4],[978,144,104,-4],[912,163,108,-7],[867,148,95,-7],[837,87,70,0]
 ],112,84,(x,y,z,a)=>{
   const X=abs(x),f=max(0,cos(a)),b=max(0,-cos(a));
   // Sculpt in object space. Bilateral ridges follow the rib cage and tendons.
   z+=f*(6*G(y,1353+.11*X,7)*G(X,72,68)+10*G(X,68,58)*G(y,1244,48)
     +6*G(X,38,27)*(G(y,1166,27)+G(y,1113,24)+G(y,1061,25))
     -3*G(X,0,6)*G(y,1164,94)+6*G(X,92+.15*(y-1100),19)*G(y,1105,101)
     +4*G(X,17+.32*(y-1370),7)*G(y,1410,48));
   z-=b*(10*G(X,66,55)*G(y,1293,64)+6*G(X,26,16)*G(y,1160,143)-4*G(X,0,7));
   return [x,y,z]
 },topColor,torsoFit);
 region('root');
 section('Pelvic girdle',[[994,116,78,0],[958,142,104,-4],[891,169,118,-5],[855,166,112,-7],[818,140,99,-6],[796,98,63,-5],[788,18,11,0]],56,24,(x,y,z)=>[x,y,z],navy,(a,j)=>[j/24,2.8]);
 region('head');
 const skull=[[1448,3,6,48],[1455,30,40,36],[1471,50,66,15],[1499,62,82,2],[1532,71,90,1],[1562,74,92,-1],[1598,75,89,-4],[1638,66,76,-6],[1664,43,51,-7],[1677,1,1,-7]];
 function facial(x,y){
   const q=abs(x);
   return 6*G(q,40,20)*G(y,1527,18)-8*G(q,29,19)*G(y,1550,10)
      +5.3*G(q,28,26)*G(y,1566,8)+9*G(q,0,9)*G(y,1543,24)
      +19*G(q,0,10)*G(y,1520,9)+7*G(q,10,6)*G(y,1515,6)
      +4*G(q,0,20)*G(y,1492,11)+5*G(q,0,20)*G(y,1467,11)
 }
 function face(x,y){
   let l=0,r=1;
   for(let i=0;i<15;i++){const v=(l+r)/2;if(sample(skull,v)[0]<y)l=v;else r=v}
   let [,w,d,z]=sample(skull,l);return z+d*sqrt(max(0,1-(x/w)**2))+facial(x,y)
 }
 section('Face • jaw, brow, cheekbones, nose, chin',skull,116,112,(x,y,z,a)=>[x,y,z+(cos(a)>0?facial(x,y):0)]);
 for(let s of [-1,1]){
   oval('Ear • helix',72*s,1532,-2,10,23,15);
   oval('Ear • concha',78*s,1532,2,5,14,8,lid);
   oval('Nostril',s*7.9,1513,face(7.9,1513)-.1,3,1.3,1.5,0x804431);
   const profile=(u,v)=>{
     let x=13+u*33,y=1548+u*3.1+sin(PI*u)*(-4.7+v*11.6);
     return [s*x,y,face(x,y)+1.1+5.3*sin(PI*u)*sin(PI*v)]
   };
   surface('Eye • sclera',24,10,profile,0xeee0c9,false);
   function eye(name,r,c,bias){
     surface(name,28,6,(u,v)=>{
       let x=28+r*v*sin(tau*u),y=1549.8+r*v*cos(tau*u),a=(x-13)/33,b=((y-1548-a*3.1)/sin(PI*a)+4.7)/11.6;
       return [s*x,y,profile(a,clamp(b))[2]+bias]
     },c)
   }
   eye('Iris rim',5.5,dark,.22);eye('Iris',4.6,0x596456,.45);eye('Pupil',2.85,0x201d22,.68);
   oval('Catchlight',s*28-1.7,1551.6,face(28,1551)+7.1,1.15,1.15,1,0xfff1da,10,6);
   for(let top of [0,1])surface(top?'Upper lid':'Lower lid',26,5,(u,v)=>{
     let [x,y]=profile(u,top);y+=(top?1:-1)*v*(1+3*sin(PI*u));
     return [x,y,face(x,y)+1.3+sin(v*PI)]
   },top?lid:skin,false);
   surface('Lash line',28,2,(u,v)=>{let [x,y,z]=profile(u,1);return [x,y+v*(1.1+u),z+1.1]},brow,false);
   surface('Brow',28,4,(u,v)=>{let x=12+u*38,y=1562+6*sin(u*PI*.97)+v*(5-4*u);return [s*x,y,face(x,y)+1]},brow,false)
 }
 for(let sign of [-1,1])surface('Lip',36,8,(u,v)=>{
   let x=40*(u-.5),e=sin(u*PI),y=1491+1.6*(x/20)**2+sign*v*e*(sign>0?3.3+1.7*G(abs(x),6,3):5.2);
   return [x,y,face(x,y)+.6+e*(1.6+2.3*sin(PI*v))]
 },sign>0?0x944e42:lip,false);
 surface('Mouth line',38,1,(u,v)=>{let x=39*(u-.5),y=1490.55+v+1.6*(x/20)**2;return [x,y,face(x,y)+1.1+2*sin(u*PI)]},0x673835,false);
 // A short swept cap with individually traced grooves and tapered side locks.
 surface('Hair • swept crop',128,44,(u,v)=>{
   let a=tau*u,b=a+.3*(1-v),t=v*(1.83-.61*cos(a)+.13*sin(3*a)),r=sin(t),w=2.1*cos(29*b)*r;
   return [(86+w)*sin(a)*r-5*(1-v),1560+132*cos(t),(109+w)*cos(a)*r-7]
 },hair);
 for(let s of [-1,1])for(let k=0;k<3;k++)
   pipe('Temple lock',[[s*(40+6*k),1647,-3+14*k,9],[s*69,1610,31+k*6,14],[s*(75-k*3),1570,24+11*k,10],[s*(75-k*5),1518+k*19,15+k*13,.8]],k===1?0x36323c:hair,12,20);

 for(let s of [-1,1]){
   const k=s>0?'L':'R';
   region(k+'Arm');
   // The radial frame follows the shoulder-to-elbow and elbow-to-wrist axes.
   function limb(name,rows,offset){
     surface(name,36,38,(u,v)=>{
       let [x,y,r,d]=sample(rows,v),a=tau*u;
       let [w,b]=offset(v,a);
       return [s*(x+(r+w)*cos(a)*.77),y+(r+w)*cos(a)*.64,-5+(d+b)*sin(a)]
     },skin)
   }
   limb('Deltoid • biceps and triceps',[[139,1342,2,3],[165,1310,67,66],[202,1264,66,65],[256,1206,54,51],[300,1150,46,45],[341,1106,41,40],[356,1086,23,19],[362,1083,1,1]],
     (v,a)=>[8*G(v,.23,.12)+6*G(v,.46,.113)*max(0,cos(a)),6*G(v,.46,.13)]);
   region(k+'Fore');
   limb('Brachioradialis • forearm tendons',[[316,1133,1,1],[342,1105,40,40],[378,1060,45,42],[423,1001,35,35],[473,935,27,27],[496,903,24,26],[504,892,4,6]],
     (v,a)=>[5*G(v,.35,.21)*cos(a-.2),3*G(v,.46,.22)]);
   const hand=(j,z,r=0)=>[s*(492+.58*j+.815*r),906-.815*j+.58*r,-6+z];
   surface('Palm',32,24,(u,v)=>{let [j,w,d]=sample([[-9,7,14],[8,24,28],[41,24,42],[69,19,41],[84,12,34],[89,1,21]],v);return hand(j,d*sin(u*tau),w*cos(u*tau))},skin);
   for(let i=0;i<5;i++){
     const L=[74,82,76,61,62][i],z=[30,10,-10,-29,35][i],thumb=i===4,base=thumb?27:73;
     const finger=(v,r=0,h=0)=>hand(base+v*L,z*(1+.23*v)+h+(thumb?25*v:0),-(thumb?10+v*19:11*v*v+5*clamp((v-.7)/.3))+r);
     surface(['Index','Middle','Ring','Little','Thumb'][i],16,20,(u,v)=>{
       let w=(thumb?12:9.65)*(1-.23*v+.09*G(v,.46,.09)+.06*G(v,.71,.06))*sqrt(1-clamp((v-.88)/.12)**2);
       return finger(v,w*cos(u*tau),w*sin(u*tau))
     },skin);meta.fingers++;
     surface('Nail plate',12,7,(u,v)=>finger(.83+.089*v*cos(tau*u),(thumb?9.95:8.08)-.85*(v*sin(tau*u))**2,4.8*v*sin(tau*u)),0xd6a17e,false)
   }
   region(k+'Thigh');
   section('Quadriceps • adductors',[[912,8,10,0,s*90],[867,77,103,0,s*89],[778,85,102,0,s*87],[661,75,84,1,s*88],[551,57,64,-3,s*89],[473,50,54,0,s*89],[443,35,33,0,s*89],[435,2,2,0,s*89]],56,42,
     (x,y,z,a)=>[x,y,z+max(0,cos(a))*(10*G(y,655,123)+6*G(y,535,47)*G(abs(x),66,30))],(i,j,n)=>{
       if(j>=20)return skin;
       if(j===19)return ink;
       if(j===18)return mint;
       const side=s*sin(tau*(i+.5)/n);
       return j>=10&&side>.925?teal:navy
     },(a,j)=>[j/42,j<19?2.8:j===19?3.5:j===20?1:0]);
   region(k+'Shin');
   section('Patella • tibia and gastrocnemius',[[512,5,7,0,s*89],[476,49,56,0,s*89],[421,49,53,-5,s*89],[347,57,66,-13,s*89],[278,50,57,-12,s*89],[166,31,35,-7,s*89],[88,29,33,-3,s*89],[53,25,24,0,s*89],[42,5,5,0,s*89]],40,40,
     (x,y,z,a)=>[x,y,z+(cos(a)>0?5*G(abs(x),88,13)*G(y,300,165): -6*G(y,352,47))]);
   region(k+'Foot');
   section('Foot • instep',[[100,20,25,-5,s*89],[76,34,56,4,s*89],[45,44,96,42,s*89],[26,51,109,54,s*89],[10,48,106,53,s*89],[2,41,97,51,s*89],[0,15,43,50,s*89]],36,22,(x,y,z)=>[x,max(0,y),z]);
 }
 function apply(f){for(let k in nodes){nodes[k].matrix.copy(f[k]);nodes[k].matrixWorldNeedsUpdate=true}group.updateMatrixWorld(true)}
 function dispose(){group.traverse(m=>m.geometry?.dispose());materials.forEach(m=>m.dispose())}
 apply(pose());
 return {group,nodes,meta,apply,dispose}
}
root.SewForm={create,pose};
if(typeof module!=='undefined')module.exports=root.SewForm;
})(globalThis,THREE);
