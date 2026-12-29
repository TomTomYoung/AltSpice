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
    return {advance,vertices,pose};
  }
  function outfit(body,m,material){
    const skirt=AltCloth.cloth(body,m,material),top=SewTop.mesh(body,m,material);
    const playerState=player(body,top);
    let steps=0,pose=null;
    function step(wind=0,walk=false,speed=1){
      steps++;
      pose=playerState.advance(speed/120,walk&&steps>70);
      skirt.step(wind,pose);
      top.step(wind,pose);
    }
    return {skirt,top,step,get vertices(){return playerState.vertices;},get pose(){return pose;},get steps(){return steps;}};
  }
  root.SewWalk={readGLB,player,outfit};
})(globalThis,THREE,AltCAD);
