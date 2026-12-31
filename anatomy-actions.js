// Joint-space clips. All translations are in mm, angles in degrees.
// Frame construction here and in anatomy.design must agree at a saved pose.
(function(A,T){
  'use strict';
  const P=A.physique,V=T.Vector3,M=T.Matrix4,r=Math.PI/180;
  const {PI,sin,cos,abs,sqrt,min,max,acos,atan2,hypot}=Math;
  const clamp=(x,a=0,b=1)=>min(b,max(a,x)),mix=(a,b,t)=>a+(b-a)*t;
  const ease=t=>(t=clamp(t),t*t*t*(10+t*(6*t-15)));
  const rise=(t,a,b)=>ease((t-a)/(b-a));
  const modes={walk:['歩行',1.54],bend:['肘・膝',3.25],run:['走る',.78],squat:['しゃがむ',3.2],
    sit:['座る',4.1],jump:['ジャンプ',1.85],power:['全力パンチ',2],straight:['ストレート',2]};
  const sides=['L','R'];
  const len=(d,s,k,b)=>d.values[k]+(d.edits[s+b]?.shape?.lengthOffset||0);
  function clearance(doc){
    const q=P.settings(doc);
    return clamp((q.fat*q.limb*.01-15)/42+.6*max(0,(doc.values.muscle/100)*max(q.regions.leg.L,q.regions.leg.R)/100-1));
  }
  const channels=[...A.pose,...A.motionPose];
  function start(doc,space=clearance(doc)){
    const v={...doc.values,stool:0};
    for(const [k,,def] of channels)v[k]=def;
    v.Lraise=v.Rraise=12+16*space;
    return v;
  }
  function rotations(v){
    const rot={root:[0,v.pivot||0,0],body:[v.lean||0,v.twist,0],skull:[v.nod||0,v.turn,0]};
    for(const s of sides){
      rot[s+'upper']=[-v[s+'swing'],v[s+'yaw']||0,(s==='L'?1:-1)*v[s+'raise']];
      rot[s+'thigh']=[-v[s+'hip'],v[s+'step']||0,0];
      for(const [k,name,sign] of [['lower','elbow',-1],['palm','wrist',-1],['shin','knee',1],['sole','ankle',-1]])
        rot[s+k]=[v[s+name]*sign,0,0];
    }
    return rot;
  }
  const matrix=(x,y,z)=>new M().makeRotationFromEuler(new T.Euler(x*r,y*r,z*r,'YXZ'));
  const base=v=>[0,v.thigh+v.shin+76*v.foot/100+(v.riseY||0),v.travelZ||0];
  function posed(model,v){
    const frames=new Map(),rot=rotations(v);
    for(const f of model.source.frames){
      const m=matrix(...(rot[f.id]||f.rotation)).setPosition(...(f.id==='root'?base(v):f.origin));
      if(f.parent)m.premultiply(frames.get(f.parent));
      frames.set(f.id,m);
    }
    return {...model,frames,preview:true};
  }
  // Foot support and fore-aft pelvis correction for both feet on the floor.
  function support(doc,v,air=0,plant=false){
    let drop=Infinity,z=0;
    for(const s of sides){
      const h=v[s+'hip']*r,k=v[s+'knee']*r-h,b=k-v[s+'ankle']*r;
      const D=len(doc,s,'thigh','femur'),B=len(doc,s,'shin','tibia'),scale=v.foot/100;
      const y=v.thigh+v.shin+76*scale-D*cos(h)-B*cos(k);
      drop=min(drop,y+scale*min(-76*cos(b)-166*sin(b),-76*cos(b)+44*sin(b)));
      z+=D*sin(h)-B*sin(k);
    }
    v.riseY=clamp(air-drop,-1100,650);
    if(plant)v.travelZ=clamp(-z/2,-1150,650);
    return v;
  }
  function flex(v,h,k,swing,elbow,spread){
    for(const s of sides){
      v[s+'hip']=h;v[s+'knee']=k;v[s+'ankle']=clamp(k-h,-35,25);
      v[s+'swing']=swing;v[s+'raise']=spread;v[s+'elbow']=elbow;
    }
  }
  function gesture(doc,mode,t,plans){
    const space=clearance(doc),v=start(doc,space),a=2*PI*t,f=(1-cos(a))*.5;
    if(mode==='bend'){
      v.Lelbow=126*f;v.Relbow=90*f;v.Lraise=18+space*14;v.Rraise=18+space*14;
      v.Lhip=78*f;v.Lknee=121*f;v.Lankle=15*f;v.turn=-21*f;
    }else if(mode==='squat'||mode==='sit'){
      const seat=mode==='sit',q=rise(t,0,.38)-rise(t,.62,1),reach=4*q*(1-q);
      v.lean=((seat?6:25)*q+(seat?24:6)*reach)*(1-.35*space);v.nod=-v.lean*.86;
      if(seat){
        v.stool=1;
        flex(v,90*q,90*q,31*q+32*reach,42*q,16+4*reach+14*space);
      }
      else flex(v,90*q,115*q,79*q,12*q,14+3*q+12*space);
      return support(doc,v,0,true);
    }else if(mode==='jump'){
      const dur=modes.jump[1],take=.33,land=.62;
      const load=rise(t,0,.21)-rise(t,.21,take),landed=rise(t,land,.73)-rise(t,.73,1);
      const air=clamp((t-take)/(land-take)),fold=sin(PI*air)**2;
      const crouch=load+.83*landed,arms=rise(t,.21,.42)-rise(t,.54,.77);
      v.lean=26*crouch;v.nod=-.8*v.lean;
      flex(v,65*crouch+24*fold,88*crouch+39*fold,92*arms-27*load+41*landed,14*crouch+14*arms,13+27*arms+14*space);
      const height=.5*9810*((land-take)*dur)**2*air*(1-air);
      return support(doc,v,height,true);
    }else if(mode==='power'||mode==='straight'){
      const plan=(plans||punches(doc))[mode],sec=t*plan.period;
      const wind=rise(sec,.04,.62),strike=clamp((sec-.62)/plan.duration);
      const rest=rise(sec,.72+plan.duration,plan.period-.05);
      const q=strikePose(doc,plan.spec,strike);
      const w=wind*(1-rest);
      for(const [k] of channels)v[k]=mix(v[k],q[k],w);
      // Pass clear of a wider waist on the way to and from guard. The
      // straight section itself keeps the knuckle on its prescribed line.
      v.Rraise+=space*22*sin(PI*w);
      return support(doc,v);
    }else{
      const running=mode==='run';
      for(const s of sides){
        const angle=a+(s==='L'?0:PI),k=sin(angle),c=cos(angle);
        v[s+'swing']=(running?8:0)-k*(running?35:21);
        v[s+'raise']=(running?15:14)+16*space;v[s+'elbow']=running?76-13*k:16-k*6;
        v[s+'hip']=running?19+38*k:k*19+5;
        v[s+'knee']=running?19+84*max(0,c)**2+14*max(0,-c)**2:7+39*max(0,c)**2;
        v[s+'ankle']=running?clamp(.39*v[s+'knee']-24*k-13,-35,25):min(25,v[s+'knee']*.55-k*13);
      }
      v.lean=running?12:0;v.nod=-v.lean;v.grip=running?74:0;
      v.twist=(running?14:8)*sin(a);v.turn=-v.twist*.85-5;
      return support(doc,v,running?39*max(0,1-4*cos(a)**2):0);
    }
    return v;
  }
  // Prescribed shadow-boxing motions. Search over timing, elbow path,
  // rotation and stance. This is a virtual actuator model, not impact data.
  function trunk(v){
    return matrix(0,v.pivot,0).setPosition(...base(v)).multiply(matrix(v.lean,v.twist,0));
  }
  function strikePose(doc,s,u){
    const v=start(doc,s.space),q=ease(u),h=ease(u*1.24),w=rise(u,s.delay,.99);
    v.pivot=mix(-s.hips,s.hips,h);v.twist=mix(-s.turn,s.turn,ease(u*1.12));
    v.lean=mix(8,4,q);v.nod=-v.lean;v.turn=-v.twist-v.pivot;
    v.grip=100;v.travelZ=mix(-s.advance,s.advance,h);
    for(const k of sides){
      v[k+'step']=-v.pivot;
      v[k+'hip']=k==='R'?mix(11,-7,h):mix(24,15,h);
      v[k+'knee']=k==='R'?mix(32,10,h):mix(27,21,h);
      v[k+'ankle']=v[k+'knee']-v[k+'hip'];
    }
    v.Lelbow=124;v.Lswing=30-9*q;v.Lraise=14+17*s.space;v.Lyaw=-15;
    support(doc,v);
    if(!s.line){
      v.Rraise=mix(s.flare,9,w);
      v.Rswing=mix(25,84,q);
      v.Ryaw=mix(-20,8,w);
      v.Relbow=mix(103,s.bend,w);
    }else{
      // Two-link inverse kinematics: prescribe a line for the knuckle
      // centre, then recover shoulder yaw, elevation and elbow angle.
      const A=s.upper,B=s.lower,W=v.shoulders*.5;
      const point=new V(-W*(.91+s.space*.34),s.height,mix(s.z0,s.z1,q));
      const p=point.applyMatrix4(trunk(v).invert()).sub(new V(-W,v.torso,0));
      const d=p.length(),elbow=acos(clamp((d*d-A*A-B*B)/(2*A*B),-1,1));
      v.Rraise=0;v.Ryaw=atan2(p.x,p.z)/r;
      v.Rswing=(atan2(hypot(p.x,p.z),-p.y)-atan2(B*sin(elbow),A+B*cos(elbow)))/r;
      v.Relbow=elbow/r;
    }
    return v;
  }
  // Cross-section from each muscle drawing including the global and
  // regional scale, individual edits, and projected fibre angle.
  function capacity(doc){
    const groups={leg:0,torso:0,shoulder:0,arm:0};
    for(const p of A.design(doc).parts){
      if(!p.muscle)continue;
      const m=p.muscle.params;
      const area=a=>max(...a.map(x=>x[1]*x[2]));
      const section=PI*.25*m.width*m.height*area(p.profile)/area(p.base)*(p.muscle.bulk||1)**2*cos(m.angle*r);
      if(['leg','seat'].includes(p.area))groups.leg+=section;
      if(['back','core'].includes(p.area))groups.torso+=section;
      if(p.side==='R'&&['pec','shoulder'].includes(p.area))groups.shoulder+=section;
      if(p.side==='R'&&p.area==='arm')groups.arm+=section;
    }
    // Fixed design coefficients, in N/mm² and effective lever arms in m.
    return Object.entries(groups).map(([name,area],i)=>({name,area,
      torque:area*.24*[.026,.034,.029,.026][i],speed:[7,10,17,24][i]}));
  }
  function trace(v,s){
    const T=trunk(v),a=new V(-v.shoulders/2,v.torso,0).applyMatrix4(T);
    const U=T.clone().multiply(matrix(-v.Rswing,v.Ryaw,-v.Rraise));
    const e=new V(0,-s.upper,0).applyMatrix4(U).add(a).sub(new V().setFromMatrixPosition(U));
    const L=U.multiply(matrix(-v.Relbow,0,0));
    const p=new V(0,-s.lower,0).applyMatrix4(L).add(e).sub(new V().setFromMatrixPosition(L));
    return [new V().setFromMatrixPosition(T),new V(0,v.torso*.56,0).applyMatrix4(T),a,e,p].map(x=>x.multiplyScalar(.001));
  }
  function candidate(doc,s,caps){
    const K=32,poses=[],curve=[],joints=[];
    for(let i=0;i<=K;i++){
      const v=strikePose(doc,s,i/K);
      if(v.Relbow>130||v.Rswing>95||v.Rswing< -30||abs(v.Ryaw)>115)return;
      poses.push(trace(v,s));
      joints.push([[v.pivot,v.Rhip,v.Rknee],[v.lean,v.twist],[v.Rraise,v.Ryaw,v.Rswing],[v.Relbow]]);
    }
    const size=(s.upper+s.lower)/635,scale=size**3;
    const mass=[0,22*scale,0,1.7*scale,.71*scale*(doc.values.hand/100)**2];
    let duration=0,limiter=0,peak=0,at=0,speed=0;
    for(let i=1;i<K;i++){
      const a=poses[i-1],b=poses[i],c=poses[i+1];
      const forces=b.map((p,j)=>a[j].clone().add(c[j]).addScaledVector(p,-2).multiplyScalar(mass[j]*K*K));
      const vel=c[4].clone().sub(a[4]).multiplyScalar(K/2);
      speed=max(speed,vel.length());
      const power=max(0,vel.dot(forces[4]));
      curve.push(power);
      if(power>peak){peak=power;at=i/K}
      for(let j=0;j<4;j++){
        const tau=new V();
        for(let k=j+1;k<5;k++)tau.add(b[k].clone().sub(b[j]).cross(forces[k]));
        // Inertia scales as 1/T², angular velocity as 1/T. Solve the
        // force-speed inequality for the shortest feasible drive time.
        const omega=hypot(...joints[i+1][j].map((x,k)=>x-joints[i-1][j][k]))*r*K/2;
        const a0=tau.length()/caps[j].torque,b0=omega/caps[j].speed;
        const time=.5*(b0+sqrt(b0*b0+4*a0));
        if(time>duration){duration=time;limiter=j}
      }
    }
    return {spec:s,peak:peak/duration**3,at,speed:speed/duration,duration,period:duration+1.67,limiter,
      curve:curve.map(n=>n/duration**3),path:poses.map(p=>p[4])};
  }
  const cache=new WeakMap();
  function punches(doc){
    if(cache.has(doc))return cache.get(doc);
    const v=doc.values,caps=capacity(doc),upper=len(doc,'R','arm','humerus'),
      lower=len(doc,'R','fore','radius')+90*v.hand/100;
    const base={upper,lower,space:clearance(doc)};
    const out={caps,count:0,lineCount:0};
    function tryPath(s){
      const trial=candidate(doc,s,caps);
      if(!trial)return;
      out.count++;
      if(s.line){
        out.lineCount++;
        if(!out.straight||trial.peak>out.straight.peak)out.straight=trial;
      }
      if(!out.power||trial.peak>out.power.peak)out.power=trial;
    }
    for(const hips of [10,22,32])for(const turn of [9,18,29])for(const delay of [0,.15,.29])
      for(const bend of [22,54,85])for(const flare of [16,45])for(const advance of [26,62])
        tryPath({...base,hips,turn,delay,bend,flare,advance});
    const length=upper+lower,H=v.thigh+v.shin+v.foot*.76+v.torso;
    for(const hips of [2,6,11])for(const turn of [2,6,10])for(const advance of [5,25])for(const level of [-.08,0]){
      const z0=.54*length+v.torso*.14-advance;
      const z1=.96*length+v.torso*.07+advance;
      tryPath({...base,line:true,hips,turn,advance,height:H+level*length,z0,z1});
    }
    if(!out.straight)throw Error('ストレートの軌道が関節の可動域外です。');
    cache.set(doc,out);return out;
  }
  function period(doc,mode){
    return mode==='power'||mode==='straight'?punches(doc)[mode].period:modes[mode][1];
  }
  Object.assign(P,{modes,gesture,posed,punches,period});
})(AltSolid.anatomy,THREE);
