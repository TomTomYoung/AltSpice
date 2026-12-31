// Relative dynamics on the transported muscle path. Positions in mm, time in s,
// stresses in MPa. The spatial skeleton already carries the gross body mass.
(function(P){
  'use strict';
  function kernel(){
    const {min,max,abs,sqrt,hypot}=Math;
    const zeros=n=>new Float64Array(n),sub=(a,b)=>a.map((v,i)=>v-b[i]);
    const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const core=189,count=351,thickness=.38;
    const inner=i=>i+3*(1+Math.floor(i/18));
    const outside=n=>63+n-1-Math.floor(n/7);
    // Conforming split of a triangular prism. Adjacent prisms always use
    // the diagonal from the lower-numbered base vertex to the upper copy.
    function thicken(o,m={}){
      const x=o.ref.map(v=>v.slice()),mass=zeros(count),rel=zeros(count);
      const mu=.018*(m.membrane??1),kappa=.026*(m.membrane??1);
      for(let n=1;n<63;n++)if(n%7){
        const p=x[n],r=hypot(p[0],p[1]),f=1+thickness/r;
        x.push([p[0]*f,p[1]*f,p[2]]);
      }
      function add(ids){
        const [a,b,c,d]=ids.map(i=>x[i]),u=sub(b,a),v=sub(c,a),w=sub(d,a);
        const det=dot(u,cross(v,w)),V=abs(det)/6;
        if(!(V>1e-10))throw Error('筋膜の体積を確認してください');
        const gr=[cross(v,w),cross(w,u),cross(u,v)].map(g=>g.map(q=>q/det));
        gr.unshift(a.map((_,i)=>-gr[0][i]-gr[1][i]-gr[2][i]));
        o.tets.push({ids:ids.map(i=>3*i),gr,V,mu,kappa});
        for(let i=0;i<4;i++)if(ids[i]>=63){
          const g=gr[i],w=dot(g,g);
          for(let k=0;k<3;k++)rel[3*ids[i]+k]+=V*(mu*w+1.34*kappa*g[k]*g[k]);
        }
      }
      for(let k=0;k<96;k++){
        const [a,b,c]=o.faces[k].ids.slice().sort((i,j)=>i-j);
        const A=outside(a),B=outside(b),C=outside(c);
        add([a,b,c,C]);add([a,b,B,C]);add([a,A,B,C]);
      }
      o.sheet.length=0;
      for(let i=0;i<o.tets.length;i++){
        const e=o.tets[i],rho=i>=144?1.10e-9:e.mu>1?1.12e-9:1.06e-9;
        for(const a of e.ids)for(let k=0;k<3;k++)mass[a+k]+=.25*rho*e.V*(m.density??1);
      }
      const dt=m.solidStep||.004,visc=m.damping??24,scale=1/(dt*dt)+visc/dt;
      const v=zeros(count),last=zeros(count),load=zeros(count),g=zeros(core);
      for(const key of ['u','grad','step','contact','w'])o[key]=zeros(count);
      o.stress=zeros(432);o.X3=Float64Array.from(x.flat());
      o.dynamic={mass,v,last,load,dt,
        pull(o){
          g.set(o.grad.subarray(0,core));
          for(let i=0;i<162;i++)g[inner(i)]+=o.grad[core+i];
          return g;
        },
        push(o){
          for(let i=0;i<162;i++){
            const j=core+i,k=inner(i);
            o.step[j]=(k>=21&&k<168?o.step[k]:0)+o.grad[j]/(rel[j]+scale*mass[j]);
          }
        },
        diagonal(o){
          for(let i=21;i<168;i++)o.K[42*i]+=scale*mass[i];
          for(let i=0;i<162;i++){
            const k=inner(i);
            if(k>=21&&k<168)o.K[42*k]+=scale*mass[core+i];
          }
        },
        predict(o){
          for(let i=0;i<162;i++){
            const k=inner(i);
            o.u[core+i]+=o.u[k]-last[k];
          }
        },
        inertia(o){
          let W=0;
          for(let i=0;i<count;i++){
            const l=o.u[i]-last[i],f=mass[i]*scale*l;
            W+=l*(.5*f-load[i]);o.grad[i]+=f-load[i];
          }
          return W;
        },
        commit(o){
          let E=0;
          for(let i=0;i<count;i++){
            const speed=v[i]=(o.u[i]-last[i])/dt;
            load[i]=mass[i]*speed/dt;
            last[i]=o.u[i];E+=mass[i]*speed*speed;
          }
          return E*.0005;
        }
      };
      return o;
    }
    function resetSolid(o){
      const d=o.dynamic;
      d.v.fill(0);d.last.fill(0);d.load.fill(0);
    }
    // An element in a transformed section pair is inside the convex hull
    // of the two rings, including the centre nodes and the entire fascia.
    function embed(o){
      const {frame:R,u,X3:X,centres:p}=o,a=o.spatial,delta=u[170];
      for(let i=0;i<9;i++){
        const j=9*i;
        for(let n=0;n<13;n++){
          const k=n<7?21*i+3*n:189+18*i+3*(n-7),l=39*i+3*n;
          const x=X[k]+u[k],y=X[k+1]+u[k+1],z=u[k+2]-delta*o.weights[i];
          for(let d=0;d<3;d++)a[l+d]=p[3*i+d]+R[j+d]*x+R[j+3+d]*y+R[j+6+d]*z;
        }
      }
    }
    const gap=.015,margin=.003;
    function supports(p,i,n,sign){
      let best=-Infinity,id=-1;
      for(let k=i;k<i+39;k+=3){
        const s=sign*(p[k]*n[0]+p[k+1]*n[1]+p[k+2]*n[2]);
        if(s>best){best=s;id=k}
      }
      return [best,id];
    }
    function separation(a,b,i,j,n){
      let high=-Infinity,low=Infinity;
      for(let k=i;k<i+78;k+=3)high=max(high,a[k]*n[0]+a[k+1]*n[1]+a[k+2]*n[2]);
      for(let k=j;k<j+78;k+=3)low=min(low,b[k]*n[0]+b[k+1]*n[1]+b[k+2]*n[2]);
      return low-high;
    }
    function bounds(o){
      const a=o.spatial,c=o.boxes3,r=o.rings;
      for(let i=0;i<9;i++)for(let d=0;d<3;d++){
        let lo=Infinity,hi=-Infinity;
        for(let k=39*i+d;k<39*(i+1);k+=3){lo=min(lo,a[k]);hi=max(hi,a[k])}
        r[6*i+d]=lo;r[6*i+3+d]=hi;
      }
      for(let d=0;d<3;d++){
        let lo=Infinity,hi=-Infinity;
        for(let i=0;i<48;i+=6){
          c[i+d]=min(r[i+d],r[i+6+d]);c[i+3+d]=max(r[i+3+d],r[i+9+d]);
          lo=min(lo,c[i+d]);hi=max(hi,c[i+3+d]);
        }
        c[48+d]=lo;c[51+d]=hi;
      }
    }
    // If the direction of separation is identical at both ends of an
    // interval, linear trajectories cannot cross at an intermediate time.
    function clear(a,b,i,j,init){
      const x=a.boxes3,y=b.boxes3,u=a.prior,v=b.prior;
      for(let d=0;d<3;d++){
        if(x[i+d]-y[j+3+d]>=gap&&(init||u[i+d]-v[j+3+d]>=gap))return true;
        if(y[j+d]-x[i+3+d]>=gap&&(init||v[j+d]-u[i+3+d]>=gap))return true;
      }
      return false;
    }
    function plane(a,b,i,j,prev,init){
      const x=a.spatial,y=b.spatial,old=a.past,last=b.past;
      let best=-Infinity,N=null;
      function trial(n){
        if(!init&&separation(old,last,i,j,n)<gap-1e-7)return;
        const score=separation(x,y,i,j,n);
        if(score>best){best=score;N=n}
      }
      if(prev){
        trial(prev);
        if(best>=gap)return {n:N,d:best};
      }
      const r=[y[j]-x[i],y[j+1]-x[i+1],y[j+2]-x[i+2]];
      const u=[x[i+39]-x[i],x[i+40]-x[i+1],x[i+41]-x[i+2]];
      const v=[y[j+39]-y[j],y[j+40]-y[j+1],y[j+41]-y[j+2]];
      const A=dot(u,u),B=dot(u,v),C=dot(v,v),D=dot(r,u),E=dot(r,v);
      const clamp=z=>min(1,max(0,z));
      let s=clamp((D*C-E*B)/max(1e-10,A*C-B*B));
      const t=clamp((B*s-E)/max(C,1e-10));
      s=clamp((B*t+D)/max(A,1e-10));
      function direction(q){
        const h=sqrt(dot(q,q));if(h<1e-10)return;
        trial([q[0]/h,q[1]/h,q[2]/h]);
      }
      direction(r.map((z,k)=>z+v[k]*t-u[k]*s));
      if(best<gap){
        direction(r.map((z,k)=>z+.5*(v[k]-u[k])));
        const n=cross(u,v),sign=dot(r,n)<0?-1:1;
        direction(n.map(z=>z*sign));
        for(const q of axes)trial(q);
      }
      if(!N||!Number.isFinite(best))throw Error('時間区間を分離できません');
      return {n:N,d:best};
    }
    const axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    function move(o,i,n,l){
      const p=o.spatial;
      for(let d=0;d<3;d++){
        const v=n[d]*l;
        o.shift[i/13+d]+=v;
        for(let k=i+d;k<i+39;k+=3)p[k]+=v;
      }
    }
    // A constraint acts on an entire guide cross-section, leaving the
    // material displacement unknowns in the local path frame independent.
    function constrain(solids,previous,init=false){
      const rows=[],planes=new Map(),seen=new Set();
      let tests=0,loops=0,minimum=Infinity;
      for(let pass=0;pass<(init?180:36);pass++){
        if(pass&&(init||pass%7===0)){rows.length=0;planes.clear();seen.clear()}
        for(const o of solids)bounds(o);
        let ok=true;minimum=Infinity;
        for(let l=1;l<solids.length;l++){
          const a=solids[l];
          for(let z=0;z<l;z++){
            const b=solids[z];
            if(clear(a,b,48,48,init))continue;
            for(let h=0;h<8;h++)for(let k=0;k<8;k++){
              if(clear(a,b,6*h,6*k,init))continue;
              const key=((l*104+z)*8+h)*8+k,i=h*39,j=k*39;
              let n=planes.get(key),d;
              if(n)d=separation(a.spatial,b.spatial,i,j,n);
              else{
                const hit=plane(a,b,i,j,previous.get(key),init);
                d=hit.d;n=hit.n;planes.set(key,n);
              }
              tests++;minimum=min(minimum,d);
              if(d>=gap)continue;
              ok=false;
              if(seen.has(key))continue;
              seen.add(key);
              for(const I of [i,i+39])for(const J of [j,j+39]){
                const [,u]=supports(a.spatial,I,n,1),[,v]=supports(b.spatial,J,n,-1);
                rows.push({a,b,I,J,n,u,v,lambda:0});
              }
            }
          }
        }
        if(ok)return {planes,rows,tests,loops,minimum};
        for(let it=0;it<18;it++){
          let miss=0;
          for(const c of rows){
            const {a,b,I,J,n,u,v}=c,p=a.spatial,q=b.spatial;
            const dist=(q[v]-p[u])*n[0]+(q[v+1]-p[u+1])*n[1]+(q[v+2]-p[u+2])*n[2];
            const du=gap+(init?.09:margin)-dist;
            miss=max(du,miss);
            const l=max(-c.lambda,.5*du);
            if(abs(l)<1e-10)continue;
            c.lambda+=l;move(a,I,n,-l);move(b,J,n,l);
          }
          loops++;
          if(miss<margin*.25)break;
        }
      }
      throw Error('筋間の非貫通条件を満たせません '+minimum.toFixed(5)+' mm');
    }
    function prepare(o){
      o.spatial=zeros(count);o.shift=zeros(27);o.boxes3=zeros(54);
      o.prior=zeros(54);o.past=zeros(count);o.rings=zeros(54);
      o.offset=zeros(27);o.worldLoad=zeros(count);
    }
    // Independent certificate replay. A single normal must work for all
    // vertex pairs at *both* ends. The intercept may translate in time.
    // Broad-phase pruning uses the union over the time interval here.
    function verify(solids,planes){
      const boxes=solids.map(o=>{
        const b=zeros(54);
        for(let k=0;k<54;k+=6)for(let d=0;d<3;d++){
          b[k+d]=min(o.prior[k+d],o.boxes3[k+d]);
          b[k+d+3]=max(o.prior[k+d+3],o.boxes3[k+d+3]);
        }
        return b;
      });
      function apart(u,v,i,j){
        for(let d=0;d<3;d++)if(u[i+d]-v[j+d+3]>=gap||v[j+d]-u[i+d+3]>=gap)return true;
        return false;
      }
      for(let l=1;l<solids.length;l++)for(let z=0;z<l;z++){
        if(apart(boxes[l],boxes[z],48,48))continue;
        const a=solids[l],b=solids[z];
        for(let h=0;h<8;h++)for(let k=0;k<8;k++){
          if(apart(boxes[l],boxes[z],6*h,6*k))continue;
          const key=((l*104+z)*8+h)*8+k;
          function proof(n){
            for(let t=0;t<2;t++){
              const x=t?a.spatial:a.past,y=t?b.spatial:b.past;
              let hi=-Infinity,lo=Infinity;
              for(let j=0;j<78;j+=3){
                const i=39*h+j,p=39*k+j;
                hi=max(hi,n[0]*x[i]+n[1]*x[i+1]+n[2]*x[i+2]);
                lo=min(lo,n[0]*y[p]+n[1]*y[p+1]+n[2]*y[p+2]);
              }
              if(!(lo-hi>=gap-1e-7))return false;
            }
            return true;
          }
          if(planes.has(key)&&proof(planes.get(key)))continue;
          if(!axes.some(proof))throw Error('区間分離の再検査に失敗 '+key);
        }
      }
      return solids.length*(solids.length-1)*32;
    }
    function create(m,solids,ribbons,bridges,transform){
      let certified,prev,first,peakE,maxV,totalTests,contacts,pressure,fit=0,fitRms=0,maxDrift,minGap,rounds;
      function updateWorld(o){
        for(let i=0;i<9;i++)for(let k=0;k<21;k++)o.world[i*21+k]=o.spatial[i*39+k];
      }
      function offset(o,h){
        for(let i=0;i<9;i++)for(let k=0;k<3;k++){
          const j=9*i+k;
          const bias=o.frame[j]*o.offset[3*i]+o.frame[j+3]*o.offset[3*i+1]+o.frame[j+6]*o.offset[3*i+2];
          const delta=h*(o.shift[3*i+k]-bias);
          o.shift[3*i+k]=bias+delta;
          for(let l=39*i+k;l<39*i+39;l+=3)o.spatial[l]+=bias+delta;
        }
      }
      for(const o of solids){thicken(o,m);prepare(o);embed(o)}
      // Fit the initially intersecting drawing once. Store the fitted offsets
      // in transported coordinates, separately from all subsequent contact.
      let initial=constrain(solids,new Map(),true);
      // Relax the drawing fit towards the original paths without changing
      // the separating side of any pair. A failed relaxation is discarded.
      for(let pass=0;pass<14;pass++){
        const blend=.18/(1+pass*.16);
        for(const o of solids){
          o.past.set(o.spatial);o.prior.set(o.boxes3);o.initialShift=o.shift.slice();
          for(let i=0;i<9;i++)for(let k=0;k<3;k++){
            const j=3*i+k,s=o.shift[j],avg=(o.shift[max(0,i-1)*3+k]+o.shift[min(8,i+1)*3+k])/2;
            const move=blend*(avg-2*s);
            o.shift[j]+=move;
            for(let l=39*i+k;l<39*(i+1);l+=3)o.spatial[l]+=move;
          }
        }
        try{initial=constrain(solids,initial.planes)}
        catch(e){
          for(const o of solids){o.spatial.set(o.past);o.boxes3.set(o.prior);o.shift.set(o.initialShift)}
        }
      }
      for(const o of solids){
        for(let i=0;i<9;i++){
          const p=o.shift,b=3*i,r=hypot(p[b],p[b+1],p[b+2]);
          fit=max(fit,r);fitRms+=r*r;
          for(let k=0;k<3;k++){
            const j=i*9+k*3;
            o.offset[b+k]=o.frame[j]*p[b]+o.frame[j+1]*p[b+1]+o.frame[j+2]*p[b+2];
          }
        }
        o.start=o.spatial.slice();o.startBoxes=o.boxes3.slice();
        o.initialShift=o.shift.slice();updateWorld(o);
        for(let k=0;k<3;k++){
          o.box[k]=o.boxes3[48+k];o.box[k+3]=o.boxes3[51+k];
        }
      }
      fitRms=sqrt(fitRms/(104*9));
      ribbons.length=0;
      for(let i=1;i<104;i++)for(let j=0;j<i;j++)
        if(solids[i].row.id[0]===solids[j].row.id[0])bridges(solids[i],solids[j],ribbons);
      function reset(){
        certified=0;prev=initial.planes;first=true;peakE=maxV=totalTests=contacts=pressure=maxDrift=rounds=0;minGap=Infinity;
        for(const o of solids){
          resetSolid(o);o.shift.set(o.initialShift);o.past.set(o.start);o.prior.set(o.startBoxes);
        }
      }
      function before(){
        // Elastic forces are lagged by one tissue step. Constraint impulses
        // act on the guides in the current step and on the next material solve.
        for(const o of solids)o.worldLoad.fill(0);
      }
      function force(o,i,n,f){
        const s=i%39,h=(i-s)/39;
        const k=s<21?21*h+s:core+18*h+s-21;
        for(let d=0;d<3;d++)o.worldLoad[k+d]+=n[d]*f;
        const area=o.faces[12*min(7,h)].A;
        o.pressure=max(o.pressure,1000*abs(f)/max(area,1));o.pairs++;
      }
      function after(project,bridge){
        let energy=0;
        for(const o of solids){
          energy+=(o.kinetic=o.dynamic.commit(o));
          for(let i=0;i<count;i++)maxV=max(maxV,abs(o.dynamic.v[i]));
          embed(o);offset(o,first?0:.72);
          o.pressure=o.pairs=o.fascia=0;o.force.fill(0);
        }
        peakE=max(peakE,energy);
        const out=constrain(solids,prev);
        if(m.certify)certified+=verify(solids,out.planes);
        prev=out.planes;totalTests+=out.tests;rounds+=out.loops;
        minGap=min(minGap,gap,out.minimum);
        for(const c of out.rows)if(c.lambda>1e-10){
          const f=.006*c.lambda;
          force(c.a,c.u,c.n,-f);force(c.b,c.v,c.n,f);
          contacts++;pressure=max(pressure,c.a.pressure,c.b.pressure);
        }
        for(const o of solids){
          updateWorld(o);o.prior.set(o.boxes3);o.past.set(o.spatial);
          for(let i=0;i<9;i++){
            const j=i*3,k=9*i;
            let sq=0;
            for(let d=0;d<3;d++){
              const ref=o.frame[k+d]*o.offset[j]+o.frame[k+d+3]*o.offset[j+1]+o.frame[k+d+6]*o.offset[j+2];
              sq+=(o.shift[j+d]-ref)**2;
            }
            maxDrift=max(maxDrift,sqrt(sq));
          }
        }
        for(const e of ribbons)bridge(e,.0035*(m.fascia??1));
        for(const o of solids){
          const f=o.worldLoad;
          for(let i=0;i<core;i++)o.force[i]+=f[i];
          for(let i=0;i<162;i++)o.force[inner(i)]+=f[core+i];
          project(o);
          for(let i=0;i<162;i+=3){
            const j=9*Math.floor(i/18),k=core+i;
            for(let d=0;d<3;d++){
              const h=j+3*d;
              const a=o.frame[h]*f[k]+o.frame[h+1]*f[k+1]+o.frame[h+2]*f[k+2];
              o.contact[k+d]=a;o.contact[inner(i)+d]-=a;
            }
          }
        }
        first=false;
      }
      function snapshot(){
        const outer=new Float32Array(162*104),shift=new Float32Array(27*104);
        const pose=new Float32Array(108*104),kinetic=new Float32Array(104);
        for(const o of solids){
          outer.set(o.u.subarray(core),o.j*162);shift.set(o.shift,o.j*27);
          pose.set(o.frame,o.j*108);
          pose.set(o.centres,o.j*108+81);kinetic[o.j]=o.kinetic;
        }
        return {outer,shift,pose,kinetic};
      }
      const stats=()=>({dynamic:true,nodes:12168,free:32136,elements:44928,fasciaTets:29952,
        thickness,certified,peakE,maxV,fit,fitRms,maxDrift,minGap,rounds,totalTests,contacts,contactPeak:pressure,
        dt:m.solidStep||.004,membranes:ribbons.length,faces:104*132});
      return {before,after,reset,stats,snapshot,limit:.25};
    }
    // Differential evolution in the 312 individual pulse parameters and
    // six recruitment goals. The same generator is used offline and in the UI.
    function population(m,seed=56329){
      const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      const noise=()=>random()+random()+random()-1.5;
      const clip=(x,a,b)=>min(b,max(a,x));
      const from=m.prior||m.optimized||m.warm;
      const bounds=[[0,.32],[.04,.355],[0,1],[.02,.32],[.06,.355],[10,270],[.02,1.8],[0,60],[.02,.98]];
      const goal=[...from.goal,0,.5].slice(0,6);
      function bounded(x){
        const cap=(v,k)=>clip(v,...bounds[k]);
        return {plan:x.plan.map((a,i)=>m.fixed?.[i]||a.map((v,k)=>cap(v,k))),
          goal:x.goal.map((v,k)=>cap(v,k+3))};
      }
      function initial(i){
        if(!i)return bounded({plan:from.plan,goal});
        // Uniform, sparse and seeded initial points keep weak channels
        // accessible even when a saved solution has zero amplitude there.
        const wide=i%10===1,sparse=i%10===2;
        const h=wide?1:i%4===0?.75:i%3===0?.32:.12;
        const plan=from.plan.map(([t,w,a])=>{
          if(wide)return [.32*random(),.04+.315*random(),random()];
          if(sparse)return [.32*random(),.04+.315*random(),random()<.19?.55*random():0];
          return [t+h*.13*noise(),w+h*.16*noise(),a?a+h*.29*noise():random()<.13?h*.18*random():0];
        });
        return bounded({plan,goal:goal.map((v,k)=>v+h*noise()*[.08,.11,76,.62,20,.40][k])});
      }
      function child(pool,i,gen){
        if(i===pool.length-1&&gen%3===1)return initial(2);
        const pick=()=>pool[Math.floor(random()*pool.length)];
        const elite=pool.reduce((x,y)=>x.score>y.score?x:y);
        let a=pick(),b=pick();while(b===a)b=pick();
        const base=random()<.73?elite:pick(),force=Math.floor(random()*312);
        const t=pool[i].x,F=.32+.48*random(),cr=.15+.6*random();
        const breed=(p,u,v,w,k)=>random()<cr||k===force?u+F*(v-w):p;
        const plan=t.plan.map((row,j)=>row.map((v,k)=>{
          if(random()<.016)return bounds[k][0]+random()*(bounds[k][1]-bounds[k][0]);
          return breed(v,base.x.plan[j][k],a.x.plan[j][k],b.x.plan[j][k],j*3+k);
        }));
        return bounded({plan,goal:t.goal.map((v,k)=>breed(v,base.x.goal[k],a.x.goal[k],b.x.goal[k],-1))});
      }
      return {initial,child,bounded};
    }
    function score(m,r){
      if(!r)return -1;
      const cost=m.straight?max(0,r.deviation-.010)+max(0,r.back-.006)+max(0,r.lateral-.055):0;
      return cost?-.5+1/(2+100*cost):r.power;
    }
    function recover(m,x,scale){
      const goal=x.goal.slice();goal[2]*=scale;goal[4]*=scale;
      return {goal,plan:x.plan.map(([a,b,c],i)=>m.fixed?.[i]||[a,b,c*scale])};
    }
    function optimize(m,progress,simulation,precise,admissible,returned){
      const sim=simulation(m,true),evo=population(m,m.seed);
      const ranked=[],audit=[];
      let runs=0,reason='',trials=0;
      function sample(x,record=false){
        const plan=x.plan.slice();plan.goal=x.goal;trials++;
        progress(trials,0,trials,0);
        const r=sim.run(plan,{...precise,follow:record?precise.follow:0,record,
          progress:f=>progress(trials,0,trials,f)});
        return r;
      }
      function evaluate(x){
        let r;
        try{r=sample(x)}catch(e){reason=e.message}
        const v=score(m,r),item={x,score:v};
        audit.push(v);
        if(v>0)ranked.push(item);
        return item;
      }
      const search=!!(m.prior||m.search||!m.optimized),n=max(4,m.population||6);
      if(search){
        let pop=Array.from({length:n},(_,i)=>evaluate(evo.initial(i)));
        for(let g=0;g<(m.generations||1);g++){
          const next=pop.map((p,i)=>evaluate(evo.child(pop,i,g)));
          pop=pop.map((p,i)=>next[i].score>p.score?next[i]:p);
        }
      }
      const plans=ranked.sort((a,b)=>b.score-a.score).map(a=>a.x);
      const first=evo.initial(0);
      plans.push(first);
      if(m.optimized&&m.warm)plans.push(evo.bounded({plan:m.warm.plan,goal:[...m.warm.goal,0,.5].slice(0,6)}));
      for(const scale of [.90,.75,.55])plans.push(recover(m,first,scale));
      const tried=new Set();
      for(const x of plans){
        const id=JSON.stringify(x);if(tried.has(id))continue;tried.add(id);
        try{
          runs++;
          const r=sample(x,true);
          if(r&&admissible(m,r)&&returned(r)){
            Object.assign(r.solid,{passed:1,runs,audit,precomputed:!!m.optimized&&!search&&runs===1});
            return {...r,goal:x.goal,count:trials,tries:runs,valid:ranked.length,straight:m.straight,columns:sim.columns};
          }
        }catch(e){reason=e.message}
      }
      throw Error(reason||'動的 FEM の接触・軌道・復帰条件を確認できませんでした。');
    }
    return {create,thicken,embed,prepare,constrain,verify,population,score,optimize};
  }
  P.dynamic={factory:kernel,...kernel()};
})(AltSolid.anatomy.physique);
