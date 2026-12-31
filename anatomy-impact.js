// Horizontal-plane sports mannequin. SI throughout the solver. No measured
// subject parameters. The joint motion is an output of the excitation search.
(function(A){
  'use strict';
  const P=A.physique,rad=Math.PI/180;
  function prepare(doc,settings={}){
    const v=doc.values,parts=A.design(doc).parts,q=P.settings(doc);
    const length=(k,b)=>.001*(v[k]+(doc.edits['R'+b]?.shape?.lengthOffset||0));
    const upper=length('arm','humerus'),fore=length('fore','radius'),hand=.0009*v.hand;
    const reach=upper+fore+hand,leg=.001*(v.thigh+v.shin),width=.0005*v.shoulders;
    const area={},names={},bulk={};
    for(const p of parts)if(p.muscle){
      const m=p.muscle.params,peak=a=>Math.max(...a.map(s=>s[1]*s[2]));
      area[p.id]=Math.PI*.25*m.width*m.height*peak(p.profile)/peak(p.base)*(p.muscle.bulk||1)**2*Math.cos(m.angle*rad);
      names[p.id]=p.name;
      bulk[p.area]=(bulk[p.area]||0)+area[p.id];
    }
    // Each column is -dL/dq. These are equivalent musculotendon paths,
    // not surface polylines, which wrap with the drawing stations.
    const muscles=[];
    function add(label,ids,levers,rest,rate){
      const members=ids.split(' ').map(id=>({id,name:names[id],area:area[id]}));
      const force=members.reduce((s,p)=>s+p.area,0)*.24;
      muscles.push({label,members,force,rest,rate,levers});
    }
    const l=leg/.835,a=upper/.3,b=width/.17;
    add('右下腿三頭筋','Rsoleus RgastroM RgastroL',[.132,.015*l,0,0,0],.32*l,1.4*l);
    add('右大腿四頭筋','Rrectus RvastLat RvastInt RvastMed',[.122,.019*l,0,0,0],.38*l,1.7*l);
    add('右大殿筋','Rgluteus',[.088,.051*l,0,0,0],.26*l,1.65*l);
    add('左内転筋・中殿筋','Ladductor LgluteusM',[-.034,.043*l,0,0,0],.26*l,1.3*l);
    add('右外腹斜筋','Roblique',[0,0,.067*b,0,0],.28*b,1.4*b);
    add('右大胸筋','Rpec RpecTop',[0,0,0,.044*a,0],.24*a,1.46*a);
    add('右三角筋前部','RdeltoidA',[0,0,0,.033*a,0],.17*a,1.13*a);
    add('右上腕三頭筋','Rtriceps RtricepsLat RtricepsMed',[0,0,0,0,-.027*a],.27*a,1.4*a);
    add('左外腹斜筋','Loblique',[0,0,-.067*b,0,0],.28*b,1.4*b);
    add('右三角筋後部','RdeltoidP',[0,0,0,-.034*a,0],.19*a,1.15*a);
    add('右肘屈筋群','Rbiceps RbicepsShort Rbrachialis',[0,0,0,0,.028*a],.26*a,1.35*a);
    const adipose=q.fat*.001,armScale=.6+.4*bulk.arm/14200+adipose*5;
    const mass=l*(25+14*v.depth*v.chest/(180*270)+.00015*(bulk.leg+bulk.seat+bulk.core+bulk.back+bulk.arm)+adipose*460*q.belly/100);
    const radius=.16,fist=.00053*v.hand;
    return {muscles,upper,fore,hand,leg,width,mass,armScale,radius,fist,
      armMass:[1.61*a*armScale,1.03*fore/.245*armScale,.48*(v.hand/100)**3],
      bone:v.bone/100,bagX:-width*.53,bagZ:.91*reach+radius+fist,
      q0:[-.058*l,-.20,-.095,-1.25,1.83],bagMass:32,stiffness:100,friction:.74,...settings};
  }

  // Kept self-contained so exactly the same routines run in Node and a
  // disposable offline worker. No access to scene meshes in the search loop.
  function core(){
    const {sin,cos,PI,max,min,sqrt,hypot,abs,exp}=Math;
    const clamp=(x,l,h)=>min(h,max(l,x)),arr=n=>new Float64Array(n);
    // In-place SPD solve on lower triangle.
    function solve(K,f,n){
      for(let i=0;i<n;i++){
        const I=n*i;
        for(let j=0;j<=i;j++){
          let v=K[I+j];
          for(let k=0;k<j;k++)v-=K[I+k]*K[n*j+k];
          K[I+j]=i===j?sqrt(v):v/K[n*j+j];
        }
        for(let k=0;k<i;k++)f[i]-=K[I+k]*f[k];
        f[i]/=K[I+i];
      }
      for(let i=n-1;i>=0;i--){
        for(let k=i+1;k<n;k++)f[i]-=K[n*k+i]*f[k];
        f[i]/=K[n*i+i];
      }
      return f;
    }

    // Plane Euler-Bernoulli beam elements. Fixed thorax. Solve once at
    // first contact for a unit reaction, condense flexibility onto the fist.
    function beam(points,nx,nz,sections){
      const n=sections.length*3,K=arr(n*n),d=arr(n),elements=[];
      d[n-3]=-nx;d[n-2]=-nz;
      for(let h=0;h<sections.length;h++){
        const [x,z]=points[h],dx=points[h+1][0]-x,dz=points[h+1][1]-z;
        const L=hypot(dx,dz),c=dx/L,s=dz/L,[name,r,E]=sections[h];
        const A=PI*r*r,I=A*r*r/4,b=E*I/L,e=E*A/L,p=12*b/L**2,t=6*b/L;
        const k=[[e,0,0,-e,0,0],[0,p,t,0,-p,t],[0,t,4*b,0,-t,2*b],
          [-e,0,0,e,0,0],[0,-p,-t,0,p,-t],[0,t,2*b,0,-t,4*b]];
        const R=[[c,s,0],[-s,c,0],[0,0,1]],offset=3*h-3;
        for(let i=0;i<6;i++)for(let j=0;j<6;j++){
          const u=i-i%3,v=j-j%3;
          if(offset+u<0||offset+v<0||!k[i][j])continue;
          for(let l=0;l<3;l++)for(let m=0;m<3;m++)
            K[(offset+u+l)*n+offset+v+m]+=R[i%3][l]*k[i][j]*R[j%3][m];
        }
        elements.push({name,r,A,I,k,R,offset});
      }
      solve(K,d,n);
      const loads={};
      for(const {name,r,A,I,k,R,offset} of elements){
        const u=k.map((_,i)=>R[i%3].reduce((a,w,j)=>a+w*(d[offset+i-i%3+j]||0),0));
        const f=k.map(row=>row.reduce((a,w,j)=>a+w*u[j],0));
        const moment=max(abs(f[2]),abs(f[5])),stress=(abs(f[0])/A+moment*r/I)*1e-6;
        if(!loads[name]||loads[name].stress<stress)
          loads[name]={stress,moment,axial:abs(f[0]),shear:abs(f[1]),displacement:hypot(d[offset+3],d[offset+4])};
      }
      return {loads,compliance:-nx*d[n-3]-nz*d[n-2]};
    }
    function arm(m,g,nx,nz){
      const points=[[g.sx,g.sz]],sections=[],scale=m.bone**.65*m.armScale**.13;
      const spans=[['肩',.041,.75e9,.16],['上腕',.026,5e9,.84],['肘',.029,1.55e9,.15],
        ['前腕',.023,5e9,.85],['手首',.022,1.5e9,.31],['拳',.033,.65e9,.69]];
      for(let i=0;i<6;i++){
        const [name,r,E,f]=spans[i],j=i>>1;
        const dx=[g.ux,g.fx,g.hx][j],dz=[g.uz,g.fz,g.hz][j];
        for(let k=0;k<2;k++){
          const [x,z]=points[points.length-1];
          points.push([x+dx*f*.5,z+dz*f*.5]);sections.push([name,r*scale,E]);
        }
      }
      return beam(points,nx,nz,sections);
    }

    // P1 triangular elements in the unwrapped cylinder, periodic in x.
    // Lumped mass, pinned rims, radial elastic bedding. A fixed symmetric
    // contact patch permits exact diagonalisation on the regular lattice.
    function membrane(m){
      const N=32,H=24,dx=2*PI*m.radius/N,dy=1.04/H,area=dx*dy;
      const density=.18*m.bagMass/(area*N*H),scale=m.stiffness/100;
      const basis=[],weights=arr(N*(H+1));
      let total=0;
      for(let i=0;i<N;i++)for(let j=1;j<H;j++){
        const d2=(min(i,N-i)*dx)**2+((j-H/2)*dy)**2;
        total+=weights[j*N+i]=exp(-.5*d2/(m.fist*.59)**2);
      }
      for(let a=0;a<=N/2;a++)for(let b=1;b<H;b+=2){
        let proj=0;
        for(let j=1;j<H;j++){
          const t=cos(PI*b*(j/H-.5));
          for(let i=0;i<N;i++)proj+=weights[j*N+i]*t*cos(2*PI*a*i/N);
        }
        proj/=total;
        const modalMass=density*area*N*H/((!a||a===N/2)?2:4);
        const lambda=4*((sin(PI*a/N)/dx)**2+(sin(PI*b/(2*H))/dy)**2);
        const omega2=scale*(1.65e6+1330*lambda)/density;
        basis.push({a,b,proj,omega2,damp:.42*sqrt(omega2),gain:proj/modalMass});
      }
      basis.sort((a,b)=>b.proj-a.proj);
      return {basis,N,H};
    }
    function geometry(m,q,g={}){
      const t=q[1]+q[2],u=t+q[3],f=u+q[4];
      g.sx=-m.width*cos(t);g.sz=m.width*sin(t);
      g.ux=m.upper*sin(u);g.uz=m.upper*cos(u);
      g.fx=m.fore*sin(f);g.fz=m.fore*cos(f);
      g.hx=m.hand*sin(f);g.hz=m.hand*cos(f);
      g.x=g.sx+g.ux+g.fx+g.hx;g.z=q[0]+g.sz+g.uz+g.fz+g.hz;
      return g;
    }

    // M(q) q'' = Q - sum m J^T (Jdot q'). Point masses at the centres
    // of the moving links. Rotation is relative to the parent joint.
    function dynamics(m){
      const M=arr(25),f=arr(5),X=arr(5),Z=arr(5),g={};
      const l=m.leg/.835,w=m.width/.17;
      const inertia=[m.mass,1.11*l*l,.89*w*w,.022*m.armScale,.009*m.armScale];
      const lo=[-.098*l,-.59,-.55,-1.75,.085],hi=[.095*l,.66,.55,.37,2.21];
      const damp=[80,3.4,2.2,.78,.38],spring=[12500,670,420,146,86];
      const pad=[.035,.22,.21,.25,.26],rate=[2.5,13,17,26,32];
      const mul=m.muscles,active=arr(mul.length),tension=arr(mul.length),length=arr(mul.length);
      let ground=0,turn=0;
      function drive(t,dt,q,v,plan){
        f.fill(0);
        for(let j=0;j<mul.length;j++){
          const u=mul[j],p=plan[j],s=t-p[0];
          const input=p[2]*clamp(min(s,p[1]-s)/.016,0,1);
          active[j]+=(input-active[j])*(1-exp(-dt/(input>active[j]?.026:.054)));
          let dl=0,speed=0;
          for(let i=0;i<5;i++){
            dl+=u.levers[i]*(m.q0[i]-q[i]);
            speed+=u.levers[i]*v[i];
          }
          length[j]=u.rest+dl;
          const forceLength=exp(-((dl/(u.rest*.42))**2));
          const forceVelocity=speed>=0?max(0,1-speed/u.rate)/(1+1.7*speed/u.rate):min(1.28,1-.45*speed/u.rate);
          tension[j]=active[j]*u.force*forceLength*forceVelocity;
          for(let i=0;i<5;i++)f[i]+=u.levers[i]*tension[j];
        }
        // Share the ground friction budget between thrust and yaw.
        const fraction=min(1,m.friction*m.mass*9.81/max(1e-9,hypot(f[0],f[1]/(.217*l))));
        ground=f[0]*=fraction;turn=f[1]*=fraction;
        for(let i=0;i<5;i++){
          const d=max(0,lo[i]+pad[i]-q[i])-max(0,q[i]-hi[i]+pad[i]);
          f[i]+=spring[i]*d-damp[i]*v[i];
        }
      }
      function step(q,v,dt,force,nx,nz){
        M.fill(0);
        for(let i=0;i<5;i++)M[6*i]=inertia[i];
        const t=v[1]+v[2],a=t+v[3],b=a+v[4];
        for(let k=0;k<3;k++){
          const u=k===0?.51:1,h=k===0?0:k===1?.46:1+.65*m.hand/m.fore;
          const ax=u*g.ux,az=u*g.uz,bx=h*g.fx,bz=h*g.fz;
          const cx=-g.sx*t*t-ax*a*a-bx*b*b,cz=-g.sz*t*t-az*a*a-bz*b*b;
          X[4]=bz;Z[4]=-bx;X[3]=az+bz;Z[3]=-ax-bx;
          X[1]=X[2]=g.sz+X[3];Z[1]=Z[2]=-g.sx+Z[3];Z[0]=1;
          const mass=m.armMass[k];
          for(let i=0;i<5;i++){
            f[i]-=mass*(X[i]*cx+Z[i]*cz);
            for(let j=0;j<=i;j++)M[5*i+j]+=mass*(X[i]*X[j]+Z[i]*Z[j]);
          }
        }
        if(force){
          const e=(g.fz+g.hz)*nx-(g.fx+g.hx)*nz;
          const shoulder=e+g.uz*nx-g.ux*nz,torso=shoulder+g.sz*nx-g.sx*nz;
          f[0]-=force*nz;f[1]-=force*torso;f[2]-=force*torso;
          f[3]-=force*shoulder;f[4]-=force*e;
        }
        solve(M,f,5);
        for(let i=0;i<5;i++){
          v[i]+=dt*f[i];q[i]+=dt*v[i];
          if(q[i]<lo[i]||q[i]>hi[i]||abs(v[i])>rate[i])return false;
        }
        return true;
      }
      return {drive,step,g,active,tension,length,get ground(){return ground},get turn(){return turn}};
    }
    function run(m,bag,plan,{record=false,dt=.001,sub=.00025,modes=bag.basis.length}={}){
      const body=dynamics(m),{g}=body,q=m.q0.slice(),v=arr(5),samples=[];
      let t=0,hit=-1,nx=0,nz=0,frame,impulse=0,peak=0,power=0,work=0,peakT=0,powerT=0;
      let x=0,omega=0,theta=0,maxSwing=0,swingT=0,maxDent=0,exit=0,dentT=0,approach=0;
      const y=arr(modes),dy=arr(modes),L=1.22,D=m.radius+m.fist;
      let stiffness=0,penetration=0,contributions;
      while(t<.64){
        geometry(m,q,g);
        const dx=m.bagX-g.x,dz=m.bagZ-g.z,d=hypot(dx,dz);
        if(hit<0&&d<=D){
          nx=dx/d;nz=dz/d;
          if(nz<.42||(nx*g.hx+nz*g.hz)<.60*m.hand)return null;
          frame=arm(m,g,nx,nz);
          stiffness=1/(1/165000+frame.compliance);
          hit=t;
          const df=(nx*g.fz-nz*g.fx)*(1+m.hand/m.fore),da=nx*g.uz-nz*g.ux+df;
          const lever=da+nx*g.sz-nz*g.sx;
          contributions=[v[0]*nz,v[1]*lever,v[2]*lever,v[3]*da,v[4]*df];
          approach=contributions.reduce((a,b)=>a+b,0);
          if(approach<=0)return null;
        }
        const h=hit<0&&d>D+.012?dt:sub;
        body.drive(t,h,q,v,plan);
        let force=0,dent=0,surface=0;
        if(hit>=0){
          // Plane linearised at first contact. The same interpolation
          // transfers patch displacement and the transpose transfers load.
          let offset=0,vel=0;
          for(let i=0;i<modes;i++){
            const a=bag.basis[i];
            offset+=a.proj*y[i];vel+=a.proj*dy[i];dent+=y[i];
          }
          const overlap=D-dx*nx-dz*nz-x-offset;
          surface=vel+L*cos(theta)*omega;
          force=max(0,overlap)*stiffness;
          penetration=max(penetration,force/165000);
          if(t>hit&&force===0){exit=t;break}
          if(abs(dx*nz-dz*nx)>m.fist*1.12||t-hit>.085)return null;
          if(force>peak){peak=force;peakT=t}
          if(force*surface>power){power=force*surface;powerT=t}
          if(dent>maxDent){maxDent=dent;dentT=t}
          work+=h*force*surface;impulse+=h*force;
        }
        if(record)samples.push({t,q:q.slice(),force,watts:force*surface,dent,x,
          y:hit<0?null:y.slice(),active:body.active.slice(),tension:body.tension.slice(),
          length:body.length.slice(),ground:body.ground,turn:body.turn});
        if(!body.step(q,v,h,force,nx,nz))return null;
        if(hit>=0){
          for(let i=0;i<modes;i++){
            const a=bag.basis[i];
            dy[i]+=h*(a.gain*force-a.omega2*y[i]-a.damp*dy[i]);y[i]+=h*dy[i];
          }
          omega+=h*((force*cos(theta)/m.bagMass-9.81*sin(theta))/L-.29*omega);
          theta+=omega*h;x=L*sin(theta);
        }
        t+=h;
      }
      if(!exit||!(power>0)||!Number.isFinite(power))return null;
      if(record){
        const end=q.slice();
        let capture=exit;
        // Continue free oscillation after separation. The visual guard
        // return is independent of the solved contact interval.
        for(;t<exit+2.45;){
          const h=t<exit+.155?sub:.002;
          if(t>=capture){
            capture+=t<exit+.155?.002:.012;
            const u=clamp((t-exit)/.39,0,1),s=u*u*(3-2*u);
            const pose=end.map((a,i)=>a+(m.q0[i]-a)*s);
            const dent=y.reduce((a,b)=>a+b,0);
            samples.push({t,q:pose,force:0,watts:0,dent,x,y:t<exit+.155?y.slice():null});
          }
          if(x>maxSwing){maxSwing=x;swingT=t}
          if(t<exit+.155)for(let i=0;i<modes;i++){
            const a=bag.basis[i];
            dy[i]-=h*(a.omega2*y[i]+a.damp*dy[i]);y[i]+=h*dy[i];
          }
          omega-=h*(9.81*sin(theta)/L+.29*omega);theta+=omega*h;x=L*sin(theta);t+=h;
        }
      }
      return {hit,exit,peak,peakT,power,powerT,impulse,work,nx,nz,maxDent,dentT,maxSwing,swingT,penetration,
        approach,contributions,frame,plan,samples};
    }

    function optimize(m,report=()=>{}){
      const bag=membrane(m);
      let seed=m.seed||56329,count=0,valid=0;
      const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      const noise=()=>random()+random()+random()-1.5;
      let top=[];
      function evaluate(plan,accurate=false){
        const trial=run(m,bag,plan,accurate?{dt:.0005,sub:.000125}:{dt:.0015,sub:.00025,modes:52});
        count++;
        if(!trial)return;
        valid++;
        top.push({plan,score:trial.power});
        top.sort((a,b)=>b.score-a.score);
        if(top.length>16)top.pop();
      }
      function mutate(parent,radius){
        const which=Math.floor(random()*parent.length);
        return parent.map(([s,d,a],j)=>j!==which&&random()<.57?[s,d,a]:
          [clamp(s+radius*noise()*.115,0,.365),clamp(d+radius*noise()*.14,.045,.36),clamp(a+radius*noise()*.53,0,1)]);
      }
      for(let i=0;i<768;i++){
        const span=.21*random();
        evaluate(m.muscles.map((_,j)=>{
          const start=i<384?random()*.24:clamp(span+.156*noise(),0,.32);
          return [start,.108+random()*.24,j>=8?random()*.63:.12+random()*.88];
        }));
      }
      for(let gen=0;gen<22;gen++){
        if(!top.length)break;
        const parents=top.slice();
        for(let j=0;j<40;j++)evaluate(mutate(parents[Math.floor(random()**2*parents.length)].plan,1-gen*.04));
        if(gen%3===0)report(count);
      }
      const final=top;top=[];
      for(const p of final)evaluate(p.plan,true);
      if(!top.length)throw Error('有効な接触が見つかりません。体型またはバッグ設定を変更してください。');
      // Locally perturb each excitation in both directions. This part
      // uses all modes and a finer time step, including pre-contact.
      for(const delta of [.024,.009,.003]){
        for(let j=0;j<m.muscles.length;j++){
          for(let k=0;k<3;k++){
            const best=top[0].plan;
            for(const sign of [-1,1]){
              const p=best[j].slice(),old=p[k];
              p[k]=clamp(old+sign*delta*(k===2?5:1),[0,.045,0][k],[.365,.36,1][k]);
              if(old!==p[k])evaluate(best.map((v,i)=>i===j?p:v),true);
            }
          }
        }
        report(count);
      }
      for(let i=0;i<54;i++)evaluate(mutate(top[0].plan,.125*(1-i/60)),true);
      // Rerank the finalists at twice the time resolution.
      let chosen=null;
      for(const p of top){
        const result=run(m,bag,p.plan,{dt:.00025,sub:.0000625});
        if(result&&(!chosen||result.power>chosen.power))chosen=result;
      }
      if(!chosen)throw Error('刻み幅を縮めると可動域条件を満たしません。');
      const best=run(m,bag,chosen.plan,{dt:.00025,sub:.0000625,record:true});
      return {...best,count,valid,bag,maxStress:max(...Object.values(best.frame.loads).map(x=>x.stress))};
    }
    return {prepareBag:membrane,beam,geometry,run,optimize};
  }
  P.impact={prepare,core,...core()};
})(AltSolid.anatomy);
