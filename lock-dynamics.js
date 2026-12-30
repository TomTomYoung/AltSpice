// Force-driven tests on the authored assembly at rest. Positive Y points down.
(function(root,L,C){
  'use strict';
  const {U,gravity:g,axis,body,attach,collider,clamp}=C, rad=Math.PI/180;
  const revisions=[
    'ピンの上に抜け止めの頭を追加',
    'ピンの上に抜け止めの頭を追加',
    '板ばねを薄くし、先端の開きを縮小',
    '下側の案内を短縮',
    '閂に戻し用の突起を追加',
    'レバーを押す二つの鍵の歯を追加'
  ];
  const improvements=[
    null,null,'筒の入口と内側を面取りし、匙の内幅を縮小',
    '閂の上にばねで押す止め具と溝を追加',
    '閂の下にばねで押す止め具と溝を追加',
    'レバーを上げる二つの歯と閂を送る歯を一本の鍵に固定'
  ];
  // The follower is a free slider with a preloaded return spring. Its cam
  // travels with the bolt. No lock flag or position clamp enters the solver.
  function catchSpec(n){
    return n===4?{x:479,y:122,z:0,sign:-1,left:18,right:119}:
      {x:244,y:68,z:17,sign:1,left:107,right:18};
  }
  function addCatch(n,parts){
    const {x,y,z,sign,left,right}=catchSpec(n);
    function profile(name,kind,xy,depth=8){
      parts.push({name,kind,depth,z,material:'鋼',
        points:xy.map(([u,v])=>[x+u,y+sign*v])});
    }
    const base=n===4?-4:-12;
    profile('止め溝の台','iron',[[-left,base],[right,base],[right,0],[-left,0]]);
    for(const s of [-1,1]){
      const end=s<0?-left:right;
      profile('止め溝 '+(s<0?'左':'右'),'brass',
        [[s*3,0],[end,0],[end,10],[s*17,10]]);
      const a=s*14,b=s*9;
      profile('止め具の案内 '+(s<0?'左':'右'),'iron',[[a,21],[b,21],[b,50],[a,50]]);
    }
    profile('止め具','teal',[[-2,0],[2,0],[8,12],[8,31],[-8,31],[-8,12]]);
    profile('ばね座','iron',[[-14,50],[14,50],[14,56],[-14,56]]);
  }
  function partsFor(n,revised,improved,omitDog){
    if(!Number.isInteger(n)||n<1||n>6)throw Error('対象は前半6章です。');
    if(improved&&!improvements[n-1])throw Error('改修版は03〜06が対象です。');
    const parts=L.plate(n,0).parts;
    const find=s=>parts.find(p=>p.name===s);
    const rect=(name,kind,x,y,w,h,depth,z=0,material='鋼')=>
      parts.push({name,kind,depth,z,material,points:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]});
    if(revised){
      if(n<=2){
        for(const p of parts.filter(p=>p.name.startsWith('落としピン'))){
          const [[l,y],[r]]=p.points, k=p.name.split(' ')[1];
          rect('ピン首 '+k,'pin',l,66,r-l,y-66,24,0,p.material);
          rect('抜け止め '+k,'teal',l-9,52,r-l+18,14,24,0,p.material);
        }
      }
      if(n===3)for(const s of [-1,1]){
        const p=find('板ばね '+(s<0?'上':'下'));
        if(improved){
          const side=s<0?'上':'下',wall=find('筒 '+side);
          // Two convex extrusions. A lead-in for reinsertion and a short exit
          // chamfer, leaving a full retaining shoulder beyond the chamfer.
          wall.points=[[321,215+s*61],...wall.points.slice(3)];
          const lip={...wall,name:'筒口 '+side,points:[[321,42],[333,30],[338,30],
            [340,31],[340,61],[321,61]].map(([x,y])=>[x,215+s*y])};
          parts.splice(parts.indexOf(wall)+1,0,lip);
          const fork=find('匙の先 '+side);
          for(const v of fork.points)v[1]=215+s*(Math.abs(v[1]-215)===24?21:29);
          if(s>0)for(const v of find('匙の根元').points)v[1]=215+Math.sign(v[1]-215)*29;
        }
        // Keep the inner edge of the root on the shaft. Reduce the free spread.
        p.points[4][1]=215+s*(7+.72);
        p.points[2][1]=215+s*(35-.36);
        p.points[3][1]=215+s*(35+.36);
      }
      if(n===4)for(const v of find('閂の案内・下').points)if(v[0]===355)v[0]-=40;
      if(n===5)rect('戻し突起','teal',305,64,22,44,26);
      if(improved&&(n===4||n===5))addCatch(n,parts);
      if(improved&&n===6){
        // The front dog enters a downward-facing fork attached to the bolt.
        // The other two teeth slide beneath the levers in a separate Z layer.
        for(const i of [1,2])rect('鍵の押し歯 '+i,'teal',241,160+138*(i-1),110,18,2,18);
        rect('鍵の縦板','brass',273,160,18,156,6,22);
        rect('鍵の横板','brass',291,160,239,16,7,26);
        rect('鍵の継ぎ手','brass',274,160,17,16,5,27.5);
        if(!omitDog)rect('鍵の送り歯','teal',510,135,20,25,7,26);
        rect('鍵の柄','key',273,316,18,33,6,22);
        rect('柄の受け','iron',249,349,70,10,6,22);
        for(const [i,x] of [[1,490],[2,531]]){
          rect('閂の台座 '+i,'iron',x,78,19,18,19,21);
          rect('閂の受け爪 '+i,'iron',x,96,19,26,10,25.5);
        }
      }else if(n===6){
        // Two teeth are coupled to a single translating yoke. Its motion, not
        // the angles or heights of the projections, is subjected to the drive.
        for(const i of [1,2])rect('押し歯 '+i,'teal',246,114+138*(i-1)+46,18,25,5,16);
        rect('歯の連結板','brass',248,160,14,163,6,22);
      }
    }
    if(improved)parts.sort((a,b)=>a.z-b.z);
    return parts;
  }
  // One bending coordinate per leaf. The initial polygons are straight.
  // The neutral axis is inextensible, with a quadratic slope field 2s-s².
  function leaf(p,b,q,sign,divisions) {
    const [root,low,loTip,hiTip,high]=p.points;
    const X=low[0]*U,Y=(low[1]+high[1])*.5*U;
    const vx=X-loTip[0]*U,vy=((loTip[1]+hiTip[1])*.5*U-Y)*sign;
    const length=Math.hypot(vx,vy),angle=Math.atan2(vy,vx);
    const half=Math.abs(high[1]-low[1])*U*.5,thin=2*half*Math.cos(angle);
    const EI=210e9*p.depth*U*thin**3/12;
    const m=length*thin*p.depth*U*7850;
    q.m=m*length**2*(1/5-1/9+1/63);
    q.k=4*EI/(3*length);
    q.d=.24*Math.sqrt(q.k*q.m);
    const nodes=Array.from({length:divisions+1},()=>({x:X,y:Y,dx:0,dy:0}));
    const sections=[],ds=length/divisions;
    for(let i=0;i<divisions;i++){
      const st=(i+.5)/divisions;
      const v=[[-1,i],[-1,i+1],[1,i+1],[1,i]].map(([s,idx])=>({idx,offset:sign*s*half}));
      sections.push({b,p,v,loZ:p.z-p.depth/2,hiZ:p.z+p.depth/2,shape:st*(2-st)});
    }
    function update(){
      for(let i=0;i<divisions;i++){
        const prev=nodes[i], node=nodes[i+1], f=sections[i].shape;
        const a=angle+q.q*f, x=ds*Math.cos(a),y=ds*Math.sin(a);
        node.x=prev.x-x; node.y=prev.y+sign*y;
        node.dx=prev.dx+y*f;node.dy=prev.dy+sign*x*f;
      }
    }
    function outline(){
      update();
      const side=s=>nodes.map(o=>[(o.x+b.x.q)/U,(o.y+s*sign*half)/U]);
      return [[root[0]+b.x.q/U,root[1]],...side(-1),...side(1).reverse()];
    }
    const beam={nodes,update,outline,sections,force:()=>sign*m*g*length*.25*Math.cos(angle+q.q),
      thickness:thin,length,angle,stiffness:q.k,axis:q};
    b.beam=beam;update();
    return beam;
  }
  function build(n,revised=false,divisions=12,improved=false,omitDog=false){
    revised=revised||improved;
    if(omitDog&&(!improved||n!==6))throw Error('送り歯の比較は06の改修版専用です。');
    const parts=partsFor(n,revised,improved,omitDog);
    const axes=[],bodies=[],shapes=[],beams=[],assigned=[];
    const make=(name,unit)=>{const q=axis(name,unit);axes.push(q);return q;};
    const makeBody=(...args)=>{const b=body(...args);bodies.push(b);return b;};
    const fixed=makeBody('固定部');
    const bx=make('出力'),bolt=makeBody('出力',bx);
    const key=n<=4?makeBody('鍵',make('鍵 X'),n===3?null:make('鍵 Y')):
      n===5?makeBody('回転鍵',null,null,make('鍵角','rad'),[395,211]):
      improved?makeBody('一本鍵',make('鍵 X'),make('鍵 Y')):
      revised?makeBody('押し歯',null,make('鍵 Y')):null;
    const follower=improved&&(n===4||n===5)?makeBody('止め具',null,make('止め具 Y')):null;
    if(follower){
      follower.y.k=220; // N/m
      follower.y.preload=-catchSpec(n).sign*2.6; // N at the bottom of the groove
      follower.y.d=.8;
    }
    const pins=[],levers=[];
    if(n<=2)for(const part of parts.filter(p=>p.name.startsWith('落としピン')))
      pins.push(makeBody(part.name,null,make(part.name)));
    if(n===6)for(let i=0;i<2;i++)levers.push(makeBody('レバー '+(i+1),null,null,
      make('レバー角 '+(i+1),'rad'),[175,114+i*138]));
    function owner(name){
      if(follower){
        if(name==='止め具')return follower;
        if(name.startsWith('止め溝'))return bolt;
      }
      if(n<=2){
        if(/^閂/.test(name))return bolt;
        if(/^(落としピン|ピン首|抜け止め)/.test(name))return pins[Number(name.slice(-1))-1];
        if(/鍵|柄の環/.test(name))return key;
      }
      if(n===3){
        if(/^匙/.test(name))return key;
        if(/^(牡金具|ばね軸|弦受け)/.test(name))return bolt;
      }
      if(n===4){
        if(name==='横に滑る閂')return bolt;
        if(name==='鑰'||name==='握り')return key;
      }
      if(n===5){
        if(/^(閂|戻し)/.test(name))return bolt;
        if(/^(鍵|切り欠き|回転軸|軸心)/.test(name))return key;
      }
      if(n===6){
        if(/^(閂|溝の端)/.test(name))return bolt;
        if(/^(レバー|突起|支点)/.test(name))return levers[Number(name.slice(-1))-1];
        if(/^鍵|歯/.test(name))return key;
      }
      return fixed;
    }
    for(const p of parts){
      if(p.name==='弦'||p.name==='固定の障害物')p.strip=true;
      if(p.name.startsWith('板ばね')){
        const s=p.name.endsWith('上')?-1:1;
        const b=makeBody(p.name,bx);
        const beam=leaf(p,b,make(p.name,'rad'),s,divisions);
        beams.push(beam);shapes.push(...beam.sections);
        attach(b,p);
        const base={...p,points:[p.points[0],p.points[1],p.points[4]]};
        shapes.push(...collider(bolt,base));
        assigned.push([p,b]);continue;
      }
      const b=owner(p.name);
      if(b!==fixed)attach(b,p);
      shapes.push(...collider(b,p));
      assigned.push([p,b]);
    }
    bx.load=bx.m*g;

    const initialAngle=levers.map((b,i)=>Math.asin((26+9*i)/205));
    function snapshot(){
      return assigned.map(([p,b])=>{
        let pts;
        if(b.beam)pts=b.beam.outline();
        else if(b.rot){
          const [u,v]=b.pivot,c=Math.cos(b.rot.q),s=Math.sin(b.rot.q);
          pts=p.points.map(([x,y])=>[u+(x-u)*c-(y-v)*s,v+(x-u)*s+(y-v)*c]);
        }else pts=p.points.map(([x,y])=>[x+(b.x?.q||0)/U,y+(b.y?.q||0)/U]);
        return {...p,points:pts};
      });
    }
    const direction=n===5?1:-1;
    // Receiver exit measured from the actual facing edges of the two outlines.
    const names=['閂の先','閂の先','ばね軸','横に滑る閂','閂','閂の上縁 1'];
    const stop=n===3?'筒 上':n<=2||n===4?'戸枠の受け':'受け';
    const xs=name=>parts.find(p=>p.name===name).points.map(v=>v[0]);
    const clearance=n===5?Math.max(...xs(stop))-Math.min(...xs('閂')):
      Math.max(...xs(names[n-1]))-Math.min(...xs(stop));
    return {n,revised,improved,follower,inputs:new Set(),axes,bodies,shapes,assigned,beams,bx,key,pins,levers,initialAngle,direction,
      threshold:clearance*U,snapshot};
  }

  const end=3.4, openTime=1.30, closeTime=3.1;
  function smooth(t,from,to){
    const v=clamp((t-from)/(to-from),0,1);
    return v*v*(3-2*v);
  }
  function setForces(a,t,opt,reverse,holdAt){
    const {n,bx,key,levers,initialAngle}=a;
    const ramp=(i,j)=>smooth(t,i,j);
    let input=0;
    for(const q of a.axes){q.F=0;if(!q.k)q.d=0;}
    for(const b of a.bodies){
      if(b.y)b.y.F+=b.mass*g;
      if(b.rot)b.rot.F+=g*(b.mx*Math.cos(b.rot.q)-b.my*Math.sin(b.rot.q));
      if(b.beam)b.beam.axis.F=b.beam.force();
    }
    if(a.follower)a.follower.y.F+=a.follower.y.preload;
    const force=opt.force;
    function drive(q,target,arm=1,limit=force){
      a.inputs.add(q.name);
      const stiffness=18000*arm*arm,damping=1.85*Math.sqrt(q.m*stiffness);
      const u=clamp(stiffness*(target-q.q)-damping*q.v,-limit*arm,limit*arm);
      q.F+=u;input=Math.max(input,Math.abs(u)/arm);
    }
    const lift=ramp(.05,.4)-ramp(2.30,2.64);
    const pull=ramp(.46,1.12),back=ramp(1.48,2.16);
    const withdraw=ramp(2.66,3.04);
    if(n<=2){
      const stroke=n===1?69:39;
      drive(key.y,((-78.5+2.65*ramp(1.18,1.44))*lift+130*withdraw)*U);
      drive(key.x,(-stroke*pull+(stroke+1)*back)*U);
    }else if(n===3){
      // Remove the fork before pushing the bare fitting back in. No direct
      // pulling force is applied to the fitting during the unlocking stroke.
      drive(key.x,reverse?0:-370*U*(ramp(.03,1.13)-ramp(1.36,1.95)));
      if(t>=1.32 && t<2.99)drive(bx,holdAt*(1-ramp(2,2.86)));
    }else if(n===4){
      drive(key.y,-72*U*lift);
      const approach=a.improved&&!reverse?8*(ramp(0,.15)-pull):0;
      drive(key.x,(approach+(reverse?-68:-104)*pull+(reverse?100:136)*back)*U);
    }else if(n===5){
      drive(key.rot,134*rad*(ramp(.07,1.18)-ramp(1.44,2.69)),.035);
    }else{
      if(a.improved){
        // Lift, slide and lower the same rigid key. Release it fully before
        // probing the bolt, with the third tooth below the two driven jaws.
        if(t<2.75){
          drive(key.y,-33.5*U*lift);
          drive(key.x,(-100*pull+101*back)*U);
        }
      }else if(key)drive(key.y,-33.5*U*lift);
      for(const [i,b] of levers.entries()){
        if(!key && t<2.36)drive(b.rot,-initialAngle[i]*lift,.03);
        b.rot.d=.0006; // bearing drag
      }
      if(!a.improved && t>=.42 && t<2.3)drive(bx,-99*U*(pull-back));
    }
    if(t>=closeTime){
      // A small disturbance after all bolt actuators are released.
      bx.F+=a.direction*opt.load;
      bx.d=8;
    }
    return input;
  }
  function check(a){
    const {n,bx,direction,threshold,pins,levers,initialAngle,beams}=a;
    const overlap=threshold-direction*bx.q;
    let retained=overlap>0;
    if(n<=2)retained=retained&&pins.every(p=>{
      const bottom=201+p.y.q/U;
      // The same pin must occupy both its guide and the hole in the bolt.
      return bottom>170 && bottom-110<165;
    });
    if(n===3)retained=retained&&beams.every(b=>{
      const tip=b.nodes.at(-1);
      return (tip.x+bx.q)/U>=340-.06 && Math.abs(tip.y/U-215)>30;
    });
    if(n===6)retained=retained&&levers.every((p,i)=>{
      const ang=initialAngle[i]+p.rot.q;
      const local=175+205*Math.cos(ang)-bx.q/U;
      return local>355 && local<403 && Math.abs(205*Math.sin(ang))>5;
    });
    return {overlap,retained,clear:overlap<0};
  }
  function settings(opts={}){
    const result={mu:.25,force:12,load:1,hz:2000,iterations:32,segments:12,revised:false,improved:false,omitDog:false,...opts};
    for(const [key,lo,hi] of [['mu',0,1],['force',0,50],['load',0,5],['hz',1000,8000],
      ['iterations',4,128],['segments',4,32]]){
      const v=result[key];
      if(!Number.isFinite(v)||v<lo||v>hi)throw Error('計算条件の範囲外です　'+key);
    }
    for(const key of ['hz','iterations','segments'])if(!Number.isInteger(result[key]))throw Error(key);
    if(result.improved)result.revised=true;
    return result;
  }
  // A separate closing run, from an independently specified open configuration,
  // is used if the continuous trial never reached the open position.
  function initialiseOpen(a){
    const {n,bx,key,pins,levers,initialAngle}=a;
    bx.q=[-68,-38,-165,-104,83,-99][n-1]*U;
    if(n<=2){
      key.y.q=-78.5*U;key.x.q=bx.q-U;
      for(const b of pins)b.y.q=-31*U;
    }
    if(n===4){bx.q=-96*U;key.x.q=-68*U;key.y.q=-72*U;}
    if(a.follower)a.follower.y.q=catchSpec(n).sign*10*U;
    if(n===5)key.rot.q=134*rad;
    if(n===6){
      if(a.improved)key.x.q=-100*U;
      if(key)key.y.q=-33*U;
      levers.forEach((b,i)=>b.rot.q=-initialAngle[i]);
    }
  }
  function* integrate(n,options={},reverse=false){
    const opts=settings(options),{hz,mu,iterations,segments,revised}=opts;
    const dt=1/hz,a=build(n,revised,segments,opts.improved,opts.omitDog);
    if(reverse)initialiseOpen(a);
    const sim=C.world(a.axes,a.shapes,a.beams,mu,dt,n===3?iterations*2:iterations);
    const result={n,opts,reverse,threshold:a.threshold*1000,outputMass:a.bx.m,
      maxPen:0,worst:'',residual:0,loss:0,totalImpulse:0,frictionImpulse:0,guideImpulse:0,peak:0,
      peakDrive:0,frames:[],events:{},axes:a.axes.map(q=>q.name),strain:0};
    const start=reverse?Math.round(openTime*hz):0;
    let holdAt=0, normal=0,friction=0,maxForce=0,major=null,steps=0;
    function sample(t){
      const state=check(a);
      const f={t,mm:a.bx.q*1000,overlap:state.overlap*1000,retained:state.retained,clear:state.clear,
        v:a.bx.v,normal:steps?normal/(steps*dt):0,friction:steps?friction/(steps*dt):0,drive:maxForce,
        loss:result.loss,q:a.axes.map(q=>q.q),pair:major?major.a+' × '+major.b:'',
        point:major?[major.x/U,major.y/U]:null};
      result.frames.push(f);
      steps=0;major=null;normal=0;friction=0;maxForce=0;
      return f;
    }
    for(const b of a.beams)b.update();
    // Diagnostics are observed independently of the original three verdicts.
    // For the detent, track whether the nose remains down in the flat of the groove.
    result.minOverlap=Infinity;
    result.maxRise=0;
    result.seated=a.follower?true:null;
    const first=sample(start*dt);
    if(reverse)result.open=first;
    for(let j=start;j<Math.round(end*hz);j++){
      if(j%80===0)yield (j-start)/(end*hz-start);
      const t=j*dt;
      if(j===Math.round(1.32*hz))holdAt=a.bx.q;
      const input=setForces(a,t,opts,reverse,holdAt);
      const r=sim.step();
      if(result.maxPen<r.penetration*1000){
        result.maxPen=r.penetration*1000;
        result.worst=r.worst;result.worstAt=t;
      }
      for(const b of a.beams){
        b.update();
        result.strain=Math.max(result.strain,Math.abs(b.axis.q)*b.thickness/b.length);
      }
      if(t>=closeTime){
        result.minOverlap=Math.min(result.minOverlap,(a.threshold-a.direction*a.bx.q)*1000);
        if(a.follower){
          const rise=Math.abs(a.follower.y.q)*1000;
          result.maxRise=Math.max(result.maxRise,rise);
          if(rise>.10||Math.abs(a.bx.q)>3*U)result.seated=false;
        }
      }
      result.guideImpulse+=Math.abs(a.bx.drag);
      result.loss+=r.loss;
      result.residual=Math.max(result.residual,r.residual);
      result.totalImpulse+=r.normal;result.frictionImpulse+=r.friction;
      result.peakDrive=Math.max(result.peakDrive,input);
      result.peak=Math.max(result.peak,r.normal/dt);
      for(const c of r.contacts){
        if(c.normal<=1e-11)continue;
        const k=c.a+' × '+c.b;
        const row=result.events[k]||={t,until:t,impulse:0,friction:0,peak:0};
        row.until=t+dt;row.impulse+=c.normal;row.friction+=Math.abs(c.tangent);
        row.peak=Math.max(row.peak,c.normal/dt);
      }
      if(r.major && (!major||major.normal<r.major.normal))major=r.major;
      normal+=r.normal;friction+=r.friction+Math.abs(a.bx.drag);maxForce=Math.max(input,maxForce);steps++;
      const hit=v=>j+1===Math.round(v*hz);
      if(hit(openTime)||hit(closeTime)||hit(end)||(j+1)%Math.round(hz/100)===0){
        const f=sample((j+1)*dt);
        if(hit(openTime))result.open=f;
        if(hit(closeTime))result.closed=f;
        if(hit(end))result.final=f;
      }
    }
    result.valid=result.maxPen<.05 && result.residual<.02;
    // A completed return must come from a cleared receiver, not from a failed attempt.
    result.inputs=[...a.inputs];
    result.worstAt??=null;
    result.unlock=!reverse&&result.valid&&result.open.clear;
    result.lock=result.valid&&result.open.clear&&result.closed.retained;
    result.cycle=result.unlock&&result.lock;
    result.holds=result.lock&&result.final.retained;
    return result;
  }
  function run(n,options={},reverse=false){
    const it=integrate(n,options,reverse);
    let step;
    do step=it.next();while(!step.done);
    return step.value;
  }
  function pose(result,index){
    const a=build(result.n,result.opts.revised,result.opts.segments,result.opts.improved,result.opts.omitDog);
    const f=result.frames[index];
    for(let i=0;i<a.axes.length;i++)a.axes[i].q=f.q[i];
    return a.snapshot();
  }
  root.LockDynamics={run,integrate,build,pose,revisions,improvements,catchSpec,check,settings,openTime,closeTime,end};
})(globalThis,AltLocks,LockContact);
