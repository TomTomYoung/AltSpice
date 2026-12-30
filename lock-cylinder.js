// Oversized classroom cylinders. Geometry in mm. The integrator uses kg, mm, s,
// hence mN and mN mm internally. The motor acts only on the key.
(function(root){
  'use strict';
  const {PI,abs,cos,sin,sqrt,hypot,min,max}=Math;
  const clamp=(x,l,h)=>max(l,min(h,x));
  const D2R=PI/180,round=x=>Math.round(x*1e8)/1e8;
  function design(n,wrong=false){
    if(n!==7&&n!==8)throw Error('07・08専用の模型です。');
    const dimple=n===8;
    const xs=dimple?[14,44,74]:[13,34,55,76],depth=dimple?[2.5,4,1.8]:[3.8,2,4.2,2.8];
    const m={n,dimple,wrong,xs,depth,length:100,edge:7,end:.35,ramp:86,stroke:103,
      plug:18,shell:18.8,outer:40,cap:37,datum:18.35,
      pin:2.4,bore:2.72,bevel:1.32,lip:.60,stop:1.15,driver:9,
      width:dimple?19:6,slot:dimple?19.5:6.5,slotHalf:7.25,
      flat:dimple?2.6:2.9,rim:dimple?8.6:9.4,
      throw:13,roller:2.7,play:.24,tail:-48,receiver:-40,
      camRadius:16,hub:5,yMin:1,yMax:18,frameEnd:-55,travel:60*D2R};
    m.pockets=xs.map((x,i)=>({x,depth:wrong&&i===1?(dimple?1.65:4.35):depth[i]}));
    const points=[[0,m.edge]];
    for(const {x,depth:h} of m.pockets)
      points.push([x-m.rim,m.edge],[x-m.flat,m.edge-h],[x+m.flat,m.edge-h],[x+m.rim,m.edge]);
    points.push([m.ramp,m.edge],[m.length,m.end]);
    m.edgePath=points;
    m.segments=points.slice(1).map(([x1,y1],i)=>{
      const [x,y]=points[i],s=(y1-y)/(x1-x);
      return {x,y,x1,y1,s,touch:m.pin*s/hypot(1,s)};
    });
    // In 08 the corresponding holes on both faces are solids of revolution.
    // An axial section through a pin centre contains the sphere/dish contact.
    m.pins=(dimple?[1,-1]:[1]).flatMap(sign=>xs.map((x,i)=>({
      x,sign,length:m.datum-(m.edge-depth[i]),id:(sign>0?'上':'下')+(i+1)
    })));
    m.lowerLimit=sqrt(m.shell*m.shell-m.pin*m.pin);
    m.gap=m.bore-m.pin;
    m.camWall=m.roller+m.play;
    m.overlap=m.receiver-m.tail;
    return m;
  }
  // Vertical support of a round tip above the whole profile. Include segment
  // endpoints and the stationary point of y(x)+sqrt(r²-(x-u)²).
  function support(m,u){
    const r=m.pin;
    if(u>m.length+r||u< -r)return null;
    let best=-Infinity,dx,dy,px,py;
    for(const e of m.segments){
      if(u<e.x-r||u>e.x1+r)continue;
      const x=clamp(u+e.touch,e.x,e.x1),a=u-x;
      const b=sqrt(max(0,r*r-a*a)),y=e.y+(x-e.x)*e.s;
      if(y+b>best){best=y+b;dx=a/r;dy=b/r;px=x;py=y;}
    }
    if(!Number.isFinite(best))return null;
    return {height:best-r,nx:dx,ny:dy,px,py};
  }
  const smooth=(t,i,j)=>{const a=clamp((t-i)/(j-i),0,1);return a*a*(3-2*a);};
  function integrateOptions(opts){
    const o={mu:.25,k:.24,force:24,torque:.28,load:1,hz:5000,wrong:false,reverse:false,...opts};
    for(const [key,lo,hi] of [['mu',0,1],['k',0,.65],['force',0,60],['torque',0,.45],
        ['load',0,5],['hz',2500,20000]]){
      if(!Number.isFinite(o[key])||o[key]<lo||o[key]>hi)throw Error('計算条件の範囲外です　'+key);
    }
    if(o.hz%100!==0)throw Error('刻みを確認してください。');
    if(o.reverse&&o.wrong)throw Error('開いた姿勢は標準鍵専用です。');
    return o;
  }
  function* integrate(n,opts={}){
    const o=integrateOptions(opts),m=design(n,o.wrong),dt=1/o.hz,mu=o.mu;
    const axes=[],g=9810;
    function axis(q,mass){
      const a={q,m:mass,v:0,inv:1/mass};
      axes.push(a);return a;
    }
    const start=o.reverse?1.30:0;
    const key=axis(o.reverse?0:-m.stroke,n===7?.086:.174);
    const theta=axis(o.reverse?m.travel:0,n===7?61:74);
    const bolt=axis(o.reverse?m.throw*sin(m.travel)-m.play:0,.074);
    const area=PI*m.pin**2;
    const stacks=m.pins.map(p=>{
      const h=o.reverse?support(m,p.x).height:m.stop;
      const lower=axis(h,area*(p.length-m.pin/3)*8.5e-6);
      const upper=axis(o.reverse?m.plug:p.length+h,area*m.driver*7.85e-6);
      return {...p,lower,upper,rest:p.length+m.stop};
    });
    const r={n,m,o,frames:[],events:{},maxPen:0,residual:0,friction:0,peakForce:0,
      peakTorque:0,minHold:Infinity,peakAngle:0,maxCompression:0,inputs:['鍵の軸方向','鍵の回転']};
    // Generalized row for normal and tangential point velocity, up to three axes.
    let contacts=[],frameN=0,frameT=0,major=null,num=0,force=0,torque=0,peak=0;
    function contact(name,gap,a,an,at=0,b=null,bn=0,bt=0,cn=0,ct=0){
      if(gap>.24)return;
      if(-gap>r.maxPen){r.maxPen=-gap;r.worst=name;}
      const target=-(gap<0?.28:1)*gap/dt;
      const ia=a.inv,ib=b?b.inv:0;
      const w=an*an*ia+bn*bn*ib+cn*cn*theta.inv,wt=at*at*ia+bt*bt*ib+ct*ct*theta.inv;
      if(w<1e-12)return;
      contacts.push({name,a,b,an,at,bn,bt,cn,ct,target,w,wt,cross:an*at*ia+bn*bt*ib+cn*ct*theta.inv,N:0,T:0});
    }
    function solve(){
      // Projected block impulses with unilateral normal force and Coulomb cone.
      let drag=0,bearing=0;
      const dragMax=mu*bolt.m*g*dt,bearingMax=mu*1800*dt;
      for(let k=0;k<48;k++){
        let delta=0;
        const d=clamp(drag-bolt.v/bolt.inv,-dragMax,dragMax);
        bolt.v+=(d-drag)*bolt.inv;delta=max(delta,abs(d-drag));drag=d;
        const t=clamp(bearing-theta.v/theta.inv,-bearingMax,bearingMax);
        theta.v+=(t-bearing)*theta.inv;delta=max(delta,abs(t-bearing));bearing=t;
        for(const c of contacts){
          const {a,b,an,at,bn,bt,cn,ct,w,wt,cross:h}=c;
          const bv=b?b.v:0;
          const u=c.target-an*a.v-bn*bv-cn*theta.v+w*c.N+h*c.T;
          const v=-at*a.v-bt*bv-ct*theta.v+h*c.N+wt*c.T;
          let N=0,T=0;
          if(u>0){
            if(!wt)N=u/w;
            else {
              const det=w*wt-h*h;
              if(det>1e-12*w*wt){N=(u*wt-h*v)/det;T=(w*v-h*u)/det;}
              else N=-1;
              if(N<0||abs(T)>mu*N){
                const side=mu*Math.sign(w*v-h*u);
                if(w+side*h>1e-9*w){N=u/(w+side*h);T=N*side;}
                else {N=max(0,(u-h*c.T)/w);T=clamp((v-h*N)/wt,-mu*N,mu*N);}
              }
            }
          }
          const dn=N-c.N,df=T-c.T;
          if(dn||df){
            a.v+=a.inv*(dn*an+df*at);
            if(b)b.v+=b.inv*(dn*bn+df*bt);
            if(cn||ct)theta.v+=theta.inv*(dn*cn+df*ct);
            c.N=N;c.T=T;
            delta=max(delta,abs(dn),abs(df));
          }
        }
        if(k>=3&&delta<1e-8)break;
      }
      let loss=max(0,-drag*bolt.v)+max(0,-bearing*theta.v);
      frameT+=abs(drag);
      for(const c of contacts){
        const bv=c.b?c.b.v:0;
        r.residual=max(r.residual,(c.target-c.an*c.a.v-c.bn*bv-c.cn*theta.v)*.001);
        if(c.N<=1e-9)continue;
        const e=r.events[c.name]||={first:time,last:time,normal:0,friction:0,peak:0};
        e.last=time+dt;e.normal+=c.N*.001;e.friction+=abs(c.T)*.001;e.peak=max(e.peak,c.N*.001/dt);
        frameN+=c.N;frameT+=abs(c.T);
        loss+=max(0,-c.T*(c.at*c.a.v+c.bt*bv+c.ct*theta.v));
        if(!major||c.N>major.N)major=c;
      }
      r.friction+=loss*1e-6;
    }
    function free(a,f,k=0,d=0){
      a.inv=1/(a.m+dt*(d+dt*k));
      a.v=(a.m*a.v+dt*f)*a.inv;
    }
    function drive(a,target,k,cap){
      return clamp(k*(target-a.q)-1.78*sqrt(k*a.m)*a.v,-cap,cap);
    }
    let time=start;
    function step(){
      contacts.length=0;
      const travel=smooth(time,.03,.62)-smooth(time,2.22,2.89);
      force=time<2.99?drive(key,(travel-1)*m.stroke,42000,o.force*1000):0;
      const aim=m.travel*(smooth(time,.72,1.22)-smooth(time,1.47,2.05));
      // Ideal torsional coupling of the blade and slot only while engaged.
      torque=key.q+m.length>0&&time>=.68&&time<2.19?drive(theta,aim,6e6,o.torque*1e6):0;
      r.peakForce=max(r.peakForce,abs(force)*.001);
      r.peakTorque=max(r.peakTorque,abs(torque)*1e-6);
      peak=max(peak,abs(force)*.001);
      free(key,force,0,2);
      free(theta,torque,0,2000);
      free(bolt,time>=3.10?o.load*1000:0,0,time>=3.10?8:1);
      contact('受け奥 × 閂',m.tail+bolt.q-(m.frameEnd+3),bolt,1);
      contact('鍵肩 × 内筒端面',-key.q,key,-1);
      const phi=theta.q,d=2*m.datum*sin(.5*phi),dist=abs(d);
      const ds=m.datum*cos(.5*phi)*Math.sign(d||1);
      const p=m.throw*sin(phi),arm=m.throw*cos(phi),slide=-p;
      // Crank roller and straight sides of the bolt's transverse slot.
      contact('偏心ピン × 解錠側',bolt.q+m.play-p,bolt,1,0,theta,-arm,slide);
      contact('偏心ピン × 施錠側',p+m.play-bolt.q,bolt,-1,0,theta,arm,slide);
      for(const s of stacks){
        const {lower:l,upper:u,sign,id,length:L}=s;
        const comp=4+u.q-s.rest,K=o.k*1000;
        r.maxCompression=max(r.maxCompression,comp);
        free(l,l.m*((l.q+L*.5)*theta.v**2-sign*g*cos(phi)),0,.23);
        free(u,-max(0,comp)*K-sign*u.m*g,comp>0?K:0,.45);
        contact('下ピン座 '+id,l.q-m.stop,l,1);
        contact('ばね座 '+id,m.cap-m.driver-u.q,u,-1);
        const tip=support(m,s.x-key.q);
        if(tip&&tip.ny>1e-6){
          contact('鍵 × 下ピン '+id,(l.q-tip.height)*tip.ny,
            l,tip.ny,tip.nx,key,-tip.nx,tip.ny);
        }
        // Section developed at the pin split. A protruding end hits the
        // wall of the other bore. A retracted end can slide over the land.
        const side=m.gap-dist;
        const lip=(label,a,radial,dir)=>{
          if(radial>=side)contact(label+'端面 '+id,radial,a,dir,0,theta,0,ds);
          else if(radial<0)contact(label+'穴壁 '+id,side,theta,-ds,0,a,0,dir);
        };
        lip('内筒と上ピン',u,u.q-m.plug,1);
        lip('外筒と下ピン',l,m.lowerLimit-l.q-L,-1);
        // Axial faces overlap while the bore axes remain close. Once the
        // chamfers meet, the oblique normal can lift the spring-loaded driver.
        const gap=u.q-l.q-L,sideGap=dist-2*m.pin;
        const slope=m.lip/m.bevel,normal=1/hypot(1,slope);
        const bevel=(gap+slope*(sideGap+2*m.bevel))*normal;
        if(sideGap<.24){
          if(gap>=max(bevel,sideGap)){
            // Upper and lower ends share a normal; sliding exerts a torque.
            contact('上下ピン '+id,gap,u,1,0,l,-1,0,0,ds);
          }else if(bevel>=sideGap){
            const h=normal,j=slope*h;
            contact('面取り '+id,bevel,u,h,-j,l,-h,j,ds*j,ds*h);
          }else if(gap<0)contact('ピン側面 '+id,sideGap,theta,ds);
        }
      }
      solve();
      for(const a of axes){
        a.q+=a.v*dt;
        if(!Number.isFinite(a.q))throw Error('積分が不安定です。');
      }
      num++;
      if(time>=3.10)r.minHold=min(r.minHold,m.overlap-bolt.q);
      r.peakAngle=max(r.peakAngle,abs(theta.q));
    }
    function sample(t){
      const pins=stacks.map(({lower:l,upper:u,length:L,rest})=>{
        const bottom=u.q,top=l.q+L;
        return {h:l.q,bottom,top,compression:max(0,4+bottom-rest),
          across:bottom<m.plug-1e-5||top>m.lowerLimit+1e-5};
      });
      const overlap=m.overlap-bolt.q,remaining=pins.filter(p=>p.across).length;
      const f={t,key:key.q,angle:theta.q,mm:bolt.q,overlap,pins,remaining,
        force:peak,torque:torque*1e-6,normal:num?frameN*.001/(num*dt):0,
        friction:num?frameT*.001/(num*dt):0,loss:r.friction,pair:major?.name||'',
        held:overlap>0&&remaining>0&&abs(theta.q*m.datum)<=m.gap+.01&&key.q+m.length<=0};
      r.frames.push(f);
      num=frameN=frameT=peak=0;major=null;
      return f;
    }
    const first=sample(start);
    if(o.reverse)r.open=first;
    for(let i=Math.round(start*o.hz);i<Math.round(3.4*o.hz);i++){
      time=i/o.hz;
      if(i%100===0)yield (time-start)/(3.4-start);
      step();
      if((i+1)%(o.hz/100)===0){
        const t=round((i+1)/o.hz),f=sample(t);
        if(t===.68)r.inserted=f;
        if(t===1.30)r.open=f;
        if(t===3.10)r.closed=f;
        if(t===3.4)r.final=f;
      }
    }
    r.valid=r.maxPen<.05&&r.residual<.02;
    r.unlock=!o.reverse&&r.valid&&r.open.overlap<0;
    r.lock=r.valid&&r.open.overlap<0&&r.closed.held;
    r.holds=r.lock&&r.minHold>0&&r.final.held;
    return r;
  }
  function run(n,opts){
    const gen=integrate(n,opts);
    let a;
    do a=gen.next();while(!a.done);
    return a.value;
  }
  root.LockCylinder={design,support,integrate,run};
})(globalThis);
