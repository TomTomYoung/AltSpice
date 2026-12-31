// Fitted bodice with cap sleeves and a four-quarter flared skirt. The CAD
// block supplies the finished section lengths. SewDrape advances stretch,
// diagonal and bending constraints on the welded low-resolution chart.
(function(P,T,Sew,Drape){
  'use strict';
  const V=T.Vector3,{cos,sin,max,min,atan2,abs,sqrt,PI,round,floor}=Math,tau=2*PI;
  const {white,ice,blue,ocean}=P.colors;
  const clamp=(x,lo,hi)=>min(hi,max(lo,x));
  function fit(part,t,j){
    const {n,rings,p}=part,i=j%n;
    let k=0;
    while(k<rings.length-2&&rings[k+1].t<t)k++;
    const a=rings[k],b=rings[k+1];
    const h=clamp((t-a.t)/(b.t-a.t),0,1);
    return new V().fromArray(p,(a.k+i)*3).lerp(new V().fromArray(p,(b.k+i)*3),h);
  }
  function chart(body,v,opt,seam,reserve){
    const length=(seam*v.torso+.89*v.thigh)*opt.hem/100;
    const waist=body.sections[1].mm,hip=body.sections[2].mm;
    const rise=max(.31*v.torso,abs(hip-waist)*.3+26);
    const data={...Sew.defaults,waist,hip,rise,length:max(length,rise+60),easeW:82+reserve*118,easeH:164+reserve*95,dart:14,flare:151*opt.flare/100};
    const outline=Sew.panel(data).points;
    function width(t){
      const y=t*data.length;
      let i=1;
      while(i<outline.length-2&&outline[i+1][1]<y)i++;
      const a=outline[i],b=outline[i+1],s=clamp((y-a[1])/max(.01,b[1]-a[1]),0,1);
      return a[0]+(b[0]-a[0])*s-data.dart*max(0,1-y/data.rise);
    }
    return {data,outline,width};
  }
  function dress(body,model,doc,cloth={},dt){
    const v=doc.values,opt=P.tissue(doc),torso=body.parts.get('torso'),M=torso.n,N=body.fast?36:M,H=body.fast?18:32;
    // Raise the seam and recut with additional ease for a larger seat
    // or abdomen. Keep the flare length measured from that seam.
    const fat=P.settings(doc),bulk=max(fat.regions.leg.L,fat.regions.leg.R)*v.muscle/10000;
    const reserve=clamp((fat.fat-14)/38+max(0,bulk-1)*1.65,0,1);
    const line=.345+reserve*.16;
    const root=model.frames.get('root').elements,waist=root[13]+v.torso*line;
    const add=(...args)=>body.rows.push(P.grid(...args));
    const dirs=new Map();
    function bodice(u,y,r){
      const a=u*tau,x=u*M,j=floor(x),p=fit(torso,y,j);
      if(x>j)p.lerp(fit(torso,y,j+1),x-j);
      let axes=dirs.get(round(y*100));
      if(!axes){
        axes=[fit(torso,y,0).sub(fit(torso,y,M/2)).normalize(),
          fit(torso,y,M/4).sub(fit(torso,y,3*M/4)).normalize()];
        dirs.set(round(y*100),axes);
      }
      const [right,front]=axes;
      const seam=clamp((y-.89)*5,0,1);
      p.y+=seam*(8+4*abs(cos(a)));
      return p.addScaledVector(right,r*cos(a)).addScaledVector(front,r*sin(a));
    }
    const neck=u=>1.142-(sin(u*tau)>0?.066:.035)*sin(tau*u)**4;
    add('bodice','白ワンピース・身頃',M,body.fast?23:42,(u,t)=>{
      const y=line-.023+(neck(u)-line+.023)*t;
      return bodice(u,y,8+2.5*cos(u*12*PI)*(1-t)**2);
    },(u,t)=>t>.987?ice:white,true);
    add('neckline','襟ぐり',M,3,(u,t)=>bodice(u,neck(u)-.018+t*.023,10),ice,true);
    add('belt','ウエスト切替',M,6,(u,t)=>bodice(u,line-.029+t*.062,14+sin(t*PI)*2),
      (u,t)=>t===0||t===1?ocean:t<.34?blue:[85,150,202],true);
    // The fitted white cap sleeves follow upper-arm stations, including
    // the seam over the deltoid. The dark cuffs belong to the fixed top.
    for(const s of ['L','R']){
      const arm=body.parts.get(s+'upper'),ordered=s==='L'?[...arm.rings].reverse():arm.rings;
      const part={rings:ordered,n:arm.n,p:arm.p};
      add('sleeve'+s,'白ワンピース・袖',arm.n,body.fast?10:20,(u,v)=>{
        const t=-.143+v*.265,j=round(u*arm.n),p=fit(part,t,j);
        const r=ordered.find(r=>r.t>=t)||ordered.at(-1);
        return p.addScaledVector(new V().fromArray(arm.normal,(r.k+j%arm.n)*3),7+5*sin(PI*v));
      },(u,v)=>v>.94?ice:white,s==='R');
    }
    const pattern=(cloth.pattern??=chart(body,v,opt,line,reserve)),length=pattern.data.length,limit=new Float32Array((H+1)*N);
    body.pattern=pattern;
    // Sample under the skirt along sloping cuts. A raised knee uses up
    // fabric along the length of the panel, lifting the front hem. A shin
    // or shoe beyond the hem must not inflate the skirt all the way down.
    const hipRadius=pattern.width(.29)*4/tau;
    const lift=r=>.83*max(0,r-hipRadius-32);
    for(const id of ['torso','Lthigh','Rthigh']){
      const a=body.parts.get(id),p=a.p;
      for(let j=0;j<p.length;j+=3){
        const x=p[j]-root[12],y=waist-p[j+1],z=p[j+2]-root[14];
        const r=sqrt(x*x+z*z)+12,d=y+lift(r);
        if(y<0||d>length+18)continue;
        const k=round(d*H/length),i=round(atan2(z,x)*N/tau)+N;
        for(let l=max(0,k-1);l<=min(H,k+1);l++)for(let h=-1;h<=1;h++){
          const idx=l*N+(i+h)%N;
          limit[idx]=max(limit[idx],r);
        }
      }
    }
    for(let iter=0;iter<(body.fast?5:14);iter++){
      const old=limit.slice();
      for(let j=0;j<=H;j++)for(let i=0;i<N;i++){
        const k=j*N+i;
        const a=old[j*N+(i+1)%N],b=old[j*N+(i+N-1)%N],c=old[j?k-N:k],d=old[j<H?k+N:k];
        limit[k]=max(limit[k],max(a,b)-3950/N,max(c,d)-790/H,(a+b+c+d)*.25);
      }
    }
    const xyz=[],w=N+1,unit=new V();
    const flex=max(0,v.Lhip,v.Rhip)*PI/180;
    const liftWeight=clamp((flex-.15)/.76,0,1);
    for(let j=0;j<=H;j++){
      const t=j/H,perimeter=4*pattern.width(t),swirl=t*t;
      const aspect=.21-.14*t;
      for(let i=0;i<=N;i++){
        const a=i*tau/N,angle=a-((v.pivot||0)+v.twist*.59)*(PI/180)*(1-.78*t)**2;
        const fold=swirl*(14*cos(a*12+.27)+6*cos(a*7+.2));
        const r=perimeter/tau*(1+aspect*cos(2*angle))+fold;
        const k=j*N+(round(angle*N/tau)+N)%N;
        const lower=max(r,limit[k]+5);
        unit.set(root[12]+lower*cos(angle),waist-t*length+lift(lower)-lift(r)+swirl*5*sin(a*7),root[14]+lower*sin(angle));
        if(liftWeight>0){
          // Route the front half across both knees, with the side gores
          // rising continuously between the front and trailing edge.
          const front=(1+sin(angle))*.5,reach=max(0,length*t-55);
          const arc=min(flex,PI/2);
          const frontZ=125+reserve*61+reach*sin(arc)*.81;
          const z=frontZ*front-r*(1-front),y=waist-t*length+reach*(1-cos(arc))*(.17+.83*front);
          const radius=r*(1+.02*front);
          unit.lerp(new V(root[12]+radius*cos(angle),y,root[14]+z),liftWeight*min(1,t*4));
        }
        if(t<.19)unit.lerp(bodice(i/N,line-t*length/v.torso,10+reserve*7),(1-t/.19)**2);
        xyz.push(unit.toArray());
      }
    }
    if(!cloth.sim){
      const panel={name:'ワンピース・フレア',xyz,layer:0,grids:[{a:0,n:N,h:H}]};
      cloth.out=new Float32Array(xyz.length*3);
      cloth.sim=Drape.build({id:100,panels:[panel],binding:[{flags:new Uint8Array(xyz.length),out:cloth.out}]});
      const sim=cloth.sim;
      sim.samples.forEach(({i},k)=>sim.mass[k]=clamp((floor(i/w)-1)/(H-1),0,1));
    }
    const sim=cloth.sim,out=cloth.out;
    // Move the guide before each substep. The shared seam uses identical
    // samples at u=0 and u=1. Top two rings are sewn to the fitted waist.
    function tick(delta){
      for(let i=0;i<xyz.length;i++)out.set(xyz[i],3*i);
      sim.update(null,delta,true);
    }
    if(!sim.ticks)for(let i=0;i<4;i++)tick(1/30);
    else tick(dt);
    let peak=0;
    for(let j=0;j<=H;j++)for(let i=0;i<=N;i++){
      const k=3*(j*w+i),x=out[k]-root[12],z=out[k+2]-root[14],r=sqrt(x*x+z*z);
      const b=clamp(round((waist-out[k+1]+lift(r))/length*H),0,H),a=(round(atan2(z,x)*N/tau)+N)%N;
      const floorR=limit[b*N+a]+4;
      if(r<floorR&&r>.01&&j>=2&&liftWeight===0){
        out[k]=root[12]+x*floorR/r;out[k+2]=root[14]+z*floorR/r;
      }
      peak=max(peak,abs(out[k+1]-xyz[j*w+i][1]));
    }
    body.drape={steps:sim.ticks,nodes:sim.count,peak};
    add('skirt','白ワンピース・フレアスカート',N,H,(u,v)=>new V().fromArray(out,3*(round(u*N)+round(v*H)*w)),
      (u,v)=>v===1?ice:v===(H-2)/H?[161,206,240]:white);
    P.fabric(body,cloth,N,H,model,doc);
  }
  P.dress=dress;
})(AltSolid.anatomy.physique,THREE,AltSew,SewDrape);
