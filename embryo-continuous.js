// Post-240 min coupling. All lengths in µm. No comparison/holdout data in this module.
(function(g,M){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const geometryFactory=node?require('./embryo-morphometry/geometry.js'):g.geometry;
  const C=node?require('./embryo-morphometry/data/calibrate.json'):g.FlyCalibration;
  const {A,B,N,sample,clamp,ramp,volume}=M;
  const {cos,sin,hypot,sqrt,abs,exp,min,max,PI,atan2,acos}=Math;
  const tau=2*PI, mix=(a,b,f)=>a+(b-a)*f;
  // Small finite virtual primordia. Opacity may be zero, dimensions may not.
  const gutScale=g=>.08+.92*g,airScale=g=>.12+.88*g;
  const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
  // Nominal state of the original solver (#67). Sets units of the fitted clocks,
  // not deadlines: changing the initial conditions moves the onset and speed.
  const nominal={ready:1.00387819772,axial:1.11391352245,volume:7342591.06};
  const initial={gAge:0,dcAge:0,midAge:0,trAge:0,growth:0,airGrowth:0,
    folding:0,conductance:0,gutLoad:0,materialLength:0,materialVolume:0,
    tip:0,aperture:0,bRemain:1,eRemain:1};
  function create(r,{ready,axial,zones,dt}){
    const last=r.mech.at(-1),net=last.net,base=r.early.base,p0=last.pos;
    const v0=volume(p0,net.tris),size=Math.cbrt(v0/nominal.volume);
    const fit=geometryFactory(C,v0),chem=r.chem.frames.at(-1);
    const b0=new Float64Array(N),e0=b0.slice(),memory=b0.slice();
    const bin=()=>new Float64Array(13),count=bin(),dx=bin(),dy=bin(),dz=bin(),cue=bin();
    const mark=r.mesh.rings[41].ids.reduce((a,b)=>base[3*a+1]>base[3*b+1]?a:b);
    const theta=atan2(base[3*mark+1]/B,base[3*mark]/A);
    for(let i=0;i<N;i++){
      const j=3*i,ap=50+base[j]/5,k=Math.round(clamp(ap/100)*12);
      b0[i]=sample(chem.b,ap);
      e0[i]=ap>=35.5&&ap<=92.5?sample(chem.p,ap-35.5):0;
      // Bounded material memory, not a regulatory network.
      memory[i]=.45*b0[i]/(.05+b0[i])+.35*e0[i]/(.00012+e0[i])+.2*r.mem.pol[i];
      count[k]++;cue[k]+=memory[i];
      dx[k]+=p0[j]-base[j];dy[k]+=p0[j+1]-base[j+1];dz[k]+=p0[j+2]-base[j+2];
    }
    for(let k=0;k<13;k++){
      dx[k]/=count[k];dy[k]/=count[k];dz[k]/=count[k];cue[k]/=count[k];
    }
    const local=u=>clamp(u)*12,rate=.42+.58*ready/nominal.ready;
    const zRate=axial/nominal.axial;
    const shapeScale=size*(1+.06*(ready-nominal.ready));
    // Embed the two measured shapes in the same material frame as the cortex.
    // The residual is from the local 240-minute displacement and field memory.
    function embed(p){
      const j=local(.5+p[0]/500),h=sample(cue,j);
      return [p[0]*size+.035*sample(dx,j),p[1]*shapeScale+.09*sample(dy,j)+1.2*h,
              p[2]*shapeScale+.09*sample(dz,j)+.8*h];
    }
    const measures={gut:new Map(),air:new Map()};
    // Generate an intrinsic shape from the very same mesh used in pose().
    // Evaluate only integer material minutes for the feedback quadrature.
    function intrinsic(gut,age,side=1){
      const q=gut?fit.lumen(age):fit.trachea(age,side);
      const P=q.P.map(embed),v=q.mesh.v,f=q.mesh.f;
      for(let j=0;j<v.length;j+=3){
        const p=embed([v[j],v[j+1],v[j+2]]);
        v[j]=p[0];v[j+1]=p[1];v[j+2]=p[2];
      }
      const metric=fit.stats(q.mesh);
      if(gut)return {P,mesh:q.mesh,length:fit.length(P),volume:metric.vol};
      const lengths=[],areas=[];
      let resistance=0;
      for(let i=0;i<9;i++){
        const n=i*6+3,a=q.mesh.rings[n],K=q.mesh.K;
        let area=0;
        for(let k=0;k<K;k++){
          const j=(a+k)*3,l=(a+(k+1)%K)*3,c=P[n];
          const x=v[j]-c[0],y=v[j+1]-c[1],z=v[j+2]-c[2];
          const X=v[l]-c[0],Y=v[l+1]-c[1],Z=v[l+2]-c[2];
          area+=hypot(y*Z-z*Y,z*X-x*Z,x*Y-y*X)/2;
        }
        const length=fit.length(P.slice(6*i,6*i+7));
        lengths.push(length);areas.push(area);resistance+=length/(area*area);
      }
      return {P,mesh:q.mesh,resistance,areas,lengths};
    }
    function measure(gut,t){
      const map=gut?measures.gut:measures.air;
      if(!map.has(t)){
        const {length,volume,resistance}=intrinsic(gut,t);
        map.set(t,gut?[length,volume]:[resistance]);
      }
      return map.get(t);
    }
    const l0=measure(true,0)[0];
    function interpolate(gut,t){
      const i=Math.floor(t),a=measure(gut,i),b=measure(gut,Math.ceil(t));
      return a.map((v,j)=>mix(v,b[j],t-i));
    }
    let peak=last.ap;
    function advance(x,t,ev,event){
      // Passive material tracers. No transcription or new sources after 240.
      x.bRemain*=exp(-dt/51);x.eRemain*=exp(-dt/7);
      if(!ev.turn){
        x.band+=dt*(104*axial-x.band)/46;
        peak=max(peak,x.band);
        x.seg=clamp(x.seg+dt*(.65+.35*x.band/104)*axial/184);
        x.gAge=min(C.g.t0-240,x.gAge+dt*zRate);
        if(x.seg>=1&&x.gAge>=C.g.t0-240-1e-8)event('turn',t);
      }else{
        x.gAge=C.g.t0-240+min(C.g.duration,(t-ev.turn)*rate);
        const u=fit.tip(x.gAge-(C.g.t0-240));
        x.retract=clamp((u-C.g.s[0])/(C.g.s[2]-C.g.s[0]));
        x.band=peak*(1-x.retract);
        if(x.retract>=1-1e-10)event('retraction',t);
      }
      const lag=C.d.start-(C.g.t0+C.g.duration);
      if(ev.retraction&&rate*(t-ev.retraction)>=lag-1e-8)event('open',t);
      if(ev.open)x.dcAge=(t-ev.open)*rate;
      const exposed=ramp(x.retract,.16,1);
      x.aperture=exposed*size*fit.width(x.dcAge);
      x.gap=exposed*size*fit.height(x.dcAge);
      x.zip=clamp(1-fit.height(x.dcAge)/C.d.hStart);
      if(x.zip===1)event('closed',t);
      x.gut=clamp(x.gut+dt*(.24*x.seg+.76*x.retract)*(.42+.58*ready)/280);
      x.trachea=clamp(x.trachea+dt*clamp(x.seg*2)*(.45+.55*x.gut)/470);
      // A continuous precursor grows before the calibrated window. Arrest
      // at insufficient maturity, never jump straight to the target shape.
      x.growth=ramp(x.gut,.075,.52)*ramp(x.retract,.01,1);
      x.airGrowth=ramp(x.trachea,.14,.39)*ramp(x.retract,.12,1);
      if(x.growth===1&&x.dcAge>=C.m.start-C.d.start-1e-8)event('midgut',t);
      if(x.airGrowth===1&&x.dcAge>=C.t.start-C.d.start-1e-8)event('trunk',t);
      if(ev.midgut)x.midAge=min(C.m.duration,(t-ev.midgut)*rate);
      if(ev.trunk)x.trAge=min(C.t.duration,(t-ev.trunk)*rate);
      if(x.midAge===C.m.duration)event('folded',t);
      if(x.trAge===C.t.duration)event('expanded',t);
      const [len,vol]=interpolate(true,x.midAge),[resistance]=interpolate(false,x.trAge);
      x.materialLength=len*gutScale(x.growth);
      x.materialVolume=vol*gutScale(x.growth)**3;
      x.folding=clamp((x.materialLength/l0-1)/(C.m.Lend-1));
      // Ratios to the nominal end geometry. Phenomenological load and
      // conductance, not a fluid solver or an experimentally measured law.
      x.gutLoad=clamp(x.folding*(612187/x.materialVolume)**.25,0,1.15);
      x.conductance=clamp(1.5157*airScale(x.airGrowth)**3/resistance,0,1.25);
      x.tip=fit.tip(max(0,x.gAge-(C.g.t0-240)));
    }
    const start={...initial,tip:C.g.s[0],materialLength:l0*gutScale(0),
      materialVolume:measure(true,0)[1]*gutScale(0)**3,
      conductance:1.5157*airScale(0)**3/measure(false,0)[0]};
    function attach(s){
      s.material={b:b0.slice(),e:e0.slice(),memory,mark};
      s.enclosed=v0;s.relativeVolume=1;s.tip=50+p0[3*mark]/5;
    }
    // Shared Lagrangian-to-world map: no separate body motion for each organ.
    // After calibration the intrinsic reference stops growing but its coordinates
    // continue to respond to muscle contraction, local strain and emergence.
    function pose(s,x){
      const p=s.tissue,c=s.core,wall=s.wall,t=s.t;
      attach(s);
      const b=s.material.b,e=s.material.e;
      for(let i=0;i<s.b.length;i++)s.b[i]*=x.bRemain;
      for(let i=0;i<s.e.length;i++)s.e[i]*=x.eRemain;
      const settle=ramp(x.gAge,0,C.g.t0-240),residual=1-.963*settle;
      const turn=settle*(acos(2*x.tip/100-1)-theta);
      const body=ramp(x.zip,.68,1),activity=x.muscle*ramp(x.coord,.03,.95);
      const wiggle=x.muscle*ramp(x.muscle,.45,.7)*(1-x.coord);
      const angleAt=u=>x.phase+tau*1.37*u;
      const nx=new Float64Array(3*N),heat=s.paint=new Float32Array(N),skin=s.skin=new Float32Array(N);
      const stretch=1-.066*body+.16*x.exit;
      function axial(X){return X*stretch+sample(x.offsets,local(.5+X/500));}
      function lateral(U){
        const u=clamp(.5+(U-x.offset)/(500*stretch)),phase=angleAt(u);
        const z=activity*4*cos(phase*.9)+12*x.exit*cos(tau*u+x.phase*.43);
        const y=activity*4.5*sin(phase*.85)+18*x.exit*sin(tau*u+x.phase*.36)+wiggle*3*sin(2.7*phase);
        return [y,z];
      }
      function radial(X){
        const u=clamp(.5+X/500),groove=exp(-(sin(PI*(u*12-.23))**2)/.084);
        return 1-.037*body*groove+.029*activity*sin(angleAt(u))+.008*wiggle*sin(2.7*angleAt(u));
      }
      // Normalized 3D rotation moves the dorsal material marker along the
      // measured AP trajectory. It avoids a logit singularity at the poles.
      let sum=0;
      for(let i=0;i<N;i++){
        const j=3*i;
        b[i]*=x.bRemain;e[i]*=x.eRemain;
        const X=mix(base[j],p0[j],residual)/A,Y=mix(base[j+1],p0[j+1],residual)/B,Z=mix(base[j+2],p0[j+2],residual)/B;
        const ang=turn*(1-Z*Z)+settle*.012*(memory[i]-meanCue);
        const co=cos(ang),si=sin(ang),xx=X*co-Y*si,yy=X*si+Y*co;
        const r0=hypot(yy,Z),phi=atan2(Z,yy);
        const close=-.48*x.zip*exp(-(xx**4)/.24)*Z;
        const y=r0*cos(phi+close),z=r0*sin(phi+close);
        const radius=radial(xx*A);
        p[j]=axial(A*xx);p[j+1]=B*y*radius;p[j+2]=B*z*radius;
        const ll=hypot(xx/A,y/B,z/B)||1;
        for(let k=0;k<3;k++)nx[j+k]=mix(r.mesh.normal[j+k],(k===0?xx/A:k===1?y/B:z/B)/ll,settle);
        const u=clamp(.5+xx/2);
        skin[i]=1;
        const band=.17+.43*exp(-((y+.45)**2)/.16)+.24*x.seg*sin(12*PI*u)**2+.25*memory[i];
        heat[i]=mix(e[i],clamp(band),ramp(t,240,320));
        wall[i]=mix(wall[i],8,.92*x.form);sum+=wall[i];
      }
      s.h=sum/N;
      // Apply a common transverse correction; recalculate after bending, which
      // is an axial shear. Float32 position storage limits the residual.
      const f=sqrt(v0/volume(p,net.tris));
      for(let i=0;i<p.length;i+=3){
        p[i]+=x.offset;
        const [y,z]=lateral(p[i]);p[i+1]=p[i+1]*f+y;p[i+2]=p[i+2]*f+z;
      }
      const correction=sqrt(v0/volume(p,net.tris));
      for(let i=0;i<N;i++){
        const j=3*i;
        p[j+1]*=correction;p[j+2]*=correction;
        for(let k=0;k<3;k++)c[j+k]=p[j+k]-nx[j+k]*(3.5+wall[i]*.22);
      }
      s.normals=nx;s.enclosed=volume(p,net.tris);s.relativeVolume=s.enclosed/v0;
      s.volume=last.vol*s.relativeVolume;
      s.tip=50+(p[3*mark]-x.offset)/(5*stretch);
      if(x.aperture>0)for(let i=0;i<N;i++){
        const j=3*i,u=2*p[j]/x.aperture;
        if(p[j+1]>0&&abs(u)<1&&abs(p[j+2])<x.gap/2*(1-u*u)**.85){
          skin[i]=0;heat[i]=-.78;
        }
      }
      function world(pt,growth=1,center=null){
        const X=pt[0]*growth,u=axial(X)+x.offset,[y,z]=lateral(u);
        const a=radial(X)*f;
        const Y=mix(center?.[1]||0,pt[1],growth),Z=mix(center?.[2]||0,pt[2],growth);
        return [u,(Y*a+y)*correction,(Z*a+z)*correction];
      }
      s.dorsal=[];
      if(x.aperture>0){
        // Use the interpolated extents even inside the final partial step.
        const curve=fit.dorsal(0);
        s.dorsal=lift(curve.p.map(q=>[q[0]*x.aperture/curve.w,q[2]*x.gap/curve.h]),p,net.tris);
      }
      s.organs=[];
      function organ(key,color,q,growth){
        const scale=key==='gut'?gutScale(growth):airScale(growth);
        const {mesh,P}=q,v=mesh.v,air=key==='trachea';
        const path=P.map(q=>world(q,scale,air?q:null));
        for(let j=0;j<v.length;j+=3){
          const pt=world([v[j],v[j+1],v[j+2]],scale,air?P[Math.floor(j/3/mesh.K)]:null);
          v[j]=pt[0];v[j+1]=pt[1];v[j+2]=pt[2];
        }
        const width=key==='gut'?30:4;
        s.organs.push({key,color,width,opacity:clamp(growth*2),mesh,path,
          length:fit.length(path),...fit.stats(mesh,true)});
      }
      organ('gut',0xffb46c,intrinsic(true,x.midAge),x.growth);
      for(const side of [-1,1])organ('trachea',0xaadfff,intrinsic(false,x.trAge,side),x.airGrowth);
      function cord(key,color,growth,y,z,lo,hi){
        if(!growth)return;
        const path=Array.from({length:65},(_,i)=>{
          const u=mix(lo,hi,i/64),R=sqrt(4*u*(1-u))*shapeScale*(1-.14*ramp(abs(u-.5),.215,.39));
          return world([(u-.5)*500,R*y,R*z]);
        });
        s.organs.push({key,color,path,width:3*growth,opacity:clamp(growth*2)});
      }
      const start=ramp(x.gAge,95,185);
      cord('nerve',0xd9afff,start*x.nerve,-75*mix(.5,1,ramp(x.gAge,154,225)),0,.09,.89);
      for(const side of [-1,1])cord('muscle',0xef859f,start*x.muscle,-16,side*74,.13,.88);
    }
    const meanCue=mean(cue);
    return {initial:start,keys:Object.keys(initial),advance,pose,attach,
      v0,net,mark,fields:{b0,e0,memory},profile:{dx,dy,dz,cue}};
  }
  // Vertical rays lift the calibrated projected contour onto the current
  // envelope, including motion. The line is not a separate tear in the mesh.
  function lift(points,p,f){
    const y=new Float64Array(points.length).fill(-Infinity);
    const w=points[64][0]-points[0][0];
    for(let k=0;k<f.length;k+=3){
      const a=3*f[k],b=3*f[k+1],c=3*f[k+2];
      if(max(p[a+1],p[b+1],p[c+1])<0)continue;
      const lo=max(0,Math.ceil(64*(min(p[a],p[b],p[c])-points[0][0])/w-1e-7));
      const hi=min(64,Math.floor(64*(max(p[a],p[b],p[c])-points[0][0])/w+1e-7));
      if(lo>hi)continue;
      const x1=p[b]-p[a],z1=p[b+2]-p[a+2],x2=p[c]-p[a],z2=p[c+2]-p[a+2],d=x1*z2-z1*x2;
      if(abs(d)<1e-12)continue;
      for(let j=lo;j<=hi;j++)for(let side=0;side<2;side++){
        const i=side?(128-j)%128:j,X=points[i][0]-p[a],Z=points[i][1]-p[a+2];
        const u=(X*z2-Z*x2)/d,v=(Z*x1-X*z1)/d;
        if(u>=-1e-8&&v>=-1e-8&&u+v<=1+1e-8)y[i]=max(y[i],p[a+1]+u*(p[b+1]-p[a+1])+v*(p[c+1]-p[a+1]));
      }
    }
    if(!y.every(Number.isFinite))throw Error('Dorsal contour left the envelope');
    return points.map(([x,z],i)=>[x,y[i],z]);
  }
  const api={create};
  if(node)module.exports=api;
  g.FlyContinuous=api;
})(globalThis,FlyModel);
