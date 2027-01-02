// Reduced whole-embryo mechanics after 240 min. This file reads only upstream
// state, never the comparison records. No genetics or viability inference.
(function(g,M){
  'use strict';
  const {clamp,ramp,sample,N,A,B}=M,{sin,cos,abs,min,max,sqrt,exp,PI}=Math;
  const TAU=PI*2, lerp=(x,y,f)=>x+f*(y-x);
  const continuous=typeof module==='object'?require('./embryo-continuous.js'):g.FlyContinuous;
  const PERIOD=3.8, MAX_TIME=1440, dt=.125;
  const keys=['band','gap','retract','zip','gut','nerve','muscle','coord','trachea','air','work','exit','wave','open','seg','phase'];
  function integrate(r,muscleTime=438){
    const last=r.mech[60],pol=r.mem.pol,events={},frames=[],samples=[];
    const vent=clamp(last.inv/55,0,1.12),extension=clamp(last.ap/30,0,1.2);
    const ready=clamp(.68*vent+.32*extension,0,1.1);
    const zones=new Float64Array(12),num=new Float64Array(12);
    for(let i=0;i<N;i++){
      const u=clamp((r.early.base[3*i]/500+.5-.32)/.62);
      const j=min(11,Math.floor(u*12));
      zones[j]+=pol[i];num[j]++;
    }
    let polarity=0;
    for(let i=0;i<12;i++){zones[i]/=num[i]||1;polarity+=zones[i]/12;}
    const axial=clamp(.73*extension+.27*polarity/.15,.38,1.16);
    const coupling=r.comparison?null:continuous.create(r,{ready,axial,zones,dt});
    const x={band:last.ap,gap:0,retract:0,zip:0,gut:0,nerve:0,muscle:0,coord:0,
      trachea:0,air:0,work:0,exit:0,wave:0,open:0,seg:0,phase:0};
    if(coupling)Object.assign(x,coupling.initial);
    let maxBand=x.band,turn=false, gap0=0;
    const offsets=new Float64Array(13),edge=new Float64Array(12),move=new Float64Array(13);
    const event=(key,t)=>{if(events[key]==null)events[key]=t;};
    for(let k=0;k<=(MAX_TIME-240)/dt;k++){
      const now=240+k*dt,t=now+dt;
      const record={...x,offsets:offsets.slice()};
      samples.push(record);
      if(k%8===0)frames.push(record);
      if(now>=MAX_TIME||(events.hatch&&now>=events.hatch+5&&k%8===0))break;
      // Further extension relaxes toward its tension-limited length. Segmentation
      // gates the switch to retraction. Units for band and gap are micrometres.
      if(coupling){
        coupling.advance(x,t,events,event);
        maxBand=max(maxBand,x.band);
      }else{
        if(!turn){
          x.band+=dt*(104*axial-x.band)/46;
          maxBand=max(maxBand,x.band);
          x.seg=clamp(x.seg+dt*(.65+.35*x.band/104)*axial/184);
          if(x.seg>=1){turn=true;event('turn',t);}
        }else{
          x.band=max(0,x.band-dt*(.51+.32*x.band/maxBand)*(.62+.38*ready));
          x.retract=1-x.band/maxBand;
          if(x.band<=0)event('retraction',t);
        }
        const pre=clamp((x.retract-.18)/.82);
        if(!events.open){
          x.gap=pre*(98+8*axial);
          if(events.retraction&&t>=events.retraction+18){event('open',t);gap0=x.gap;}
        }else{
          // Two sheet edges advance from opposite sides. Zipping speeds up as
          // the remaining exposed fraction shrinks. The two fronts cannot cross.
          const v=(.247+.087*x.zip)*(.5+.5*ready);
          x.gap=max(0,x.gap-2*v*dt);x.zip=1-x.gap/gap0;
          if(x.gap===0)event('closed',t);
        }
        x.gut=clamp(x.gut+dt*(.24*x.seg+.76*x.retract)*(.42+.58*ready)/280);
      }
      x.nerve=clamp(x.nerve+dt*clamp(x.seg*1.5)*(.45+.55*ready)/545);
      x.muscle=clamp(x.muscle+dt*x.nerve*(.18+.82*vent)/muscleTime);
      if(!coupling)x.trachea=clamp(x.trachea+dt*clamp(x.seg*2)*(.45+.55*x.gut)/470);
      const competence=min(x.nerve,x.muscle,x.gut,x.zip,coupling?x.folding:1);
      x.coord=clamp(x.coord+dt*ramp(competence,.42,.94)/240);
      if(competence>.52)event('twitch',t);
      if(x.coord>=.94)event('wave',t);
      if(x.trachea>=.96&&x.coord>.86)x.air=clamp(x.air+dt*(coupling?x.conductance:1)/42);
      if(x.air>=.999)event('air',t);
      // A traveling contraction wave performs work against an assumed shell
      // opening threshold. Only positive shortening contributes to advance.
      x.phase+=dt*TAU/PERIOD;
      x.wave=clamp(x.muscle*ramp(x.coord,.1,1))*max(0,sin(x.phase));
      // 12 serial muscle elements. Active change in rest length creates
      // spring tensions; overdamped nodes include substrate drag.
      let load=0;
      for(let i=0;i<12;i++){
        const gain=clamp(1+.25*(zones[i]-.18),.8,1.16);
        const pulse=sin(x.phase+TAU*1.37*(i+.5)/12);
        const shorten=5.8*gain*x.muscle*x.coord*pulse;
        edge[i]=offsets[i+1]-offsets[i]+shorten;
        load+=Math.max(0,edge[i])/12;
      }
      for(let i=0;i<=12;i++)move[i]=((edge[i]||0)-(edge[i-1]||0))*.95-.25*offsets[i];
      for(let i=0;i<=12;i++)offsets[i]+=dt*move[i];
      const thrust=x.wave*x.air*(coupling?x.gutLoad:1)*max(0,x.coord-.75)*4*clamp(load/1.55,0,1.45);
      x.work=clamp(x.work+thrust*dt/45);
      if(x.work>=1){
        event('breach',t);
        x.open=clamp(x.open+dt/8);
        x.exit=clamp(x.exit+dt*thrust*ramp(x.open,.72,1)/9);
        if(x.exit>=1)event('hatch',t);
      }
    }
    return {coupling,events,frames,samples,end:240+frames.length-1,maxBand,zones,ready,axial};
  }
  function at(late,t){
    const u=clamp((t-240)/dt,0,late.samples.length-1),i=Math.floor(u),a=late.samples[i],b=late.samples[i+1]||a,x={};
    for(const key of keys)x[key]=lerp(a[key],b[key],u-i);
    if(late.coupling)for(const key of late.coupling.keys)x[key]=lerp(a[key],b[key],u-i);
    // Use the sub-minute phase for motion rather than interpolating wave maxima.
    x.offsets=a.offsets.map((v,j)=>lerp(v,b.offsets[j],u-i));
    x.phase=(t-240)*TAU/PERIOD;
    x.bandFraction=x.band/late.maxBand;
    x.form=ramp(x.retract,.20,1)*.34+.66*x.zip;
    x.offset=-552*x.exit;
    return x;
  }
  // Coordinates of points attached to the advancing, contracting midline.
  // Segment coordinate u runs anterior (0) to posterior (1).
  function body(x,u){
    const phase=x.phase+TAU*1.37*u,wt=x.muscle*ramp(x.coord,.06,.96);
    const twitch=x.muscle*ramp(x.muscle,.45,.7)*(1-x.coord);
    const contraction=wt*sin(phase);
    const elong=x.exit;
    const midx=(u-.5)*(455+94*elong)+x.offset+sample(x.offsets,u*12);
    const midy=wt*4.5*sin(phase*.85)+18*elong*sin(TAU*u+x.phase*.36)+twitch*3*sin(2.7*phase);
    const midz=wt*4*cos(phase*.9)+12*elong*cos(TAU*u+x.phase*.43);
    const end=clamp(4*u*(1-u));
    const groove=exp(-((sin(PI*(u*12-.23))**2)/.084));
    const radius=(60-4*elong)*end**.28*(1-.09*groove*x.form)*(1+.058*contraction);
    return {midx,midy,midz,radius,groove};
  }
  function pose(s,r){
    const {late,mesh}=r,x=at(late,s.t);s.late=x;s.events=late.events;
    if(late.coupling)return late.coupling.pose(s,x);
    const {pos,rings}=mesh,p=s.tissue,core=s.core;
    const blend=ramp(s.t,240,320),loss=ramp(s.t,248,505);
    const delta=x.band-r.mech[60].ap,stage=x.form;
    const heat=s.paint=new Float32Array(N),skin=s.skin=new Float32Array(N);
    for(const ring of rings){
      const u=.5+pos[ring.ids[0]*3]/500;
      const {midx,midy,midz,radius,groove}=body(x,u);
      const zone=sample(late.zones,clamp((u-.32)/.62)*11);
      for(const i of ring.ids){
        const j=i*3,X=pos[j]/A,Y=pos[j+1]/B,Z=pos[j+2]/B;
        const angle=Math.atan2(Z,-Y);
        const sweep=delta/A*exp(-((X-.23)**2)/.77)*(1+zone*.28);
        const c=cos(sweep),v=sin(sweep);
        const baseX=A*(X*c-Y*v),baseY=B*(X*v+Y*c);
        const y=baseY+(1-loss)*(p[j+1]-pos[j+1]),z=pos[j+2]+(1-loss)*(p[j+2]-pos[j+2]);
        const lg=abs(PI-abs(angle)),lat=abs(u-.5);
        const open=lg<(x.gap/(2*B))*sqrt(max(0,1-(lat/.31)**2));
        p[j]=lerp(baseX+(1-loss)*(p[j]-pos[j]),midx,stage);
        p[j+1]=lerp(y,midy-radius*cos(angle),stage);
        p[j+2]=lerp(z,midz+radius*sin(angle),stage);
        const da=clamp(1-lat/.47);
        const band=exp(-((Y+.42)**2)/.17)*da;
        const color=clamp(.10+.47*band+.33*x.seg*(1-groove)*da+zone*.45);
        const ap=50+pos[j]/5;
        const prior=ap>=35.5&&ap<=92.5?sample(s.e,ap-35.5):0;
        heat[i]=open?-.78:lerp(prior,color,blend);
        skin[i]=open?0:1;
        s.wall[i]=lerp(s.wall[i],8,stage);
        for(let k=0;k<3;k++)core[j+k]=p[j+k]-mesh.normal[j+k]*(3.5+s.wall[i]*.22);
      }
    }
    s.h=lerp(s.h,8,stage);
    // Tracts are reduced geometries sharing the same midline and phase.
    s.organs=[];
    function line(key,amount,color,width,lo,hi,fn){
      if(amount<.005)return;
      const path=[],L=64;
      for(let i=0;i<=L;i++){
        const u=lerp(lo,hi,i/L),m=body(x,u),[a,b]=fn(u,i/L);
        path.push([m.midx,m.midy+a*m.radius,m.midz+b*m.radius]);
      }
      s.organs.push({key,color,width,path,opacity:clamp(amount*2)});
    }
    const gap=.39*(1-x.gut);
    for(const side of [-1,1]){
      line('gut',x.gut,0xffb46c,5+x.gut*6,side<0?.07:.5+gap,side<0?.5-gap:.93,
        u=>[.23*sin(5*PI*u)*x.gut,.34*cos(6*PI*u)*x.gut]);
      line('trachea',x.trachea,0xaadfff,1.8+x.air*1.3,.13,.90,u=>[.37+.07*sin(PI*12*u),side*.48]);
      if(x.trachea>.32)for(let i=0;i<8;i++){
        const a=.19+i*.084;
        line('branch',x.trachea-.32,0x9ed7ff,1.2,a,a+.028,(u,v)=>[.37+.07*sin(PI*12*a)-v*.53,side*(.48+.31*v)]);
      }
      line('muscle',x.muscle,0xef859f,3,.14,.91,u=>[-.28+.08*cos(TAU*12*u),.77*side]);
    }
    line('nerve',x.nerve,0xd9afff,3.1,.09,.9-.18*x.form,u=>[-.65,.02]);
  }
  g.FlyLate={integrate,pose,at,body,MAX_TIME};
})(globalThis,FlyModel);
