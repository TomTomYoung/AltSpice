// Four trouser panels. The same cross sections generate the flat outlines
// and the metric of the simulated mesh. Measurements are finished lengths in mm.
(function(root,C,S,L){
  'use strict';
  const {check}=C,{mix,point,length,around}=L;
  const defaults={pants:true,seatDepth:278,inseam:660,extension:53,knee:468,opening:378,turnup:25};
  function measure(b){
    if(b.vertices.length!==187)return {...defaults};
    const v=b.vertices,seatDepth=Math.round(b.belt-Math.min(v[20][1],v[21][1])+20);
    return {...defaults,seatDepth,inseam:Math.round(b.belt-seatDepth-v[5][1]-18),
      extension:Math.round(.096*b.hip.length),knee:Math.round(around(v,8)+110),
      opening:Math.round(around(v,4)+105),turnup:b.belt<620?15:25};
  }
  function block(m,back){
    const a=(m.waist+m.easeW)/4,h=(m.hip+m.easeH)/4;
    const d=m.seatDepth,e=m.extension,k=(m.knee+m.size*8)/2,c=(m.opening+m.size*5)/2;
    const inseam=m.inseam+m.size*m.stepL,total=d+inseam;
    const raise=back?Math.min(d*.082,24):0;
    check(a>75&&a<=h+45&&h>120&&d>85&&e>=20&&e<=h*.56&&inseam>80&&
      k>75&&c>70&&c<=k*1.45&&k<h+e+55,'股上、股下、腰囲と、ひざ・裾の幅の関係を確認してください。');
    const fork=Math.max(7,Math.round(d/19)),thigh=Math.max(3,Math.round(.19*inseam/18));
    const kn=thigh+Math.max(4,Math.round(.265*inseam/18));
    const rows=fork+kn+Math.max(6,Math.round(.545*inseam/18)),cols=16;
    const cutWidth=h+e,axis=(h-e)*.5;
    function uv(i,j){
      const f=i/cols;
      if(j<=fork){
        const t=j/fork,q=Math.min(1,t/.73),u=Math.max(0,(t-.51)/.49);
        const x=mix(-Math.sqrt(a*a-raise*raise),-h,q*q*(3-2*q))+h;
        const ext=e*(1-Math.sqrt(Math.max(0,1-u*u)));
        return [mix(x-ext,h,f),d*t-raise*(1-q)*(1-f)];
      }
      const n=j-fork;
      const u=n<=thigh?.19*n/thigh:n<=kn?.19+.265*(n-thigh)/(kn-thigh):.455+.545*(n-kn)/(rows-fork-kn);
      const w=u<.455?mix(cutWidth,k,u/.455):mix(k,c,(u-.455)/.545);
      return [axis+(f-.5)*w,d+u*inseam];
    }
    const left=[],right=[];
    for(let j=0;j<=fork;j++){left.push(uv(0,j));right.push(uv(cols,j));}
    for(const j of [fork+kn,rows]){left.push(uv(0,j));right.push(uv(cols,j));}
    const p=[...right,...left.slice().reverse()];
    return {a,h,d,e,k,c,total,inseam,axis,fork,kn,thigh,rows,cols,left,right,p,uv};
  }
  function draft(m,back=false){
    const g=block(m,back),p=g.p,widths=p.map(()=>m.allow);
    widths[g.right.length-1]=m.turnup;
    const cut=S.offset(p,true,widths);
    const items=[{k:'poly',p:cut,closed:true,layer:0,width:.48},{k:'poly',p,closed:true,layer:1,width:.36}];
    const line=p=>items.push({k:'poly',p,layer:2,width:.42});
    const label=(x,y,text,size=9)=>items.push({k:'text',p:[[x,y]],text,layer:2,size,anchor:'middle'});
    label(g.axis+g.e*.4,g.d*.34,back?'ズボン　後ろ身頃':'ズボン　前身頃',Math.min(14,g.h*.056));
    label(g.axis+g.e*.4,g.d*.56,'左右反転　2 枚',9);
    label(g.axis,g.d+g.inseam*.16,'股下 '+g.inseam+' mm',9);
    const y=g.d+g.inseam*.455;
    for(const x of [g.axis-g.k/2,g.axis+g.k/2]){
      const dir=x>g.axis?1:-1;
      line([[x-5*dir,y],[x+m.allow*dir,y]]);
    }
    const center=g.left[g.fork];
    line([[center[0]-m.allow,center[1]],[center[0]+7,center[1]]]);
    if(m.grain){
      const a=g.d+.27*g.inseam,b=g.d+.85*g.inseam;
      line([[g.axis,a],[g.axis,b]]);
      for(const [h,k] of [[a,1],[b,-1]])line([[g.axis-4,h+8*k],[g.axis,h],[g.axis+4,h+8*k]]);
      label(g.axis+20,(a+b)/2,'地の目',8);
    }
    return {items,p,cut,g,closed:true,length:S.len([...p,p[0]])};
  }
  function surrogate(b){
    // Arm-less drafting form has no individual legs. Use two guide legs.
    const v=[];
    for(const side of [1,-1]){
      const off=side>0?0:105;
      for(const [i,y,w,d] of [[4,95,30,47],[8,475,49,52],[12,670,60,73]]){
        for(const [j,x,z] of [[0,1,1],[1,1,-1],[2,-1,-1],[3,-1,1]])
          v[i+off+j]=[side*(91+x*w),y,z*d];
      }
      [[89,825,110],[174,875,70],[174,875,-70],[89,825,-110],[16,805,-80],[16,805,80]]
        .forEach(([x,y,z],j)=>v[16+j+off]=[side*x,y,z]);
      const k=side>0?26:127;
      v[k]=[side*95,b.belt,68];v[k+1]=[side*132,b.belt,0];v[k+2]=[side*95,b.belt,-68];
    }
    v[22]=[0,849,84];v[23]=[0,808,0];v[24]=[0,849,-84];v[25]=[0,b.belt,94];v[29]=[0,b.belt,-94];
    return v;
  }
  function mesh(b,m,material){
    const sim=L.fabric(material),front=block(m,false),rear=block(m,true);
    const {cols,rows,fork,kn}=front,parts=[],wire=[],joint=[];
    const add=(a,b)=>sim.seams.push([a,b]);
    for(const side of [1,-1]){
      for(const sign of [1,-1]){
        const g=sign===1?front:rear,offset=sim.nodes.length;
        const at=sim.panel(cols,rows,g.uv,side===sign,(i,j)=>j===1?1:j===rows-1?2:0);
        for(let i=0;i<=cols;i++)at(i,0).w=0;
        for(const i of [0,cols])for(let j=0;j<rows;j++)wire.push(offset+j*(cols+1)+i,offset+(j+1)*(cols+1)+i);
        parts.push({side,sign,at,g});
        joint.push(at(0,fork));
      }
    }
    for(const h of [0,2])for(let j=0;j<=rows;j++){
      add(parts[h].at(cols,j),parts[h+1].at(cols,j));
      if(j>=fork)add(parts[h].at(0,j),parts[h+1].at(0,j));
    }
    for(const h of [0,1])for(let j=0;j<=fork;j++)add(parts[h].at(0,j),parts[h+2].at(0,j));
    let midline;
    const stitch=()=>{
      if(midline)for(const {side,at} of parts)for(let j=0;j<=rows;j++){
        const x=midline[j];
        for(let i=0;i<=cols*.5;i++){
          const p=at(i,j);
          if(i===0&&j<=fork)p.x=x;
          else {
            const distance=Math.min(13,1.5*i+Math.min(3,Math.max(0,j-fork))*.9+1.5);
            if(side*(p.x-x)<distance)p.x=x+side*distance;
          }
        }
      }
      sim.stitch();
      for(const k of ['x','y','z']){
        const v=joint.reduce((s,a)=>s+a[k],0)*.25;
        for(const a of joint)a[k]=v;
      }
    };
    const measures=measure(b),rest=b.vertices.length===187?b.vertices:surrogate(b);
    const guide=(v,init)=>{
      const lowY=Math.min(...[20,21,125,126].map(k=>v[k][1]))-21;
      const tip=[v[23][0],lowY,v[23][2]];
      midline=Array.from({length:rows+1},(_,j)=>{
        const mid=i=>(v[i][0]+v[105+i][0])*.5;
        if(j<=fork)return mix(v[25][0],tip[0],j/fork);
        const u=(j-fork)/(rows-fork);
        return u<.19?mix(tip[0],mid(12),u/.19):u<.455?mix(mid(12),mid(8),(u-.19)/.265):mix(mid(8),mid(4),(u-.455)/.545);
      });
      for(const {side,sign,at,g} of parts){
        const o=side>0?0:105,w=side>0?26:127,back=sign<0;
        const extra=(g.h*4-b.hip.length-74)/7;
        const hip=Math.max(10,16+extra);
        const pad=Math.max(10,12+(g.a*4-b.waist.length-44)/7);
        const add=(p,x,y,z)=>[p[0]+side*x,p[1]+y,p[2]+sign*z];
        const quarter=(a,b,c)=>[a,point(a,b,.5),b,point(b,c,.5),c];
        const waist=quarter(add(v[back?29:25],0,0,pad),add(v[back?w+2:w],pad*.8,0,pad*.8),add(v[w+1],pad,0,0));
        const outer=point(v[o+17],v[o+18],.5);
        const seat=add(v[o+(back?19:16)],0,0,hip+3),edge=add(v[o+(back?18:17)],hip,0,hip);
        const inner=add(v[o+(back?20:21)],0,-9,hip+4);
        inner[0]=tip[0]+side*4;
        const stride=Math.max(0,sign*(v[o+(back?14:15)][2]-inner[2])+24);
        inner[2]+=sign*stride;
        inner[1]=Math.max(lowY+7,v[o+(back?14:15)][1]+20);
        seat[2]+=sign*stride*.73;
        const sidePoint=add(outer,hip+5,0,0);
        const crotch=[tip,inner,seat,edge,sidePoint];
        const leg=(i,ease)=>{
          const q=o+i,outer=v[q+(back?1:0)],inner=v[q+(back?2:3)];
          const dir=point(v[q],v[q+3],.5),rear=point(v[q+1],v[q+2],.5);
          const len=length(dir,rear),z=dir.map((x,k)=>sign*(x-rear[k])*ease/len);
          const offset=(p,x)=>p.map((n,k)=>n+z[k]+(k===0?side*x:0));
          const lo=point(v[q+2],v[q+3],.5),hi=point(v[q],v[q+1],.5);
          const margin=Math.min(ease,Math.max(6,Math.abs(lo[0]-tip[0])-6));
          const a=offset(inner,-margin),c=offset(outer,ease);
          return [add(lo,-margin-2,0,0),a,offset(point(inner,outer,.5),0).map((x,k)=>x+z[k]*.3),c,add(hi,ease+4,0,0)];
        };
        const upper=leg(12,Math.max(11,15+(g.e-measures.extension)*.17+extra*.5));
        const knee=leg(8,Math.max(10,15+(2*g.k-measures.knee)/6));
        const ankle=leg(4,Math.max(10,15+(2*g.c-measures.opening)/6));
        const blend=(a,b,t)=>a.map((p,k)=>point(p,b[k],t));

        for(let j=0;j<=rows;j++){
          let ring;
          if(j<=fork){
            const t=j/fork;
            ring=blend(waist,crotch,t);
            const center=ring[0],delta=g.d-measures.seatDepth;
            const bloom=Math.sin(Math.PI*t);
            ring[2][0]+=side*13*bloom;
            ring[2][2]+=sign*10*bloom;
            ring[3][0]+=side*13*bloom;
            ring[3][2]+=sign*12*bloom;
            const extent=back?Math.min(v[14][2],v[119][2],v[19][2],v[124][2],v[24][2]):Math.max(v[15][2],v[120][2],v[16][2],v[121][2],v[22][2]);
            if(j<fork){
              const reach=Math.min(1,t/.80);
              const wrap=Math.pow(Math.max(0,(t-.72)/.28),1.16);
              const edgeZ=extent+sign*(hip+7);
              center[2]=mix(mix(waist[0][2],edgeZ,reach),tip[2],wrap);
              center[1]=mix(waist[0][1],lowY,1-Math.pow(1-t,1.17));
              ring[1][0]=mix(waist[1][0],inner[0],reach);
              ring[1][2]=mix(waist[1][2],mix(edgeZ,inner[2],wrap),reach);
              ring[1][1]=mix(waist[1][1],inner[1],1-Math.pow(1-t,1.18));
            }
            for(let l=0;l<=4;l++)ring[l][1]-=t*delta*(1-l/4);
          }else{
            const t=(g.uv(0,j)[1]-g.d)/measures.inseam;
            if(t<=.19)ring=blend(crotch,upper,t/.19);
            else if(t<=.455)ring=blend(upper,knee,(t-.19)/.265);
            else ring=blend(knee,ankle,Math.min(1.25,(t-.455)/.545*(b.belt<600?.8:.94)));
            for(let l=0;l<=4;l++)ring[l][1]-=Math.max(0,1-t/.19)*(g.d-measures.seatDepth)*(1-l/4);
          }
          const dist=[0,1,2,3].map(k=>length(ring[k],ring[k+1]));
          const d=dist[0]+dist[1]+dist[2]+dist[3];
          for(let i=0;i<=cols;i++){
            const p=at(i,j);
            let k=0;
            let pos=d*i/cols;
            while(k<3&&pos>dist[k]){pos-=dist[k];k++;}
            const dest=point(ring[k],ring[k+1],pos/Math.max(.001,dist[k]));
            p.slack=i<7&&j<=fork+kn?1.8:j<=fork+2?4:j<=fork+kn?6:8;
            p.guide=j<=fork?.14:.07;
            sim.target(p,dest,init);
          }
        }
      }
    };
    guide(rest,true);stitch();
    let time=0;
    function step(wind,pose){
      time+=1/120;guide(pose?.vertices||rest,false);sim.step(wind);
      if(pose)for(const p of sim.nodes){
        if(p.j<fork*.76||p.j<=fork&&p.i>cols*.65)pose.lower(p);
      }
      stitch();
    }
    function stats(){
      let peak=0,seam=0;
      for(const {a,b,len,kind} of sim.links)if(kind===1)peak=Math.max(peak,Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)/len-1);
      for(const [a,b] of sim.seams)seam=Math.max(seam,Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));
      return {peak,time,seam};
    }
    return {...sim,step,stats,stitch,wire,parts,cols,rows,pants:true,resume(t){time=t;}};
  }
  root.SewTrousers={defaults,measure,block,draft,mesh};
  if(typeof module!=='undefined')module.exports=root.SewTrousers;
})(globalThis,AltCAD,AltSew,SewShirt);
