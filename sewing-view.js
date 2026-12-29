// WebGL preview uses the same scene units and seam-index pairs as the solver.
(function(root,T,B){
  'use strict';
  // Optional, local playback of previously simulated positions. Coordinates
  // are in half millimetres, with an escape for deltas outside a signed byte.
  function recording(body,m,outfit){
    const data=root.SewPlayback?.[body.name];
    if(!data||!body.motion||Object.entries(data.m).some(([k,v])=>k!=='level'&&m[k]!==v))return;
    const points=outfit.top.nodes.concat(outfit.skirt.nodes);
    const n=(body.vertices.length+points.length)*3;
    const raw=Uint8Array.from(atob(data.bin),c=>c.charCodeAt(0));
    const v=new DataView(raw.buffer);
    const count=data.hits.length;
    if(data.n!==n||count<2)return;
    const frames=new Float32Array(count*n);
    let p=0;
    for(let i=0;i<frames.length;i++){
      const delta=i>=n?v.getInt8(p++):-128;
      if(delta===-128){frames[i]=v.getInt16(p,true)*.5;p+=2;}
      else frames[i]=frames[i-n]+delta*.5;
    }
    let elapsed=0,hits=0,folds=0;
    const pose={elapsed:0,phase:0};
    function set(t){
      elapsed=t;
      const phase=t/body.motion.duration%1;
      const u=phase*count,i=Math.floor(u),s=u-i;
      pose.elapsed=t+data.phase*body.motion.duration;
      pose.phase=(phase+data.phase)%1;
      hits=data.hits[Math.round(u)%count];folds=data.folds?.[Math.round(u)%count]||0;
      const a=i*n,b=((i+1)%count)*n;
      let j=0;
      function next(){
        const k=j++;
        return frames[a+k]*(1-s)+frames[b+k]*s;
      }
      for(const r of outfit.vertices){r[0]=next();r[1]=next();r[2]=next();}
      for(const r of points){r.x=next();r.y=next();r.z=next();}
    }
    function resume(){
      const t=elapsed+body.motion.duration;
      set(t-1/120);
      for(const r of points){r.px=r.x;r.py=r.y;r.pz=r.z;}
      set(t);outfit.resume(pose.elapsed);
    }
    set(0);
    return {pose,advance(dt){set(elapsed+dt);},resume,get hits(){return hits;},get folds(){return folds;}};
  }
  function view(host,body,m,controls){
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    const canvas=renderer.domElement,scene=new T.Scene(),camera=new T.OrthographicCamera();
    host.replaceChildren(canvas);
    canvas.style.cssText='width:100%;height:100%;display:block;touch-action:none;cursor:grab';
    renderer.setPixelRatio(Math.min(2,window.devicePixelRatio));
    scene.background=new T.Color(0xe5edf0);
    scene.add(new T.HemisphereLight(0xfffaf4,0xb5cada,1.8));
    for(const [x,y,z,power] of [[-3,5,4,2.1],[2,2,-4,1.65],[3,2,2,.4]]){
      const light=new T.DirectionalLight(0xfff8ee,power);
      light.position.set(x,y,z);
      scene.add(light);
    }
    let yaw=.38,pitch=.105,zoom=1,drag=null,run=true,disposed=false;
    const geometry=new T.BufferGeometry();
    const raw=[],colors=[],color=new T.Color();
    // The original skirt form has a single pedestal extending to the
    // ground. Show its torso only when the trousers are on the leg guides.
    const bodyFaces=m.pants&&body.name==='トルソー'?
      body.faces.filter(f=>f.every(i=>body.vertices[i][1]>=body.belt)):body.faces;
    for(const face of bodyFaces){
      const y=face.map(i=>body.vertices[i][1]).reduce((a,b)=>a+b)/3;
      const hand=face.some(i=>(i>=49&&i<78)||(i>=143&&i<172));
      const head=face.some(i=>(i>=78&&i<105)||i>=172);

      const tint=body.name==='トルソー'?0x9daebc:
        y<body.belt*.1?0x243952:head?0xe4b596:0xdab090;
      color.setHex(tint);
      for(const i of face){
        raw.push(...body.vertices[i]);
        colors.push(color.r,color.g,color.b);
      }
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(raw,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    scene.add(new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.85})));
    const base=new T.Mesh(new T.CylinderGeometry(390,396,18,72),new T.MeshStandardMaterial({color:0xb3c6cd}));
    base.position.y=-11;
    scene.add(base);
    const disk=new T.Mesh(new T.RingGeometry(354,357,96),new T.MeshBasicMaterial({color:0x819aa6,side:T.DoubleSide}));
    disk.position.y=-1;disk.rotation.x=-Math.PI/2;scene.add(disk);
    const fabric=new T.MeshStandardMaterial({color:controls.color.value,side:T.DoubleSide,roughness:.74});
    const braid=new T.MeshStandardMaterial({color:0xeec174,side:T.DoubleSide});
    const belt=new T.MeshStandardMaterial({color:0x172f49,side:T.DoubleSide});
    const blouse=new T.MeshStandardMaterial({color:controls.shirtColor.value,side:T.DoubleSide,roughness:.8});
    let top,topMesh,topPosition,outfit,walking=!!body.motion;
    const runway=new T.GridHelper(4000,20,0x91a9b5,0xc5d3da);
    const floor=new T.Mesh(new T.PlaneGeometry(5000,5000),new T.MeshBasicMaterial({color:0xd5e1e6}));
    floor.rotation.x=-Math.PI/2;floor.position.y=-3;scene.add(runway,floor);
    const order=bodyFaces.flat();
    function gait(){
      controls.walk.textContent=walking?'立ち止まる':'歩行開始';
      controls.walk.setAttribute('aria-pressed',String(walking));
    }
    gait();
    let clip=null;
    function live(){
      if(clip){clip.resume();clip=null;}
      controls.mode.textContent='上下の布を計算中';
    }
    function integrate(wind=0){
      outfit.step(wind,walking,Number(controls.speed.value),controls.contact.checked,controls.self.checked);
    }
    let sim,cloth,position,stitches,frame,previous=0,carry=0,windTime=0,stopAt=0;
    function updateCamera(){
      const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight),ratio=w/h;
      const half=Math.max(body.height*.555,680/ratio)/zoom;
      camera.left=-half*ratio;camera.right=-camera.left;
      camera.top=half;camera.bottom=-half;
      camera.near=5;camera.far=8500;
      camera.updateProjectionMatrix();
      const centre=body.height*.49+(body.belt-m.length*.5-body.height*.49)*Math.min(1,zoom-1);
      camera.position.set(3500*Math.sin(yaw)*Math.cos(pitch),centre+3500*Math.sin(pitch),3500*Math.cos(yaw)*Math.cos(pitch));
      camera.lookAt(0,centre,0);
      renderer.setSize(w,h,false);
    }
    const resize=new ResizeObserver(()=>{if(!disposed){updateCamera();paint();}});
    resize.observe(host);
    function paint(){
      if(!sim||disposed)return;
      const posed=clip?.pose||outfit.pose;
      runway.visible=floor.visible=!!posed;
      disk.visible=base.visible=!posed;
      if(posed)runway.position.z=-((posed.elapsed*body.belt*1.14)%200);
      const attr=geometry.attributes.position;
      for(let i=0;i<order.length;i++)attr.setXYZ(i,...outfit.vertices[order[i]]);
      attr.needsUpdate=true;geometry.computeVertexNormals();
      const a=position.array;
      sim.nodes.forEach((v,i)=>{a[i*3]=v.x;a[i*3+1]=v.y;a[i*3+2]=v.z;});
      position.needsUpdate=true;
      cloth.geometry.computeVertexNormals();
      top.nodes.forEach((p,i)=>topPosition.setXYZ(i,p.x,p.y,p.z));
      topPosition.needsUpdate=true;
      topMesh.geometry.computeVertexNormals();
      stitches.visible=controls.wire.checked;
      renderer.render(scene,camera);
      const contact=(controls.contact.checked?'　上下の接触 '+(clip?clip.hits:outfit.contacts)+' 点':'　上下衝突オフ')+
        (controls.self.checked?'　自己接触 '+(clip?clip.folds:outfit.folds)+' 件':'　自己衝突オフ');
      if(clip){
        controls.status.textContent='歩行 '+Math.round(clip.pose.phase*100)+'%'+contact+'　綿';
        controls.status.classList.remove('error');
        return;
      }
      const s=sim.stats();
      controls.status.textContent=(s.time<.52?(sim.pants?'着装中':'縫合中'):posed?'歩行 '+Math.round(posed.phase*100)+'%':'着装')+'　脇の隙間 '+s.seam.toFixed(1)+
        ' mm　'+(sim.pants?'ズボン':'スカート')+'最大伸び '+(100*s.peak).toFixed(1)+'%　'+s.time.toFixed(2)+' 秒'+contact;
      controls.status.classList.toggle('error',s.time>.75&&s.peak>.18);
    }
    function start(settle,preview=false){
      if(cloth){
        scene.remove(cloth,stitches,topMesh);topMesh.geometry.dispose();
        cloth.geometry.dispose();stitches.geometry.dispose();stitches.material.dispose();
      }
      if(settle)walking=false;
      gait();
      outfit=SewWalk.outfit(body,m,controls.fabric.value);
      sim=outfit.skirt;top=outfit.top;
      clip=preview&&walking&&controls.self.checked&&controls.contact.checked&&controls.fabric.value==='cotton'?recording(body,m,outfit):null;
      controls.mode.textContent=clip?'計算済みの歩行を再生':'上下の布を計算中';
      const shirt=new T.BufferGeometry();
      topPosition=new T.BufferAttribute(new Float32Array(3*top.nodes.length),3);
      shirt.setAttribute('position',topPosition);
      const groupsTop=[[],[]];
      top.faces.forEach((face,i)=>{
        const row=Math.floor(i/(top.cols*2))%top.rows;
        groupsTop[top.trim?top.trim[i]:row===top.rows-1?1:0].push(...face);
      });
      shirt.setIndex(groupsTop.flat());
      shirt.addGroup(0,groupsTop[0].length,0);shirt.addGroup(groupsTop[0].length,groupsTop[1].length,1);
      topMesh=new T.Mesh(shirt,[blouse,braid]);
      topMesh.frustumCulled=false;scene.add(topMesh);
      const g=new T.BufferGeometry();
      position=new T.BufferAttribute(new Float32Array(3*sim.nodes.length),3);
      g.setAttribute('position',position);
      const idx=[],last=sim.rows-1;
      // Keep one draw group for each colour, with the same vertices at material boundaries.
      const groups=[[],[],[]];
      sim.faces.forEach((f,i)=>{
        const row=Math.floor(i/(2*sim.cols))%sim.rows;
        groups[sim.trim?sim.trim[i]:row===0?1:row===last?2:0].push(...f);
      });
      groups.forEach((ids,i)=>{g.addGroup(idx.length,ids.length,i);idx.push(...ids);});
      g.setIndex(idx);
      cloth=new T.Mesh(g,[fabric,belt,braid]);
      cloth.frustumCulled=false;
      const lineGeom=new T.BufferGeometry();
      lineGeom.setAttribute('position',position);
      const indices=[],stride=sim.cols+1,count=stride*(sim.rows+1);
      for(const off of [0,count]) for(const i of [0,sim.cols]){
        for(let j=0;j<sim.rows;j++) indices.push(off+i+j*stride,off+i+(j+1)*stride);
      }
      lineGeom.setIndex(sim.wire||indices);
      stitches=new T.LineSegments(lineGeom,new T.LineBasicMaterial({color:0xffdd95}));
      stitches.frustumCulled=false;scene.add(cloth,stitches);
      if(settle) for(let i=0;i<180;i++) integrate();
      carry=windTime=previous=0;
      stopAt=180;
      run=!settle;
      controls.pause.textContent=run?'一時停止':'再生';
      paint();
    }
    function tick(now){
      if(disposed) return;
      frame=requestAnimationFrame(tick);
      if(run&&clip){
        clip.advance(Math.min(.12,(now-(previous||now))/1000)*Number(controls.speed.value));paint();
      }else if(run){
        carry+=Math.min(.045,(now-(previous||now))/1000);
        let dirty=false;
        while(carry>=1/120){
          integrate(windTime>0?3200:0);
          if(!walking&&--stopAt===0){run=false;controls.pause.textContent='再生';dirty=true;carry=0;break;}
          windTime-=1/120;
          carry-=1/120;dirty=true;
        }
        if(dirty) paint();
      }
      previous=now;
    }
    canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);};
    canvas.onlostpointercapture=()=>drag=null;
    canvas.onpointermove=e=>{
      if(!drag) return;
      yaw-=(e.clientX-drag[0])*.012;
      pitch=Math.max(-.9,Math.min(.9,pitch+(e.clientY-drag[1])*.01));
      drag=[e.clientX,e.clientY];updateCamera();paint();
    };
    canvas.onwheel=e=>{
      e.preventDefault();zoom=Math.max(1,Math.min(4,zoom*Math.exp(-e.deltaY*.0015)));updateCamera();paint();
    };
    controls.pause.onclick=()=>{
      if(!run&&!stopAt) stopAt=180;
      run=!run;controls.pause.textContent=run?'一時停止':'再生';
    };
    controls.profile.onclick=()=>{yaw=Math.PI/2;pitch=.03;updateCamera();paint();};
    controls.walk.onclick=()=>{
      if(!body.motion)return;
      live();walking=!walking;run=true;stopAt=150;controls.pause.textContent='一時停止';gait();
    };
    controls.replay.onclick=()=>start(false);
    controls.settle.onclick=()=>start(true);
    controls.self.onchange=controls.contact.onchange=()=>{live();paint();};
    controls.wind.onclick=()=>{live();windTime=.52;stopAt=240;run=true;controls.pause.textContent='一時停止';};
    controls.zoom.onclick=()=>{
      zoom=zoom===1?Math.min(4,body.height*.75/m.length):1;
      controls.zoom.textContent=zoom===1?'腰を拡大':'全身';updateCamera();paint();
    };
    controls.front.onclick=()=>{yaw=pitch=0;updateCamera();paint();};
    controls.fabric.onchange=()=>start(false);
    controls.color.oninput=()=>{fabric.color.set(controls.color.value);paint();};
    controls.shirtColor.oninput=()=>{blouse.color.set(controls.shirtColor.value);paint();};
    controls.wire.onchange=()=>{blouse.wireframe=fabric.wireframe=controls.wire.checked;paint();};
    blouse.wireframe=fabric.wireframe=controls.wire.checked;
    updateCamera();start(false,true);frame=requestAnimationFrame(tick);
    return {
      exportOBJ(){
        const lines=['# AltSpice, metres, Y up','o Body'];
        const v=p=>lines.push('v '+p.map(x=>(x/1000).toFixed(8)).join(' '));
        const f=(tri,off)=>lines.push('f '+tri.map(i=>i+off+1).join(' '));
        outfit.vertices.forEach(v);
        bodyFaces.forEach(tri=>f(tri,0));
        lines.push(sim.pants?'o Trousers':'o Skirt');
        sim.nodes.forEach(a=>v([a.x,a.y,a.z]));
        sim.faces.forEach(tri=>f(tri,body.vertices.length));
        lines.push('o Top');
        top.nodes.forEach(a=>v([a.x,a.y,a.z]));
        top.faces.forEach(tri=>f(tri,body.vertices.length+sim.nodes.length));
        return lines.join('\n')+'\n';
      },
      close(){
        disposed=true;cancelAnimationFrame(frame);resize.disconnect();
        scene.traverse(o=>{
          if(o.geometry) o.geometry.dispose();
          if(o.material) [o.material].flat().forEach(x=>x.dispose());
        });
        renderer.dispose();renderer.forceContextLoss();canvas.remove();
        for(const el of Object.values(controls)) el.onclick=el.onchange=el.oninput=null;
      }
    };
  }
  root.SewView=view;
})(globalThis,THREE,AltCloth);
