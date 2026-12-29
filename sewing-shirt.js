// Long-sleeve pullover. Both sleeve cap halves are cut to the actual
// ten edge lengths used by each armhole in the front/back mesh.
(function(root,C,S,T){
  'use strict';
  const {check}=C,pi=Math.PI;
  const defaults={sleeves:true,sleeveLength:583,bicep:343,cuff:208,cuffHem:22};
  const mix=(a,b,t)=>a+(b-a)*t;
  const point=(a,b,t)=>a.map((x,k)=>mix(x,b[k],t));
  const length=(a,b)=>Math.hypot(...a.map((x,k)=>x-b[k]));
  const mid=(v,i)=>v[i].map((x,k)=>(x+v[i+1][k]+v[i+2][k]+v[i+3][k])*.25);
  const around=(v,i)=>v.slice(i,i+4).reduce((s,p,j)=>s+length(p,v[i+(j+1)%4]),0);
  const edges=g=>Array.from({length:10},(_,i)=>C.dist(g.arm(i/10),g.arm((i+1)/10)));
  const measure=b=>{
    if(b.vertices.length!==187)return {...defaults};
    const v=b.vertices,shoulder=v[37],base=mid(v,45),elbow=mid(v,49),wrist=mid(v,53);
    const hole=2*edges(T.block(T.measure(b))).reduce((a,b)=>a+b);
    const bicep=Math.round(Math.min(hole*.91,Math.max(.73*hole,around(v,45)+58)));
    return {...defaults,bicep,sleeveLength:Math.round(length(shoulder,base)+length(base,elbow)+length(elbow,wrist)-6),
      cuff:Math.round(Math.min(bicep-22,around(v,53)+64)),cuffHem:b.belt<620?13:22};
  };
  function block(m){
    const s=T.graded(m),lens=edges(T.block(s)),hole=2*lens.reduce((a,b)=>a+b);
    const h=m.sleeveLength+m.size*m.stepL,w=m.bicep+m.size*8,c=m.cuff+m.size*4;
    const arc=k=>{
      let x=0,y=0;
      const p=[[0,0]];
      lens.forEach((l,i)=>{
        const angle=k*Math.sin(pi*(i+.5)/10);
        x+=l*Math.cos(angle);y+=l*Math.sin(angle);p.push([x,y]);
      });
      return p;
    };
    let lo=0,hi=pi*.495;
    check(w>arc(hi)[10][0]*2&&w<hole-2&&c>55&&c<=w,
      '袖幅を袖ぐりの長さの約 55〜95% に、袖口を袖幅以下にしてください。');
    for(let i=0;i<42;i++){
      const k=(lo+hi)*.5;
      if(2*arc(k)[10][0]>w)lo=k;else hi=k;
    }
    const right=arc((lo+hi)*.5),d=right[10][1];
    check(h>d+35,'袖山の高さより袖丈を 35 mm 以上長くしてください。');
    const cap=right.slice(1).reverse().map(([x,y])=>[-x,y]).concat(right);
    const p=cap.concat([[c/2,h],[-c/2,h]]);
    return {p,cap,hole,h,w,c,d};
  }
  function draft(m){
    const g=block(m),p=g.p,widths=p.map(()=>m.allow);
    widths[p.length-2]=m.cuffHem;
    const cut=S.offset(p,true,widths),items=[{k:'poly',p:cut,closed:true,layer:0,width:.48},
      {k:'poly',p,closed:true,layer:1,width:.36}];
    const line=p=>items.push({k:'poly',p,layer:2,width:.42});
    const label=(x,y,text,size=9)=>items.push({k:'text',p:[[x,y]],text,layer:2,size,anchor:'middle'});
    line([[0,-m.allow],[0,8]]);
    for(const i of [5,15]){
      const [x,y]=p[i];line([[x-4,y+4],[x+4,y-4]]);
    }
    const h=g.h-g.d;
    label(0,g.d+.19*h,'長袖　左右 2 枚',Math.min(13,h*.09));
    label(0,g.d+.32*h,'袖山 '+g.hole.toFixed(1)+' mm',Math.min(9,h*.066));
    label(0,g.d+.47*h,'袖丈 '+g.h+' mm',Math.min(9,h*.066));
    if(m.grain){
      const a=g.d+h*.56,b=g.d+h*.86;
      line([[0,a],[0,b]]);
      for(const [y,k] of [[a,1],[b,-1]])line([[-4,y+7*k],[0,y],[4,y+7*k]]);
      label(19,(a+b)/2,'地の目',8);
    }
    return {items,p,cut,closed:true,length:S.len([...p,p[0]]),g};
  }
  // Shared pattern-space grid. Metric lengths are independent of the
  // changing avatar. Soft targets keep the fabric on the appropriate limb.
  function fabric(material){
    const nodes=[],faces=[],seams=[],links=[],trim=[];
    const bend={silk:.035,cotton:.13,denim:.34}[material]||.13;
    function link(i,j,k,kind){
      const a=nodes[i],b=nodes[j];
      links.push({a,b,k,kind,len:Math.hypot(a.u-b.u,a.v-b.v)});
    }
    function panel(cols,rows,uv,flip,colour){
      const offset=nodes.length,stride=cols+1;
      const at=(i,j)=>nodes[offset+j*stride+i];
      for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
        const id=nodes.length,[u,v]=uv(i,j);
        nodes.push({u,v,i,j,w:1,x:0,y:0,z:0,px:0,py:0,pz:0,tx:0,ty:0,tz:0,guide:.08,slack:7});
        if(i)link(id-1,id,.85,1);
        if(j)link(id-stride,id,.86,1);
        if(i>1)link(id-2,id,bend,2);
        if(j>1)link(id-2*stride,id,bend,2);
        if(i&&j){
          const a=id-stride-1,b=id-stride,c=id-1;
          link(a,id,.28,0);link(b,c,.28,0);
          faces.push(...(flip?[[a,c,b],[c,id,b]]:[[a,b,c],[c,b,id]]));
          const k=colour(i,j);trim.push(k,k);
        }
      }
      return at;
    }
    function target(p,xyz,init=false){
      [p.tx,p.ty,p.tz]=xyz;
      if(init||!p.w){p.x=p.px=p.tx;p.y=p.py=p.ty;p.z=p.pz=p.tz;}
    }
    function stitch(){
      for(const [a,b] of seams){
        const wa=1-a.w,wb=1-b.w;
        const t=wa&&!wb?0:wb&&!wa?1:.5;
        a.x=b.x=mix(a.x,b.x,t);a.y=b.y=mix(a.y,b.y,t);a.z=b.z=mix(a.z,b.z,t);
      }
    }
    function step(wind){
      for(const a of nodes){
        if(!a.w)continue;
        const {x,y,z}=a;
        a.x+=(x-a.px)*.94+wind/14400;
        a.y+=(y-a.py)*.94-9810/14400;
        a.z+=(z-a.pz)*.94+wind*.25/14400;
        a.px=x;a.py=y;a.pz=z;
      }
      for(let it=0;it<4;it++){
        for(const {a,b,k,len} of links){
          const w=a.w+b.w;if(!w)continue;
          const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
          const l=k*(1-len/(Math.sqrt(x*x+y*y+z*z)||1e-6))/w;
          a.x+=x*l*a.w;a.y+=y*l*a.w;a.z+=z*l*a.w;
          b.x-=x*l*b.w;b.y-=y*l*b.w;b.z-=z*l*b.w;
        }
        for(const a of nodes){
          if(!a.w)continue;
          const x=a.tx-a.x,y=a.ty-a.y,z=a.tz-a.z;
          const k=Math.max(a.guide,1-a.slack/(Math.sqrt(x*x+y*y+z*z)||1));
          a.x+=k*x;a.y+=k*y;a.z+=k*z;
        }
        stitch();
      }
    }
    return {nodes,faces,seams,links,trim,panel,step,stitch,target};
  }
  function attach(body,m,material,base){
    const g=block(m),cloth=fabric(material),cols=20,rows=Math.max(10,Math.min(36,Math.round(g.h/18)));
    // When a narrow armpit leaves too little space to move radially,
    // keep the two sides of the sleeve clear of the axillary crease.
    const narrow=body.vertices.length===187&&body.vertices[48][0]-body.vertices[32][0]<30;
    const parts=[],bindings=[],stride=base.cols+1,half=stride*(base.rows+1),capRows=Math.max(3,Math.round(rows*.21));
    for(const side of [1,-1]){
      const at=cloth.panel(cols,rows,(i,j)=>{
        const t=j/rows,[x,y]=g.cap[i];
        return [mix(x,g.c*(i/cols-.5),t),mix(y,g.h,t)];
      },side<0,(i,j)=>j===rows-1?1:0);
      for(let j=1;j<=rows;j++)cloth.seams.push([at(0,j),at(cols,j)]);
      for(let i=0;i<=cols;i++){
        const p=at(i,0),id=(i>10?half:0)+Math.abs(i-10)*stride+(side===1?base.cols:0);
        p.w=0;bindings.push([p,base.nodes[id]]);
      }
      parts.push({at,side});
    }
    function bind(){
      for(const [a,b] of bindings){a.x=b.x;a.y=b.y;a.z=b.z;}
    }
    function aim(v,init){
      bind();
      for(const {at,side} of parts){
        const start=side===1?45:139;
        const rings=[];
        if(v.length===187){
          for(const k of [start,start+4,start+8]){
            const center=mid(v,k),outer=point(v[k],v[k+1],.5),front=point(v[k],v[k+3],.5);
            rings.push({center,u:outer.map((x,i)=>x-center[i]),z:front.map((x,i)=>x-center[i])});
          }
        }else{
          for(const [x,y,r] of [[225,1270,43],[349,1092,36],[470,880,26]])
            rings.push({center:[side*x,y,0],u:[side*r*.81,r*.58,0],z:[0,0,r]});
        }
        const len=g.h/measureLength*(body.belt<620?.80:.92),elbow=length(rings[0].center,rings[1].center);
        const lower=length(rings[1].center,rings[2].center);
        for(let j=1;j<=rows;j++){
          const u=Math.max(0,(j-capRows)/(rows-capRows)),along=(elbow+lower)*u*len;
          const k=along<elbow?0:1,t=k===0?along/elbow:(along-elbow)/lower;
          const r=rings[k],s=rings[k+1],center=point(r.center,s.center,t);
          const a=point(r.u,s.u,Math.min(1,t)),b=point(r.z,s.z,Math.min(1,t));
          const radius=mix(g.w,g.c,u)/(2*pi),du=Math.hypot(...a),dv=Math.hypot(...b);
          const ru=Math.max(du*1.32+10,radius),rv=Math.max(dv*1.32+10,radius*.93);
          for(let i=0;i<=cols;i++){
            const q=at(i,j),theta=(10-i)*pi/10;
            const curve=x=>Math.sign(x)*Math.pow(Math.abs(x),.68);
            const x=curve(Math.cos(theta))*ru/(du||1),z=curve(Math.sin(theta))*rv/(dv||1);
            let dest=center.map((c,n)=>c+x*a[n]+z*b[n]);
            if(j<capRows){
              const edge=at(i,0),f=j/capRows;
              dest=point([edge.x,edge.y,edge.z],dest,f);
              dest[2]+=Math.sin(theta)*Math.sin(pi*f)*17;
              const lift=Math.pow(Math.max(0,Math.cos(theta)),2)*Math.sin(pi*f);
              dest[0]+=side*18*lift;dest[1]+=25*lift;
            }
            if(v.length===187&&Math.abs(theta)>pi*.72){
              const flank=v[side>0?32:131];
              if(Math.abs(dest[2]-flank[2])<72)dest[0]=side*Math.max(side*dest[0],side*flank[0]+5);
            }
            if(narrow&&j<=capRows+2&&Math.abs(theta)>pi*.47){
              const f=Math.max(0,1-Math.abs(j-capRows)/3);
              dest[2]+=25*f*Math.sin(theta);
            }
            q.slack=Math.abs(theta)>pi*.72&&j<=capRows+2?1.8:j<=capRows?4:Math.min(9,5+u*4);
            q.guide=j<=capRows?.21:.085;
            cloth.target(q,dest,init);
          }
        }
      }
    }
    const measureLength=measure(body).sleeveLength;
    aim(body.vertices,true);
    const offset=base.nodes.length;
    const faces=base.faces.concat(cloth.faces.map(f=>f.map(i=>i+offset)));
    const trim=base.faces.map((f,i)=>Math.floor(i/(2*base.cols))%base.rows===base.rows-1?1:0).concat(cloth.trim);
    const seams=base.seams.concat(cloth.seams,bindings);
    const stitch=()=>{base.stitch();cloth.stitch();bind();};
    return {...base,base,trim,faces,seams,nodes:base.nodes.concat(cloth.nodes),bindings,cloth,stitch,
      step(wind,pose){base.step(wind,pose);aim(pose?.vertices||body.vertices,false);cloth.step(wind);bind();},
      stats(){let gap=base.stats().gap;
        for(const [a,b] of cloth.seams.concat(bindings))gap=Math.max(gap,Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));
        return {gap};
      }};
  }
  root.SewShirt={defaults,measure,block,draft,attach,fabric,mid,point,length,around,mix};
  if(typeof module!=='undefined')module.exports=root.SewShirt;
})(globalThis,AltCAD,AltSew,SewTop);
