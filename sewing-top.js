// Half patterns and the flat metric for both halves of a sleeveless top.
(function(root,C,S){
  'use strict';
  const {check,dist}=C, PI=Math.PI;
  const defaults={chest:860,easeC:112,shoulder:296,topLength:438,neck:160,
    plunge:98,armDepth:192,topHem:20,topSweep:16};
  function measure(b){
    const v=b.vertices,form=v.length!==187;
    const level=form?1385:v[37][1]+(v[42][1]-v[37][1])*.42;
    const drop=level-b.belt;
    const chest=form?845:2*S.len(v.slice(30,35).map(([x,y,z])=>[x,z]));
    const shoulder=form?310:v[37][0]*1.74;
    return {level,chest:Math.round(chest),easeC:Math.max(106,Math.ceil(1.13*b.waist.length-chest+65)),
      shoulder:Math.round(shoulder),neck:Math.max(Math.round(shoulder*.56),form?158:Math.ceil(v[42][0]*2+60)),
      armDepth:Math.round(drop*.66+17),plunge:Math.round(drop*.29),topHem:Math.round(drop*.06),
      topLength:Math.round(drop*1.25+18),topSweep:Math.round(drop*.052)};
  }
  function graded(s){
    return {...s,chest:s.chest+s.size*s.stepH,shoulder:s.shoulder+6*s.size,
      topLength:s.topLength+s.size*s.stepL};
  }
  // The first course passes round the neckline, then across each shoulder.
  // Shoulder and side lengths match exactly on front and back.
  function block(s,back=false){
    const a=s.neck/2,b=s.shoulder/2,c=(s.chest+s.easeC)/4,
      d=s.armDepth,h=s.topLength,fall=Math.min(24,d*.12),depth=back?s.plunge*.32:s.plunge;
    check(a>18&&b>a+22&&c>b+12&&d>s.plunge+22&&h>d+45,
      '首幅・肩幅・胸幅を順に広くし、衿の深さから脇まで22 mm、脇から裾まで45 mm以上確保してください。');
    function edge(t){
      if(t<.5) return [a*(back?2*t:Math.sin(t*PI)),depth*(back?1-4*t*t:Math.cos(t*PI))];
      return [a+(b-a)*(2*t-1),fall*(2*t-1)];
    }
    function arm(t){return [b-(b-a)*.3*Math.sin(t*PI)+(c-b)*t*t*t,fall+(d-fall)*t];}
    function side(t){return [c+s.topSweep*t,d+(h-d)*t];}
    const p=[];
    for(let i=0;i<=24;i++)p.push(edge(i/48));
    p.push(edge(1));
    const segments=s.sleeves?10:28;
    for(let j=1;j<=segments;j++)p.push(arm(j/segments));
    p.push(side(1),[0,h]);
    return {p,edge,arm,side,c,h,d,depth,fall,b,a};
  }
  function draft(s,back=false){
    const g=block(s,back),p=g.p;
    const widths=p.map(()=>s.allow);
    widths[p.length-1]=0;widths[p.length-2]=s.topHem;
    const cut=S.offset(p,true,widths);
    const items=[{k:'poly',p:cut,closed:true,layer:0,width:.5},{k:'poly',p,closed:true,layer:1,width:.36}];
    const line=p=>items.push({k:'poly',p,layer:2,width:.42});
    const label=(x,y,text,size=9)=>items.push({k:'text',text,p:[[x,y]],layer:2,size,anchor:'middle'});
    const x=.46*g.c,base=g.d,low=g.h;
    const arrowX=.73*g.c,top=base+(low-base)*.14,end=base+(low-base)*.66;
    if(s.grain){
      line([[arrowX,top],[arrowX,end]]);
      for(const [y,dir] of [[top,1],[end,-1]])line([[arrowX-4,y+8*dir],[arrowX,y],[arrowX+4,y+8*dir]]);
      label(arrowX+19,(top+end)/2,'地の目',8);
    }
    for(const y of [base,low-20])line([[0,y-4],[8,y-4],[8,y+4],[0,y+4]]);
    label(24,(base+low)/2,'わ裁ち');
    const q=g.side(.48);
    line([[q[0]-4,q[1]],[q[0]+s.allow,q[1]]]);
    if(s.sleeves){const [x,y]=g.arm(.5);line([[x-4,y],[x+s.allow,y]]);}
    const mid=g.edge(.75);
    line([[mid[0],mid[1]-s.allow],[mid[0],mid[1]+4]]);
    label(x,base+(low-base)*.22,back?'後身頃':'前身頃',13);
    label(x,base+(low-base)*.37,'中心わ　1 枚');
    label(x,base+(low-base)*.82,S.sizes[s.size+2]+'　着丈 '+s.topLength+' mm',8);
    return {items,p,cut,closed:true,length:S.len([...p,p[0]])};
  }
  // A shoulder-to-hem grid. Shared row indices define seams, leaving both armholes open.
  function mesh(body,m,material){
    const s=graded(m),level=measure(body).level;
    const cols=32,ar=10,rows=ar+Math.max(6,Math.min(24,Math.round((s.topLength-s.armDepth)/17)));
    const stride=cols+1,n=stride*(rows+1),nodes=[],faces=[],seams=[],links=[];
    const bodyHeight=level-body.belt;
    const bend={silk:.04,cotton:.14,denim:.37}[material]||.14;
    function connect(i,j,k){
      const a=nodes[i],b=nodes[j];
      links.push({a,b,k,len:Math.hypot(a.u-b.u,a.v-b.v)});
    }
    for(let panel=0;panel<2;panel++){
      const g=block(s,!!panel),sign=panel?-1:1;
      for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
        const id=nodes.length,f=2*i/cols-1,t=Math.abs(f),side=Math.sign(f);
        const [u0,v0]=g.edge(t),r=Math.min(1,j/ar),[u1,v1]=g.arm(r);
        const [w,v]=j<=ar?[u1,v0*(1-r)+g.d*r]:g.side((j-ar)/(rows-ar));
        const u=side*(j<=ar?u0*(1-r)+r*t*g.b+t*(w-g.b):w*t);
        const theta=f*PI/2,rx=w*.74,rz=w*.53;
        const x=side*u0*(1-r)+Math.sin(theta)*rx*r;
        const z=sign*((t<.5?Math.cos(t*PI)*Math.min(97,g.depth*1.24):0)*(1-r)+Math.cos(theta)*rz*r+
          Math.sin(r*PI)*52);
        const y=level-v+(1-r)*(.035*bodyHeight);
        const pin=j===0&&t>=.5;
        const vtx=body.vertices;
        let Y=y;
        if(pin&&vtx.length===187){
          const q=Math.max(0,Math.min(1,(Math.abs(x)-vtx[42][0])/(vtx[37][0]-vtx[42][0])));
          Y=Math.max(Y,vtx[42][1]*(1-q)+vtx[37][1]*q+20);
        }
        const a={x,y:Y,z,px:x,py:Y,pz:z,ax:x,ay:Y,az:z,u,v,side:sign,j,i,
          w:pin?0:1,guide:pin?1:j===0?.48:j<ar?.13*(1-r)+.006:.0004};
        nodes.push(a);
        if(i)connect(id-1,id,.87);
        if(j)connect(id-stride,id,.87);
        if(i>1)connect(id-2,id,bend);
        if(j>1)connect(id-2*stride,id,bend);
        if(i&&j){
          connect(id-stride-1,id,.34);connect(id-stride,id-1,.34);
          const b=id-stride-1,c=id-stride,d=id-1;
          faces.push(...(panel?[[b,c,d],[d,c,id]]:[[b,d,c],[d,id,c]]));
        }
        if(panel&&(pin||(j>=ar&&(i===0||i===cols))))seams.push([nodes[id-n],a]);
      }
    }
    const surface=collider(body.vertices,body,level);
    function stitch(){
      for(const [a,b] of seams){
        a.x=b.x=(a.x+b.x)/2;
        a.y=b.y=(a.y+b.y)/2;
        a.z=b.z=(a.z+b.z)/2;
      }
    }
    function step(wind=0,pose){
      const skin=pose?.surface||surface;
      for(const a of nodes){
        const {x,y,z}=a;
        if(pose)pose.target(a);
        else {a.tx=a.ax;a.ty=a.ay;a.tz=a.az;}
        a.x+=(x-a.px)*.96+wind/14400;
        a.y+=(y-a.py)*.96-9810/14400;
        a.z+=(z-a.pz)*.96;
        a.px=x;a.py=y;a.pz=z;
      }
      for(let it=0;it<5;it++){
        for(const {a,b,k,len} of links){
          const wt=a.w+b.w;if(!wt)continue;
          const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
          const l=k*(1-len/(Math.sqrt(x*x+y*y+z*z)||1e-5))/wt;
          a.x+=x*l*a.w;a.y+=y*l*a.w;a.z+=z*l*a.w;
          b.x-=x*l*b.w;b.y-=y*l*b.w;b.z-=z*l*b.w;
        }
        for(const a of nodes){
          a.x+=(a.tx-a.x)*a.guide;
          a.y+=(a.ty-a.y)*a.guide;
          a.z+=(a.tz-a.z)*a.guide;
          if(a.w)skin(a,a.j<ar?1:0);
          if(a.j===ar&&(a.i<5||a.i>cols-5))a.y=Math.min(a.ty,a.y);
          if(body.vertices.length===187&&a.j>=ar-1&&a.j<=ar+4){
            const v=pose?.vertices||body.vertices;
            const r=v[a.x>0?48:142],el=v[a.x>0?52:146];
            const alpha=Math.min(1,Math.max(0,(a.y-r[1])/(el[1]-r[1])));
            const max=Math.abs(r[0]+alpha*(el[0]-r[0]))-9;
            if(a.j>=ar&&Math.abs(a.x)>Math.abs(r[0])*.7&&a.y>r[1]-14)a.y=r[1]-14;
            if(Math.abs(a.z-r[2])<65&&a.y<r[1]+15)
              a.x=Math.sign(a.x)*Math.min(max,Math.abs(a.x));
            if(body.belt<.31*body.height&&a.j<=ar+2&&(a.i<4||a.i>cols-4)){
              const rear=v[a.x>0?47:141];
              const flank=v[a.x>0?32:131];
              const inside=Math.min(Math.abs(rear[0]),Math.abs(r[0]));
              if(a.j>=ar)a.y=Math.min(a.y,Math.min(r[1],rear[1])-18);
              if(a.j>=ar&&a.y>Math.min(r[1],rear[1])-50)
                a.x=Math.sign(a.x)*Math.min(Math.abs(a.x),inside-7);
              if(a.j>=ar&&Math.abs(a.z-flank[2])<52)
                a.x=Math.sign(a.x)*Math.max(Math.abs(a.x),Math.abs(flank[0])+6);
              if(a.j===ar-1){
                const end=a.side===1?r:rear;
                if(a.side*(a.z-end[2])<17)a.z=end[2]+a.side*17;
              }
            }
          }
        }
        stitch();
      }
    }
    function stats(){
      let max=0;
      for(const [a,b] of seams) max=Math.max(max,Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));
      return {gap:max};
    }
    return {nodes,faces,cols,rows,ar,seams,links,step,stats,stitch,level,surface};
  }
  // Convex cross sections of the torso. A short slab captures corners between courses.
  const normals=Array.from({length:24},(_,i)=>[Math.sin(2*PI*i/24),Math.cos(2*PI*i/24)]);
  function collider(v,b,level,lower=false){
    const margin=lower?16:10;
    const lo=lower?0:b.belt-350,dy=lower?14:12,count=Math.ceil((level+90-lo)/dy);
    const slices=new Float64Array(count*24).fill(-1e6);
    // On short torsos the chin drops to shoulder height. Exclude head
    // edges from the torso hull so its silhouette cannot pull the collar up.
    const compact=v.length===187&&b.belt<.31*b.height;
    const edges=compact&&!lower?b.edges.filter(pair=>pair.every(i=>(i<78||i>104)&&i<172)):b.edges.slice();
    if(v.length===187&&!lower){
      for(const face of b.faces){
        if(!face.some(i=>i>=45&&i<=48||i>=139&&i<=142))continue;
        if(face.some(i=>i>=49&&i<=77||i>=143&&i<=171))continue;
        face.forEach((i,j)=>edges.push([i,face[(j+1)%3]]));
      }
    }
    for(const [i,j] of edges){
      let a=v[i],c=v[j];
      if(a[1]>c[1]){const t=a;a=c;c=t;}
      const h=c[1]-a[1],first=Math.max(0,Math.ceil((a[1]-lo-margin)/dy)),last=Math.min(count-1,Math.floor((c[1]-lo+margin)/dy));
      for(let k=first;k<=last;k++){
        const y=lo+k*dy,t=h?Math.max(0,(y-margin-a[1])/h):0,u=h?Math.min(1,(y+margin-a[1])/h):1;
        const x=a[0]+(c[0]-a[0])*t,z=a[2]+(c[2]-a[2])*t;
        const X=a[0]+(c[0]-a[0])*u,Z=a[2]+(c[2]-a[2])*u;
        for(let l=0;l<24;l++){
          const n=normals[l],r=k*24+l;
          slices[r]=Math.max(slices[r],x*n[0]+z*n[1],X*n[0]+Z*n[1]);
        }
      }
    }
    return function push(a,upper){
      if(v.length===187&&upper&&a.j<5){
        const plus=a.x>=0,idx=plus?42:137,outer=v[plus?37:134],inner=v[idx];
        const t=Math.min(1,Math.max(0,(a.x-inner[0])/(outer[0]-inner[0])));
        const h=inner[1]+(outer[1]-inner[1])*t;
        const dz=a.side*(a.z-inner[2]),rad=a.side<0?83:72;
        if(a.y>h-65){
          if(Math.abs(a.x-inner[0])>9&&t>0){
            const roof=h+13+(a.side<0?8:0);
            if((a.y>h-14&&dz<rad-12)||(a.j===1&&a.side<0&&Math.abs(a.i-16)>=7)){
              a.y=Math.max(a.y,roof);
              const rim=a.side<0?56:37;
              a.z=inner[2]+a.side*Math.max(dz,Math.min(rad,rim+10*a.j));
              return;
            }
          }
          a.z=inner[2]+a.side*Math.max(dz,rad+5);
        }
      }
      const off=Math.round((a.y-lo)/dy)*24;
      if(off<0||off>=slices.length||slices[off]<-1e5)return;
      let best=-Infinity,axis=0;
      for(let i=0;i<24;i++){
        const n=normals[i];
        if(upper&&n[1]*a.side<.45)continue;
        const d=n[0]*a.x+n[1]*a.z-slices[off+i];
        if(d>best){best=d;axis=i;}
      }
      const padding=lower&&a.y<b.belt*.75?14:9;
      if(best<padding){
        if(upper)a.z+=(9-best)/normals[axis][1];
        else {a.x+=normals[axis][0]*(padding-best);a.z+=normals[axis][1]*(padding-best);}
      }
    };
  }
  root.SewTop={defaults,measure,graded,block,draft,mesh,collider};
  if(typeof module!=='undefined')module.exports=root.SewTop;
})(globalThis,globalThis.AltCAD,globalThis.AltSew);
