// Only the LH-187 game GLBs are supported. No external resources or decoding plugins.
(function(root,T,C){
  'use strict';
  const {check}=C;
  function readGLB(buffer,name){
    const data=new DataView(buffer),u=i=>data.getUint32(i,true);
    check(buffer.byteLength<=2000000&&u(0)===0x46546c67&&u(4)===2&&u(8)===buffer.byteLength&&u(16)===0x4e4f534a);
    const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,u(12))));
    const start=28+u(12);
    check(u(start-4)===0x004e4942&&doc.nodes.length===49);
    function read(i,type,n,max=1200){
      const a=doc.accessors[i],v=doc.bufferViews[a.bufferView],N={SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[type];
      const Typed={5121:Uint8Array,5123:Uint16Array,5126:Float32Array}[a.componentType];
      check(a.type===type&&a.count>0&&a.count<=max&&(!n||a.count===n)&&Typed&&v.buffer===0&&!v.byteStride);
      const ar=new Typed(buffer,start+(v.byteOffset||0)+(a.byteOffset||0),a.count*N);
      check(ar.every(x=>Number.isFinite(x)&&Math.abs(x)<10000));
      return ar;
    }
    const primitive=doc.meshes[0].primitives[0],a=primitive.attributes,skin=doc.skins[0];
    const xyz=read(a.POSITION,'VEC3',187),bones=read(a.JOINTS_0,'VEC4',187),weights=read(a.WEIGHTS_0,'VEC4',187);
    const indices=read(primitive.indices,'SCALAR',1110);
    const ib=read(skin.inverseBindMatrices,'MAT4',48);
    check(skin.joints.length===48&&bones.every(i=>i>=0&&i<48&&Number.isInteger(i))&&weights.every(x=>x>=0&&x<=1));
    const obj=[];
    for(let i=0;i<xyz.length;i+=3)obj.push('v '+xyz[i]+' '+xyz[i+1]+' '+xyz[i+2]);
    for(let i=0;i<indices.length;i+=3)obj.push('f '+(indices[i]+1)+' '+(indices[i+1]+1)+' '+(indices[i+2]+1));
    const body=AltCloth.readLH(obj.join('\n'),name);
    const walk=doc.animations.find(a=>a.name==='Walk');
    check(walk&&walk.channels.length<=64,'Walk データがありません。');
    const joints=skin.joints.map((i,j)=>{
      const n=doc.nodes[i];
      check(i===j&&n.translation?.length===3&&n.translation.every(Number.isFinite));
      return {p:new T.Vector3().fromArray(n.translation),q:new T.Quaternion(),world:new T.Matrix4(),
        bind:new T.Matrix4().fromArray(ib,16*j),matrix:new T.Matrix4(),parent:-1};
    });
    for(let i=0;i<48;i++)for(const j of doc.nodes[i].children||[]){
      check(j>i&&j<48);joints[j].parent=i;
    }
    const channels=walk.channels.map(ch=>{
      const sampler=walk.samplers[ch.sampler],rot=ch.target.path==='rotation';
      const times=read(sampler.input,'SCALAR',0,180);
      check((rot||ch.target.path==='translation')&&sampler.interpolation==='LINEAR'&&times.length>=2&&times.at(-1)>0);
      return {joint:joints[ch.target.node],rot,times,values:read(sampler.output,rot?'VEC4':'VEC3',times.length)};
    });
    const duration=Math.max(...channels.map(c=>c.times.at(-1)));
    check(duration>.4&&duration<2);
    const one=new T.Vector3(1,1,1),p=new T.Vector3(),q=new T.Quaternion();
    function sample(time){
      for(const {joint,rot,times,values} of channels){
        let k=1;while(k<times.length-1&&times[k]<time)k++;
        const t=Math.min(1,(time-times[k-1])/(times[k]-times[k-1]));
        if(rot)joint.q.fromArray(values,4*k-4).slerp(q.fromArray(values,4*k),t);
        else joint.p.fromArray(values,3*k-3).lerp(p.fromArray(values,3*k),t);
      }
      for(const j of joints){
        j.world.compose(j.p,j.q,one);
        if(j.parent>=0) j.world.premultiply(joints[j.parent].world);
        j.matrix.multiplyMatrices(j.world,j.bind);
      }
      const points=new Float32Array(xyz.length);
      for(let i=0;i<187;i++)for(let k=0;k<4;k++){
        const index=4*i+k,w=weights[index]*1000;
        if(w){
          p.fromArray(xyz,3*i).applyMatrix4(joints[bones[index]].matrix);
          points[3*i]+=w*p.x;points[3*i+1]+=w*p.y;points[3*i+2]+=w*p.z;
        }
      }
      return points;
    }
    const frames=Array.from({length:60},(_,i)=>sample(i*duration/60));
    body.motion={duration,frames};
    return body;
  }
  // Time is accumulated separately from the cloth clock. Both shoulders and the
  // waistband follow the skinned model. All other vertices keep their inertia.
  function player(body,top){
    const rest=body.vertices,vertices=rest.map(p=>p.slice());
    const motion=body.motion;
    let elapsed=0,blend=0;
    const clamp=x=>Math.min(1,Math.max(0,x));
    function frame(i,j){
      const r=rest[i],l=rest[j],a=vertices[i],b=vertices[j];
      const x=a[0]-b[0],z=a[2]-b[2],norm=Math.hypot(x,z)||1;
      return {x:(a[0]+b[0]-r[0]-l[0])/2,y:(a[1]+b[1]-r[1]-l[1])/2,
        z:(a[2]+b[2]-r[2]-l[2])/2,c:x/norm,s:z/norm,roll:(a[1]-b[1])/norm};
    }
    let hip=frame(27,128),shoulder=frame(37,134),envelope,upperSkin;
    const k=(top.level-body.belt)||1;
    function poseAt(a){
      const t=a.follow;
      const c=hip.c+t*(shoulder.c-hip.c),s=hip.s+t*(shoulder.s-hip.s);
      a.dx=hip.x+t*(shoulder.x-hip.x);a.dy=hip.y+t*(shoulder.y-hip.y);
      a.dz=hip.z+t*(shoulder.z-hip.z);a.spin=s;a.cos=c;
      a.roll=hip.roll+t*(shoulder.roll-hip.roll);
      a.tx=a.dx+c*a.ax-s*a.az;
      a.ty=a.ay+a.dy+a.roll*a.ax;
      a.tz=a.dz+s*a.ax+c*a.az;
    }
    for(const a of top.nodes)a.follow=clamp((a.ay-body.belt)/k);
    function push(a,upper){
      const x=a.x-a.dx,z=a.z-a.dz,c=a.cos,s=a.spin;
      a.x=c*x+s*z;a.z=c*z-s*x;a.y-=a.dy+a.roll*a.x;
      top.surface(a,upper);
      const u=a.x,w=a.z;
      a.x=c*u-s*w+a.dx;a.z=c*w+s*u+a.dz;a.y+=a.dy+a.roll*u;
      if(a.j>=5)upperSkin(a,upper);
    }
    const pose={vertices,target:poseAt,surface:push,
      anchor(a,gap){
        a.x=hip.x+a.ax*hip.c-a.az*hip.s;
        a.y=body.belt+hip.y+hip.roll*a.ax;
        a.z=hip.z+a.az*hip.c+a.ax*hip.s+a.side*gap;
      },
      lower(a){envelope(a,0);},
      get height(){return body.belt+hip.y+Math.abs(hip.roll)*180;},
      get phase(){return elapsed/motion.duration%1;},
      get elapsed(){return elapsed;}
    };
    function advance(dt,moving){
      if(!motion||(!moving&&blend<=0))return null;
      const delta=dt/.32;
      blend=clamp(blend+(moving?delta:-delta));
      const mix=blend*blend*(3-2*blend);
      elapsed+=dt*mix;
      const index=pose.phase*motion.frames.length,i=Math.floor(index),f=index-i;
      const a=motion.frames[i],b=motion.frames[(i+1)%motion.frames.length];
      for(let j=0;j<vertices.length;j++){
        const p=vertices[j],base=rest[j];
        for(let l=0;l<3;l++){
          const z=3*j+l;
          p[l]=base[l]+mix*(a[z]+f*(b[z]-a[z])-base[l]);
        }
      }
      hip=frame(27,128);shoulder=frame(37,134);
      upperSkin=SewTop.collider(vertices,body,top.level);
      envelope=SewTop.collider(vertices,body,body.belt+105,true);
      return pose;
    }
    return {advance,vertices,pose,resume(t){elapsed=t;blend=1;}};
  }
  // The top is the outer shell. Each horizontal slab of skirt particles
  // forms a 32-plane convex proxy. The vertical overlap covers one row
  // of triangles plus the uncertainty from rounding to the nearest slab.
  function layers(top,skirt){
    const count=32,h=10;
    const nx=Float64Array.from({length:count},(_,i)=>Math.cos(i*2*Math.PI/count));
    const nz=Float64Array.from({length:count},(_,i)=>Math.sin(i*2*Math.PI/count));
    let supports=new Float64Array(0),owners=new Int32Array(0);
    const reaction=new Float64Array(3*skirt.nodes.length);
    return function solve(){
      let low=Infinity,high=-Infinity;
      for(const p of top.nodes)low=Math.min(low,p.y);
      for(const p of skirt.nodes)high=Math.max(high,p.y);
      const rows=Math.ceil((high-low+30)/h)+1;
      if(rows<=0)return 0;
      if(supports.length<rows*count){
        supports=new Float64Array((rows+8)*count);owners=new Int32Array(supports.length);
      }
      supports.fill(-Infinity,0,rows*count);
      reaction.fill(0);
      for(let i=0;i<skirt.nodes.length;i++){
        const p=skirt.nodes[i];
        const first=Math.max(0,Math.ceil((p.y-low-26)/h));
        const last=Math.min(rows-1,Math.floor((p.y-low+26)/h));
        if(last<first)continue;
        for(let j=0;j<count;j++){
          const d=p.x*nx[j]+p.z*nz[j];
          for(let r=first*count+j;r<=last*count+j;r+=count){
            if(d>supports[r]){supports[r]=d;owners[r]=i;}
          }
        }
      }
      let contacts=0;
      for(const p of top.nodes){
        if(!p.w)continue;
        const offset=Math.round((p.y-low)/h)*count;
        if(offset>=rows*count||supports[offset]===-Infinity)continue;
        let distance=-Infinity,k=0;
        for(let j=0;j<count;j++){
          const d=p.x*nx[j]+p.z*nz[j]-supports[offset+j];
          if(d>distance){distance=d;k=j;}
        }
        if(distance>=6)continue;
        const i=owners[offset+k],q=skirt.nodes[i],x=nx[k],z=nz[k],depth=6-distance;
        contacts++;
        // Correct the outer surface now. Transfer a bounded reaction to the
        // inner layer in the next Verlet step, before its body constraints.
        p.x+=depth*x;p.z+=depth*z;
        p.px+=depth*x*.83;p.pz+=depth*z*.83;
        if(q.w){
          const tangent=(p.z-p.pz-q.z+q.pz)*x-(p.x-p.px-q.x+q.px)*z;
          const friction=Math.min(.12,.04*depth),normal=Math.min(.45,.18*depth);
          const dy=(p.y-p.py-q.y+q.py)*friction;
          p.px-=z*tangent*friction;p.pz+=x*tangent*friction;p.py+=dy;
          reaction[3*i]+=normal*x+tangent*friction*z;
          reaction[3*i+1]-=dy;
          reaction[3*i+2]+=normal*z-tangent*friction*x;
        }
      }
      for(let i=0;i<skirt.nodes.length;i++){
        const r=i*3,x=reaction[r],y=reaction[r+1],z=reaction[r+2];
        if(x||y||z){
          const a=skirt.nodes[i],scale=.45/Math.max(.45,Math.hypot(x,y,z));
          a.px+=scale*x;a.py+=scale*y;a.pz+=scale*z;
        }
      }
      top.stitch();
      return contacts;
    };
  }
  // Search each surface against itself. Treat sewn pairs as a single logical
  // vertex and omit the one-ring so a local fold can bend around its hinge.
  function selfContact({nodes,faces,seams=[],cellSize=21,filter,onHit},gap=3){
    const ids=new Map(nodes.map((p,i)=>[p,i])),parent=nodes.map((_,i)=>i);
    const find=i=>parent[i]===i?i:(parent[i]=find(parent[i]));
    for(const [a,b] of seams)parent[find(ids.get(a))]=find(ids.get(b));
    const group=parent.map((_,i)=>find(i)),near=nodes.map((_,i)=>new Set([i]));
    for(const t of faces)for(const i of t)for(const j of t)near[group[i]].add(group[j]);
    const local=group.map(i=>near[i]);
    const cell=Math.max(1,cellSize),head=new Int32Array(32768),next=new Int32Array(nodes.length);
    const key=(x,y,z)=>(x*73856093^y*19349663^z*83492791)&32767;
    // Barycentric coordinates of the closest point, including edges and corners.
    function separate(p,a,b,c){
      const ux=b.x-a.x,uy=b.y-a.y,uz=b.z-a.z;
      const vx=c.x-a.x,vy=c.y-a.y,vz=c.z-a.z;
      const dx=p.x-a.x,dy=p.y-a.y,dz=p.z-a.z;
      const uu=ux*ux+uy*uy+uz*uz,vv=vx*vx+vy*vy+vz*vz,uv=ux*vx+uy*vy+uz*vz;
      const du=dx*ux+dy*uy+dz*uz,dv=dx*vx+dy*vy+dz*vz;
      const det=uu*vv-uv*uv;
      if(det<1e-8)return 0;
      let s=(vv*du-uv*dv)/det,t=(uu*dv-uv*du)/det;
      if(s<0||t<0||s+t>1){
        s=Math.max(0,Math.min(1,du/uu));t=0;
        let best=s*(s*uu-2*du);
        const v=Math.max(0,Math.min(1,dv/vv)),d=v*(v*vv-2*dv);
        if(d<best){s=0;t=v;best=d;}
        const h=uu+vv-2*uv,k=Math.max(0,Math.min(1,(dv-du+uu-uv)/h));
        if(uu-2*du+k*(h*k-2*(dv-du+uu-uv))<best){s=1-k;t=k;}
      }
      const r=1-s-t,weight=p.w+r*r*a.w+s*s*b.w+t*t*c.w;
      if(weight<1e-10)return 0;
      let x=dx-s*ux-t*vx,y=dy-s*uy-t*vy,z=dz-s*uz-t*vz;
      const d2=x*x+y*y+z*z;
      if(d2>=gap*gap)return 0;
      const X=p.px-r*a.px-s*b.px-t*c.px,Y=p.py-r*a.py-s*b.py-t*c.py,Z=p.pz-r*a.pz-s*b.pz-t*c.pz;
      let d=Math.sqrt(d2);
      if(d>1e-6){x/=d;y/=d;z/=d;}
      else {
        x=uy*vz-uz*vy;y=uz*vx-ux*vz;z=ux*vy-uy*vx;
        const l=Math.sqrt(det);x/=l;y/=l;z/=l;
      }
      // Restore the side occupied before a small crossing.
      if(X*x+Y*y+Z*z<0){x=-x;y=-y;z=-z;d=-d;}
      // A nearly pinned barycentric corner must not launch a free vertex.
      const delta=Math.min((gap-d)/weight,2*gap/Math.max(p.w,r*a.w,s*b.w,t*c.w));
      function move(q,f){
        f*=delta*q.w;
        q.x+=x*f;q.y+=y*f;q.z+=z*f;
        q.px+=x*f*.75;q.py+=y*f*.75;q.pz+=z*f*.75;
      }
      move(p,1);move(a,-r);move(b,-s);move(c,-t);
      return 1;
    }
    return function resolve(){
      head.fill(-1);
      for(let i=0;i<nodes.length;i++){
        const a=nodes[i],k=key(Math.floor(a.x/cell),Math.floor(a.y/cell),Math.floor(a.z/cell));
        next[i]=head[k];head[k]=i;
      }
      let hits=0;
      for(let f=0;f<faces.length;f++){
        const tri=faces[f],i=tri[0],j=tri[1],k=tri[2],a=nodes[i],b=nodes[j],c=nodes[k];
        const x0=Math.min(a.x,b.x,c.x)-gap,x1=Math.max(a.x,b.x,c.x)+gap;
        const y0=Math.min(a.y,b.y,c.y)-gap,y1=Math.max(a.y,b.y,c.y)+gap;
        const z0=Math.min(a.z,b.z,c.z)-gap,z1=Math.max(a.z,b.z,c.z)+gap;
        const maxX=Math.floor(x1/cell),maxY=Math.floor(y1/cell),maxZ=Math.floor(z1/cell);
        for(let x=Math.floor(x0/cell);x<=maxX;x++)
          for(let y=Math.floor(y0/cell);y<=maxY;y++)
            for(let z=Math.floor(z0/cell);z<=maxZ;z++){
              for(let h=head[key(x,y,z)];h>=0;h=next[h]){
                const p=nodes[h];
                if(p.x<x0||p.x>x1||p.y<y0||p.y>y1||p.z<z0||p.z>z1)continue;
                const g=group[h];
                if(local[i].has(g)||local[j].has(g)||local[k].has(g))continue;
                if(filter&&!filter(p,a,b,c))continue;
                if(separate(p,a,b,c)){hits++;onHit?.(p,a,b,c)}
              }
            }
      }
      return hits;
    };
  }
  function outfit(body,m,material){
    const skirt=m.pants?SewTrousers.mesh(body,m,material):AltCloth.cloth(body,m,material),base=SewTop.mesh(body,m,material);
    const top=m.sleeves?SewShirt.attach(body,m,material,base):base;
    const playerState=player(body,base);
    const solve=layers(base,skirt),upperSelf=selfContact(top),lowerSelf=selfContact(skirt);
    let folds=0;
    let steps=0,pose=null,contacts=0;
    function step(wind=0,walk=false,speed=1,contact=true,self=true){
      steps++;
      pose=playerState.advance(speed/120,walk&&steps>70);
      skirt.step(wind,pose);
      top.step(wind,pose);
      folds=0;
      if(self){
        const u=upperSelf(),l=steps>=63?lowerSelf():0;
        if(u)top.stitch();
        if(l)skirt.stitch(0);
        folds=u+l;
      }
      contacts=contact&&steps>=63?solve():0;
      if(top.bindings)top.stitch();
    }
    function resume(t){
      steps=120;skirt.resume(1);
      playerState.resume(t);
      pose=playerState.pose;
    }
    return {skirt,top,step,resume,get folds(){return folds;},get contacts(){return contacts;},get vertices(){return playerState.vertices;},get pose(){return pose;},get steps(){return steps;}};
  }
  root.SewWalk={readGLB,player,outfit,layers,selfContact};
})(globalThis,THREE,AltCAD);
