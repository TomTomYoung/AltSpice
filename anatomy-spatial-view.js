// Display the actual forward-dynamics transforms, including a floating root.
// Stance, approach, contact and recovery all use the same state and route.
(function(A,T){
  'use strict';
  const P=A.physique,I=P.impact,B=P.spatial,V=T.Vector3,M=T.Matrix4;
  const cache=new WeakMap(),r=180/Math.PI;
  function rig(model,doc,m,q){
    let b=cache.get(m);
    if(!b){b=B.system(m);cache.set(m,b)}
    b.q.set(q);b.forward();
    const frames=new Map(),v={...doc.values,stool:0},angle=k=>q[m.at[k]]*r;
    for(const [id,i] of Object.entries(m.links)){
      const matrix=new M(),a=matrix.elements;
      for(let j=0;j<9;j++)a[j+Math.floor(j/3)]=b.R[9*i+j];
      matrix.setPosition(1000*b.px[i],1000*b.py[i],1000*b.pz[i]);
      frames.set(id,matrix);
    }
    for(const k of ['pivot','twist','lean','roll','nod'])v[k]=angle(k);
    v.turn=angle('neckYaw');v.grip=100;
    v.travelZ=q[2]*1000;v.riseY=q[1]*1000-v.thigh-v.shin-.76*v.foot;
    for(const s of ['R','L']){
      v[s+'grip']=Math.min(100,100*q[m.at[s+'grasp']]/.88);
      v[s+'toeBend']=q[m.at[s+'toe']];
      v[s+'hip']=-angle(s+'hip');v[s+'knee']=angle(s+'knee');
      v[s+'elbow']=-angle(s+'elbow');v[s+'raise']=Math.abs(angle(s+'spread'));
      v[s+'swing']=-angle(s+'swing');v[s+'yaw']=angle(s+'yaw');
      v[s+'ankle']=-angle(s+'ankle');v[s+'wrist']=-angle(s+'wrist');
    }
    return {posed:{...model,frames,preview:true},v};
  }
  function pressure(s,side){
    let x=0,z=0,y=0,count=0,slide=0;
    if(!s.pads)return null;
    for(let j=side*6;j<side*6+6;j++){
      const [a,,b,,n,,slip]=s.pads[j];
      x+=n*a;z+=n*b;y+=n;if(n>0)count++;slide+=slip;
    }
    return {x:y?x/y:0,z:y?z/y:0,y,count,slide};
  }
  function surface(model,doc,m,result,s,hot,close,cloth,dt,pick=null,showPath=true){
    const {posed,v}=rig(model,doc,m,s.q);
    const body=P.solveSkin(posed,{...doc,values:v},{fast:true,cloth,dt});
    const h=result.bagY*1000;
    I.equipment(body,h,m,result,s,hot);
    const muscle=pick!=null?cache.get(m).points(pick).map(p=>new V().fromArray(p).multiplyScalar(1000)):null;
    const scale=1000*m.q0[1]+doc.values.torso;
    const center=close?[result.bagX*1000,h,380]:[-40,(scale+535)/2,340];
    const size=close?[490,810,985]:[875,scale+875,1500];
    body.impact={center,size,annotate({project,add,dot,short}){
      const ink='#10283b',mint='#78f4db',amber='#ffbd78';
      function poly(points,color,width,other={}){
        add('polyline',{points:points.map(p=>project(p).join(',')).join(' '),fill:'none',stroke:color,
          'stroke-width':width,'stroke-linecap':'round','stroke-linejoin':'round',...other});
      }
      if(!close&&s.ground){
        for(let k=0;k<2;k++){
          const color=k?amber:mint,p=pressure(s,k);
          if(!p.count)continue;
          const center=new V(p.x*1000,2,p.z*1000),g=s.ground;
          const end=center.clone().add(new V(g[3*k],g[3*k+1],g[3*k+2]).multiplyScalar(.83));
          const [x,y]=project(center),[u,v]=project(end);
          const theta=Math.atan2(v-y,u-x);
          poly([center,end],ink,5);poly([center,end],color,2.6);
          dot(x,y,4,color);
          const wings=[-.5,.5].map(a=>[u-10*Math.cos(theta+a),v-10*Math.sin(theta+a)]);
          add('polygon',{fill:color,points:[wings[0],[u,v],wings[1]].join(' ')});
          add('text',{x:u+(k?10:-10),y:v-5,'text-anchor':k?'start':'end',fill:color,
            'font-size':short?10:13}).textContent=(k?'左 ':'右 ')+Math.round(p.y)+' N';
        }
      }
      if(showPath){
        const path=result.trace??=result.samples.filter((a,i)=>a.t<=result.hit&&i%5===0)
          .map(a=>new V().fromArray(a.hand).multiplyScalar(1000));
        poly(path,'#ffd281',2,{'stroke-dasharray':'4 4'});
        dot(...project(path[0]),3,amber);
      }
      if(muscle&&s.nodes)P.nodalView.overlay(m,result,s,pick,cache.get(m),project,add);
      else if(muscle&&s.solidFrame){
        const rings=result.solid.stations[pick],a=s.solidFrame,i=P.activeSolids.stride*pick;
        const L=rings[8][0],deformed=a[i+11],dh=a[i+2]*result.solid.split[pick][0];
        const prox=rings[2][0],dist=L-rings[6][0],belly=deformed-prox-dist-a[i+2];
        const route=new T.CurvePath();
        for(let n=1;n<muscle.length;n++)route.add(new T.LineCurve3(muscle[n-1],muscle[n]));
        let x=new V(1,0,0),prev;
        for(let k=0;k<rings.length;k++){
          const [z,w,h,free]=rings[k];
          const u=k<2?z*(1+dh/prox):k>6?deformed-(L-z)*(1+(a[i+2]-dh)/dist):
            prox+dh+belly*(z-prox)/(L-dist-prox);
          const fraction=Math.max(0,Math.min(1,u/deformed));
          const center=route.getPoint(fraction),tangent=route.getTangent(fraction);
          x.addScaledVector(tangent,-x.dot(tangent));
          if(x.lengthSq()<.0001)x.set(0,1,0).cross(tangent);
          x.normalize();
          const y=tangent.clone().cross(x);
          const next=Array.from({length:6},(_,n)=>center.clone()
            .addScaledVector(x,w*(1+a[i]*free)*Math.cos(n*Math.PI/3))
            .addScaledVector(y,h*(1+a[i+1]*free)*Math.sin(n*Math.PI/3)));
          const color=k<3||k>6?'#ffdfaa':'#71f4e1';
          if(prev)for(let n=0;n<6;n++){
            const j=(n+1)%6;
            add('polygon',{points:[prev[n],prev[j],next[j],next[n]].map(p=>project(p).join(',')).join(' '),
              stroke:color,'stroke-width':.62,fill:color,'fill-opacity':.11});
          }
          prev=next;
        }
      }
      if(muscle){
        const strength=s.active?.[pick]||0;
        const color=strength>.1?'#ff9b68':mint;
        if(!s.nodes){poly(muscle,ink,7);poly(muscle,color,2+strength*3)}
        for(const p of [muscle[0],muscle.at(-1)])dot(...project(p),3,color);
      }
    }};
    return body;
  }
  Object.assign(B,{rig,surface,pressure});
})(AltSolid.anatomy,THREE);
