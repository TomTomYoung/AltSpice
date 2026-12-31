// Orthographic inspection. Indexed meshes, software Z-buffer with interpolated
// lighting and a part-ID buffer for picking, including offline systems without WebGL.
(function(S,T,C){
  'use strict';
  const V=T.Vector3;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  function view(choose){
    const $=id=>document.getElementById(id);
    const canvas=$('model'), ctx=canvas.getContext('2d'), svg=$('labels'), area=$('viewport');
    const camera=new T.OrthographicCamera();
    const center=new V(), size=new V();
    let surface,standing,force,dental,rows=[],active,reference,layer,skull=false,fibres=false,focus=false,solo=false,names=true,selected,zoom=1,yaw=0,pitch=0,drag;
    let elements,w,h,ratio,ids,depth,image,scale,transform,headInverse;
    // Screen pixels, independent of model units and of the render buffer resolution.
    let panX=0, panY=0, panMode=false;
    const pointers=new Map();
    function fit(){
      const bounds=new T.Box3();
      for(const r of rows) bounds.union(r.mesh.boundingBox);
      if(reference)bounds.union(reference.mesh.boundingBox);
      bounds.getCenter(center);
      bounds.getSize(size);
      // Use a common standing scale and floor when switching manikins.
      if(standing){
        const floor=Math.min(0,bounds.min.y),top=Math.max(2000,bounds.max.y);
        center.y=(floor+top)/2;size.y=top-floor;
        if(surface){center.x=center.z=0;size.x=2*Math.max(-bounds.min.x,bounds.max.x);size.z=2*Math.max(-bounds.min.z,bounds.max.z)}
      }
      if(surface?.impact){
        center.fromArray(surface.impact.center);size.fromArray(surface.impact.size);
      }
      if(force?.terminal&&!force.body){center.copy(force.center);size.copy(force.size)}
    }
    function update(model,selection,mode,detail,isolate=false,outline,showFibres=false,group=false,teeth,analysis,body){
      standing=body;surface=mode==='skin'?body:null;
      force=detail&&analysis;
      dental=detail&&(teeth||force);
      skull=detail&&group;
      if(skull)headInverse=model.frames.get('skull').clone().invert().elements;
      fibres=detail&&showFibres;
      reference=outline;
      solo=detail&&isolate||dental==='single';
      selected=selection;active=model.parts.get(selection);layer=mode;focus=detail;
      const related=new Set([selection]);
      if(dental){
        if(!solo){
          related.clear();
          for(const {p} of model.rows){
            if(p.tooth&&(dental==='upper'?p.tooth.upper:dental==='lower'?!p.tooth.upper:true))related.add(p.id);
            if(dental==='jaws'&&['jaw','Lmaxilla','Rmaxilla'].includes(p.id))related.add(p.id);
          }
        }
      }else if(skull){
        for(const {p} of model.rows)if(S.anatomy.skullBone(p)||p.tooth)related.add(p.id);
      }else if(detail&&!solo){
        if(active.p.kind==='muscle') {
          for(const a of active.p.path) if(a.on) related.add(a.on);
          if(fibres){
            const axes={upper:['humerus'],lower:['radius','ulna'],thigh:['femur','patella'],shin:['tibia','fibula']};
            for(const a of active.p.path){
              const frame=a.on?model.parts.get(a.on).p.frame:a.frame;
              for(const bone of axes[frame.slice(1)]||[])related.add(frame[0]+bone);
            }
          }
        }
        if(active.p.kind==='bone'){
          for(const r of model.rows) if(r.p.path.some(a=>a.on===selection)) related.add(r.p.id);
        }
      }
      rows=surface?.rows||model.rows.filter(({p})=>detail?related.has(p.id):
        mode==='both'||mode===p.kind||(mode!=='muscle'&&p.tooth)||(mode==='split'&&(p.kind==='bone'||p.side==='L')));
      if(force){
        rows=force.rows;
      }else if(dental&&solo){
        active={...active,mesh:active.dental.local,landmarks:active.dental.pins};
        rows=[active];
      }
      fit();
      draw();warm();
    }
    // Smooth only highlight normals within shallow neighbourhoods. Keep the
    // measured sections, sutures, bore edges and contact normals unchanged.
    const skullNormals=new WeakMap();
    function smoothPlate(mesh){
      if(skullNormals.has(mesh))return skullNormals.get(mesh);
      const src=mesh.attributes.normal.array,out=src.slice(),ix=mesh.index.array;
      for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
        const a=3*ix[i+j],b=3*ix[i+(j+1)%3];
        const cosine=src[a]*src[b]+src[a+1]*src[b+1]+src[a+2]*src[b+2];
        if(cosine<.83)continue;
        const w=(cosine-.83)*2.8;
        for(let k=0;k<3;k++){out[a+k]+=w*src[b+k];out[b+k]+=w*src[a+k]}
      }
      for(let i=0;i<out.length;i+=3){
        const d=Math.hypot(out[i],out[i+1],out[i+2])||1;
        out[i]/=d;out[i+1]/=d;out[i+2]/=d;
      }
      skullNormals.set(mesh,out);return out;
    }
    // Only the navigation pass uses these small vertex clusters. Never put a
    // preview mesh in model.rows: sectioning, contacts, FEM and exports use
    // the original indexed mesh, as does picking once movement stops.
    const far=new WeakMap(),near=new WeakMap();
    let bins=new Int32Array(0),slot=new Int32Array(0),accum=new Float32Array(0),faces=new Uint32Array(0);
    function preview(row,close){
      const {mesh,p}=row,src=mesh.attributes.position.array,ix=mesh.index.array;
      if(row.cellIds||row.vertexRGB||row.bias||ix.length<3600||!p.sculpt&&!p.tooth)return;
      const cache=close?near:far;
      if(cache.has(mesh))return cache.get(mesh);
      const normals=p.sculpt?.field?.atlas?smoothPlate(mesh):mesh.attributes.normal.array;
      const {min,max}=mesh.boundingBox,dx=max.x-min.x,dy=max.y-min.y,dz=max.z-min.z;
      const pitch=close?(p.tooth ? .96 : 2.1):(p.tooth ? 1.8 : 5.2);
      const step=Math.min(pitch,Math.max(dx,dy,dz)/(close?20:9));
      if(!step)return;
      const nx=Math.floor(dx/step)+1,plane=nx*(Math.floor(dy/step)+1),cells=plane*(Math.floor(dz/step)+1);
      if(cells>2000000)return;
      if(bins.length<cells)bins=new Int32Array(cells);else bins.fill(0,0,cells);
      if(slot.length<src.length/3)slot=new Int32Array(src.length/3);
      if(accum.length<src.length*3)accum=new Float32Array(src.length*3);
      if(faces.length<ix.length)faces=new Uint32Array(ix.length);
      const toothY=p.tooth?row.dental.local.attributes.position.array:null;
      let count=0;
      // Keep opposite sides of a thin plate separate using two normal groups.
      for(let i=0,j=0;i<src.length;i+=3,j++){
        const x=src[i],y=src[i+1],z=src[i+2],u=normals[i],v=normals[i+1],w=normals[i+2];
        const bin=Math.floor((x-min.x)/step)+nx*Math.floor((y-min.y)/step)+plane*Math.floor((z-min.z)/step);
        let k=bins[bin]-1;
        const split=k>=0&&accum[k+3]*u+accum[k+4]*v+accum[k+5]*w<0;
        if(split)k=accum[k+8]-1;
        if(k<0){
          k=9*count++;
          if(split)accum[bins[bin]-1+8]=k+1;else bins[bin]=k+1;
          accum[k]=x;accum[k+1]=y;accum[k+2]=z;
          accum[k+3]=u;accum[k+4]=v;accum[k+5]=w;
          accum[k+6]=1;accum[k+7]=toothY?toothY[i+1]:0;accum[k+8]=0;
        }else{
          accum[k]+=x;accum[k+1]+=y;accum[k+2]+=z;
          accum[k+3]+=u;accum[k+4]+=v;accum[k+5]+=w;
          accum[k+6]++;if(toothY)accum[k+7]+=toothY[i+1];
        }
        slot[j]=k/9;
      }
      let n=0;
      for(let j=0;j<ix.length;j+=3){
        const a=slot[ix[j]],b=slot[ix[j+1]],c=slot[ix[j+2]];
        if(a===b||b===c||c===a)continue;
        faces[n++]=a;faces[n++]=b;faces[n++]=c;
      }
      if(!n||n>ix.length*.82){cache.set(mesh,null);return}
      const pos=new Float32Array(3*count),normal=new Float32Array(3*count),level=toothY?new Float32Array(count):null;
      for(let k=0,j=0;j<count;j++,k+=9){
        const l=1/(Math.sqrt(accum[k+3]**2+accum[k+4]**2+accum[k+5]**2)||1);
        for(let t=0;t<3;t++){
          pos[j*3+t]=accum[k+t]/accum[k+6];
          normal[j*3+t]=accum[k+3+t]*l;
        }
        if(level)level[j]=accum[k+7]/accum[k+6];
      }
      const result={pos,normal,level,triangles:count<65536?new Uint16Array(faces.subarray(0,n)):faces.slice(0,n)};
      cache.set(mesh,result);
      return result;
    }
    function motionLOD(){
      return !surface&&!force&&!reference&&(skull||!focus||dental&&!solo)&&zoom<3;
    }
    let warmGeneration=0;
    function warm(){
      const job=++warmGeneration;
      if(live||!motionLOD()||!window.requestIdleCallback)return;
      const close=!!(skull||dental);
      let i=0;
      function chunk(deadline){
        if(warmGeneration!==job||!motionLOD())return;
        const start=performance.now();
        while(i<rows.length&&deadline.timeRemaining()>1&&performance.now()-start<6)preview(rows[i++],close);
        if(i<rows.length)requestIdleCallback(chunk);
      }
      requestIdleCallback(chunk);
    }
    let work=new Float32Array(0);
    function paint(row,id){
      const {mesh,p,rings,sides}=row, {position,normal}=mesh.attributes;
      // Cull only when the entire projected bounding box misses the viewport.
      if((zoom>1||panX||panY)&&mesh.boundingBox){
        const {min,max}=mesh.boundingBox,m=transform.elements;
        const x=(max.x+min.x)*.5,y=(max.y+min.y)*.5,z=(max.z+min.z)*.5;
        const a=max.x-x,b=max.y-y,c=max.z-z;
        for(let d=0;d<2;d++){
          const mid=m[d]*x+m[d+4]*y+m[d+8]*z+m[d+12];
          const radius=Math.abs(m[d])*a+Math.abs(m[d+4])*b+Math.abs(m[d+8])*c;
          if(Math.abs(mid)-radius>1.00001)return;
        }
      }
      const fast=interactive&&motionLOD()?preview(row,!!(skull||dental)):null;
      const a=fast?.pos||position.array, triangles=fast?.triangles||mesh.index.array;
      const n=fast?.normal||(p.sculpt?.field?.atlas&&!row.cellIds?smoothPlate(mesh):normal.array);
      if(work.length<a.length*2)work=new Float32Array(a.length*2);
      const lit=work,m=transform.elements,r=camera.matrixWorldInverse.elements;
      const socket=p.id==='sphenoid'||p.id==='ethmoid'||p.id==='vomer'||p.id.endsWith('concha');
      const toothY=p.tooth?row.dental.local.attributes.position.array:null;
      const pixel=image.data;
      const bone=p.kind==='bone', mark=p.id===selected;
      const base=row.rgb||(mark&&!solo&&!skull?[255,175,62]:p.tooth?[255,251,240]:bone?[237,224,196]:p.finish.color==='#c34a41'?[188,66,52]:[211,82,65]);
      // In a full-body frame most faces are subpixel. For those meshes
      // light a vertex only if one of its triangles wins a depth test.
      const deferred=!focus&&!force&&!interactive;
      for(let i=0,j=0;i<a.length;i+=3,j+=6){
        const x=a[i],y=a[i+1],z=a[i+2];
        lit[j]=(m[0]*x+m[4]*y+m[8]*z+m[12]+1)*w*.5;
        lit[j+1]=(1-(m[1]*x+m[5]*y+m[9]*z+m[13]))*h*.5;
        lit[j+2]=r[2]*x+r[6]*y+r[10]*z;
        if(deferred)lit[j+3]=NaN;
        else illuminate(j);
      }
      function illuminate(j){
        const i=j/2;
        const nx=n[i],ny=n[i+1],nz=n[i+2];
        const X=r[0]*nx+r[4]*ny+r[8]*nz,Y=r[1]*nx+r[5]*ny+r[9]*nz,Z=r[2]*nx+r[6]*ny+r[10]*nz;
        const light=surface&&surface.style!=='form'?.65+.36*Math.max(0,-.39*X+.54*Y+.75*Z):row.cellIds?(force.mode==='slice'?1:.83+.17*Math.max(0,Z)):.39+.64*Math.max(0,-.39*X+.54*Y+.75*Z)+.23*Math.max(0,X*.9+Y*.2-Z*.3);
        const gloss=Math.max(0,-.23*X+.31*Y+.92*Z),g3=gloss*gloss*gloss,g6=g3*g3;
        const shine=row.cellIds?0:(surface&&surface.style!=='form'?9:26)*g6*g6;
        const fade=row.muscle?(rings[Math.floor(i/3/sides)]?.fade??1):0;
        let shade=.39;
        if(skull&&p.id==='sphenoid'){
          const f=headInverse;
          const u=Math.abs(f[0]*a[i]+f[4]*a[i+1]+f[8]*a[i+2]+f[12])/p.sculpt.detail.scale;
          shade=.36+.56*clamp((u-33)/24,0,1);
        }
        const root=p.tooth?clamp(-(fast?fast.level[i/3]:toothY[i+1])/1.2,0,1):0;
        const grain=surface||force?1:bone?(socket&&!solo?shade:1):p.tooth?1:.97+.03*Math.cos(i*Math.PI/3);
        for(let k=0;k<3;k++) lit[j+3+k]=((1-fade)*((row.vertexRGB?.[i+k]??base[k])-root*(force?8:18+k*21))+fade*(231-k*15))*light*grain+shine;
      }
      for(let i=0;i<triangles.length;i+=3){
        const A=triangles[i]*6,B=triangles[i+1]*6,D=triangles[i+2]*6;
        const x=lit[A],y=lit[A+1],x1=lit[B],y1=lit[B+1],x2=lit[D],y2=lit[D+1];
        const dx=x1-x,dy=y1-y,ex=x2-x,ey=y2-y,det=dx*ey-dy*ex;
        if(det>=-1e-7) continue;
        const left=Math.max(0,Math.ceil(Math.min(x,x1,x2))),right=Math.min(w-1,Math.floor(Math.max(x,x1,x2)));
        if(left>right)continue;
        const top=Math.max(0,Math.ceil(Math.min(y,y1,y2))),bottom=Math.min(h-1,Math.floor(Math.max(y,y1,y2)));
        for(let py=top;py<=bottom;py++) for(let px=left;px<=right;px++){
          const b=((px-x)*ey-(py-y)*ex)/det,c=(dx*(py-y)-dy*(px-x))/det,f=1-b-c;
          if(b<-.00001||c<-.00001||f<-.00001)continue;
          const z=lit[A+2]*f+lit[B+2]*b+lit[D+2]*c, q=py*w+px;
          if(z+(row.bias||0)<depth[q])continue;
          depth[q]=z;
          ids[q]=id;
          if(row.cellIds)elements[q]=row.cellIds[i/3];
          if(deferred){
            if(Number.isNaN(lit[A+3]))illuminate(A);
            if(Number.isNaN(lit[B+3]))illuminate(B);
            if(Number.isNaN(lit[D+3]))illuminate(D);
          }
          const o=q*4;
          pixel[o]=lit[A+3]*f+lit[B+3]*b+lit[D+3]*c;
          pixel[o+1]=lit[A+4]*f+lit[B+4]*b+lit[D+4]*c;
          pixel[o+2]=lit[A+5]*f+lit[B+5]*b+lit[D+5]*c;
          pixel[o+3]=255;
        }
      }
    }
    // A small multi-radius depth filter separates the orbital rim, cheek arch
    // and temporal fossa. Keep the depth and picking buffers unmodified.
    function shadeRecesses(){
      const samples=[];
      for(const radius of dental?[.5,1.6,4]:[3,10,22]){
        const px=Math.max(2,Math.round(radius*scale*ratio));
        for(let i=0;i<8;i++){
          const a=(i+(radius===10?.5:0))*Math.PI/4;
          const dx=Math.round(px*Math.cos(a)),dy=Math.round(px*Math.sin(a));
          samples.push([dx,dy,dx+w*dy,radius]);
        }
      }
      const pixels=image.data;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const j=y*w+x;
        if(!ids[j])continue;
        let shadow=0;
        for(let i=0;i<samples.length;i++){
          const q=samples[i];
          if(x+q[0]<0||x+q[0]>=w||y+q[1]<0||y+q[1]>=h)continue;
          const diff=depth[j+q[2]]-depth[j];
          if(diff>q[3]*.5)shadow+=Math.min(1,diff/q[3]-.5);
        }
        const light=1-.033*shadow;
        for(let k=j*4;k<j*4+3;k++)pixels[k]*=light;
      }
    }
    let scheduled=0,wheelTimer=0,interactive=false,live=false,drawnWidth,drawnHeight;
    function schedule(){
      if(!scheduled)scheduled=requestAnimationFrame(()=>{scheduled=0;draw()});
    }
    function draw(){
      if(!rows.length)return;
      if(scheduled){cancelAnimationFrame(scheduled);scheduled=0}
      const width=area.clientWidth,height=area.clientHeight;
      if(!width||!height)return;
      drawnWidth=width;drawnHeight=height;
      interactive=!!(drag?.moved||wheelTimer||live);
      ratio=interactive?Math.min(1,Math.sqrt(520000/(width*height))):Math.min(2,Math.sqrt(2300000/(width*height)));
      const W=Math.round(width*ratio),H=Math.round(height*ratio);
      if(w!==W||h!==H){
        canvas.width=w=W;canvas.height=h=H;
        depth=new Float32Array(w*h);ids=new Uint16Array(w*h);image=ctx.createImageData(w,h);
      }
      ids.fill(0);depth.fill(-Infinity);image.data.fill(0);
      const alpha=yaw*Math.PI/180,beta=pitch*Math.PI/180;
      const horiz=Math.hypot(size.x,size.z),vert=standing&&Math.abs(beta)<.01?size.y:Math.hypot(size.y,size.z);
      scale=Math.min((height-18)/Math.max(1,focus?size.length():vert),
        width*(focus?.78:.83)/Math.max(1,focus?size.length():horiz))*zoom;
      if(solo||skull||dental){
        const dx=Math.abs(size.x*Math.cos(alpha))+Math.abs(size.z*Math.sin(alpha));
        const dz=Math.abs(size.z*Math.cos(alpha))+Math.abs(size.x*Math.sin(alpha));
        const dy=Math.abs(size.y*Math.cos(beta))+Math.abs(dz*Math.sin(beta));
        scale=Math.min(width*(names&&(!dental||solo)?.67:.92)/Math.max(.05,dx),(height-44)/Math.max(.05,dy))*zoom;
        if(force){
          const pad=height<430?108:188;
          scale=Math.min(width*.92/Math.max(.05,dx),Math.max(72,height-pad)/Math.max(.05,dy))*zoom;
        }
        if(skull){
          // Keep the same scale in every standard view, even while editing.
          const s=Math.max(size.x,size.y,size.z);
          scale=Math.min(width*(names?.67:.92),height-24)/s*zoom;
        }
      }
      Object.assign(camera,{
        left:(-width/2-panX)/scale, right:(width/2-panX)/scale,
        top:(height/2+panY)/scale, bottom:(-height/2+panY)/scale,
        near:1,far:20000
      });
      camera.position.set(Math.sin(alpha)*Math.cos(beta),Math.sin(beta),Math.cos(alpha)*Math.cos(beta))
        .multiplyScalar(9000).add(center);
      camera.lookAt(center);camera.updateProjectionMatrix();camera.updateMatrixWorld();
      transform=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      // Save the silhouette of the reference independently of visible and pickable parts.
      let mask;
      if(reference){
        paint(reference,1);mask=ids.slice();
        ids.fill(0);depth.fill(-Infinity);image.data.fill(0);
      }
      if(force?.fem&&(!elements||elements.length!==w*h))elements=new Uint32Array(w*h);
      rows.forEach((r,i)=>{
        if(fibres&&r===active)S.muscleLayers(r).forEach(layer=>paint(layer,i+1));
        else paint(r,i+1);
      });
      if((surface||skull||dental)&&!interactive)shadeRecesses();
      // Thin depth discontinuities separate adjacent bones and muscle bellies.
      for(let i=w+1;i<ids.length;i++) if(ids[i] &&
        ((ids[i]!==ids[i-1]&&ids[i-1])||(ids[i]!==ids[i-w]&&ids[i-w]))){
        for(let k=0;k<3;k++)image.data[i*4+k]*=.68;
      }
      if(mask){
        const d=Math.ceil(ratio);
        for(let y=d;y<h-d;y++)for(let i=y*w+d;i<(y+1)*w-d;i++){
          if(mask[i]&&(!mask[i-d]||!mask[i+d]||!mask[i-d*w]||!mask[i+d*w])){
            image.data.set([255,151,38,255],i*4);
          }
        }
      }
      ctx.putImageData(image,0,0);
      annotate(width,height);
      $('measure').textContent=surface?'直立時 約 '+(surface.height/10).toFixed(1)+' cm':force?.terminal?force.measure:reference?'橙線　初期輪郭':'表示 '+rows.length+' 点';
    }
    function annotate(W,H){
      svg.replaceChildren();svg.setAttribute('viewBox','0 0 '+W+' '+H);
      const short=H<410||W<480;
      function project(p){
        const q=p.clone().applyMatrix4(transform);
        return [(q.x+1)*W*.5,(1-q.y)*H*.5];
      }
      const add=(name,attrs)=>{const el=C.svg(name,attrs);svg.append(el);return el};
      const dot=(x,y,r,fill)=>add('circle',{cx:x,cy:y,r,fill,stroke:'#112638','stroke-width':1});
      if(surface?.impact?.annotate&&names)surface.impact.annotate({project,add,dot,W,H,short});
      if(standing){
        if(names&&Math.abs(pitch)<1){
          const x=short?38:56,ink='#93b7c9';
          for(let i=0;i<=200;i+=10){
            const y=project(new V(0,i*10,0))[1],major=i%50===0;
            if(y<4||y>H-4)continue;
            add('line',{x1:x,x2:x+(major?13:6),y1:y,y2:y,stroke:ink,opacity:major?.9:.48});
            if(major)add('text',{x:x-6,y:y+4,fill:ink,'text-anchor':'end','font-size':short?10:12}).textContent=i;
          }
          add('text',{x:x+17,y:14,fill:ink,'font-size':11}).textContent='cm';
        }
        return;
      }
      const visible=rows.includes(active);
      if(visible && !solo && active.p.kind==='muscle' && (focus || layer==='muscle')){
        add('polyline',{points:active.rings.map(r=>project(r.center).join(',')).join(' '),fill:'none',
          stroke:'#fff8dc','stroke-opacity':.82,'stroke-width':1.2,'stroke-dasharray':'4 3'});
        const ends=[active.points[0],active.points.at(-1)];
        ends.forEach((p,i)=>{
          const [x,y]=project(p),fill=i?'#ffd685':'#79f1da';
          if(x<0||x>W||y<0||y>H)return;
          dot(x,y,5,fill);
          if(focus) add('text',{x:clamp(x+11,6,W-34),y:clamp(y+4,14,H-4),fill,'font-size':13}).textContent=i?'停止':'起始';
        });
      }
      if(force?.terminal)return force.annotate({W,H,short,project,add,dot,names,scale});
      if(force){
        const {single,maximum,num}=force;
        const text=(x,y,t,anchor='middle',sz=12)=>{const el=add('text',{x,y,'text-anchor':anchor,'font-size':sz,fill:'#f3fafb'});el.textContent=t;return el};
        const Y=force.fem?(H<410?20:62):short?57:79,X=W/2;
        const unit=force.unit||(single?'膜の支持応力':'歯別荷重');
        const end=force.fem&&!single?maximum.toFixed(3)+'°':single?maximum.toFixed(3)+' MPa':maximum.toFixed(1)+' N';
        text(X-(short?39:62),Y,unit+'　0','end',short?10:12);
        text(X+(short?39:62),Y,end,'start',short?10:12);
        for(let i=0;i<50;i++)add('rect',{x:X+(i-25)*(short?1.3:2.2),y:Y-8,width:short?1.8:2.7,height:7,
          fill:'rgb('+S.bite.heat(i/49).join(',')+')'});
        if(force.fem)return S.fem.annotate(force,{project,add,dot,text,W,H,Y,short,names});
        if(names&&single){
          const layer=rows.at(-1),pos=layer.mesh.attributes.position;
          const v=new V();
          // Pick a visible lateral silhouette along the root, away from the crown.
          for(const [frac,sign,name] of [[.13,-1,'歯頸側'],[.5,1,'中央'],[.88,-1,'根尖側']]){
            const box=layer.mesh.boundingBox,level=box.max.y-(box.max.y-box.min.y)*frac;
            let best=-Infinity,point;
            for(let i=pos.count/2;i<pos.count;i++){
              if(Math.abs(pos.getY(i)-level)>.23)continue;
              const q=project(v.fromBufferAttribute(pos,i));
              if(sign*q[0]>best){best=sign*q[0];point=q}
            }
            if(!point)continue;
            const [x,y]=point,end=x+sign*(short?23:51),s=short?10:12;
            if(y<Y+9||y>H-45||end<30||end>W-30)continue;
            add('line',{x1:x,y1:y,x2:end,y2:y,stroke:'#d5f8ee'});
            dot(x,y,3,'#8eecd8');text(end+sign*4,y+4,name,sign<0?'end':'start',s);
          }
        }else if(names){
          const r=rows.find(r=>r.p.id==='tooth'+num);
          const [x,y]=project(r.mesh.boundingBox.getCenter(new V()));
          const mark=text(x,y+4,String(num));mark.dataset.part=r.p.id;
          if(force.mode==='joint')for(const m of force.pulls){
            const r=rows.find(r=>r.p.id===m.id),[a,b]=project(r.muscle.peak.center);
            text(a,b,m.f.toFixed(1)+' N','middle',short?10:13);
          }
        }
        return;
      }
      if(!names)return;
      if(solo){
        const groups=[[],[]];
        for(const {name,point} of active.landmarks||[]){
          const [x,y]=project(point);
          if(x<0||x>W||y<0||y>H)continue;
          groups[+(x>W/2)].push({name,x,y});
        }
        groups.forEach((list,side)=>{
          const spacing=short?20:26;
          let prev=-spacing;
          list.sort((a,b)=>a.y-b.y);
          list.forEach(({name,x,y},i)=>{
            const ty=clamp(y,Math.max(14,prev+spacing),H-12-(list.length-i-1)*spacing);
            prev=ty;
            const edge=side?W-10:10;
            const end=edge+(side?-1:1)*(name.length*(short?11:13)+8);
            const points=[[x,y],[x+(end-x)*.7,ty],[end,ty]];
            add('polyline',{points:points.map(p=>p.join(',')).join(' '),fill:'none',stroke:'#55cfbd','stroke-width':1.2});
            dot(x,y,3.6,'#74efda');
            const caption=add('text',{x:edge,y:ty+4,fill:'#dcf7fa','font-size':short?11:13,'text-anchor':side?'end':'start'});
            caption.textContent=name;caption.style.pointerEvents='none';
          });
        });
        return;
      }
      if(dental){
        // FDI labels in a single arch, anchored inside the visible silhouette.
        if(dental==='upper'||dental==='lower'){
          for(const r of rows){
            const p=r.dental.mat,q=new V(0,5,0).applyMatrix4(p),[x,y]=project(q);
            if(x<9||x>W-9||y<7||y>H-7)continue;
            const label=add('text',{x,y:y+4,'text-anchor':'middle','font-size':short?10:13,fill:'#fff'});
            label.dataset.part=r.p.id;label.textContent=r.p.tooth.number;
          }
        }
        return;
      }
      const rear=Math.cos(yaw*Math.PI/180)<0;
      const left=rear?(layer==='bone'?['occipital','Lscapula','Lhumerus','Lulna','Lpelvis','Lfemur','Lfibula','Ltars1']:
        ['Lsplenius','Ltrap','Ltriceps','Llat','Lgluteus','Lbifem','LgastroM']):layer==='muscle'?['Rscm','Rpec','Rbiceps','Rabs','Rrectus','Rtibialis']:
        ['frontal','Rclavicle','Rhumerus','Rradius','Rpelvis','Rfemur','Rtibia','Rtars0'];
      const right=rear?(layer==='muscle'||layer==='both'?['Rtrap','RdeltoidP','Rtriceps','RextU','Rgluteus','RsemiT','Rsoleus']:
        ['Rscapula','Rhumerus','Rulna','sacrum','Rfemur','Rtibia','Rtars1']):layer==='bone'?['Lscapula','sternum','Lrib6','Lulna','Lfinger2_0','Lpatella','Lfibula']:
        ['Lscm','Ldeltoid','Lbiceps','LflexR','Lrectus','LvastMed','Ltibialis'];
      const keys=skull?['frontal','Lparietal','Rparietal','jaw','Lzygomatic','Rzygomatic',
        'Lmaxilla','Rmaxilla','Ltemporal','Rtemporal','occipital','Lnasal','Rnasal','sphenoid']:focus?rows.map(r=>r.p.id).slice(0,10):[...left,...right];
      const groups=[[],[]];
      const pins=new Set();
      if(visible) keys.unshift(selected);
      for(const key of keys){
        const r=rows.find(row=>row.p.id===key);
        if(!r||pins.has(key))continue;
        // Anchor the leader to a visible pixel of this part, never to a hidden centreline.
        const [cx,cy]=project(r.rings[Math.floor(r.rings.length*.5)].center);
        const index=rows.indexOf(r)+1;
        let x=cx,y=cy,best=Infinity;
        const step=skull?2:1/ratio,reach=skull?clamp(scale*42,28,132):16;
        for(let b=-reach;b<=reach;b+=step) for(let a=-reach;a<=reach;a+=step){
          if(a*a+b*b>=best)continue;
          const xx=Math.floor((cx+a)*ratio),yy=Math.floor((cy+b)*ratio);
          if(xx>=0&&xx<w&&yy>=0&&yy<h&&ids[xx+yy*w]===index){x=cx+a;y=cy+b;best=a*a+b*b}
        }
        if(!Number.isFinite(best))continue;
        if(skull){
          // Ignore tiny slivers of a far-side bone seen through an aperture.
          const radius=Math.max(3,Math.floor(4*scale*ratio));
          const u=Math.round(x*ratio),v=Math.round(y*ratio);
          let count=0;
          for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)
            if(ids[(v+j*radius)*w+u+i*radius]===index)count++;
          if(count<4)continue;
        }
        if(x<4||x>W-4||y<0||y>H)continue;
        const side=x>W/2?1:0;
        const list=groups[side],minSpace=short?35:31;
        if(list.length>=(short?4:8)||list.some(l=>Math.abs(l.y-y)<minSpace))continue;
        if(focus && key===selected && r.p.kind==='muscle')continue;
        const bits=r.p.name.replace(/^[左右] /,'').split('・');
        const text=['足','手'].includes(bits[0])?bits[1]:bits[0];
        const edge=side?W-13:13, len=text.length*(short?10:12)+12;
        if(Math.abs(edge-x)<len+6 && key!==selected)continue;
        list.push({r,x,y,text,edge,len});pins.add(key);
      }
      groups.forEach((list,side)=>{
        for(const {r,x,y,text,edge,len} of list){
          const chosen=selected===r.p.id, color=chosen?'#ffd58c':'#d9e7ed';
          const end=edge+(side?-1:1)*len;
          const ty=clamp(y-10,13,H-6);
          add('polyline',{points:[[x,y],[x+(end-x)*.34,ty],[end,ty]].map(p=>p.join(',')).join(' '),
            fill:'none',stroke:chosen?'#efb35d':'#85a9bd','stroke-width':chosen?1.4:.9});
          dot(x,y,chosen?3.8:2.6,chosen?'#ffbf59':'#9ee4df');
          const el=add('text',{x:edge,y:ty+4,fill:color,'font-size':short?10.5:12.5,'text-anchor':side?'end':'start'});
          el.textContent=text;
          el.dataset.part=r.p.id;
        }
      });
    }
    function panTool(enabled){
      panMode=enabled;
      area.classList.toggle('pan',enabled);
      $('pan').setAttribute('aria-pressed',enabled);
      $('gestureHint').textContent=enabled
        ? 'ドラッグで平行移動 · 「移動」をもう一度押すと回転に戻ります'
        : '左ドラッグで回転 · 右ドラッグで平行移動 · ホイールで拡大縮小';
    }
    $('pan').onclick=()=>panTool(!panMode);
    const point=e=>{
      const box=area.getBoundingClientRect();
      return {x:e.clientX-box.left-box.width/2,y:e.clientY-box.top-box.height/2};
    };
    function pair(){
      const [a,b]=pointers.values();
      return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
    }
    function magnify(factor,anchor={x:0,y:0},to=anchor){
      const next=clamp(zoom*factor,.4,12);
      panX=to.x+(panX-anchor.x)*next/zoom;
      panY=to.y+(panY-anchor.y)*next/zoom;
      zoom=next;
    }
    // Keep a fast pan from suppressing the next mobile toolbar tap as a fling.
    area.addEventListener('touchmove', e=>{if(e.cancelable)e.preventDefault()}, {passive:false});
    area.oncontextmenu=e=>e.preventDefault();
    area.onauxclick=e=>e.preventDefault();
    area.onpointerdown=e=>{
      if(e.button>2||pointers.size>=2)return;
      // Resolve a pending wheel preview before picking a small feature.
      if(wheelTimer){clearTimeout(wheelTimer);wheelTimer=0;draw()}
      e.preventDefault();
      area.setPointerCapture(e.pointerId);
      const pos=point(e);
      pointers.set(e.pointerId,pos);
      if(pointers.size===2){
        drag={pair:pair(),moved:true};
        return;
      }
      const pan=panMode||e.button!==0||e.shiftKey;
      drag={...pos,pan,panX,panY,yaw,pitch,part:e.target.dataset.part,moved:false};
    };
    area.onpointermove=e=>{
      if(!pointers.has(e.pointerId))return;
      const pos=point(e);
      pointers.set(e.pointerId,pos);
      if(drag.pair){
        const next=pair();
        magnify(next.distance/drag.pair.distance,drag.pair,next);
        drag.pair=next;
      }else{
        const dx=pos.x-drag.x,dy=pos.y-drag.y;
        if(!drag.moved&&Math.hypot(dx,dy)<4)return;
        drag.moved=true;
        if(drag.pan){
          panX=drag.panX+dx;panY=drag.panY+dy;
        }else{
          yaw=drag.yaw-dx*.5;pitch=clamp(drag.pitch+dy*.45,-85,85);
        }
      }
      schedule();
    };
    function finish(e){
      if(!pointers.delete(e.pointerId))return;
      if(pointers.size){
        // Lifting one finger must not select a part or jump into orbit.
        drag={...pointers.values().next().value,pan:true,panX,panY,moved:true};
        return;
      }
      const pos=point(e);
      const click=e.type==='pointerup'&&!drag.moved&&!drag.pan&&Math.hypot(pos.x-drag.x,pos.y-drag.y)<4;
      const x=Math.floor((pos.x/area.clientWidth+.5)*w),y=Math.floor((pos.y/area.clientHeight+.5)*h);
      const hit=!surface&&(drag.part||rows[ids[y*w+x]-1]?.p.id);
      drag=null;
      if(click&&force?.fem&&rows[ids[y*w+x]-1]?.cellIds)force.probe(elements[y*w+x]);
      else if(click&&hit&&hit!==selected)choose(hit);
      else draw();
    }
    area.onpointerup=area.onpointercancel=area.onlostpointercapture=finish;
    area.addEventListener('wheel',e=>{
      e.preventDefault();
      if(drag)return;
      magnify(Math.exp(-e.deltaY*.0015),point(e));
      clearTimeout(wheelTimer);
      wheelTimer=setTimeout(()=>{wheelTimer=0;draw()},120);
      schedule();
    },{passive:false});
    $('in').onclick=()=>{magnify(1.3);draw()};
    $('out').onclick=()=>{magnify(1/1.3);draw()};
    $('names').onclick=()=>{names=!names;$('names').setAttribute('aria-pressed',names);draw()};
    document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{yaw=+b.dataset.view%360;pitch=b.dataset.pitch?89.999:0;draw()});
    new ResizeObserver(()=>{
      if(area.clientWidth!==drawnWidth||area.clientHeight!==drawnHeight)draw();
    }).observe(area);
    async function snapshot(){
      if(wheelTimer){clearTimeout(wheelTimer);wheelTimer=0}
      if(interactive||scheduled)draw();
      const out=document.createElement('canvas');out.width=w;out.height=h;
      const c=out.getContext('2d');c.fillStyle='#142b3e';c.fillRect(0,0,w,h);c.drawImage(canvas,0,0);
      const copy=svg.cloneNode(true);copy.setAttribute('width',w);copy.setAttribute('height',h);
      const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(copy));
      await img.decode();c.drawImage(img,0,0);
      return new Promise(resolve=>out.toBlob(resolve));
    }
    function resetFrame(){zoom=1;panX=panY=0}
    function portrait(){
      if(!surface)return;
      const head=rows.find(r=>r.p.id==='skin_head').mesh.boundingBox.getCenter(new V());
      yaw=0;pitch=0;resetFrame();draw();
      zoom=Math.min(6,area.clientWidth/(410*scale),area.clientHeight/(430*scale));
      panX=(center.x-head.x)*scale*zoom;panY=(head.y-center.y-31)*scale*zoom;
      draw();
    }
    return {update,portrait,snapshot,live(value){live=value;if(!value&&interactive)draw()},get rows(){return rows},fit:resetFrame,
      orient(a,b){resetFrame();yaw=a;pitch=b;panTool(false)},
      front(){resetFrame();yaw=pitch=0;panTool(false)}};
  }
  S.anatomy.view=view;
})(AltSolid,THREE,AltCAD);
