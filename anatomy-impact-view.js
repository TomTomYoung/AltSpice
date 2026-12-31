// Map the solved horizontal chain to the existing 3D rig. The two ankles
// stay in world space. No interpolation of pre-authored punches here.
(function(A,T){
  'use strict';
  const P=A.physique,I=P.impact,V=T.Vector3,M=T.Matrix4;
  const {sin,cos,PI,min,max,hypot,atan2,acos,sqrt}=Math,r=PI/180;
  const clamp=x=>min(1,max(-1,x));
  function rig(model,doc,q){
    const v={...doc.values,stool:0};
    for(const [key,,def] of [...A.pose,...A.motionPose])v[key]=def;
    const [z,p,t,a,e]=q;
    Object.assign(v,{travelZ:z*1000,pivot:p/r,twist:t/r,turn:clamp(-(p+t)/1.13)*65,
      Rraise:90,Ryaw:90+a/r,Rswing:0,Relbow:e/r,grip:100,
      Lraise:21,Lswing:20,Lelbow:122,Lyaw:-18});
    const length=(side,key,b)=>v[key]+(doc.edits[side+b]?.shape?.lengthOffset||0);
    // Ground anchors measured in the root frame at neutral yaw. Each
    // thigh has a small lateral correction for the moving hip socket.
    const legs=['R','L'].map((s,i)=>{
      const k=i?1:-1,l=length(s,'thigh','femur'),b=length(s,'shin','tibia');
      const x=k*v.hips*.5*(1-cos(p)),dz=k*(v.thigh+v.shin)*.143-v.travelZ+k*v.hips*.5*sin(p);
      return {s,l,b,x,dz};
    });
    const h=min(...legs.map(({l,b})=>(l+b)*.935));
    v.riseY=h-v.thigh-v.shin;
    for(const {s,l,b,x,dz} of legs){
      const knee=acos(clamp((h*h+x*x+dz*dz-l*l-b*b)/(2*l*b)));
      const hip=atan2(dz,hypot(h,x))+atan2(b*sin(knee),l+b*cos(knee));
      v[s+'hip']=hip/r;v[s+'knee']=knee/r;v[s+'ankle']=(knee-hip)/r;v[s+'step']=-p/r;
    }
    const posed=P.posed(model,v);
    for(const {s,x} of legs){
      const frames=posed.frames,pivot=new V().setFromMatrixPosition(frames.get(s+'thigh'));
      const rot=new M().makeRotationZ(atan2(x,h));
      const offset=pivot.clone().sub(pivot.clone().applyMatrix4(rot));
      rot.setPosition(offset);
      for(const part of ['thigh','shin','sole'])frames.get(s+part).premultiply(rot);
      frames.get(s+'sole').makeTranslation(new V().setFromMatrixPosition(frames.get(s+'sole')));
    }
    return {posed,v,h:h+v.foot*.76+v.torso};
  }
  function heat(q){
    q=min(1,max(0,q));
    return q<.5?[46+384*q,168+70*q,206-270*q]:[244,202-294*(q-.5),68-20*(q-.5)];
  }
  const waveCache=new WeakMap();
  function field(bag,y){
    const {N,H,basis}=bag,out=new Float64Array(N*(H+1));
    if(!y)return out;
    let basisGrid=waveCache.get(bag);
    if(!basisGrid){
      basisGrid=basis.map(({a,b})=>Float32Array.from(out,(_,j)=>cos(2*PI*a*(j%N)/N)*cos(PI*b*(Math.floor(j/N)/H-.5))));
      waveCache.set(bag,basisGrid);
    }
    for(let k=0;k<y.length;k++)if(Math.abs(y[k])>1e-10){
      const phi=basisGrid[k],w=y[k];
      for(let j=0;j<out.length;j++)out[j]+=phi[j]*w;
    }
    return out;
  }
  function equipment(body,h,m,result,s,hot){
    const {nx,nz,bag}=result,{N,H}=bag;
    const x=1000*((result.bagX??m.bagX)+s.x*nx),z=1000*(m.bagZ+s.x*nz);
    const cy=h+1000*(1.22-sqrt(1.22**2-s.x**2));
    const dis=field(bag,s.y);
    const index=(u,v)=>Math.round(v*H)*N+Math.round(u*N)%N;
    const at=(a,y,w)=>new V(x+w*(-nx*cos(a)+nz*sin(a)),y,z+w*(-nz*cos(a)-nx*sin(a)));
    const add=(...args)=>body.rows.push(P.grid(...args));
    const trim=[36,54,75],tape=[237,200,128];
    add('bag','サンドバッグ',N,H,(u,v)=>at(u*PI*2,cy+1040*(v-.5),1000*(m.radius-dis[index(u,v)])),
      (u,v)=>{
        const k=Math.round(v*H),f=dis[index(u,v)]/result.maxDent;
        if(hot&&f>.015)return heat(f);
        if(k<=1||k>=H-1)return trim;
        if(k===2||k===H-2)return tape;
        return k===H/2?[224,118,76]:[166,59,47];
      },true);
    for(const sign of [-1,1]){
      add('cap'+sign,'端板',N,2,(u,v)=>at(u*PI*2,cy+sign*(520+9*v),160*(1-v)),trim,sign>0);
    }
    const anchor=new V(1000*(result.bagX??m.bagX),h+1220,1000*m.bagZ);
    for(let j=0;j<4;j++){
      const corner=at(PI*(.25+.5*j),cy+522,133);
      add('strap'+j,'吊りベルト',8,1,(u,v)=>corner.clone().lerp(anchor,v).add(new V(8*cos(2*PI*u),0,8*sin(2*PI*u))),[160,182,196],true);
    }
    // Show the finite-sized contact pad and compress its front with the
    // force law. Effective beam flexure is already included in contact.
    const g=s.hand?{x:s.hand[0],z:s.hand[2]}:I.geometry(m,s.q),a0=s.hand?0:atan2(g.hx,g.hz);
    const pad=m.fist*1000,flex=s.force*result.frame.compliance*1000;
    add('pad','拳の接触パッド',24,16,(u,v)=>{
      const angle=2*PI*u+a0,lat=PI*(v-.5);
      const dx=pad*sin(angle)*cos(lat),dz=pad*cos(angle)*cos(lat);
      const compress=flex+s.force/165*max(0,(dx*nx+dz*nz)/pad);
      return new V(1000*g.x+dx-nx*compress,(s.hand?1000*s.hand[1]:h)+pad*sin(lat),1000*g.z+dz-nz*compress);
    },hot?heat(s.force/result.peak*result.frame.loads['拳'].stress/result.maxStress):[35,129,145]);
    if(hot){
      for(const id of ['Rupper','Rpalm','Rdigit0','Rdigit1','Rdigit2','Rdigit3','Rdigit4']){
        const part=body.parts.get(id);
        if(!part)continue;
        const rgb=part.row.vertexRGB=new Float32Array(part.p.length);
        for(const {t,k} of part.rings){
          const name=id==='Rupper'?(t<.16?'肩':t<.92?'上腕':t<1.15?'肘':t<1.9?'前腕':'手首'):'拳';
          const color=heat(s.force/result.peak*result.frame.loads[name].stress/result.maxStress);
          for(let i=k;i<k+part.n;i++)rgb.set(color,i*3);
        }
      }
    }
  }
  function surface(model,doc,m,result,s,hot,close,cloth,dt){
    const {posed,v,h}=rig(model,doc,s.q);
    const body=P.solveSkin(posed,{...doc,values:v},{fast:true,cloth,dt});
    equipment(body,h,m,result,s,hot);
    body.impact=close?{center:[m.bagX*1000,h,380],size:[470,720,975]}:
      {center:[-45,(h+660)*.5,380],size:[910,h+800,1510]};
    return body;
  }
  Object.assign(I,{rig,field,surface,equipment});
})(AltSolid.anatomy,THREE);
