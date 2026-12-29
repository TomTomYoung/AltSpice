// All model lengths in millimetres. Data fields are defined in the specimen key.
const PI=Math.PI,deg=PI/180,rad=180/PI,root=Math.sqrt, {sin,cos,tan,atan,acos}=Math;
const fmt=(n,k=3)=>!Number.isFinite(n)?"—":Number(n.toFixed(k)).toLocaleString('en-US',{maximumFractionDigits:k});
const short=n=>+n.toFixed(6);
const opts=[
 // designation, d, coarse P/TPI, fine P/TPI, flats, hex head, nut, pan OD/height, drive, nut proof N (metric)
 ['M6',6,1,.75,10,4,5.2,12,4.6,3,17200],
 ['M8',8,1.25,1,13,5.3,6.8,16,6,4,31800],
 ['M10',10,1.5,1.25,16,6.4,8.4,20,7.5,4,50500],
 ['1/4',.25,20,28,7/16,11/64,7/32,.492,.175,3],
 ['5/16',5/16,18,24,.5,7/32,17/64,.615,.218,4],
 ['3/8',.375,16,24,9/16,1/4,21/64,.740,.261,4]
];
const start=[
 {len:25,F:3,turns:5}, {len:35,T:16,K:.20,W:5,C:.20}, {F:11,Le:5.5,Dw:12,dh:9},
 {m:2,z1:20,z2:40,b:16,T:10,n:1200,E1:210,v1:.30,E2:210,v2:.30}
];
// Product envelope examples. Deliberately leave absent head or proof data empty.
const smallM=[
 [1,.25],[1.2,.25],[1.4,.3],[1.6,.35,3.2,1.1,1.30,3.2,1.30,0],[1.8,.35],
 [2,.4,4,1.4,1.6,4,1.6,1],[2.5,.45,5,1.7,2,5,2.1,1],[3,.5,5.5,2,2.4,5.6,2.4,1],[3.5,.6,null,null,null,7,2.6,2],
 [4,.7,7,2.8,3.2,8,3.1,2],[5,.8,8,3.5,4.7,9.5,3.7,2,12140]];
const numbered=[
 [0,80,.156,.050,.116,.044,0],[1,64,.156,.050],[2,56,.188,.066,.167,.062,1],[3,48,.188,.066,.193,.071,1],
 [4,40,.25,.098,.219,.080,1],[5,40,.312,.114,.245,.089,2],[6,32,.312,.114,.270,.097,2],
 [8,32,.344,.130,.322,.115,2],[10,24,.375,.130,.373,.133,2],[12,24,.438,.161,.425,.151,3]];
for(const [d,p,...rest] of smallM)opts.push(['M'+d,d,p,null,...rest]);
for(const [n,t,s,h,...rest] of numbered)opts.push(['#'+n,round6(.060+.013*n),t,null,s,null,h,...rest]);
for(const [d,p] of miniature.slice(0,10))opts.push(['S'+d,d,p,null]);
for(const [d,p] of miniature)opts.push([d.toFixed(2)+' UNM',d,p,null]);
function thread(index,fine){
 const [name,d0,p,q,s,k,h,pan,pk,drive,np]=opts[index],family=name.endsWith('UNM')?'UNM':name[0]==='S'?'S':name[0]==='M'?'M':'UN',
   inch=family==='UN',us=inch||family==='UNM',mini=family==='S'||family==='UNM',u=inch?25.4:1,pf=fine&&q?q:p,d=d0*u,P=inch?u/pf:pf;
 const H=P*root(3)/2,D1=mini?d-.96*P:d-5*H/4,d2=d-3*H/4,lam=atan(P/(PI*d2))*rad;
 const rootD=mini?d-(us?1.1451814:1.12)*P:d-17*H/12;
 const As=PI/4*(mini?rootD:d-(inch?.9743:.9382)*P)**2,mm=x=>x?round6(x*u):null;
 const code=inch?name+'-'+pf+(fine&&q||name==='#0'?' UNF':' UNC'):name+' × '+pf;
 return {name,code,d0,u,us,d,P,pf,s:mm(s),k:mm(k),h:mm(h),pan:mm(pan),pk:mm(pk),drive,H,D1,d2,lam,As,
   family,mini,bare:!pan,rootD,dual:!!q,Sn:fine||!h?null:inch?(k?120000*.006894757293*As/1000:null):np?np/1000:null,
   Sp:!k?null:inch?85000*.006894757293:580};
}
function choices(p,us){
 return opts.map((_,i)=>[i,thread(i,false)]).filter(([,r])=>r.us===us&&(!p||(p===1?r.k:r.h)))
   .sort((a,b)=>a[1].d-b[1].d);
}
function calc(page,state,index,fine,us){
 if(page===3)return gears(state,us);
 let r={...thread(index,fine),...state}, {As,Sp,P,T,K,W,C,F,d,turns,Le,Dw,dh,Sn}=r;
 if(page===0)return {...r,advance:P*turns,sigma:1000*F/As};
 if(page===1){
   const Fi=T/(K*d),sep=Fi/(1-C),clamp=Math.max(0,Fi-(1-C)*W),Fb=W+clamp,Fp=As*Sp/1000;
   return {...r,Fi,sep,clamp,Fb,Fp,sigma:Fb*1000/As,eta:Fb/Fp};
 }
 const Ab=PI/4*(Dw**2-dh**2),Af=PI/4*(d*d-r.D1**2)*Le/P;
 return {...r,Ab,Af,Ne:Le/P,pb:F*1000/Ab,pfmean:F*1000/Af,eta:Sn?F/Sn:null};
}
// Lewis Y for full depth 20 degree teeth. Linear interpolation, chart from UNC Charlotte.
const factor=[[18,.29327],[20,.30769],[22,.31997],[24,.33056],[26,.33979],[28,.34790],[30,.35510],[34,.36731],[38,.37727],[45,.39093],[50,.39860]];
function lewis(z){
 let i=factor.findIndex(t=>t[0]>=z);if(i===0)return factor[0][1];
 const [x,y]=factor[i-1],[a,b]=factor[i];return y+(b-y)*(z-x)/(a-x);
}
function gears(o,us){
 const {z1,z2,b,T,n,E1,v1,E2,v2}=o, m=us?25.4/o.m:o.m,alpha=20*deg,DP=25.4/m;
 const d1=z1*m,d2=z2*m,a=(d1+d2)/2,i=z2/z1,db1=d1*cos(alpha),db2=d2*cos(alpha),da1=d1+2*m,da2=d2+2*m,df1=d1-2.5*m,df2=d2-2.5*m;
 const pb=PI*m*cos(alpha),approach=root(da2**2-db2**2)/2-d2*sin(alpha)/2,recess=root(da1**2-db1**2)/2-d1*sin(alpha)/2,eps=(approach+recess)/pb;
 const Ft=2000*T/d1,Fr=Ft*tan(alpha),Fn=Ft/cos(alpha),Y1=lewis(z1),Y2=lewis(z2),s1=Ft/(b*m*Y1),s2=Ft/(b*m*Y2);
 const rho1=d1*sin(alpha)/2,rho2=d2*sin(alpha)/2,R=1/(1/rho1+1/rho2),E=1000/((1-v1**2)/E1+(1-v2**2)/E2),ph=root(Fn*E/(PI*b*R));
 return {...o,m,us,DP,d1,d2,i,a,db1,db2,da1,da2,df1,df2,pb,approach,recess,eps,Ft,Fr,Fn,Y1,Y2,s1,s2,rho1,rho2,R,E,ph,alpha,n2:-n/i,T2:T*i,power:2*PI*n*T/60,v:PI*d1*n/60000};
}
// Points in a right-handed XY plane. Tooth centre at angle zero.
function outline(z,m,light=false) {
 const r=z*m/2,al=20*deg,rb=r*cos(al),rf=r-1.25*m,ra=r+m,rr=Math.max(rb,rf);
 const offset=PI/(2*z)+tan(al)-al, low=root(Math.max(0,(rr/rb)**2-1)),high=root((ra/rb)**2-1);
 const half=t=>offset-t+atan(t),N=light?2:10,pts=[];
 function add(r,a){pts.push([r*cos(a),r*sin(a)])}
 for(let j=0;j<z;j++){
   const t=j*2*PI/z,l=half(low),h=half(high);
   if(rf<rb)add(rf,t-l);
   for(let k=0;k<=N;k++){const u=low+(high-low)*k/N;add(rb*root(1+u*u),t-half(u))}
   if(!light)add(ra,t);
   for(let k=N;k>=0;k--){const u=low+(high-low)*k/N;add(rb*root(1+u*u),t+half(u))}
   if(rf<rb)add(rf,t+l);
   if(!light || rf>=rb)add(rf,t+PI/z);
 }
 return pts;
}
function design(page,r){
 const S=AltSolid,parts=[],number=n=>short(n),str=pts=>pts.map(pt=>pt.map(number).join(',')).join(' ');
 function part(type,name,opts,bronze=false){
   const p={...S.part(type,parts.length+1),name,finish:{kind:'鋼',color:bronze?'#db9050':'#74b7c4',metal:.38,gloss:.54},...opts};parts.push(p);return p;
 }
 function hex(s){return str(Array.from({length:6},(_,i)=>[s*cos(i*PI/3)/root(3),s*sin(i*PI/3)/root(3)]))}
 if(page===3){
   [r.z1,r.z2].forEach((z,j)=>part('extrude',(j?'出力':'入力')+'歯車 z='+z,{height:'歯幅',profile:str(outline(z,r.m,true)),x:j?'軸間/2':'-軸間/2',ry:j?180/z:0},!!j));
 } else if(page===2){
   part('extrude','六角ナット '+r.code+' 内径略図',{profile:hex(r.s),height:'高さ',holes:[{axis:'y',a:0,b:0,diameter:'内径'}]},true);
 } else {
   const k=page===0?r.pk:r.k;
   const profile=[[0,0],[r.pan/2,0],[r.pan/2,.44*k],...Array.from({length:9},(_,i)=>[r.pan/2*cos((i+1)*PI/18),k*(.44+.56*sin((i+1)*PI/18))])];
   if(!page&&!r.bare)part('revolve','なべ頭 '+r.code+' 十字穴省略',{profile:str(profile),y:k/2});
   else if(page)part('extrude','六角頭 '+r.code,{profile:hex(r.s),height:k,y:k/2});
   part('revolve',r.code+' 軸（外径包絡）',{profile:'0,0 外径/2,0 外径/2,首下 0,首下',y:'-首下/2'});
 }
 const params=page===3?'歯幅='+r.b+'\n軸間='+short(r.a):page===2?'高さ='+short(r.h)+'\n内径='+short(r.D1):'外径='+short(r.d)+'\n首下='+short(r.len);
 return {format:'AltSpice-3D-1',params,parts,study:{page,inputs:r}};
}
// Approximate a right-hand, single start, truncated 60-degree basic profile.
// Ring coordinates use the local right-handed Y rotation. Caps are closed independently.
function helix(r,nut){
 const h=nut?r.h:r.len,div=72,N=Math.min(1240,Math.ceil(h/r.P*20)),arr=[];
 function point(i,j,outer=false){
   const a=(i%div)*2*PI/div,y=j*h/N,phase=y/r.P-a/(2*PI),v=Math.abs(phase-Math.round(phase));
   let R=outer?r.s/(2*cos(a%(PI/3)-PI/6)):Math.max((nut?r.D1:r.rootD)/2,r.d/2-root(3)*r.P*Math.max(0,v-1/16));
   return [R*cos(a),y-(nut?h/2:h),-R*sin(a)];
 }
 const face=(a,b,c,d,flip=false)=>flip?arr.push(...c,...b,...a,...d,...c,...a):arr.push(...a,...b,...c,...a,...c,...d);
 for(let i=0;i<div;i++){
   for(let j=0;j<N;j++)face(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),nut);
   if(nut)face(point(i,0,true),point(i+1,0,true),point(i+1,N,true),point(i,N,true));
   for(const top of [false,true]){
     const j=top?N:0,A=point(i,j),B=point(i+1,j);
     if(nut)face(A,point(i,j,true),point(i+1,j,true),B,!top);
     else arr.push(...[0,A[1],0],...(top?A:B),...(top?B:A));
   }
 }
 return AltSolid.triangles(arr);
}
function models(page,r){
 const doc=design(page,r),rows=AltSolid.build(doc);
 if(page===3)rows.forEach(({p,g,matrix},j)=>{
   const z=j?r.z2:r.z1;
   const sh=new THREE.Shape(outline(z,r.m).map(q=>new THREE.Vector2(...q)));
   const exact=new THREE.ExtrudeGeometry(sh,{depth:r.b,bevelEnabled:false});
   exact.translate(0,0,-r.b/2).rotateX(-PI/2).applyMatrix4(matrix);
   g.dispose();rows[j].g=exact;
 });
 else {const row=rows.at(-1);row.g.dispose();row.g=helix(r,page===2);row.p.name=r.code+(page===2?' めねじ':' おねじ');}
 if(page===0&&!r.bare){
   // Illustrative cruciform recess. Actual bit profile and depth depend on the product.
   const tip=r.pan*.055,arm=r.pan*.241;
   const plus=[[-tip,-arm],[tip,-arm],[tip,-tip],[arm,-tip],[arm,tip],[tip,tip],[tip,arm],[-tip,arm],[-tip,tip],[-arm,tip],[-arm,-tip],[-tip,-tip]];
   const tool=AltSolid.make({...AltSolid.part('extrude',3),profile:plus.map(a=>a.join(',')).join(' '),height:r.pk*.76}).rotateY(.12).translate(0,r.pk*.96,0);
   const before=rows[0].g;
   rows[0].g=AltSolid.boolean(before,tool,'subtract');rows[0].p.name='なべ頭 '+r.code+' 十字穴模式形状';
   before.dispose();tool.dispose();
 }
 return rows;
}
