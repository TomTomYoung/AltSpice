// Orthographic microscope. Both renderers use the same world coordinates.
(function(g,T,M){
  'use strict';
  const {sin,cos,abs,min,max,hypot}=Math, {A,B,N,clamp,ramp,sample}=M;
  const $=id=>document.getElementById(id);
  const dot=(p,i,v)=>p[i]*v[0]+p[i+1]*v[1]+p[i+2]*v[2];
  function makeView(mesh,refresh){
    const canvas=$('scene'), {pos,normal}=mesh;
    let {tris,pairs}=mesh, center=0, clip=0;
    const film=$('anatomy'),ink=film.getContext('2d');
    const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,preserveDrawingBuffer:true});
    let yaw=.15,pitch=.49,zoom=1,cut=false,drag=null,W,H,scale,d,up,right,pr,prevW,prevH;
    const heat=new Float32Array(N), centers=new Float32Array(tris.length), wires=new Float32Array(pairs.length/2*3);
    const coreHeat=new Float32Array(N);
    const ring=mesh.rings[41].ids;
    const section=new Float32Array(1024*18);
    const renderer=gl?webgl():cpu();
    function view(type){
      cut=type==='cut';zoom=1;
      [yaw,pitch]=cut?[1.26,.07]:type==='side'?[.15,.49]:type==='back'?[0,-Math.PI/2]:[0,Math.PI/2];
      document.querySelectorAll('[data-view]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.view===type));
      refresh();
    }
    function magnify(rate){zoom=clamp(rate?zoom*rate:1,.65,3.5);refresh();}
    document.querySelectorAll('[data-view]').forEach(el=>el.onclick=()=>view(el.dataset.view));
    $('minus').onclick=()=>magnify(.8);$('plus').onclick=()=>magnify(1.25);$('reset').onclick=()=>view('side');
    canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.001));};
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch];};
    canvas.onlostpointercapture=()=>{drag=null;};
    canvas.onpointermove=e=>{
      if(!drag)return;
      yaw=clamp(drag[2]-(e.clientX-drag[0])*.009,cut?.8:-1.57,1.57);
      pitch=drag[3]+(e.clientY-drag[1])*.011;
      if(!cut)document.querySelectorAll('[data-view]').forEach(el=>el.setAttribute('aria-pressed','false'));
      refresh();
    };
    function update(s,field){
      W=canvas.clientWidth;H=canvas.clientHeight;
      if(W<=46||H<=84)return;
      pr=min(2,devicePixelRatio||1);
      tris=s.net.tris;pairs=s.net.pairs;
      clip=s.late?.offset||0;
      center=cut?clip:clip/2;
      const cy=cos(yaw),sy=sin(yaw),cp=cos(pitch),sp=sin(pitch);
      d=[sy,-sp*cy,cp*cy];up=[0,cp,sp];right=[cy,sp*sy,-cp*sy];
      scale=min((W-46)/(cut?345:550+abs(clip)),(H-84)/198)*zoom;
      if(prevW!==W||prevH!==H){renderer.resize();prevW=W;prevH=H;}
      const bar=scale>3?20:scale<.72?100:50;
      $('ruler').style.width=bar*scale+'px';$('ruler').textContent=bar+' µm';
      for(const [id,factor] of [['anterior',-1],['posterior',1]]){
        const label=$(id),tx=W*.5+factor*(A*cy*scale+26);
        label.hidden=abs(clip)>1||cut||cy<.5||tx<16||tx>W-16;
        label.style.left=tx+'px';label.style.top=H/2+'px';
      }
      for(let i=0;i<N;i++){
        const x=50+pos[i*3]/5;
        if(s.late)heat[i]=s.paint[i];
        else if(field==='eve')heat[i]=x>=35.5&&x<=92.5?sample(s.e,x-35.5):-1;
        else heat[i]=sample(s.b,x)/1.34;
      }
      for(let i=0;i<s.count;i++){
        const x=50+s.core[i*3]/5;
        coreHeat[i]=s.t>=120?heat[i]:field==='bcd'?sample(s.b,x)/1.34:0;
      }
      if(cut)section.fill(0);
      if(cut&&s.late){
        let offset=0;
        FlySections.section(s.tissue,tris,clip,(y,z,Y,Z)=>{
          if(s.late.gap>0&&y>0&&abs(z)<s.late.gap/2)return;
          for(const [a,b,k] of [[y,z,0],[Y,Z,0],[Y,Z,1],[y,z,0],[Y,Z,1],[y,z,1]]){
            const shrink=1-k*s.h/(hypot(a,b)||1);
            section[offset++]=clip;section[offset++]=a*shrink;section[offset++]=b*shrink;
          }
        });
      }else if(cut){
        for(let i=0;i<ring.length;i++){
          if(s.skin&&!s.skin[ring[i]]){section.fill(0,i*18,i*18+18);continue;}
          const k=ring[i], l=ring[(i+1)%ring.length];
          for(let j=0;j<6;j++){
            const q=((j===1||j===2||j===4)?l:k)*3;
            const depth=(j===2||j===4||j===5)?Math.max(.9,s.wall[q/3]):0;
            const idx=18*i+3*j;
            section[idx]=clip;
            section[idx+1]=s.tissue[q+1]-depth*normal[q+1];
            section[idx+2]=s.tissue[q+2]-depth*normal[q+2];
          }
        }
      }
      if(s.t>=120){
        for(let k=0;k<tris.length;k+=3){
          const a=3*tris[k],b=3*tris[k+1],c=3*tris[k+2],p=s.tissue;
          for(let j=0;j<3;j++)centers[k+j]=(p[a+j]+p[b+j]+p[c+j])/3;
        }
        for(let k=0;k<pairs.length;k+=4){
          const a=3*pairs[k],b=3*pairs[k+1],idx=k*1.5;
          for(let j=0;j<3;j++){wires[idx+j]=centers[a+j];wires[idx+3+j]=centers[b+j];}
        }
      }
      renderer.paint(s,field);overlay(s);
    }
    // Project the anatomical curves with the same orthographic basis. Sort
    // segments back-to-front. Transparency deliberately exposes inner tracts.
    function overlay(s){
      if(film.width!==Math.round(W*pr)||film.height!==Math.round(H*pr)){
        film.width=W*pr;film.height=H*pr;
      }
      const a=ink,proj=p=>[W*.5+scale*(dot(p,0,right)-center*right[0]),H*.5-scale*dot(p,0,up),dot(p,0,d)];
      a.setTransform(pr,0,0,pr,0,0);a.clearRect(0,0,W,H);
      if(s.t<65&&!cut){
        a.strokeStyle='#8ce4e493';a.lineCap='round';a.lineWidth=1.1;
        for(let i=-4;i<=4;i++)for(let j=-2;j<=2;j++){
          const x=i*.19,y=j*.31;
          if(x*x+y*y>.84)continue;
          const amp=s.modeSpeed*6,dx=2*amp*x*(1-x*x-2*y*y),dy=-amp*y*(1-3*x*x-y*y);
          const b=proj([A*x,B*y,0]),e=proj([A*(x+dx),B*(y+dy),0]);
          if(hypot(e[0]-b[0],e[1]-b[1])<2)continue;
          const phi=Math.atan2(e[1]-b[1],e[0]-b[0]);
          a.beginPath();a.moveTo(b[0],b[1]);a.lineTo(e[0],e[1]);
          for(const h of [-.55,.55]){a.moveTo(e[0],e[1]);a.lineTo(e[0]-4*cos(phi+h),e[1]-4*sin(phi+h));}a.stroke();
        }
      }
      if(!s.late)return;
      const v=s.late;
      a.save();
      if(!cut){
        const origin=proj([0,0,0]);
        const rx=hypot(A*right[0],B*d[0])*scale,ry=B*scale;
        const aperture=.77*v.open;
        a.beginPath();
        a.ellipse(origin[0],origin[1],rx,ry,0,-Math.PI+aperture,Math.PI-aperture);
        a.strokeStyle='rgba(151,206,221,'+(.28+.56*v.open)+')';a.lineWidth=1.6;a.stroke();
        if(v.open>.02){
          for(const sign of [-1,1]){
            const ex=origin[0]-rx*cos(aperture),ey=origin[1]+sign*ry*sin(aperture);
            a.beginPath();a.moveTo(ex,ey);
            a.quadraticCurveTo(ex-rx*.10,ey+sign*ry*.19*v.open,ex-rx*.30,ey+sign*ry*.29*v.open);a.stroke();
          }
        }
        if(v.exit>.55){
          a.font='12px system-ui';a.fillStyle='#a8cbda';a.textAlign='center';
          a.fillText('卵殻',origin[0],origin[1]);
        }
      }
      // Outline the two actual sides of the dorsal mask on the projected
      // mesh. Only show the outline when looking at the dorsal surface.
      if(v.gap>0&&d[1]>.12&&!cut){
        const loop=s.dorsal.map(proj);
        if(loop.length>3){
          a.beginPath();for(const p of loop)a.lineTo(p[0],p[1]);a.closePath();
          a.globalAlpha=clamp((d[1]-.12)*2);a.strokeStyle='#94fbef';a.lineWidth=1.5;
          a.fillStyle='#040b16d9';a.fill();a.stroke();a.globalAlpha=1;
        }
      }
      if($('organs').checked&&!(d[1]>.96&&v.gap>0)){
        const list=[];
        for(const o of s.organs){
          if(o.mesh)continue;
          const rgb=[o.color>>16,(o.color>>8)&255,o.color&255];
          for(let j=1;j<o.path.length;j++){
            const p=o.path[j-1],q=o.path[j];if(cut&&q[0]>clip)continue;
            const A=proj(p),B=proj(q);
            list.push({A,B,rgb,o,z:(A[2]+B[2])*.5});
          }
        }
        FlySections.render(a,s,proj,cut,clip,pr);
        list.sort((a,b)=>a.z-b.z);
        a.lineCap='round';
        for(const {A,B,rgb,o} of list){
          const col='rgb('+rgb.join(',')+')';
          a.globalAlpha=o.opacity*.9;
          a.beginPath();a.moveTo(...A.slice(0,2));a.lineTo(...B.slice(0,2));
          a.lineWidth=max(1,o.width*scale);a.strokeStyle=col;a.stroke();
          a.lineWidth*=.40;a.globalAlpha*=.37;a.strokeStyle='#ffffff';a.stroke();
        }
      }
      a.restore();
    }
    function webgl(){
      const gpu=new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:true});
      const scene=new T.Scene(), cam=new T.OrthographicCamera(-1,1,1,-1,1,3000);
      const U={clipX:{value:0},fade:{value:1},slice:{value:0},dir:{value:new T.Vector3()},diam:{value:0},mature:{value:0},mem:{value:0},wall:{value:0}};
      const attr=(buf,a=3)=>new T.BufferAttribute(buf,a).setUsage(T.DynamicDrawUsage);
      const geom=new T.BufferGeometry();
      geom.setAttribute('position',attr(pos.slice()));geom.setIndex(new T.BufferAttribute(tris,1));
      geom.setAttribute('level',attr(heat,1));geom.computeVertexNormals();
      function object(type,geometry,vertex,fragment,order){
        const mat=new T.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,side:T.DoubleSide,
          vertexShader:'uniform vec3 dir; uniform float diam,mature,slice; varying float x,face,h; '+vertex,
          fragmentShader:'uniform float clipX,fade,slice,mem,mature,wall; varying float x,face,h; '+fragment});
        mat.forceSinglePass=true;
        const obj=new type(geometry,mat);obj.frustumCulled=false;obj.renderOrder=order;scene.add(obj);return obj;
      }
      object(T.Mesh,geom,`
        attribute float level; varying vec3 norm; void main(){
          x=position.x;h=level;norm=normal;face=dot(normal,dir);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,`
        varying vec3 norm;
        void main(){
          if(slice>.5 && x>clipX)discard;
          vec3 n=normalize(norm);float rim=pow(1.-abs(face),2.2);
          float shine=abs(dot(n,normalize(vec3(-.34,.76,.5))));
          float l=clamp(h*1.36,0.,1.);if(h<-.1&&fade<.1)discard;
          vec3 base=h<0.?vec3(.16,.24,.32):vec3(.07,.28,.36);
          vec3 glow=mix(vec3(.07,.8,.79),vec3(.72,1.,.82),l*l);
          vec3 rgb=mix(base,glow,l)*(.59+.35*shine)+vec3(.2,.4,.42)*rim;
          gl_FragColor=vec4(rgb,.13+.21*mature+rim*.42+l*.12);
        }`,0);
      const net=new T.BufferGeometry();net.setAttribute('position',attr(wires));
      const cells=object(T.LineSegments,net,`
        void main(){x=position.x;face=dot(normalize(position/vec3(62500.,7225.,7225.)),dir);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,`
        void main(){if(slice>.5&&x>clipX)discard;
          gl_FragColor=vec4(.56,.88,.91,mem*(.042+.31*max(0.,face)));
        }`,1);
      const cloud=new T.BufferGeometry();
      cloud.setAttribute('position',attr(pos.slice()));cloud.setAttribute('level',attr(coreHeat,1));
      object(T.Points,cloud,`
        attribute float level;
        void main(){
          x=position.x;h=level;
          face=dot(normalize(position/vec3(62500.,7225.,7225.)+vec3(.000001)),dir);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=diam;
        }`,`
        void main(){
          if(slice>.5&&x>clipX)discard;
          vec2 q=gl_PointCoord*2.-1.;float r=length(q);if(r>1.)discard;
          float z=sqrt(max(0.,1.-r*r*2.1));
          float k=max(0.,h);
          vec3 base=mix(vec3(.95,1.,.92),vec3(.16,.56,.66),mature);
          if(h<0.)base=mix(base,vec3(.43,.53,.66),mature);
          vec3 color=mix(base,vec3(.58,1.,.84),min(1.,k*1.85)*mature);
          float lit=.68+.38*z-.14*(q.x+q.y);
          float visibility=mix(1.,mix(.08,1.,smoothstep(-.22,.52,face)),mature*(1.-slice*.9));
          float opacity=.7*(1.-smoothstep(.45,.72,r))+.3*(1.-r);
          gl_FragColor=vec4(color*lit+vec3(.12)*z*z,opacity*visibility*fade);
        }`,2);
      const slab=new T.BufferGeometry();slab.setAttribute('position',attr(section));
      const rim=object(T.Mesh,slab,`
        void main(){
          float v=mod(float(gl_VertexID),6.);
          h=(v==2.||v>=4.)?1.:0.;
          face=(v==1.||v==2.||v==4.)?1.:0.;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,`
        void main(){
          vec3 col=mix(vec3(.28,.78,.79),vec3(.05,.20,.29),h);
          float border=smoothstep(.34,.5,abs(face-.5));
          col=mix(col,vec3(.70,.96,.93),border*.7);
          float radius=length(vec2((face-.5)*5.7,h*wall-(3.5+wall*.22)));
          col=mix(col,vec3(.87,1.,.95),1.-smoothstep(1.15,2.25,radius));
          gl_FragColor=vec4(col,.96);
        }`,3);
      return {resize(){gpu.setPixelRatio(pr);gpu.setSize(W,H,false);},paint(s,field){
        cam.left=-W/(2*scale);cam.right=-cam.left;cam.top=H/(2*scale);cam.bottom=-cam.top;
        cam.position.set(...d).multiplyScalar(1000);cam.position.x+=center;cam.up.set(...up);cam.lookAt(center,0,0);
        U.clipX.value=clip;U.fade.value=1-.93*ramp(s.t,240,485);
        if(geom.index.array!==tris){geom.index.array=tris;geom.index.needsUpdate=true;}cam.updateProjectionMatrix();
        U.dir.value.set(...d);U.slice.value=+cut;U.mature.value=ramp(s.t,60,83);U.mem.value=ramp(s.h,0,8)*(1-.78*ramp(s.t,245,500));
        U.diam.value=max(3,scale*(s.count<10?15:s.count<512?10:6.8))*pr;
        U.wall.value=s.h;
        geom.attributes.position.array.set(s.tissue);geom.attributes.position.needsUpdate=true;
        geom.attributes.level.needsUpdate=true;cloud.attributes.level.needsUpdate=true;
        rim.visible=cut;slab.attributes.position.needsUpdate=cut;
        if(s.t>=180||geom.userData.folded)geom.computeVertexNormals();
        geom.userData.folded=s.t>=180;
        cloud.attributes.position.array.set(s.core);cloud.attributes.position.needsUpdate=true;
        cloud.setDrawRange(0,s.count);
        cells.visible=s.h>0;net.attributes.position.needsUpdate=true;
        gpu.render(scene,cam);
      }};
    }
    function cpu(){
      const ctx=canvas.getContext('2d',{willReadFrequently:true}),x=(p,k)=>W/2+scale*(dot(p,k,right)-center*right[0]),y=(p,k)=>H/2-scale*dot(p,k,up);
      const gradient=ctx.createRadialGradient(0,0,0,0,0,1);
      gradient.addColorStop(0,'#102c3b');gradient.addColorStop(.85,'#153b4b');gradient.addColorStop(1,'#358184');
      return {resize(){canvas.width=W*pr;canvas.height=H*pr;ctx.setTransform(pr,0,0,pr,0,0);},
        paint(s){
          ctx.clearRect(0,0,W,H);
          if(!cut&&!s.late){
            ctx.save();ctx.translate(W/2,H/2);ctx.scale(hypot(A*right[0],B*d[0])*scale,B*scale);
            ctx.beginPath();ctx.arc(0,0,1,0,2*Math.PI);ctx.fillStyle=gradient;ctx.fill();ctx.restore();
          }
          if(s.h>0){
            ctx.beginPath();
            for(let i=0;i<wires.length;i+=6){
              if(cut?wires[i]>clip:dot(normal,pairs[i/6*4+2]*3,d)<0)continue;
              if(s.skin&&!s.skin[pairs[i/6*4+2]])continue;
              ctx.moveTo(x(wires,i),y(wires,i));ctx.lineTo(x(wires,i+3),y(wires,i+3));
            }
            ctx.strokeStyle='rgba(151,235,239,'+(.32*ramp(s.h,0,8))+')';ctx.lineWidth=.75;ctx.stroke();
          }
          const bins=Array.from({length:24},()=>new Path2D());
          const rad=max(1,scale*(s.count<10?5:s.count<512?3:2.1));
          for(let i=0;i<s.count*3;i+=3){
            if((cut&&s.core[i]>clip)||s.skin?.[i/3]===0)continue;
            const m=coreHeat[i/3], back=!cut&&s.t>58&&dot(s.core,i,d)<center*d[0];
            const bin=bins[(back?0:12)+(m<0?0:1+Math.round(clamp(m)*10))];
            const xx=x(s.core,i),yy=y(s.core,i);
            bin.moveTo(xx+rad,yy);bin.arc(xx,yy,rad,0,2*Math.PI);
          }
          bins.forEach((path,i)=>{
            const k=i%12,m=(k-1)/10;
            ctx.fillStyle=k===0?'#8194a9':'rgb('+(70+m*116)+','+(198+m*57)+','+(206+m*26)+')';
            ctx.globalAlpha=i<12?.18:s.t<58?1:k===0?.78:.46+.54*m;
            ctx.globalAlpha*=1-.76*ramp(s.t,245,480);ctx.fill(path);
          });
          ctx.globalAlpha=1;
          if(cut){
            ctx.fillStyle='#30888ddd';ctx.beginPath();
            for(let i=0;i<section.length;i+=9){
              ctx.moveTo(x(section,i),y(section,i));
              ctx.lineTo(x(section,i+3),y(section,i+3));
              ctx.lineTo(x(section,i+6),y(section,i+6));
              ctx.closePath();
            }
            ctx.fill();
            ctx.beginPath();
            for(let i=0;i<section.length;i+=18){
              ctx.moveTo(x(section,i),y(section,i));ctx.lineTo(x(section,i+15),y(section,i+15));
            }
            ctx.strokeStyle='#b6ffffbb';ctx.lineWidth=.8;ctx.stroke();
          }
        }};
    }
    return {update,view,hardware:!!gl};
  }
  g.FlyView=makeView;
})(globalThis,THREE,FlyModel);
