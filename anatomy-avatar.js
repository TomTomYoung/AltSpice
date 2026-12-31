// Al-chan. Styled surfaces share the anatomy joint frames. The sports kit
// replaces covered skin triangles permanently, including on the backing.
(function(S,T){
  'use strict';
  const P=S.anatomy.physique,V=T.Vector3,{PI,cos,sin,max,min,abs,sqrt,exp}=Math,tau=2*PI;
  const clamp=x=>min(1,max(0,x)),G=(x,m,r)=>exp(-(((x-m)/r)**2));
  const skin=[250,193,158],navy=[26,46,79],ink=[19,31,57],ocean=[17,108,138],mint=[72,223,215];
  const white=[245,249,255],ice=[183,217,243],iris=[34,195,219],blue=[51,108,188],light=[96,159,226],dark=[24,54,114];
  function color(a,b,t){return a.map((x,i)=>x+(b[i]-x)*clamp(t))}
  function grid(id,title,n,h,point,shade,flip=false){
    const p=[],c=[],ix=[];
    for(let j=0;j<=h;j++)for(let i=0;i<=n;i++){
      const u=i/n,v=j/h,q=point(u,v);
      p.push(q.x,q.y,q.z);
      if(typeof shade==='function')c.push(...shade(u,v));
      if(i<n&&j<h){
        const a=j*(n+1)+i,b=a+1,d=b+n,e=d+1;
        if(flip)ix.push(a,d,b,b,d,e);else ix.push(a,b,d,b,e,d);
      }
    }
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.Float32BufferAttribute(p,3));mesh.setIndex(ix);
    S.fieldNormals(mesh);mesh.computeBoundingBox();
    const rgb=c.length?white:shade;
    return {p:{id:'look_'+id,kind:'skin',name:title,finish:{color:'#'+rgb.map(x=>Math.round(x).toString(16).padStart(2,'0')).join(''),metal:0,gloss:.2}},
      rgb,mesh,chart:{n,h},vertexRGB:c.length?Float32Array.from(c):undefined};
  }
  // The face is rigid in skull space. Keep one neutral mesh per head
  // size and adipose setting; re-pose only its positions and normals.
  let portrait;
  function face(body,model,doc){
    const key=[doc.values.head,P.settings(doc).fat,body.fast].join('/');
    if(portrait?.key!==key){
      const part={},local={rows:[null,part],fast:body.fast};
      sculpt(local,{frames:new Map([['skull',new T.Matrix4()]])},doc);
      portrait={key,head:part.mesh,rows:local.rows.slice(2)};
    }
    const f=model.frames.get('skull');
    body.rows[1].mesh=portrait.head.clone().applyMatrix4(f);body.rows[1].rgb=skin;
    for(const row of portrait.rows)body.rows.push({...row,mesh:row.mesh.clone().applyMatrix4(f)});
  }
  function sculpt(body,model,doc){
    const f=model.frames.get('skull'),scale=doc.values.head*.01,q=P.settings(doc);
    const round=q.fat*.19,wide=1+round/155;
    const at=(x,y,z)=>new V(x*scale,y*scale,z*scale).applyMatrix4(f);
    const add=(id,label,n,h,...args)=>body.rows.push(grid(id,label,body.fast?max(6,Math.ceil(n*.55)):n,
      body.fast?max(2,Math.ceil(h*.55)):h,...args));
    const line=[[-43,5,68,57],[-38,27,89,28],[-21,53,101,-10],[5,73,106,-60],[40,87,109,-97],
      [71,93,108,-110],[110,95,105,-111],[142,88,97,-101],[176,66,68,-78],[202,32,36,-46],[209,1,0,-2]];
    const head=y=>{
      let i=0;while(i<line.length-2&&line[i+1][0]<y)i++;
      const a=line[i],b=line[i+1],t=clamp((y-a[0])/(b[0]-a[0]));
      return a.map((v,k)=>v+(b[k]-v)*t);
    };
    function cheek(x,y){
      return 6*G(abs(x),45,21)*G(y,26,19)+12*G(x,0,9)*G(y,30,13)+4*G(x,0,10)*G(y,43,26)
        +4*G(x,0,24)*G(y,-8,18)-3.5*G(abs(x),36,23)*G(y,52,14);
    }
    function front(x,y){
      const [,r,a,b]=head(y),z=sqrt(max(0,1-(x/(wide*r))**2));
      return (a+b)/2+z*((a-b)/2+cheek(x,y));
    }
    const mask=body.rows[1],rings=[];
    const layers=body.fast?26:48,width=body.fast?36:64;
    for(let j=0;j<=layers;j++){
      const y=-43+252*j/layers,[,r,a,b]=head(y),ring=[];
      for(let i=0;i<width;i++){
        const x=r*wide*cos(tau*i/width),z=sin(tau*i/width);
        ring.push(at(x,y,(a+b)/2+z*((a-b)/2+(z>0?cheek(x,y):0))));
      }
      rings.push(ring);
    }
    mask.mesh=P.loft('head','顔',rings,skin).mesh;mask.rgb=skin;
    function stroke(id,label,x0,x1,curve,width,col,lift){
      add(id,label,26,3,(u,v)=>{
        const x=x0+u*(x1-x0),y=curve(u)+width*(v-.5)*(.15+.85*sin(u*PI)**.51);
        return at(x,y,front(x,y)+lift);
      },col,x1<x0);
    }
    function disk(id,title,x0,y0,w,h,d,col){
      add(id,title,32,8,(u,v)=>{
        const r=.01+.99*v,x=x0+w*cos(u*tau)*r,y=y0+h*sin(u*tau)*r;
        return at(x,y,front(x,y)+d+1.2*(1-r*r));
      },col,true);
    }
    for(const s of [-1,1]){
      const i=s>0?'L':'R';
      add('ear'+i,'耳',20,14,(u,v)=>at(s*(83*wide+13*cos(u*tau)*sin(v*PI)),27-23*cos(PI*v),10+15*sin(u*tau)*sin(v*PI)),skin,s>0);
      add('sclera'+i,'白目',28,12,(u,v)=>{
        const x=s*(15+45*u),y=48+4*u+(.7+sin(PI*u)**.64*16)*(v*2-1);
        return at(x,y,front(x,y)+2.3);
      },white,s<0);
      const x=s*37+3,y=51;
      disk('limbus'+i,'虹彩の縁',x,y,12.6,16.5,4.2,ink);
      disk('iris'+i,'青緑の虹彩',x,y-.5,10.8,14.9,5.6,(u,v)=>color(blue,[47,239,226],.46-.68*sin(tau*u)*v));
      disk('pupil'+i,'瞳孔',x+1,y+2,5.9,10,7.1,dark);
      disk('shine'+i,'瞳の反射',x-4,y+8,3.9,4.3,9.3,white);
      disk('spark'+i,'反射光',x+6,y-6,1.9,1.8,8.7,white);
      stroke('lid'+i,'上まぶた',14*s,65*s,u=>49+18*sin(u*PI)**.63+9*u**6,6.1,ink,8);
      stroke('rim'+i,'下まぶた',22*s,59*s,u=>40-8*sin(u*PI)**.8+6*u,1.7,[93,58,62],3.3);
      stroke('brow'+i,'眉',16*s,65*s,u=>78+5*sin(u*PI)-5*u,4.6,dark,2.5);
      stroke('blush'+i,'頬',43*s,66*s,u=>22+2*u,3.6,[244,148,134],1.7);
    }
    stroke('smile','口元',-16,16,u=>5-4.8*sin(PI*u)+u,2.5,[132,60,69],2.4);
    stroke('lip','下唇',-6,7,u=>-4-sin(PI*u),1.8,[246,158,148],1.8);
    // A bob with a raised crown, swept fringe, curved side locks and a
    // tapered nape. Each lock has its own ridge, edge shade and highlight.
    const hairPoint=(a,b,off=0)=>{
      const f=cos(a),k=1+.055*G(b,1.57,.4);
      return at((113*wide+off)*sin(a)*sin(b)*k,92+(136+off)*cos(b),
        -7+(132+off)*f*sin(b));
    };
    const limit=a=>2.81-1.25*clamp((cos(a)-.28)/.46);
    add('bob','青髪・後頭部',72,29,(u,v)=>{
      const a=(u-.5)*tau;return hairPoint(a,.002+(1-v)*limit(a));
    },(u,v)=>color(dark,light,.03+.9*v+.12*cos(tau*u*15)),false);
    let index=0;
    function lock(a,b,y0,y1,width,tint,rise=0){
      const beta=y=>Math.acos(max(-1,min(1,(y-92)/136)));
      add('strand'+index++,'青髪・毛束',10,20,(u,v)=>{
        const t=1-v,w=(.15+.85*sin(PI*(.14+.86*t))**.78)*(1-.82*t**6);
        const angle=a+(b-a)*t**1.28+(u-.5)*width*w;
        const lat=beta(y0)+(beta(y1)-beta(y0))*t;
        return hairPoint(angle,lat,2+rise+(6+3*sin(PI*t))*sin(PI*u)*w);
      },(u,v)=>color(color(dark,tint,.37+.56*v+.29*sin(PI*u)),ice,.48*G(v,.52+.05*sin(PI*u),.044)*sin(PI*u)));
    }
    for(const s of [-1,1]){
      for(let j=0;j<8;j++)lock(s*(1.02+j*.298),s*(.91+j*.289),201-j*2,j===0?-4:-19+(j%3)*9,.53,j%2?blue:light,1);
      lock(s*1.36,s*1.16,164,-20,.4,blue,6);
      lock(s*1.05,s*.85,192,20,.32,light,6);
    }
    lock(-.25,-.86,213,55,.65,blue,5);lock(-.25,-.52,218,83,.57,light,6);
    lock(-.15,.19,215,63,.6,blue,9);lock(.14,.63,221,76,.61,light,7);
    lock(.52,.88,209,45,.48,light,8);lock(-.54,-.04,197,57,.48,light,13);
  }
  function kit(id,t,angle,style){
    const side=abs(sin(angle)),front=sin(angle)>0;
    if(id==='torso'){
      const neck=1.113-(front?.11:.045)*side**4;
      if(t>neck)return skin;

      if(t>neck-.022||abs(t-.403)<.011||abs(t-.33)<.01)return mint;
      if(t>.95||t<.397&&t>.313)return ink;
      if(t>.43&&side<.27)return ocean;
      if(abs(t-.43)<.014)return ocean;
      return navy;
    }
    if(id.endsWith('thigh')){
      if(t>.67)return skin;
      if(abs(t-.639)<.017)return mint;
      if(t>.56)return ink;
      return cos(angle)>.95?ocean:navy;
    }
    if(id.endsWith('sole'))return white;
    if(id.endsWith('upper')&&t<.16)return t>.12?mint:navy;
    return skin;
  }
  function avatar(body,model,doc,cloth,dt){
    const opt=P.tissue(doc);
    for(const a of body.parts.values()){
      const {row,p,n,id}=a;
      row.rgb=skin;
      if(!row.times){if(id.endsWith('sole'))row.rgb=white;continue}
      row.vertexRGB=new Float32Array(p.length);
      const torso=id==='torso';
      for(const r of a.rings){
        const t=r.t;
        for(let j=0;j<n;j++){
          const k=3*(r.k+j),angle=tau*j/n;
          row.vertexRGB.set(kit(id,t,angle,opt.style),k);
          const raised=torso?(t<1.08?2:0):a.leg&&t<=.67?2:a.arm&&t<=.16?1.5:0;
          for(let i=k;i<k+3;i++)p[i]+=raised*a.normal[i];
        }
      }
      row.vertexRGB.set(row.vertexRGB.subarray(0,3),p.length-6);
      row.vertexRGB.set(row.vertexRGB.subarray(p.length-9,p.length-6),p.length-3);
      S.fieldNormals(row.mesh);row.mesh.computeBoundingBox();
    }
    face(body,model,doc);
    for(const {row} of body.parts.values()){
      if(row.vertexRGB)continue;
      const color='#'+row.rgb.map(x=>x.toString(16).padStart(2,'0')).join('');
      row.p={...row.p,finish:{...row.p.finish,color}};
    }
    if(opt.style==='dress')P.dress(body,model,doc,cloth,dt);
  }
  // Append the backing to its owning skin, retaining the original node IDs
  // in the GLB. There is no extra unclothed torso under the sports kit.
  function backing(body,guard,model,doc){
    for(const g of guard.pieces){
      const row=body.parts.get(g.owner).row,geo=row.mesh,extra=P.envelope.geometry(g);
      const v=geo.attributes.position.count,k=v*3,m=extra.attributes.position.array.length;
      const out=new T.BufferGeometry();
      for(const key of ['position','normal']){
        const arr=new Float32Array(k+m);
        arr.set(geo.attributes[key].array);arr.set(extra.attributes[key].array,k);
        out.setAttribute(key,new T.BufferAttribute(arr,3));
      }
      const a=geo.index.array,b=extra.index.array,idx=new Uint32Array(a.length+b.length);
      idx.set(a);
      for(let i=0;i<b.length;i++)idx[a.length+i]=v+b[i];
      out.setIndex(new T.BufferAttribute(idx,1));out.computeBoundingBox();row.mesh=out;
      if(row.vertexRGB){
        const rgb=new Float32Array(k+m);rgb.set(row.vertexRGB);
        for(let i=0;i<m;i+=3){
          const ring=Math.floor(i/(3*g.n)),y=(g.start+ring)*g.step;
          const t=g.owner==='torso'?y/doc.values.torso:g.id.endsWith('thigh')?-y/doc.values.thigh:
            g.id.endsWith('upper')?-y/doc.values.arm:2;
          const value=body.style==='form'?[87,177,200]:kit(g.owner,t,tau*(i/3%g.n)/g.n,body.style);
          rgb.set(value,k+i);
        }
        row.vertexRGB=rgb;
      }
    }
  }
  function stool(body,doc){
    const v=doc.values,q=P.settings(doc);
    const h=v.shin+.76*v.foot-87-q.fat*.52,center=-v.thigh+24;
    const radius=clamp((v.hips-145)/90)*36+125;
    const path=[[2,0],[132,0],[137,8],[126,16],[39,20],[25,44],[25,h-62],[44,h-41],
      [radius-7,h-39],[radius,h-33],[radius,h-9],[radius-9,h],[1,h]];
    body.rows.push(grid('stool','腰掛け',40,path.length-1,(u,t)=>{
      const [x,y]=path[Math.round(t*(path.length-1))];
      return new V(x*cos(u*tau),y,center+x*sin(u*tau));
    },(u,t)=>t>=.74?[67,151,171]:t>.56?[57,89,110]:[122,157,176],true));
  }
  Object.assign(P,{avatar,backing,grid,stool,colors:{skin,navy,ink,white,mint,ice,blue,ocean}});
})(AltSolid,THREE);
