// Floating-base spatial dynamics. Joint angles use RH local axes. SI units.
(function(A){
  'use strict';
  const P=A.physique,I=P.impact;
  const {PI,acos,atan2,min,max,sin,cos,sqrt,abs}=Math;
  // The drawing already resolves station and azimuth on each bone section.
  // Convert back to body-fixed metres once, before transferring to the worker.
  function tendon(model,p,at,links,nodes){
    const part=model.parts.get(p.id);
    const path=part.points.map((x,i)=>{
      const a=p.path[i],bone=a.on||'',name=bone.slice(1),s=bone[0];
      const frame=bone?model.parts.get(bone).p.frame:a.frame||p.frame;
      let link=links[frame],point=x.clone().applyMatrix4(model.frames.get(frame).clone().invert()).multiplyScalar(.001).toArray();
      if(name==='scapula'||name==='clavicle'||/^(finger|toe)\d_[1-3]$/.test(name)){
        link=at[s+(name.startsWith('finger')?'grasp':name.startsWith('toe')?'toe':'scap')];
        point=point.map((v,j)=>v-nodes[link].offset[j]);
      }else if(name==='ulna')link=at[s+'elbow'];
      return {link,point,bone};
    });
    const s=p.side,key=p.id.slice(1),sign=s==='R'?-1:1;
    const guide=(link,point)=>({link,point,bone:''});
    const insert=(where,link,point)=>path.splice(where,0,guide(link,point));
    const width=nodes[at[s+'yaw']].offset[0];
    const scale=Math.abs(width)/.1655;
    const upper=-nodes[at[s+'elbow']].offset[1],l=upper/.30;
    // Retinacular and joint guides move with their supporting bones.
    if(key.startsWith('triceps')){
      const end=path.at(-1).point,r=Math.max(.012,Math.hypot(end[1],end[2]));
      insert(-1,at[s+'elbow'],[end[0],r*1.24,-r*.87]);
    }
    if(key.startsWith('biceps')){
      insert(-1,at[s+'elbow'],[0,-.030*l,.004*l]);
      insert(-1,links[s+'lower'],[-sign*.019*l,-.024*l,.009*l]);
    }
    if(key==='deltoid'){
      insert(1,at[s+'scap'],[width-sign*.017*scale,.039*l,0]);
      path[2].point[1]-=.018*l;path[2].point[2]+=.012*l;
    }
    if(key==='deltoidA')insert(1,at[s+'scap'],[width+sign*.01*scale,.026*l,.031*l]);
    if(key==='gluteusM')insert(1,links.root,[path[0].point[0],path[0].point[1]*.36,.023*scale]);
    if(key==='footAb')insert(-1,links[s+'sole'],[path[1].point[0],nodes[at[s+'toe']].offset[1]-.015,nodes[at[s+'toe']].offset[2]-.006]);
    if(key==='inter1'||key==='inter2'){insert(-1,links[s+'palm'],[path[1].point[0],nodes[at[s+'grasp']].offset[1]+.009,.009]);insert(-1,at[s+'grasp'],[path[1].point[0],-.008,.012]);}
    return path;
  }

  function prepare(doc,cfg={},model=A.build(doc,"skin")){
    const v=doc.values,source=model.source,m=I.prepare(doc,cfg);
    const q=[],nodes=[],at={},links={},muscles=[],pads=[];
    const h=v.torso*.001,l=m.leg/.835,w=m.width/.1655;
    const part=k=>source.frames.find(f=>f.id===k).origin.map(a=>a*.001);
    const zero=[0,0,0],dims={};
    let scale=0;
    function joint(key,parent,axis,q0,c,rotor,lo,hi,offset=zero){
      const i=q.length;
      at[key]=i;q.push(q0);
      nodes.push({key,parent,axis,c,rotor,lo,hi,offset,mass:0,com:zero,inertia:0});
      return i;
    }
    function segment(link,i,mass,com,radius){
      if(link)links[link]=i;
      Object.assign(nodes[i],{mass,com,inertia:mass*radius**2});
      scale+=mass;
      return i;
    }
    const foot=v.foot*.001;
    const legs=['R','L'].map(s=>({s,a:-part(s+'shin')[1],b:-part(s+'sole')[1]}));
    const floorHeight=.94*min(...legs.map(p=>p.a+p.b));
    // The first three coordinates translate all bodies, without rotation.
    for(let i=0;i<3;i++)joint(['x','y','z'][i],i-1,i+3,i===1?floorHeight+.76*foot-.003:0,0,0,-2,2);
    const yaw=joint('pivot',2,1,0,0,.04,-1,1);
    const pitch=joint('tilt',yaw,0,0,0,.03,-.52,.6);
    const root=segment('root',joint('bank',pitch,2,0,0,.03,-.5,.5),10,[0,.026,0],.103*l);
    const twist=joint('twist',root,1,0,2.1,.054,-.64,.64);
    const lean=joint('lean',twist,0,0,13,.08,-.49,.76);
    const trunk=segment('body',joint('roll',lean,2,0,12,.08,-.52,.52),22,[0,h*.51,0],.133*w);
    const neck=joint('neckYaw',trunk,1,0,1,.018,-1,1,part('skull'));
    const nod=joint('nod',neck,0,0,1.2,.018,-.6,.6);
    const head=segment('skull',joint('neckRoll',nod,2,0,1.1,.018,-.57,.57),4.1,[0,.087,.016],.071);
    segment('mandible',joint('jaw',head,0,.045,.51,.002,-.04,.62,part('mandible')),.17,[0,-.028,.024],.04);

    for(const {s,a,b} of legs){
      const right=s==='R',k=right?1:-1,upper=-part(s+'lower')[1],fore=-part(s+'palm')[1];
      dims[s]={upper,fore,a,b};
      const scap=joint(s+'scap',trunk,1,0,2.6,.047,-.27,.32,[0,h,0]);
      // Humeral yaw, flexion and abduction. Positive pitch rotates -Y toward -Z.
      const initial=right ? .605 : -.26;
      const ax=joint(s+'yaw',scap,1,initial,1.03,.028,-1.9,2.02,[-k*m.width,0,0]);
      const swing=joint(s+'swing',ax,0,right?0:-.43,1.15,.018,-1.7,.95);
      const arm=segment(s+'upper',joint(s+'spread',swing,2,right?-PI/2:.38,1.1,.022,-1.95,1.95),
        1.65*m.armScale,[0,-upper*.48,0],.091*l);
      const elbow=joint(s+'elbow',arm,0,right?-1.88:-2.04,.36,.008,-2.34,-.035,[0,-upper,0]);
      const lower=segment(s+'lower',joint(s+'pron',elbow,1,0,.34,.003,-1.3,1.3),
        1.02*m.armScale,[0,-fore*.45,0],.071*l);
      const wrist=joint(s+'wrist',lower,0,0,.58,.005,-.66,.66,[0,-fore,0]);
      const palm=segment(s+'palm',joint(s+'deviation',wrist,2,0,.58,.005,-.5,.5),.39,[0,-m.hand*.53,0],.039);
      segment('',joint(s+'grasp',palm,0,.81,.08,.0007,.05,1.15,[0,-m.hand,0]),.086,[0,-.014,.009],.014);
      const lateral=.094*k,dz=-k*m.leg*min(.144,.09+.002*(v.muscle-55));
      const kneeAngle=acos(min(1,(floorHeight**2/cos(lateral)**2+dz**2-a*a-b*b)/(2*a*b)));
      const hipAngle=atan2(dz,floorHeight/cos(lateral))+atan2(b*sin(kneeAngle),a+b*cos(kneeAngle));
      const hy=joint(s+'hipYaw',root,1,0,3,.05,-.95,.95,part(s+'thigh'));
      const hz=joint(s+'abduct',hy,2,-lateral,6,.054,-.75,.75);
      const thigh=segment(s+'thigh',joint(s+'hip',hz,0,-hipAngle,6,.078,-1.7,.69),
        6.1,[0,-a*.43,0],.127*l);
      const shin=segment(s+'shin',joint(s+'knee',thigh,0,kneeAngle,5.2,.047,-.018,1.98,[0,-a,0]),
        2.87,[0,-b*.44,0],.117*l);
      const lowerLeg=joint(s+'ankle',shin,0,hipAngle-kneeAngle,2.6,.018,-.92,.71,[0,-b,0]);
      const sole=segment(s+'sole',joint(s+'invert',lowerLeg,2,lateral,1.3,.012,-.53,.53),
        .84,[0,-.046,.036],.055);
      const toe=segment('',joint(s+'toe',sole,0,0,.23,.0019,-.5,.37,[0,-.62*foot,1.12*foot]),.12,[0,-.009,.019],.023);
      for(const side of [-1,1])for(const [link,x,y,z] of [[sole,.24,-.76,-.35],[sole,.35,-.76,.87],[toe,.255,-.14,.33]])
        pads.push({s,link,local:[x*side*foot,y*foot,z*foot]});

      for(const p of source.parts){
        if(p.side!==s||!p.muscle)continue;
        const params=p.muscle.params;
        const peak=a=>max(...a.map(u=>u[1]*u[2]));
        const area=PI*.25*params.width*params.height*peak(p.profile)/peak(p.base)*(p.muscle.bulk||1)**2*cos(params.angle*PI/180);
        muscles.push({id:p.id,area:p.area,label:p.name,force:.42*area,path:tendon(model,p,at,links,nodes),
          solid:{mode:p.muscle.mode,p:{...params},side:p.side==='R'?-1:1,
            scale:sqrt(peak(p.profile)/peak(p.base))*(p.muscle.bulk||1)},
          attachments:p.attachments});
      }
    }
    if(muscles.length!==104||muscles.some(p=>p.path.some(a=>a.link===undefined)))throw Error('筋経路を確認してください。');
    for(const n of nodes){n.mass*=m.mass/scale;n.inertia*=m.mass/scale}
    // An earlier optimisation can supply one initial population member.
    // It is always re-simulated with the current mass, geometry and contacts.
    const hint=P.spatial.routeHints;
    const entry=hint?.[m.straight?1:0];
    const warm=entry&&{goal:entry.goal,plan:muscles.map(p=>entry.bursts[p.id])};
    const group=cfg.driveSet?P.spatial.refinedHints:P.spatial.dynamicHints;
    const opt=cfg.dynamic&&group?.[m.straight?1:0];
    if(cfg.dynamic&&cfg.driveSet===2)m.solidStep=.002;
    const optimized=opt&&{goal:opt.goal,plan:muscles.map(p=>opt.bursts[p.id]),count:opt.count};
    return Object.assign(m,{at,links,nodes,muscles,pads,dims,q0:q,foot,warm,optimized,
      nonlinear:!!(cfg.nonlinear||cfg.nodal||cfg.dynamic),nodal:!!(cfg.nodal||cfg.dynamic),dynamic:!!cfg.dynamic,bagY:q[1]+h,bagZ:(m.upper+m.fore+m.hand)*.827+m.fist+m.radius});
  }


  function spatial(base,solid,nodal,dynamic){
    const {min,max,abs,sqrt,exp,cos,sin,hypot,PI}=Math;
    const vec=n=>new Float64Array(n),clamp=(a,l,h)=>min(h,max(l,a));
    const zero=[0,0,0];
    function system(m,elastic=false){
      const {nodes,links,at,pads,muscles,q0}=m,N=nodes.length;
      const q=Float64Array.from(q0),v=vec(N),f=vec(N),M=vec(N*N);
      const X=vec(N),Y=vec(N),Z=vec(N),W=vec(N),U=vec(N),V=vec(N);
      const px=vec(N),py=vec(N),pz=vec(N),wx=vec(N),wy=vec(N),wz=vec(N);
      const ax=vec(N),ay=vec(N),az=vec(N),cx=vec(N),cy=vec(N),cz=vec(N);
      const R=vec(9*N),parent=Int32Array.from(nodes,n=>n.parent);
      const active=vec(104),tension=vec(104),length=vec(104),input=vec(104);
      const foot=pads.map(a=>({...a,anchorX:0,anchorZ:0,weight:0,forces:vec(7)}));
      const sole=vec(6),com=vec(3),hand=vec(6),normal=vec(N);
      const origin=[0,-m.hand,0],palm=links.Rpalm;
      R[18]=R[22]=R[26]=1;
      X[0]=Y[1]=Z[2]=1;
      function forward(){
        px[2]=q[0];py[2]=q[1];pz[2]=q[2];
        for(let i=3;i<N;i++){
          const a=nodes[i],j=parent[i],k=j*9,u=i*9,d=a.offset;
          const x=R[k]*d[0]+R[k+3]*d[1]+R[k+6]*d[2];
          const y=R[k+1]*d[0]+R[k+4]*d[1]+R[k+7]*d[2];
          const z=R[k+2]*d[0]+R[k+5]*d[1]+R[k+8]*d[2];
          px[i]=px[j]+x;py[i]=py[j]+y;pz[i]=pz[j]+z;
          const b=a.axis*3,o=(b+3)%9,e=(b+6)%9,c=cos(q[i]),s=sin(q[i]);
          for(let t=0;t<3;t++){
            R[u+b+t]=R[k+b+t];
            R[u+o+t]=R[k+o+t]*c+R[k+e+t]*s;
            R[u+e+t]=R[k+e+t]*c-R[k+o+t]*s;
          }
          W[i]=R[k+b];U[i]=R[k+b+1];V[i]=R[k+b+2];
          const l=wx[j],n=wy[j],p=wz[j],dx=W[i]*v[i],dy=U[i]*v[i],dz=V[i]*v[i];
          wx[i]=l+dx;wy[i]=n+dy;wz[i]=p+dz;
          ax[i]=ax[j]+n*dz-p*dy;ay[i]=ay[j]+p*dx-l*dz;az[i]=az[j]+l*dy-n*dx;
          const hx=n*z-p*y,hy=p*x-l*z,hz=l*y-n*x;
          cx[i]=cx[j]+ay[j]*z-az[j]*y+n*hz-p*hy;
          cy[i]=cy[j]+az[j]*x-ax[j]*z+p*hx-l*hz;
          cz[i]=cz[j]+ax[j]*y-ay[j]*x+l*hy-n*hx;
        }
      }
      function jac(i,x,y,z){
        for(let j=i;j>=3;j=parent[j]){
          const a=x-px[j],b=y-py[j],c=z-pz[j];
          X[j]=U[j]*c-V[j]*b;Y[j]=V[j]*a-W[j]*c;Z[j]=W[j]*b-U[j]*a;
        }
      }
      function point(i,d,out){
        const k=i*9;
        const x=R[k]*d[0]+R[k+3]*d[1]+R[k+6]*d[2];
        const y=R[k+1]*d[0]+R[k+4]*d[1]+R[k+7]*d[2];
        const z=R[k+2]*d[0]+R[k+5]*d[1]+R[k+8]*d[2];
        out[0]=x+px[i];out[1]=y+py[i];out[2]=z+pz[i];
        jac(i,out[0],out[1],out[2]);
        out[3]=out[4]=out[5]=0;
        for(let j=i;j>=0;j=parent[j]){
          out[3]+=X[j]*v[j];out[4]+=Y[j]*v[j];out[5]+=Z[j]*v[j];
        }
        return out;
      }
      // Each body contributes m Jv^T Jv + Jw^T I Jw and the centrifugal,
      // Coriolis and gravity terms. Inertia about each centroid is isotropic.
      function inertia(){
        M.fill(0);f.fill(0);com.fill(0);
        for(let i=3;i<N;i++){
          const a=nodes[i],mass=a.mass;
          if(!mass)continue;
          const k=9*i,d=a.com,I=a.inertia;
          const x=R[k]*d[0]+R[k+3]*d[1]+R[k+6]*d[2];
          const y=R[k+1]*d[0]+R[k+4]*d[1]+R[k+7]*d[2];
          const z=R[k+2]*d[0]+R[k+5]*d[1]+R[k+8]*d[2];
          const l=wx[i],n=wy[i],p=wz[i],hx=n*z-p*y,hy=p*x-l*z,hz=l*y-n*x;
          const fx=-mass*(cx[i]+ay[i]*z-az[i]*y+n*hz-p*hy);
          const fy=-mass*(cy[i]+az[i]*x-ax[i]*z+p*hx-l*hz+9.81);
          const fz=-mass*(cz[i]+ax[i]*y-ay[i]*x+l*hy-n*hx);
          com[0]+=mass*(x+px[i]);com[1]+=mass*(y+py[i]);com[2]+=mass*(z+pz[i]);
          jac(i,x+px[i],y+py[i],z+pz[i]);
          for(let j=i;j>=0;j=parent[j]){
            const r=N*j;
            f[j]+=fx*X[j]+fy*Y[j]+fz*Z[j]-I*(ax[i]*W[j]+ay[i]*U[j]+az[i]*V[j]);
            for(let h=j;h>=0;h=parent[h])M[r+h]+=mass*(X[j]*X[h]+Y[j]*Y[h]+Z[j]*Z[h])
              +I*(W[j]*W[h]+U[j]*U[h]+V[j]*V[h]);
          }
        }
        for(let j=0;j<3;j++)com[j]/=m.mass;
      }
      // Solve for a positive distribution giving zero net wrench at rest.
      // The same local pad stiffnesses are retained after movement begins.
      function support(){
        for(const a of foot){
          point(a.link,a.local,sole);a.anchorX=sole[0];a.anchorZ=sole[2];
          a.rest=sole[1]+.003;
        }
        let x=0,z=0;
        for(let k=0;k<10;k++){
          let dx=0,dz=0,xx=0,xz=0,zz=0,sum=0;
          for(const a of foot){
            const u=a.anchorX-com[0],w=a.anchorZ-com[2];
            const s=a.weight=(a.link===at[a.s+'toe'] ? .065 : 1)*exp(u*x+w*z);
            dx+=u*s;dz+=w*s;sum+=s;xx+=u*u*s;xz+=u*w*s;zz+=w*w*s;
          }
          const det=xx*zz-xz*xz;
          x-=(zz*dx-xz*dz)/det;z-=(xx*dz-xz*dx)/det;
          for(const a of foot)a.weight/=sum;
        }
      }
      const ground=vec(6);
      function floor(){
        ground.fill(0);
        for(const a of foot){
          point(a.link,a.local,sole);
          const x=sole[0],z=sole[2],penetration=a.rest-sole[1],data=a.forces;
          const k=m.mass*9.81*a.weight/.003;
          const fy=penetration>0?max(0,k*(penetration-.006*sole[4])):0;
          const tx=-k*(.48*(x-a.anchorX)+.004*sole[3]);
          const tz=-k*(.48*(z-a.anchorZ)+.004*sole[5]);
          const ratio=min(1,m.friction*fy/max(1e-10,sqrt(tx*tx+tz*tz)));
          const fx=tx*ratio,fz=tz*ratio;
          if(!fy){a.anchorX=x;a.anchorZ=z}
          else if(ratio<1){
            a.anchorX=x+(fx/k+.004*sole[3])/.48;
            a.anchorZ=z+(fz/k+.004*sole[5])/.48;
          }
          data[0]=x;data[1]=sole[1];data[2]=z;data[3]=fx;data[4]=fy;data[5]=fz;data[6]=fy>0&&ratio<1?1:0;
          const g=a.s==='R'?0:3;
          ground[g]+=fx;ground[g+1]+=fy;ground[g+2]+=fz;
          for(let j=a.link;j>=0;j=parent[j])f[j]+=X[j]*fx+Y[j]*fy+Z[j]*fz;
        }
      }
      // Exact virtual work for a routed polyline. Equal opposite tensions
      // cancel above the common ancestor. Only moving spans need updating.
      const fixed=vec(104),spans=[],arms=vec(104*N),index=[],route=[];
      for(let j=0;j<104;j++){
        const row=muscles[j],a=row.path,visited=new Set();
        route.push(a.map(()=>vec(3)));
        for(let p=1;p<a.length;p++){
          const u=a[p-1],w=a[p];
          let i=u.link,k=w.link;
          if(i===k){fixed[j]+=hypot(...u.point.map((x,t)=>x-w.point[t]));continue}
          const joints=[];
          while(i!==k){
            if(i>k){joints.push(i);visited.add(i);i=parent[i]}
            else{joints.push(-k);visited.add(k);k=parent[k]}
          }
          spans.push({j,u,w,joints});
        }
        index.push([...visited]);
      }
      function position({link:i,point:d},o){
        const k=i*9;
        o[0]=px[i]+R[k]*d[0]+R[k+3]*d[1]+R[k+6]*d[2];
        o[1]=py[i]+R[k+1]*d[0]+R[k+4]*d[1]+R[k+7]*d[2];
        o[2]=pz[i]+R[k+2]*d[0]+R[k+5]*d[1]+R[k+8]*d[2];
        return o;
      }
      function points(j){return muscles[j].path.map((a,k)=>position(a,route[j][k]))}
      const a0=vec(3),a1=vec(3);
      function geometry(){
        arms.fill(0);length.set(fixed);
        for(let k=0;k<spans.length;k++){
          const a=spans[k],u=position(a.u,a0),w=position(a.w,a1);
          const x=w[0]-u[0],y=w[1]-u[1],z=w[2]-u[2],l=sqrt(x*x+y*y+z*z);
          length[a.j]+=l;
          if(l<1e-10)continue;
          for(let t=0;t<a.joints.length;t++){
            const key=a.joints[t],i=abs(key);
            const dx=u[0]-px[i],dy=u[1]-py[i],dz=u[2]-pz[i];
            arms[a.j*N+i]+=((dy*z-dz*y)*W[i]+(dz*x-dx*z)*U[i]+(dx*y-dy*x)*V[i])*(key<0?-1:1)/l;
          }
        }
      }

      // Muscle recruitment. The desired wrench is used only in this bounded
      // least-squares solve. No tracking torque enters the equations of motion.
      // hold is an allocation target only. step() has no access to its magnitude.
      const hold=vec(N),demand=vec(N),residual=vec(N),coeff=vec(N*104),weight=vec(N),norm=vec(104);
      const rest=vec(104),standing=vec(104),capacity=vec(104),K=vec(N),C=vec(N);
      const fallback=[0,0,0];
      function coefficients(allocate=true){
        if(allocate)weight.fill(0);
        for(let j=0;j<104;j++){
          let speed=0;
          const ix=index[j],off=j*N;
          for(let k=0;k<ix.length;k++)speed+=arms[off+ix[k]]*v[ix[k]];
          const g=speed/(rest[j]*7.2),dl=(length[j]-rest[j])/(.48*rest[j]);
          const peak=capacity[j]=muscles[j].force*exp(-dl*dl)*(g>=0?max(0,1-g)/(1+1.3*g):min(1.28,1-.55*g));
          if(!allocate)continue;
          for(let k=0;k<ix.length;k++){
            const i=ix[k],x=coeff[off+i]=arms[off+i]*peak;
            weight[i]+=x*x;
          }
        }
        if(allocate)for(let i=6;i<N;i++)weight[i]=1/max(.0001,weight[i]);
      }
      function recruit(iterations){
        residual.set(demand);
        for(let j=0;j<104;j++){
          const ix=index[j],off=j*N;
          let n=0;
          for(let k=0;k<ix.length;k++){
            const i=ix[k],c=coeff[off+i];
            n+=weight[i]*c*c;
            residual[i]-=c*input[j];
          }
          norm[j]=1/(n+1e-8);
        }
        for(let loop=0;loop<iterations;loop++){
          for(let jj=0;jj<104;jj++){
            const j=loop%2?103-jj:jj,ix=index[j],off=j*N;
            let delta=0;
            for(let k=0;k<ix.length;k++){
              const i=ix[k];delta+=coeff[off+i]*weight[i]*residual[i];
            }
            const old=input[j],next=clamp(old+delta*norm[j],0,1);
            if(next===old)continue;
            input[j]=next;
            for(let k=0;k<ix.length;k++){
              const i=ix[k];residual[i]-=coeff[off+i]*(next-old);
            }
          }
        }
      }
      const pulse=vec(104);
      const start=vec(3);
      let nextUpdate=0;
      function control(plan,t,exit){
        coefficients();
        for(let i=6;i<N;i++)demand[i]=hold[i]+K[i]*(q0[i]-q[i])-C[i]*v[i];
        const fbZ=1500*q[2]+480*v[2],fbX=100*q[0]+32*v[0];
        demand[at.Rankle]+=fbZ;demand[at.Lankle]+=fbZ;
        demand[at.Rinvert]-=fbX;demand[at.Linvert]-=fbX;
        pulse.fill(0);
        if(!exit)for(let j=0;j<104;j++){
          const p=plan[j]||fallback,s=t-p[0];
          const a=pulse[j]=p[2]*clamp(min(s,p[1]-s)/.024,0,1);
          if(a===0)continue;
          const ix=index[j],off=j*N;
          for(let k=0;k<ix.length;k++){
            const i=ix[k];demand[i]+=a*coeff[off+i];
          }
        }
        if(t>=-1e-9){
          const p=plan.goal;
          const a=p?clamp(min(t-p[0],p[0]+p[1]-t)/.045,0,1):0;
          if(!exit&&p?.[4]){
            // Axial couples for loading and uncoiling are recruitment
            // objectives only. Tendon forces supply all active torques.
            const swing=p[0]-.038;
            const load=clamp(min(t,swing-t)/.039,0,1),unwind=clamp((t-swing)/.043,0,1);
            const turn=p[4]*(unwind-load);
            demand[at.twist]+=turn;
            demand[at.RhipYaw]-=p[5]*turn;
            demand[at.LhipYaw]-=p[5]*turn;
          }
          point(palm,origin,hand);
          const s=exit ? .074 : (p?.[3]??1);
          const fx=-s*(2200*(hand[0]-start[0])+100*hand[3]);
          const fy=-s*(2250*(hand[1]-start[1])+105*hand[4]);
          const fz=exit?-90*(hand[2]-start[2])-11*hand[5]:p?a*p[2]:0;
          // Task feedback enters only through the muscle allocation objective.
          for(let i=palm;i>=at.Rscap;i=parent[i]){
            demand[i]+=X[i]*fx+Y[i]*fy+Z[i]*fz;
          }
        }
        recruit(6);
        // Each motor channel also receives its own excitatory burst.
        for(let j=0;j<104;j++)if(pulse[j]>input[j])input[j]=pulse[j];
      }
      let tissue;
      function apply(out,i,p,force,weight){
        jac(i,p[0],p[1],p[2]);
        for(let j=i;j>=0;j=parent[j])
          out[j]+=weight*(X[j]*force[0]+Y[j]*force[1]+Z[j]*force[2]);
      }
      function drive(plan,t,h,exit=0,raw=null){
        geometry();
        if(raw){input.set(raw);coefficients()}
        else if(t+1e-9>=nextUpdate){control(plan,t,exit);nextUpdate=t+.004}
        else coefficients(false);
        const rise=1-exp(-h/.009),fall=1-exp(-h/.012);
        for(let j=0;j<104;j++){
          active[j]+=(input[j]-active[j])*(input[j]>active[j]?rise:fall);
        }
        if(tissue)tissue.update(t,length,active,capacity,tension,f,exit);
        for(let j=0;j<104;j++){
          const force=tissue?tension[j]:(tension[j]=active[j]*capacity[j]),ix=index[j],off=j*N;
          for(let k=0;k<ix.length;k++){
            const i=ix[k];f[i]+=arms[off+i]*force;
          }
        }
      }

      function fist(nx=0,nz=0){
        point(palm,origin,hand);
        for(let i=palm;i>=0;i=parent[i])normal[i]=nx*X[i]+nz*Z[i];
        return hand;
      }
      // Reverse LDL elimination preserves the sparsity of the kinematic
      // tree. Viscous loss is implicit. No elastic joint or posture spring.
      function step(h,force){
        if(force)for(let i=palm;i>=0;i=parent[i])f[i]-=normal[i]*force;
        for(let j=N-1;j>=0;j--){
          const row=j*N,a=nodes[j];
          M[row+j]+=a.rotor+h*a.c;
          f[j]-=a.c*v[j];
          const inv=1/M[row+j];
          for(let i=parent[j];i>=0;i=parent[i]){
            const factor=M[row+i]*inv;
            f[i]-=factor*f[j];
            for(let k=i;k>=0;k=parent[k])M[N*i+k]-=factor*M[row+k];
          }
        }
        for(let i=0;i<N;i++){
          const row=i*N;
          for(let j=parent[i];j>=0;j=parent[j])f[i]-=M[row+j]*f[j];
          f[i]/=M[row+i];v[i]+=h*f[i];q[i]+=h*v[i];
          if(!(q[i]>=nodes[i].lo&&q[i]<=nodes[i].hi&&abs(v[i])<38))return -(i+1);
        }
        return 1;
      }
      function reset(){
        tissue?.reset();q.set(q0);v.fill(0);active.set(standing);input.set(standing);pulse.fill(0);nextUpdate=0;
        for(const a of foot){a.anchorX=a.x0;a.anchorZ=a.z0}
      }
      forward();inertia();support();floor();geometry();
      for(const a of foot){a.x0=a.anchorX;a.z0=a.anchorZ}
      start.set(fist().subarray(0,3));rest.set(length);
      const gain={twist:[54,11],lean:[370,53],roll:[375,51],neckYaw:[5,.45],nod:[9,1],neckRoll:[9,1],jaw:[2,.1],
        scap:[94,4],yaw:[12,1.8],swing:[42,3.3],spread:[44,3.7],elbow:[6,.7],pron:[5,.24],wrist:[12,.32],deviation:[12,.32],grasp:[1,.05],
        hipYaw:[190,14],abduct:[490,38],hip:[560,43],knee:[500,37],ankle:[260,23],invert:[195,9],toe:[11,.2]};
      for(let i=6;i<N;i++){
        demand[i]=hold[i]=-f[i];
        [K[i],C[i]]=gain[nodes[i].key.replace(/^[RL]/,'')];
      }
      coefficients();recruit(1500);standing.set(input);reset();
      if(elastic){
        tissue=m.nodal?nodal.assemble(m,rest,points,apply,solid,R,m.dynamic?dynamic:null):solid.assemble(m,rest,points,apply);
        // Balance the actual elastic reactions at the guard. Change the
        // recruitment target, never add a balancing torque to dynamics.
        const load=vec(N),resolved=vec(N);
        for(let iter=0;iter<8;iter++){
          load.fill(0);tissue.reset();
          tissue.update(0,rest,standing,capacity,tension,load,0);
          resolved.set(hold);
          for(let j=0;j<104;j++)for(const i of index[j]){
            const arm=arms[j*N+i];
            load[i]+=arm*tension[j];
            resolved[i]+=arm*standing[j]*capacity[j];
          }
          for(let i=6;i<N;i++)demand[i]=resolved[i]-load[i];
          recruit(600);standing.set(input);
        }
        hold.set(demand);reset();
      }
      return {tissue,arms,index,points,geometry,M,q,v,f,standing,rest,residual,hold,input,pulse,demand,com,ground,foot,R,px,py,pz,parent,active,tension,length,input,hand,normal,
        forward,inertia,drive,floor,step,reset,fist,point};
    }


    // Force-based spatial Euler-Bernoulli elements with Saint-Venant torsion.
    // The tree is statically determinate at the frozen contact pose. Integrate
    // the unit-load energy exactly (moment varies linearly on each element).
    function frame(m,b,nx,nz){
      const points=['Rupper','Rlower','Rpalm'].map(id=>{
        const i=m.links[id];return [b.px[i],b.py[i],b.pz[i]];
      });
      const tip=b.hand;points.push(tip);
      const scale=m.bone**.65*m.armScale**.13;
      const spans=[['肩',.041,.75e9,.16],['上腕',.026,5e9,.84],['肘',.029,1.55e9,.15],
        ['前腕',.023,5e9,.85],['手首',.022,1.5e9,.31],['拳',.033,.65e9,.69]];
      const loads={};let compliance=0;
      for(let i=0;i<6;i++){
        const j=i>>1,[name,r0,E,f]=spans[i],r=r0*scale,A=PI*r*r,I=A*r*r/4;
        const a=points[j],end=points[j+1],L=hypot(end[0]-a[0],end[1]-a[1],end[2]-a[2]);
        const u=(end[0]-a[0])/L,v=(end[1]-a[1])/L,w=(end[2]-a[2])/L;
        const axial=abs(nx*u+nz*w),shear=sqrt(max(0,1-axial**2));
        const G=E/2.64,dx=L*f/2;
        const torsion=abs((tip[1]-a[1])*(nz*u-nx*w)+v*((tip[2]-a[2])*nx-(tip[0]-a[0])*nz));
        function bend(l){
          const x=tip[0]-a[0]-l*u,y=tip[1]-a[1]-l*v,z=tip[2]-a[2]-l*w;
          return max(0,y*y+(z*nx-x*nz)**2-torsion*torsion);
        }
        let peak=0;
        for(let h=0;h<2;h++){
          const x=(i%2?1-f:0)*L+h*dx;
          const p=bend(x),q=bend(x+dx);
          peak=max(peak,p,q);
          compliance+=dx*(axial**2/(E*A)+(p+4*bend(x+.5*dx)+q)/(6*E*I)+torsion**2/(2*G*I));
        }
        const moment=sqrt(peak),stress=(axial/A+moment*r/I)*1e-6;
        loads[name]={moment,stress,torsion,axial,shear};
      }
      return {compliance,loads};
    }

    function jointAudit(m,b){
      const loss=vec(45),total=vec(45),a=vec(6),p=vec(6);
      let gap=0,slip=0,work=0;
      function sample(t,h,before){
        for(let j=3;j<45;j++){
          const n=m.nodes[j];
          b.point(j,zero,a);b.point(n.parent,n.offset,p);
          for(let k=0;k<3;k++){
            gap=max(gap,abs(a[k]-p[k]));
            slip=max(slip,abs(a[k+3]-p[k+3]));
          }
          if(j>=6){
            const d=n.c*b.v[j]**2*h;
            total[j]+=d;
            if(before&&t>=0)loss[j]+=d;
          }
        }
        if(before&&t>=0)for(let j=0;j<104;j++)for(const i of b.index[j])
          work+=h*b.v[i]*b.arms[j*45+i]*b.tension[j];
      }
      return {sample,result:()=>({loss,total,gap,slip,work,pre:loss.reduce((s,x)=>s+x,0),all:total.reduce((s,x)=>s+x,0)})};
    }
    function simulation(m,elastic=m.nonlinear){
      const b=system(m,elastic),bag=base.prepareBag(m),{basis}=bag;
      const [startX,startY,startZ]=b.fist();
      const bagX=startX;
      const trail=vec(42000),D=m.fist+m.radius,L=1.22;
      const w=vec(basis.length),speed=vec(basis.length);
      const columns=b.index.flatMap((row,j)=>row.map(i=>45*j+i));
      function run(plan,{dt=.002,sub=.00025,modes=48,record=false,debug,follow=0,guard=0,progress=null}={}){
        let lastProgress=-1;
        const samples=[],audit=record?jointAudit(m,b):null;b.reset();w.fill(0);speed.fill(0);
        let solidFrame=null,solidTime;
        function save(hand,force,watts,dent,flex){
          if(progress&&t>lastProgress+.05){
            lastProgress=t;progress(min(.99,(t+guard)/((exit||.6)+guard+follow)));
          }
          const arms=new Float32Array(columns.length);
          for(let j=0;j<columns.length;j++)arms[j]=b.arms[columns[j]];
          if(b.tissue&&solidTime!==b.tissue.time){
            solidFrame=b.tissue.packed.slice();solidTime=b.tissue.time;
          }
          samples.push({t,solidFrame,nodes:b.tissue?.snapshot?.(),input:b.input.slice(),arms,q:b.q.slice(),v:b.v.slice(),force,watts,dent,x,
            y:flex?w.slice(0,modes):null,active:b.active.slice(),length:b.length.slice(),tension:b.tension.slice(),
            ground:b.ground.slice(),pads:b.foot.map(p=>p.forces.slice()),hand:hand.slice(),com:b.com.slice()});
        }
        let t=-guard,hit=-1,exit=0,release=0,nx=0,nz=1,bagY=m.bagY,arm,stiffness=0,approach=0;
        let x=0,omega=0,theta=0,maxSwing=0,swingT=0,peak=0,power=0,peakT=0,powerT=0,maxDent=0,dentT=0;
        let impulse=0,work=0,deviation=0,back=0,furthest=startZ,N=0,contributions;
        const reject=(key)=>{if(debug){debug[key]=(debug[key]||0)+1;debug.t=t}return null};
        while(t<.61){
          b.forward();
          const hand=b.fist(nx,nz),dx=bagX-hand[0],dz=m.bagZ-hand[2],d=sqrt(dx*dx+dz*dz);
          if(hit<0){
            trail[N++]=hand[0]-startX;trail[N++]=hand[1]-startY;trail[N++]=hand[2]-startZ;
            furthest=max(furthest,hand[2]);back=max(back,furthest-hand[2]);
            if(d<=D){
              hit=t;nx=dx/d;nz=dz/d;bagY=hand[1];
              if(nz<.52||abs(bagY-m.bagY)>.165)return reject('aim');
              const id=m.links.Rpalm;
              if((hand[0]-b.px[id])*nx+(hand[2]-b.pz[id])*nz<m.hand*.5)return reject('wrist');
              b.fist(nx,nz);
              const u=hand[0]-startX,v=hand[1]-startY,z=hand[2]-startZ,l2=u*u+v*v+z*z;
              for(let i=0;i<N;i+=3){
                const a=trail[i],c=trail[i+1],e=trail[i+2],k=clamp((a*u+c*v+e*z)/l2,0,1);
                deviation=max(deviation,(a-k*u)**2+(c-k*v)**2+(e-k*z)**2);
              }
              deviation=sqrt(deviation);
              arm=frame(m,b,nx,nz);
              stiffness=1/(1/165000+arm.compliance);
              contributions=[0,0,0,0,0,0];
              for(let i=id;i>=0;i=b.parent[i]){
                const k=i<3?0:i<6?1:i<9?2:i<m.at.Relbow?3:i===m.at.Relbow?4:5;
                contributions[k]+=b.normal[i]*b.v[i];
              }
              approach=hand[3]*nx+hand[5]*nz;
              if(approach<.12)return reject('speed');
            }
          }
          const h=hit<0&&d>D+.009?dt:sub;
          let force=0,dent=0,surface=0;
          if(hit>=0){
            let offset=0,vel=0;
            for(let i=0;i<modes;i++){
              const p=basis[i].proj;
              offset+=p*w[i];vel+=p*speed[i];dent+=w[i];
            }
            surface=vel+L*cos(theta)*omega;
            force=max(0,D-dx*nx-dz*nz-x-offset)*stiffness;
            if(t>hit&&!force){
              if(!release)release=t;
              if(!exit)exit=t;
              if(t-exit>=.008)break;
            }else exit=0;
            if(hypot(dx*nz-dz*nx,hand[1]-bagY)>m.fist*1.25||t-hit>.084)return reject('slip');
            if(force>peak){peak=force;peakT=t}
            if(force*surface>power){power=force*surface;powerT=t}
            if(dent>maxDent){maxDent=dent;dentT=t}
            work+=h*force*surface;impulse+=h*force;
          }
          b.inertia();b.floor();b.drive(plan,t,h,release);
          if(record){audit.sample(t,h,hit<0);save(hand,force,force*surface,dent,hit>=0)}
          const ok=b.step(h,force);
          if(ok<0)return reject(m.nodes[-1-ok].key);
          if(hit>=0){
            for(let i=0;i<modes;i++){
              const a=basis[i];
              speed[i]+=h*(a.gain*force-a.omega2*w[i]-a.damp*speed[i]);w[i]+=h*speed[i];
            }
            omega+=h*((force*cos(theta)/m.bagMass-9.81*sin(theta))/L-.29*omega);
            theta+=omega*h;x=L*sin(theta);
          }
          t+=h;
        }
        if(!exit||t-exit<.00799||!(power>0&&work>0&&maxDent<m.radius))return reject('miss');
        let returnHand=0,returnAngle=0,returnSpeed=0,returnBase=0,returnVelocity=0,recontact=0,settled=0;
        if(follow){
          let capture=t;
          // Continue the same articulated state. No projection to q0 and no
          // reset of muscle activation, foot slip anchors, or joint velocity.
          while(t<exit+follow){
            b.forward();const hand=b.fist();
            const flex=t<exit+.135,h=flex?min(dt,.001):min(dt*2,.002);
            b.inertia();b.floor();b.drive(plan,t,h,exit);
            let dent=0,offset=0;
            if(flex){
              for(let i=0;i<modes;i++){dent+=w[i];offset+=basis[i].proj*w[i]}
            }
            const gap=hypot(hand[0]-bagX-x*nx,hand[2]-m.bagZ-x*nz)-D-offset;
            recontact=max(recontact,-gap);
            if(record)audit.sample(t,h,false);
            if(record&&(t>=capture||(m.nodal&&b.tissue&&solidTime!==b.tissue.time))){
              capture=t+(flex ? .00199 : .00599);
              save(hand,0,0,dent,flex);
            }
            const miss=hypot(hand[0]-startX,hand[1]-startY,hand[2]-startZ);
            let angle=0,rate=0;
            for(let j=3;j<45;j++){
              angle=max(angle,abs(b.q[j]-m.q0[j]));rate=max(rate,abs(b.v[j]));
            }
            if(miss>.020||angle>.07||rate>.25)settled=t;
            if(t>=exit+follow-.12){
              returnHand=max(returnHand,miss);returnAngle=max(returnAngle,angle);
              returnBase=max(returnBase,hypot(b.q[0],b.q[1]-m.q0[1],b.q[2]));
              returnSpeed=max(returnSpeed,rate);returnVelocity=max(returnVelocity,hypot(...hand.subarray(3,6)));
            }
            const ok=b.step(h,0);
            if(ok<0)return reject(m.nodes[-1-ok].key);
            if(flex){
              const n=Math.ceil(h/sub),dh=h/n;
              for(let l=0;l<n;l++)for(let i=0;i<modes;i++){
                const a=basis[i];speed[i]-=dh*(a.omega2*w[i]+a.damp*speed[i]);w[i]+=dh*speed[i];
              }
            }
            omega-=h*(9.81*sin(theta)/L+.29*omega);theta+=omega*h;x=L*sin(theta);t+=h;
            if(x>maxSwing){maxSwing=x;swingT=t}
          }
        }
        return {joints:audit?.result(),solid:b.tissue?.stats(),hit,exit,release,peak,peakT,power,powerT,impulse,work,nx,nz,maxDent,dentT,maxSwing,swingT,
          approach,contributions,frame:arm,plan,samples,bagX,bagY,bag,back,deviation,guard,
          returnHand,returnAngle,returnSpeed,returnBase,returnVelocity,settled,recontact,
          lateral:hypot(trail[N-3],trail[N-2]),maxStress:max(...Object.values(arm.loads).map(x=>x.stress))};
      }
      return {b,bag,run,columns};
    }

    const precise={dt:.0005,sub:.0000625,modes:204,guard:.16,follow:2.45};
    function admissible(m,r){
      return !m.straight||r.deviation<=.010&&r.back<=.006&&r.lateral<=.055;
    }
    function returned(r){
      return r.returnHand<=.020&&r.returnBase<=.018&&r.returnAngle<=.070&&
        r.returnSpeed<=.25&&r.returnVelocity<=.055&&r.recontact<=.001;
    }

    function optimize(m,progress=()=>{}){
      if(m.dynamic&&!dynamic)throw Error("動的 FEM を読み込めません");
      if(m.dynamic)return dynamic.optimize(m,progress,simulation,precise,admissible,returned);
      const sim=simulation(m,false),ms=m.muscles;
      if(hypot(...sim.b.residual)>.003)throw Error('この体型では筋力で構えを保持できません。体型・筋量を確認してください。');
      let seed=m.seed||56329,count=0,valid=0;
      const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      const noise=()=>random()+random()+random()-1.5;
      const ordered=[],feasible=[];
      const powerScale=clamp(ms.find(x=>x.id==='Rpec').force/895,.35,2);
      const scale=clamp(Math.sqrt(powerScale),.63,1.7),clock=1/scale;
      function example(f,p,tr,rot,lag,leg,bend=1,t=.06){
        const params={Rpec:[t,.20,p],Loblique:[.01,.2,rot],Rgluteus:[.025,.15,leg],Rsoleus:[.025,.15,leg],
          RvastLat:[.025,.16,leg]};
        for(const id of ['Rtriceps','RtricepsLat','RtricepsMed'])params[id]=[t+lag,.24,tr];
        const plan=ms.map(u=>{
          const a=params[u.id];
          return a?[a[0]*clock,min(.355,a[1]*clock),min(1,a[2]/scale)]:[.04,.15,0];
        });
        plan.goal=[t*clock,.255*clock,f*scale,bend];return plan;
      }
      function wind(n){
        const go=.107+.185*random(),start=.006+.025*random(),bend=.08+1.35*random();
        const p=example(52+127*random(),random()*.32,.12+.65*random(),0,.06*random()-.026,0,bend,go);
        const release=go*clock-.085*random(),amp=.08+.89*random();
        const set=(key,on,d,a)=>{
          const j=ms.findIndex(s=>s.id===key);
          p[j]=[clamp(on,0,.32),clamp(d,.04,.355),clamp(a/scale,0,1)];
        };
        set('Roblique',start,release-start,amp);
        set('Loblique',release,.18,.4+.6*random());
        set('Llat',start,release-start,.42*random());
        set('Rlat',release,.115,.4*random());
        set('Rerector',start,release,.3*random());
        set('Lerector',release,.14,.3*random());
        set('Lgluteus',start,release,.27*random());
        for(const key of ['Rgluteus','RvastLat','Rsoleus'])set(key,release-.035,.12,.27*random());
        if(n%2)set('RgluteusM',start,release-start,.5*random());
        if(n%3!==0)p.goal.push(12+random()*36,.12+.63*random());
        return p;
      }
      function copy(src){
        const p=src.slice();p.goal=src.goal.slice();return p;
      }
      function assess(plan){
        if(m.fixed)for(const [i,row] of Object.entries(m.fixed))plan[i]=row;
        const r=sim.run(plan);count++;
        if(count%10===0)progress(count);
        if(!r)return;
        const score=m.straight?r.power/(1+270*max(0,r.deviation-.008)+340*max(0,r.back-.004)+100*max(0,r.lateral-.05)):r.power;
        const entry={plan,score,power:r.power};
        ordered.push(entry);
        if(admissible(m,r)){valid++;feasible.push(entry)}
      }
      // Search burst timing, width and amplitude independently. A Cartesian
      // task is an extra recruitment preference, never an applied hand force.
      const seeds=[];
      for(const prev of [m.prior,m.warm])if(prev){
        const p=prev.plan.slice();p.goal=prev.goal.slice();seeds.push(p);assess(p);
      }
      const initial=[
        [95,.06,.30,.67,.015,.06],[80,.18,.30,.9,.01,.07],[80,0,0,0,0,0],
        [55,.12,.21,.28,.01,.04],[34,.03,0,0,0,0],[67,.24,.3,.52,.012,.03],
        [45,0,0,0,0,0,1.3],[115,.08,.37,.39,.01,.1]];
      for(const row of initial){const p=example(...row);seeds.push(p);assess(p)}
      for(let n=0;n<16;n++)assess(wind(n));
      for(let n=0;n<18;n++){
        const rot=random(),t=.04+.102*random();
        const p=example(44+random()*113,random()*.34,.04+random()*.7,rot,.05*random(),.2*random(),.38+random()*1.15,t);
        for(let j=0;j<104;j++){
          const key=ms[j].id;
          if(/^(RgluteusM|RvastMed|Rrectus|Llat|Rlat|Rerector|Lerector|Lgluteus|Ladductor|Lsoleus|Roblique|RdeltoidA)$/.test(key))
            p[j]=[random()*t,.075+.16*random(),random()*(key==='Roblique' ? .55 : .17)];
        }
        assess(p);
      }
      function vary(x,k){
        return [clamp(x[0]+noise()*.076*k,0,.32),clamp(x[1]+noise()*.14*k,.04,.355),clamp(x[2]+noise()*.37*k,0,1)];
      }
      for(let g=0;g<6&&ordered.length;g++){
        const pool=ordered.sort((a,b)=>b.score-a.score).slice(0,10);
        for(let l=0;l<8;l++){
          const p=copy(pool[Math.floor(random()**2*pool.length)].plan),k=1-.13*g;
          for(let i=0;i<p.length;i++)if(random()<(p[i][2] ? .32 : .082))p[i]=vary(p[i],k);
          p.goal[2]=clamp(p.goal[2]+33*k*noise(),10,260);
          p.goal[3]=clamp(p.goal[3]+.4*k*noise(),.02,1.8);
          assess(p);
        }
      }
      if(ordered.length){
        let front=ordered.sort((a,b)=>b.score-a.score)[0];
        for(let i=0;i<104;i++){
          const plan=copy(front.plan);
          plan[i]=vary(plan[i],.61);
          if(!plan[i][2])plan[i][2]=.07*random();
          const len=ordered.length;assess(plan);
          if(ordered.length>len&&ordered.at(-1).score>front.score)front=ordered.at(-1);
        }
      }
      // A fast strike can fail on recovery. Keep lower-ranked plans and
      // re-integrate promising solutions until the guard is actually held.
      const ranked=feasible.sort((a,b)=>b.power-a.power);
      const candidates=new Set([...seeds,...ranked.slice(0,8).map(x=>x.plan)]);
      for(let i=1;i<=10&&ranked.length;i++)candidates.add(ranked[Math.floor((ranked.length-1)*i/10)].plan);
      let best;
      const checked=[];
      function evaluate(plan){
        const r=sim.run(plan,{...precise,guard:0,follow:0});
        if(r&&admissible(m,r))checked.push(r);
      }
      // Retain some low-momentum glides and a different arm timing even
      // when harder pulses crowd them out of the power ranking.
      for(const [force,k,drive] of [[60,1.1,0],[44,1.1,.09],[78,.65,.09],[100,.65,.09],[132,.65,.25],[132,1.15,0]]){
        const p=ms.map(u=>u.id.startsWith('Rtriceps')?[.085,.2,drive]:u.id==='Loblique'?[.015,.18,drive]:[.045,.15,0]);
        p.goal=[.07,.24,force,k];assess(p);candidates.add(p);
      }
      for(const p of candidates)evaluate(p);
      let tries=0;
      function recover(){
        checked.sort((a,b)=>b.power-a.power);
        for(const a of checked){
          progress(count,++tries);
          const r=sim.run(a.plan,{...precise,guard:0});
          if(r&&returned(r)&&admissible(m,r)){
            const final=sim.run(a.plan,{...precise,record:true});
            if(final&&returned(final)&&admissible(m,final)){best=final;break}
          }
        }
      }
      recover();
      if(!best){
        checked.length=0;
        for(const f of [34,47,62,88,120,165])for(const bend of [.72,1,1.35]){
          const p=example(f,0,.08,.18,.018,.015,bend);
          assess(p);evaluate(p);
        }
        recover();
      }
      if(!best)throw Error('今回の探索では構えへの復帰、接触、軌道の条件を同時に満たせませんでした。');
      if(m.nonlinear){
        const full=simulation(m,true),unique=new Set([best.plan,...checked.sort((a,b)=>b.power-a.power).map(r=>r.plan)]);
        // The elastic solution may return too slowly even when the pilot
        // succeeds. Try nearby lower-amplitude drives before exhausting
        // the full ranking. Keep any user-fixed pulses unchanged.
        const shortlist=[...unique];
        function attenuate(scale){
          const plan=best.plan.map(([t,w,a],j)=>m.fixed?.[j]??[t,w,scale*a]);
          plan.goal=best.plan.goal.slice();
          plan.goal[2]*=scale;
          if(plan.goal[4])plan.goal[4]*=scale;
          return plan;
        }
        shortlist.splice(m.nodal?1:3,0,...[.92,.80,.68,.52].map(attenuate));
        let solved=null,runs=0,passed=0,reason='';
        for(const plan of shortlist){
          if(runs>=(m.nodal?7:12)||(passed&&(m.nodal||runs>=3)))break;
          progress(count,tries,++runs);
          try{
            const r=full.run(plan,{...precise,record:true,
              progress:m.nodal?fraction=>progress(count,tries,runs,fraction):null});
            if(r&&returned(r)&&admissible(m,r)){
              passed++;
              if(!solved||r.power>solved.power)solved=r;
            }
          }catch(e){reason=e.message}
        }
        if(!solved)throw Error(reason||'筋 FEM で接触・軌道・復帰を満たす候補がありません。');
        best=solved;best.solid.runs=runs;best.solid.passed=passed;
      }
      return {...best,count,valid,tries,straight:!!m.straight,columns:sim.columns,goal:best.plan.goal};
    }

    return {system,simulation,optimize,admissible,returned,precise};
  }
  P.spatial={prepare,spatial,...spatial(I,P.activeSolids,P.nodal,P.dynamic)};
})(AltSolid.anatomy);
