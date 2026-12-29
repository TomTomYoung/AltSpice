// Two planar spring laws. Unit conventions: N m, kg m², s, rad. CAD lengths are mm.
(function(root) {
  'use strict';
  // Odd tooth count gives alternating top and bottom contacts every half pitch.
  const defaults=Object.freeze({teeth:15,R:3.25,land:.20,slope:.67,stroke:.32,window:.27});
  function train(pairs) {
    if (!pairs.length || pairs.some(p=>p.length!==2 || !p.every(x=>Number.isInteger(x)&&x>0)))
      throw new RangeError('positive tooth counts required');
    const ratios=[1];
    for(const [wheel,pinion] of pairs) ratios.push(-ratios.at(-1)*wheel/pinion);
    return ratios;
  }
  function fork(q,g) {
    const k=Math.PI/(2*g.window);
    return Math.abs(q)>=g.window?[Math.sign(q)*g.stroke,0]:
      [g.stroke*Math.sin(k*q),g.stroke*k*Math.cos(k*q)];
  }
  // Signed gap between a radial tooth tip and the locking land or oblique face.
  // Both pallets translate along y. Rotate coordinates by pi for the lower one.
  function contact(phi,q,g) {
    const pitch=Math.PI/g.teeth, n=Math.round(phi/pitch), sign=n%2?-1:1;
    const u=phi-n*pitch, x=g.R*Math.sin(u), y=g.R*Math.cos(u);
    const [dy,dq]=fork(q,g),depth=g.R-y+sign*dy;
    const m=depth<=-g.land?0:g.slope;
    return {index:n,side:sign,gap:depth>g.land?Infinity:m*(g.land+depth)-x,
      a:m*x-y,b:m*sign*dq,mode:depth>g.land?'clear':m?'lift':'lock'};
  }
  // Integrate the piecewise-linear torque exactly between tabulated samples.
  function potential(s,q) {
    const sign=q<0?-1:1;
    let work=0,prev=0;
    for(let j=1;prev<Math.abs(q);j++) {
      const u=Math.min(j/20,Math.abs(q));
      work+=sign*(u-prev)*(s.torque(sign*prev)+s.torque(sign*u))*.0005;
      prev=u;
    }
    return work;
  }
  function run({main,hair,J,I,ratio,geometry:g=defaults,wind=2.2,start=-1.25,
      damping=.01,drag=1e-10,duration=1,frames=240,substeps=500}) {
    const pitch=Math.PI/g.teeth;
    if(![J,I,ratio,duration,g.window,g.stroke,g.slope,g.land,g.R].every(x=>x>0&&isFinite(x))||
       ![g.teeth,frames,substeps].every(x=>Number.isInteger(x)&&x>0)||g.teeth%2===0||
       g.land>=g.stroke||g.slope*2*g.land>=g.R*Math.sin(.48*pitch)||
       ![damping,drag,wind].every(x=>x>=0&&Number.isFinite(x))||start>=-g.window)
      throw new RangeError('Invalid escapement parameters');
    let p=0,w=0,q=start,v=0,hit=0,loss=0,collision=0,worst=0,mode='lock',side=1;
    const dt=duration/(frames*substeps),b=2*damping*Math.sqrt(hair.k*.001*J);
    const drive=(p,w)=>(main.torque(wind-p/ratio)*.001/ratio-drag*w)/I;
    const accel=(q,v)=>(-hair.torque(q)*.001-b*v)/J;
    const begin=potential(main,wind)+potential(hair,q),events=[],samples=[];
    function sample(t) {
      const left=wind-p/ratio;
      const residual=begin-potential(main,left)-potential(hair,q)-.5*(J*v*v+I*w*w)-loss-collision;
      if(!Number.isFinite(residual))throw new Error('Invalid energy');
      samples.push({t,p,w,q,v,left,hit,loss,collision,residual,mode,side});
    }
    sample(0);
    for(let i=1;i<=frames*substeps;i++){
      const oldP=p,oldQ=q,oldW=w,oldV=v;
      const ap=drive(p,w),aq=accel(q,v);
      p+=(w+.5*dt*ap)*dt;q+=(v+.5*dt*aq)*dt;
      if(Math.abs(p-oldP)>.05*pitch || Math.abs(q-oldQ)>.05*g.window)
        throw new RangeError('Increase substeps for contact resolution');
      w+=dt*(ap+drive(p,w+dt*ap))*.5;
      v+=dt*(aq+accel(q,v+dt*aq))*.5;
      const c=contact(p,q,g);
      mode='flight';side=c.side;
      if(c.gap<=0) {
        if(c.mode==='lock'){
          p=c.index*pitch;
          if(c.index!==hit) {
            if(c.index!==hit+1)throw new Error('Skipped lock');
            hit=c.index;
            const speed=Math.sqrt(Math.max(0,oldW**2+2*ap*(p-oldP)));
            collision+=.5*I*speed**2;
            events.push({t:i*dt,index:hit,q,speed,side});
          }
          w=0;mode='lock';
        }else{
          // Project position along M^-1 grad(g), then cancel only closing normal velocity.
          const norm=c.a*c.a/I+c.b*c.b/J;
          p-=c.gap*c.a/I/norm;q-=c.gap*c.b/J/norm;
          const approach=Math.min(0,c.a*w+c.b*v);
          collision+=.5*approach**2/norm;
          w-=c.a*approach/I/norm;v-=c.b*approach/J/norm;
          mode='lift';
        }
      }
      worst=Math.max(worst,-contact(p,q,g).gap);
      loss+=drag*(oldW+w)*.5*(p-oldP)+b*(oldV+v)*.5*(q-oldQ);
      if(i%substeps===0)sample(i*dt);
    }
    return {samples,events,begin,worst};
  }
  const api=Object.freeze({train,defaults,fork,contact,potential,run});
  root.AltSpringDrive=api;
  if(root.AltSolid)root.AltSolid.springDrive=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
