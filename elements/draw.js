const col={a:'#80d8cd',b:'#ffb671',ink:'#eef8f8',grid:'#c2dde0'};
function diagram(p,r,t=0){
 let s='<svg width="1400" height="576" viewBox="0 0 700 288" role="img" aria-label="'+['小ねじの正面と側面','六角ボルトの正面と側面','ナットの座面と軸断面','一対の歯車の基準円と作用線'][p]+'" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="grid" patternUnits="userSpaceOnUse" width="22" height="22"><path d="M22 0H0V22" stroke="#294956" stroke-width=".8" fill="none"/></pattern><pattern id="hatch" patternUnits="userSpaceOnUse" width="8" height="8"><path d="M0 8L8 0" stroke="#ffb671" stroke-width="1"/></pattern></defs><rect width="700" height="288" fill="#113141"/><rect width="700" height="288" fill="url(#grid)"/><g font-family="Consolas, Yu Gothic, sans-serif" font-size="16" fill="#edf7f7" text-anchor="middle">';
 const line=(x,y,a,b,c=col.grid,d='',w=1.25)=>s+='<path d="M'+x+' '+y+'L'+a+' '+b+'" stroke="'+c+'" stroke-width="'+w+'" stroke-dasharray="'+d+'"/>',
 tx=(x,y,label,c=col.ink,n=16,anchor='middle')=>s+='<text x="'+x+'" y="'+y+'" font-size="'+n+'" text-anchor="'+anchor+'" fill="'+c+'">'+label+'</text>',
 path=(d,c=col.a,f='#25505c',w=1.8)=>s+='<path d="'+d+'" stroke="'+c+'" fill="'+f+'" stroke-width="'+w+'" stroke-linejoin="round"/>',
 circle=(x,y,R,c=col.ink,f='none',dash='',w=1.2)=>s+='<circle cx="'+x+'" cy="'+y+'" r="'+R+'" stroke="'+c+'" stroke-width="'+w+'" fill="'+f+'" stroke-dasharray="'+dash+'"/>',
 poly=(arr,c,f)=>path('M'+arr.map(q=>q.map(v=>+v.toFixed(2)).join(',')).join('L')+'Z',c,f),
 hex=(x,y,s)=>poly(Array.from({length:6},(_,j)=>[x+s*cos(PI*j/3)/root(3),y+s*sin(PI*j/3)/root(3)]),p===2?col.b:col.a,p===2?'#704830':'#285060'),
 hd=(x,X,y,Y,label)=>{line(x,y,x,Y+5);line(X,y,X,Y+5);line(x,Y,X,Y);for(const j of [x,X])line(j-4,Y+4,j+4,Y-4);tx((x+X)/2,Y+(y>Y?-8:21),label)},
 vd=(x,X,y,Y,label)=>{line(x,y,X+5,y);line(x,Y,X+5,Y);line(X,y,X,Y);for(const j of [y,Y])line(X-4,j+4,X+4,j-4);tx(X+8,(y+Y)/2+5,label,col.ink,16,'start')};
 if(!p&&r.bare){
   const x=120,y=143,v=158/r.d;
   circle(x,y,79,col.a,'#285060');circle(x,y,r.d2*v/2,col.b,'none','6 4');circle(x,y,r.rootD*v/2);
   line(x-95,y,x+95,y,col.grid,'8 3 2 3');line(x,y-91,x,y+91,col.grid,'8 3 2 3');
   tx(x,32,'ねじ部のみ',col.a,17);tx(x,256,'d = '+fmt(r.d,5));
   const h=78,scale=2*h/r.d,pts=[];
   for(let j=0;j<=360;j++){
     const u=j/360*4,w=Math.max(r.rootD/2,r.d/2-root(3)*r.P*Math.max(0,Math.abs(u-Math.round(u))-1/16));
     pts.push([260+j,y-w*scale])
   }
   poly([...pts,[620,y+16],[260,y+16]]);line(241,y,643,y,col.grid,'8 3 2 3');
   line(248,y-r.d2/2*scale,632,y-r.d2/2*scale,col.b,'6 3');
   hd(350,440,y-r.d/2*scale,43,'P = '+fmt(r.P,5));
   tx(440,201,'有効径 '+fmt(r.d2,4)+'　谷径 '+fmt(r.rootD,4),col.b);
   tx(440,240,'軸断面の上半分 ・ 4山を拡大　mm',col.ink,15);
   return s+'</g></svg>';
 }
 if(p===3){
   const sc=Math.min(223/Math.max(r.da1,r.da2),526/(r.a+(r.da1+r.da2)/2)),x1=350-(r.a+(r.da2-r.da1)/2)*sc/2,x2=x1+r.a*sc,mid=x1+r.d1*sc/2,y=134;
   for(const j of [0,1]){
      const z=j?r.z2:r.z1,da=j?r.da2:r.da1,x=j?x2:x1,a=j?PI/z-t/r.i:t,c=j?col.b:col.a;
      s+='<g transform="translate('+x+' '+y+') rotate('+(a*rad)+')">';
      poly(outline(z,r.m).map(q=>q.map(n=>n*sc)),c,j?'#684832':'#245962');
      circle(0,0,(da/2-r.m)*sc,col.ink,'none','5 4');
      line(0,0,(da/2-1.25*r.m)*sc,0,c,'',2);
      s+='</g>';
      circle(x,y,9,c,'#143745');line(x-13,y,x+13,y);line(x,y-13,x,y+13);
      tx(j?681:19,27,(j?'出力  ':'入力  ')+z+' 歯',c,17,j?'end':'start');
      tx(j?681:19,50,'φ '+fmt(da-r.m*2),col.ink,16,j?'end':'start');
   }
   const L=r.approach*sc,U=r.recess*sc,A=sin(r.alpha),B=cos(r.alpha);
   line(mid-90*A,y-90*B,mid+90*A,y+90*B,'#ffe496','5 3',1.5);
   line(mid-L*A,y-L*B,mid+U*A,y+U*B,'#ffe496','',3);
   const offset=(t*r.d1/2+r.pb/4)%r.pb;
   for(let j=-2;j<=1;j++){
     const pos=(offset+j*r.pb)*sc;
     if(pos>=-L-1e-8 && pos<=U+1e-8)circle(mid+pos*A,y+pos*B,4.8,'#173642','#ffffdc','',1.4);
   }
   hd(x1,x2,y+14,256,'a = '+fmt(r.a));
   tx(16,277,'┄ 基準円',col.grid,15,'start');tx(684,277,'作用線・接触点', '#ffe496',15,'end');
 }else if(p===2){
   const x=149,y=139,v=161/r.s;
   hex(x,y,r.s*v);
   circle(x,y,r.Dw*v/2,col.b,'#d7924c');circle(x,y,r.dh*v/2,col.b,'#584339');
   circle(x,y,r.d*v/2,col.ink,'none','5 4');circle(x,y,r.D1*v/2,col.b,'#113141');
   line(x-106,y,x+106,y,col.grid,'8 3 2 3');line(x,y-89,x,y+90,col.grid,'8 3 2 3');
   vd(x+48,258,y-80.5,y+80.5,'s '+fmt(r.s));
   tx(x,32,'座面の近似',col.b,17);tx(x,257,'内径 '+fmt(r.dh)+' 〜 外径 '+fmt(r.Dw),col.ink,16);
   const a=475-r.h*v/2,b=475+r.h*v/2;
   for(const sign of [-1,1]){
     const pts=[[a,y+sign*80.5],[b,y+sign*80.5]];
     for(let j=240;j>=0;j--){
       const h=r.h*j/240,u=h/r.P+(sign===1?.5:0),R=Math.max(r.D1/2,r.d/2-root(3)*r.P*Math.max(0,Math.abs(u-Math.round(u))-1/16));
       pts.push([a+h*v,y+sign*R*v]);
     }
     poly(pts,col.b,'url(#hatch)');
   }
   line(a-21,y,b+21,y,col.grid,'8 3 2 3');
   hd(a,b,57,36,'mₙ '+fmt(r.h));
   const g=(r.h-r.Le)*v/2;line(a+g,229,b-g,229,col.a,'',5);
   tx(475,257,'有効長 '+fmt(r.Le),col.a);
   vd(b,579,y-r.D1*v/2,y+r.D1*v/2,'D₁ '+fmt(r.D1));
 }else{
   const k=p?r.k:r.pk,h=p?r.s:r.pan,scale=Math.min(378/(k+r.len),148/h),x=111,y=143,H=scale*h/2,D=scale*r.d/2,end=585,start=end-scale*r.len,head=start-k*scale;
   const W=137;
   if(p)hex(x,y,W);else{
     circle(x,y,W/2,col.a,'#285060','',2);
     path('M103 109H119V135H145V151H119V177H103V151H77V135H103Z',col.a,'#123342');
   }
   line(24,y,200,y,col.grid,'9 4 2 4');line(x,64,x,222,col.grid,'9 4 2 4');
   tx(x,41,p?'六角頭':'十字穴 No.'+r.drive,col.a,17);
   tx(x,246,(p?'二面幅 s ':'頭径 dₖ ')+fmt(h),col.ink,17);
   if(p){
     path('M'+head+' '+(y-H)+'H'+start+'V'+(y+H)+'H'+head+'Z');
     for(const f of [-.5,.5])line(head,y+f*H,start,y+f*H,col.a);
   }else{
     path('M'+start+' '+(y-H)+'H'+(start-k*scale*.44)+'A'+(k*scale*.56)+' '+H+' 0 0 0 '+(start-k*scale*.44)+' '+(y+H)+'H'+start+'Z');
   }
   const a=[],b=[];
   for(let j=0;j<2;j++){
      const len=(end-start),count=Math.ceil(r.len/r.P*12);
      for(let i=0;i<=count;i++){
        let u=i/count*r.len/r.P+.5*j,R=Math.max(r.D1/2,r.d/2-root(3)*r.P*Math.max(0,Math.abs(u-Math.round(u))-1/16));
        if(j<2)(j?b:a).push([start+len*i/count,y+(j?1:-1)*R*scale]);
      }
   }
   poly(a.concat(b.reverse()),col.a,'#225968');
   for(let j=0;j<r.len/r.P-.5;j++)line(start+j*r.P*scale,y-D,start+(j+.5)*r.P*scale,y+D,'#89d9cc','',1.05);
   line(head-14,y,end+14,y,col.grid,'10 4 2 4');
   hd(start,end,y+D+2,229,'首下 L '+fmt(r.len));vd(end,604,y-D,y+D,'d '+fmt(r.d));
   hd(head,start,y-H,44,'k '+fmt(k));
   tx(end,37,'P '+fmt(r.P,4)+' mm',col.a,18,'end');
   tx(680,275,'mm',col.grid,14,'end');
 }
 return s+'</g></svg>';
}
let rows3=[],gl,world,camera,group,zoom=1,angX=.46,angY=-.45;
function render3(){
 if(!gl||!rows3.length)return;
 const panel=document.getElementById('solid'),w=panel.clientWidth,h=w*(w<600?326:288)/700;
 if(!w)return;
 gl.setSize(w,h,false);camera.left=-w/h;camera.right=w/h;camera.top=1;camera.bottom=-1;camera.zoom=zoom;camera.updateProjectionMatrix();
 group.rotation.set(angX,angY,0,'YXZ');
 gl.render(world,camera)
}
function setup3(){
 const box=document.getElementById('solid');
 if(gl)return;
 gl=new THREE.WebGLRenderer({antialias:true,alpha:true});gl.setPixelRatio(Math.min(devicePixelRatio,2));
 const el=gl.domElement;box.appendChild(el);el.setAttribute('aria-label','ドラッグで回転、ホイールで拡大縮小');
 world=new THREE.Scene();group=new THREE.Group();world.add(group);
 camera=new THREE.OrthographicCamera(-2,2,1,-1,.1,50);camera.position.set(0,0,6);
 world.add(new THREE.HemisphereLight(0xfcffff,0xa0c3d6,1.5));
 for(const [x,y,z,pow] of [[3,5,3,2.3],[-3,1,2,1.7],[-2,3,-4,2.6]]){
   const l=new THREE.DirectionalLight(0xffffff,pow);l.position.set(x,y,z);world.add(l)
 }
 let last;el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);last=[e.clientX,e.clientY]};
 el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId)&&last){
   angY+=(e.clientX-last[0])*.012;angX+=(e.clientY-last[1])*.012;last=[e.clientX,e.clientY];render3()
 }};
 el.onwheel=e=>{e.preventDefault();zoom=Math.min(4,Math.max(.55,zoom*Math.exp(-e.deltaY*.0012)));render3()};
 window.addEventListener('resize',render3);
}
function show3(p,r,reset){
 setup3();
 for(const o of group.children){o.geometry.dispose();o.material.dispose()}
 group.clear();
 rows3=models(p,r);
 const centre=new THREE.Box3();
 for(const row of rows3){row.g.computeBoundingBox();centre.union(row.g.boundingBox)}
 const c=centre.getCenter(new THREE.Vector3()),d=centre.getSize(new THREE.Vector3());
 for(const {p:part,g} of rows3){
   const geom=g.clone().translate(-c.x,-c.y,-c.z),mat=AltSolid.material(part);
   group.add(new THREE.Mesh(geom,mat));g.dispose()
 }
 if(reset){angX=p===3?1.04:p===2?.86:.47;angY=p===3?-.17:-.44;zoom=1}
 group.scale.setScalar(p===3?Math.min(3.6/d.x,1.77/Math.hypot(d.y,d.z)):(p===2?1.42:1.66)/Math.hypot(d.y,d.z));
 render3()
}
