// Floating-base spatial dynamics. Joint angles use RH local axes. SI units.
(function(A){
  'use strict';
  const P=A.physique,I=P.impact;
  const {PI,acos,atan2,min,max,sin,cos,sqrt,abs}=Math;
  // Nominal muscle lengths in mm sampled from the neutral 104 part design.
  // Each row has a separate drive and sparse signed moment arms (mm).
  // Positive moment arm shortens a path on positive joint rotation.
  function paths(s){
    const k=s==='R'?1:-1;
    return {
      masseter:[58,{jaw:-21}],
      scm:[158,{neckYaw:21*k,nod:19,neckRoll:13*k}],
      splenius:[213,{neckYaw:-17*k,nod:-29,neckRoll:12*k}],
      trap:[268,{nod:-11,scap:-18*k,neckRoll:17*k}],
      trapLow:[312,{scap:-26*k,lean:-9,roll:8*k}],
      lat:[384,{swing:26,spread:23*k,scap:-18*k,twist:-19*k}],
      erector:[411,{lean:-48,roll:30*k,twist:-13*k}],
      pec:[215,{yaw:44*k,spread:5*k}],pecTop:[186,{yaw:37*k,spread:-6*k,swing:-12}],
      abs:[342,{lean:52,roll:11*k}],oblique:[210,{twist:57*k,lean:15,roll:17*k}],
      serratus0:[226,{scap:64*k}],serratus1:[219,{scap:61*k}],
      serratus2:[217,{scap:56*k}],serratus3:[202,{scap:52*k}],
      deltoid:[183,{spread:-33*k}],deltoidA:[184,{yaw:29*k,swing:-25}],
      deltoidP:[189,{yaw:-38*k,swing:19}],
      biceps:[385,{elbow:-30,swing:-10,pron:-12*k}],bicepsShort:[369,{elbow:-28,swing:-9}],
      brachialis:[186,{elbow:-26}],triceps:[307,{elbow:28,swing:8}],
      tricepsLat:[254,{elbow:26}],tricepsMed:[163,{elbow:25}],
      brachioradialis:[290,{elbow:-23,pron:8*k}],pronator:[166,{pron:16*k,elbow:-7}],
      flexR:[309,{wrist:-15,deviation:9*k}],flexU:[273,{wrist:-16,deviation:-11*k}],
      extR:[324,{wrist:13,deviation:9*k}],extU:[305,{wrist:14,deviation:-10*k}],
      inter0:[62,{grasp:6.2}],inter1:[64,{grasp:5.8}],inter2:[61,{grasp:5.3}],inter3:[55,{grasp:5}],
      gluteus:[228,{hip:46,hipYaw:-28*k,abduct:-15*k}],
      gluteusM:[142,{abduct:-43*k,hipYaw:14*k}],
      adductor:[224,{abduct:32*k,hipYaw:16*k,hip:9}],
      sartorius:[586,{hip:-23,abduct:-16*k,hipYaw:-17*k,knee:22}],
      rectus:[482,{hip:-25,knee:-36}],vastLat:[396,{knee:-38}],
      vastMed:[359,{knee:-35}],vastInt:[358,{knee:-34}],
      bifem:[464,{hip:34,knee:26,hipYaw:-11*k}],semiT:[455,{hip:38,knee:27,hipYaw:12*k}],
      semiM:[415,{hip:36,knee:22,hipYaw:9*k}],
      gastroM:[480,{knee:19,ankle:44}],gastroL:[482,{knee:18,ankle:42}],
      soleus:[399,{ankle:47}],tibialis:[431,{ankle:-30,invert:13*k}],
      fibLong:[534,{ankle:20,invert:-17*k}],footAb:[169,{toe:13}],toeExt:[187,{toe:-14}]
    };
  }

  function prepare(doc,cfg={}){
    const v=doc.values,source=A.design(doc),m=I.prepare(doc,cfg);
    const q=[],nodes=[],at={},links={},muscles=[],pads=[];
    const h=v.torso*.001,l=m.leg/.835,w=m.width/.1655;
    const part=k=>source.frames.find(f=>f.id===k).origin.map(a=>a*.001);
    const zero=[0,0,0],dims={};
    let scale=0;
    function joint(key,parent,axis,q0,k,c,rotor,lo,hi,offset=zero){
      const i=q.length;
      at[key]=i;q.push(q0);
      nodes.push({key,parent,axis,k,c,rotor,lo,hi,offset,mass:0,com:zero,inertia:0});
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
    for(let i=0;i<3;i++)joint(['x','y','z'][i],i-1,i+3,i===1?floorHeight+.76*foot-.003:0,0,0,0,-2,2);
    const yaw=joint('pivot',2,1,0,0,0,.04,-1,1);
    const pitch=joint('tilt',yaw,0,0,0,0,.03,-.52,.6);
    const root=segment('root',joint('bank',pitch,2,0,0,0,.03,-.5,.5),10,[0,.026,0],.103*l);
    const twist=joint('twist',root,1,0,19,2.1,.054,-.64,.64);
    const lean=joint('lean',twist,0,0,138,13,.08,-.49,.76);
    const trunk=segment('body',joint('roll',lean,2,0,146,12,.08,-.52,.52),22,[0,h*.51,0],.133*w);
    const neck=joint('neckYaw',trunk,1,0,10,1,.018,-1,1,part('skull'));
    const nod=joint('nod',neck,0,0,21,1.2,.018,-.6,.6);
    const head=segment('skull',joint('neckRoll',nod,2,0,20,1.1,.018,-.57,.57),4.1,[0,.087,.016],.071);
    segment('mandible',joint('jaw',head,0,.045,102,.51,.002,-.04,.62,part('mandible')),.17,[0,-.028,.024],.04);

    for(const {s,a,b} of legs){
      const right=s==='R',k=right?1:-1,upper=-part(s+'lower')[1],fore=-part(s+'palm')[1];
      dims[s]={upper,fore,a,b};
      const scap=joint(s+'scap',trunk,1,0,57,2.6,.047,-.27,.32,[0,h,0]);
      // Humeral yaw, flexion and abduction. Positive pitch rotates -Y toward -Z.
      const initial=right?(m.straight?.605:.41):-.26;
      const ax=joint(s+'yaw',scap,1,initial,5,1.03,.028,-1.9,2.02,[-k*m.width,0,0]);
      const swing=joint(s+'swing',ax,0,right?0:-.43,19,1.15,.018,-1.7,.95);
      const arm=segment(s+'upper',joint(s+'spread',swing,2,right?-PI/2:.38,17,1.1,.022,-1.95,1.95),
        1.65*m.armScale,[0,-upper*.48,0],.091*l);
      const elbow=joint(s+'elbow',arm,0,right?(m.straight?-1.88:-2.02):-2.04,2.3,.36,.008,-2.34,-.035,[0,-upper,0]);
      const lower=segment(s+'lower',joint(s+'pron',elbow,1,0,4,.34,.003,-1.3,1.3),
        1.02*m.armScale,[0,-fore*.45,0],.071*l);
      const wrist=joint(s+'wrist',lower,0,0,32,.58,.005,-.66,.66,[0,-fore,0]);
      const palm=segment(s+'palm',joint(s+'deviation',wrist,2,0,32,.58,.005,-.5,.5),.39,[0,-m.hand*.53,0],.039);
      segment('',joint(s+'grasp',palm,0,.81,3.8,.08,.0007,.05,1.15,[0,-m.hand,0]),.086,[0,-.014,.009],.014);
      const lateral=.094*k,dz=-k*m.leg*.144;
      const kneeAngle=acos(min(1,(floorHeight**2/cos(lateral)**2+dz**2-a*a-b*b)/(2*a*b)));
      const hipAngle=atan2(dz,floorHeight/cos(lateral))+atan2(b*sin(kneeAngle),a+b*cos(kneeAngle));
      const hy=joint(s+'hipYaw',root,1,0,44,3,.05,-.95,.95,part(s+'thigh'));
      const hz=joint(s+'abduct',hy,2,-lateral,97,6,.054,-.75,.75);
      const thigh=segment(s+'thigh',joint(s+'hip',hz,0,-hipAngle,125,6,.078,-1.7,.69),
        6.1,[0,-a*.43,0],.127*l);
      const shin=segment(s+'shin',joint(s+'knee',thigh,0,kneeAngle,112,5.2,.047,-.018,1.98,[0,-a,0]),
        2.87,[0,-b*.44,0],.117*l);
      const lowerLeg=joint(s+'ankle',shin,0,hipAngle-kneeAngle,75,2.6,.018,-.92,.71,[0,-b,0]);
      const sole=segment(s+'sole',joint(s+'invert',lowerLeg,2,lateral,54,1.3,.012,-.53,.53),
        .84,[0,-.046,.036],.055);
      const toe=segment('',joint(s+'toe',sole,0,0,8,.23,.0019,-.5,.37,[0,-.62*foot,1.12*foot]),.12,[0,-.009,.019],.023);
      for(const side of [-1,1])for(const [link,x,y,z] of [[sole,.24,-.76,-.35],[sole,.35,-.76,.87],[toe,.255,-.14,.33]])
        pads.push({s,link,local:[x*side*foot,y*foot,z*foot]});
      const map=paths(s);
      for(const p of source.parts){
        if(p.side!==s||!p.muscle)continue;
        const key=p.id.slice(1),[length,moment]=map[key],params=p.muscle.params;
        const peak=a=>max(...a.map(u=>u[1]*u[2]));
        const area=PI*.25*params.width*params.height*peak(p.profile)/peak(p.base)*(p.muscle.bulk||1)**2*cos(params.angle*PI/180);
        const factor=({arm:(upper+fore)/.545,pec:w,core:h/.49,back:h/.49,neck:v.head/100,
          shoulder:upper/.3,leg:(a+b)/.835,seat:v.hips/178})[p.area];
        const rest=.001*length*factor,levers=Object.entries(moment).map(([id,r])=>[at[s+id]??at[id],r*.001*factor]);
        muscles.push({id:p.id,area:p.area,label:p.name,rest,force:.24*area,levers,
          rate:rest*(p.area==='arm'?6:5.3),attachments:p.attachments});
      }
    }
    if(muscles.length!==104||muscles.some(p=>p.levers.some(([i])=>i===undefined)))throw Error('筋経路を確認してください。');
    for(const n of nodes){n.mass*=m.mass/scale;n.inertia*=m.mass/scale}
    // An earlier optimisation can supply one initial population member.
    // It is always re-simulated with the current mass, geometry and contacts.
    const hint=P.spatial.hints;
    const warm=hint&&muscles.map(p=>hint[p.id][m.straight?1:0].map(a=>a/100000));
    return Object.assign(m,{at,links,nodes,muscles,pads,dims,q0:q,foot,warm,
      bagY:q[1]+h,bagZ:(m.upper+m.fore+m.hand)*(m.straight?.864:.898)+m.fist+m.radius});
  }


  function spatial(base){
    const {min,max,abs,sqrt,exp,cos,sin,hypot,PI}=Math;
    const vec=n=>new Float64Array(n),clamp=(a,l,h)=>min(h,max(l,a));
    const zero=[0,0,0];
    function system(m){
      const {nodes,links,at,pads,muscles,q0}=m,N=nodes.length;
      const q=Float64Array.from(q0),v=vec(N),f=vec(N),bias=vec(N),M=vec(N*N);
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
            const s=a.weight=exp(u*x+w*z);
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
      const offsets=[0],ids=[],arms=[];
      for(const u of muscles){
        for(const [id,value] of u.levers){ids.push(id);arms.push(value)}
        offsets.push(ids.length);
      }
      function drive(plan,t,h){
        const rise=1-exp(-h/.026),fall=1-exp(-h/.054);
        for(let j=0;j<104;j++){
          const u=muscles[j],p=plan[j],s=t-p[0];
          const a=input[j]=p[2]*clamp(min(s,p[1]-s)/.016,0,1);
          active[j]+=(a-active[j])*(a>active[j]?rise:fall);
          let dl=0,speed=0;
          for(let k=offsets[j];k<offsets[j+1];k++){
            const i=ids[k];dl+=arms[k]*(q0[i]-q[i]);speed+=arms[k]*v[i];
          }
          length[j]=u.rest+dl;
          const g=speed/u.rate;
          const force=tension[j]=active[j]*u.force*exp(-((dl/(.42*u.rest))**2))*
            (g>=0?max(0,1-g)/(1+1.7*g):min(1.28,1-.45*g));
          for(let k=offsets[j];k<offsets[j+1];k++)f[ids[k]]+=arms[k]*force;
        }
      }
      function fist(nx=0,nz=0){
        point(palm,origin,hand);
        for(let i=palm;i>=0;i=parent[i])normal[i]=nx*X[i]+nz*Z[i];
        return hand;
      }
      // Reverse LDL elimination preserves the sparsity of the kinematic
      // tree. Damping and joint stiffness use an implicit velocity update.
      function step(h,force){
        if(force)for(let i=palm;i>=0;i=parent[i])f[i]-=normal[i]*force;
        for(let j=N-1;j>=0;j--){
          const row=j*N,a=nodes[j];
          const limit=j<6||j===at.jaw?0:max(0,a.lo+.10-q[j])-max(0,q[j]-a.hi+.10);
          const K=a.k+(limit?4*a.k:0);
          M[row+j]+=a.rotor+h*a.c+h*h*K;
          f[j]+=bias[j]+a.k*(q0[j]-q[j]+4*limit)-(a.c+h*K)*v[j];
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
        q.set(q0);v.fill(0);active.fill(0);
        for(const a of foot){a.anchorX=a.x0;a.anchorZ=a.z0}
      }
      forward();inertia();support();floor();
      for(const a of foot){a.x0=a.anchorX;a.z0=a.anchorZ}
      for(let i=6;i<N;i++)bias[i]=-f[i];
      return {q,v,f,bias,com,ground,foot,R,px,py,pz,parent,active,tension,length,input,hand,normal,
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

    function simulation(m){
      const b=system(m),bag=base.prepareBag(m),{basis}=bag;
      const [startX,startY,startZ]=b.fist();
      const bagX=m.straight?startX:-.38*m.width;
      const trail=vec(8192),D=m.fist+m.radius,L=1.22;
      const w=vec(basis.length),speed=vec(basis.length);
      function run(plan,{dt=.0025,sub=.00032,modes=48,record=false,debug}={}){
        const samples=[];b.reset();w.fill(0);speed.fill(0);
        let t=0,hit=-1,exit=0,nx=0,nz=1,bagY=m.bagY,arm,stiffness=0,approach=0;
        let x=0,omega=0,theta=0,maxSwing=0,swingT=0,peak=0,power=0,peakT=0,powerT=0,maxDent=0,dentT=0;
        let impulse=0,work=0,deviation=0,back=0,furthest=startZ,N=0,contributions;
        const reject=(key)=>{if(debug)debug[key]=(debug[key]||0)+1;return null};
        while(t<.515){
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
            if(t>hit&&!force){exit=t;break}
            if(hypot(dx*nz-dz*nx,hand[1]-bagY)>m.fist*1.25||t-hit>.084)return reject('slip');
            if(force>peak){peak=force;peakT=t}
            if(force*surface>power){power=force*surface;powerT=t}
            if(dent>maxDent){maxDent=dent;dentT=t}
            work+=h*force*surface;impulse+=h*force;
          }
          b.inertia();b.floor();b.drive(plan,t,h);
          if(record)samples.push({t,q:b.q.slice(),force,watts:force*surface,dent,x,
            y:hit<0?null:w.slice(),active:b.active.slice(),length:b.length.slice(),tension:b.tension.slice(),
            ground:b.ground.slice(),pads:b.foot.map(p=>p.forces.slice()),hand:hand.slice(),com:b.com.slice()});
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
        if(!exit||!(power>0&&work>0&&maxDent<m.radius))return reject('miss');
        if(record){
          const end=b.q.slice();
          let capture=exit;
          for(;t<exit+2.45;){
            const h=t<exit+.155?sub:.002;
            if(t>=capture){
              capture+=t<exit+.155?.002:.012;
              const u=clamp((t-exit)/.41,0,1),s=u*u*(3-2*u);
              const q=end.map((a,i)=>a+(m.q0[i]-a)*s);
              b.q.set(q);b.forward();
              samples.push({t,q,hand:b.fist().slice(0,3),force:0,watts:0,dent:t<exit+.155?w.reduce((a,b)=>a+b,0):0,x,y:t<exit+.155?w.slice():null});
            }
            if(x>maxSwing){maxSwing=x;swingT=t}
            if(t<exit+.155)for(let i=0;i<modes;i++){
              const a=basis[i];speed[i]-=h*(a.omega2*w[i]+a.damp*speed[i]);w[i]+=h*speed[i];
            }
            omega-=h*(9.81*sin(theta)/L+.29*omega);theta+=omega*h;x=L*sin(theta);t+=h;
          }
        }
        return {hit,exit,peak,peakT,power,powerT,impulse,work,nx,nz,maxDent,dentT,maxSwing,swingT,
          approach,contributions,frame:arm,plan,samples,bagX,bagY,bag,back,deviation,
          lateral:hypot(trail[N-3],trail[N-2]),maxStress:max(...Object.values(arm.loads).map(x=>x.stress))};
      }
      return {b,bag,run};
    }

    const precise={dt:.0005,sub:.0000625,modes:204};
    function admissible(m,r){
      return !m.straight||r.deviation<=.010&&r.back<=.006&&r.lateral<=.055;
    }
    function optimize(m,progress=()=>{},retry=true){
      const sim=simulation(m),muscles=m.muscles;
      let count=0,valid=0,seed=m.seed||56329,top=[],feasible=[];
      const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      const noise=()=>random()+random()+random()-1.5;
      // Use multiple initial guesses. All 312 variables remain mutable,
      // including antagonists and small hand, head and foot muscles.
      function guess(n){
        const z=.14*random(),leg=random(),ab=random(),spread=.018+.10*random();
        const gain=min(1,560/muscles.find(p=>p.id==='Rpec').force);
        const fraction=n%3===0?1:gain;
        return muscles.map(({id})=>{
          let t=.18*random(),a=.19*random();
          if(/^R(pec|triceps)/.test(id)){
            t=z+(id.startsWith('Rtri')?spread*.17:0)+noise()*.022;
            a=.72+.28*random();
          }else if(/^R(gluteus|vast|rectus|gastro|soleus)/.test(id)){
            t=.04*random();a=leg+.24*noise();
          }else if(/^R(oblique|serratus)/.test(id)){
            t=z*random();a=ab+.34*noise();
          }
          if(n%4===1){a=random();t=random()*.2}
          if(n%4===2&&!/^R(pec|triceps|gluteus|vast|rectus|gastro|soleus|oblique|serratus)/.test(id))a=0;
          return [max(0,t),.15+.16*random(),clamp(a*fraction,0,1)];
        });
      }
      function assess(plan){
        if(m.fixed)for(const [j,command] of Object.entries(m.fixed))plan[j]=command;
        const r=sim.run(plan);count++;
        if(count%24===0)progress(count);
        if(!r)return;
        const score=!m.straight?r.power:r.power/(1+220*max(0,r.deviation-.0075)+
          370*max(0,r.back-.003)+100*max(0,r.lateral-.05));
        if(admissible(m,r)){
          valid++;
          if(m.straight){
            feasible.push({plan,score:r.power});
            feasible.sort((a,b)=>b.score-a.score);if(feasible.length>12)feasible.pop();
          }
        }
        top.push({plan,score});
        top.sort((a,b)=>b.score-a.score);if(top.length>12)top.pop();
      }
      if(m.prior||m.warm)assess((m.prior||m.warm).slice());
      for(let n=0;n<64;n++)assess(guess(n));
      function alter(p,scale){
        return [clamp(p[0]+.078*scale*noise(),0,.32),clamp(p[1]+.115*scale*noise(),.04,.355),clamp(p[2]+.48*scale*noise(),0,1)];
      }
      for(let g=0;g<15&&top.length;g++){
        const pool=top.slice();
        for(let j=0;j<16;j++){
          const a=pool[Math.floor(random()**2*pool.length)].plan,b=pool[Math.floor(random()*pool.length)].plan;
          const prob=.12+random()*.54;
          assess(a.map((p,i)=>random()<prob?alter(p,1-.056*g):random()<.18?b[i]:p));
        }
      }
      // Guarantee a single-actuator proposal for each side of every drawing.
      for(let j=0;j<104&&top.length;j++){
        const p=top[0].plan.slice();
        p[j]=alter(p[j],.57);
        assess(p);
      }
      function rerank(candidates=top){
        let best;
        for(const row of candidates){
          const r=sim.run(row.plan,precise);
          if(r&&admissible(m,r)&&(!best||r.power>best.power))best=r;
        }
        return best;
      }
      let best=rerank();
      if(!best){
        for(let i=0;i<84;i++){
          const p=top[0]?.plan;
          assess(i%3&&p?p.map(u=>random()<.28?alter(u,.35):u):guess(i));
        }
        best=rerank();
      }
      // Penalties can rank fast, slightly off-axis shots above all admissible
      // ones. Rescue the feasible shortlist, then restart once with new seeds.
      if(!best&&feasible.length)best=rerank(feasible.filter(x=>!top.some(y=>x.plan===y.plan)));
      if(!best&&retry){
        const next=optimize({...m,seed:(m.seed||56329)+count},n=>progress(count+n),false);
        next.count+=count;next.valid+=valid;
        return next;
      }
      if(!best)throw Error('探索範囲内で可動域・接触・軌道の条件を満たす解が見つかりません。');
      const result=sim.run(best.plan,{...precise,record:true});
      return {...result,count,valid,straight:!!m.straight};
    }
    return {system,simulation,optimize,admissible,precise};
  }
  P.spatial={prepare,spatial,...spatial(I)};
})(AltSolid.anatomy);
