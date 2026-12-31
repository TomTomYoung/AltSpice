// Educational manikin in the assembly's joint frames. The outer surface and
// the three transverse diagrams use the same sections, in model millimetres.
(function(S,T){
  'use strict';
  const P=S.anatomy.physique,V=T.Vector3,tau=Math.PI*2;
  const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x)),lerp=(x,y,t)=>x+(y-x)*t;
  const bell=(x,c,w)=>Math.exp(-(((x-c)/w)**2));
  const smooth=x=>{const t=clamp(x);return t*t*(3-2*t)};
  const framePoint=(m,x,y,z)=>new V(x,y,z).applyMatrix4(m);
  const sat=[178,206,214],light=[204,222,228];
  // Shape-preserving interpolation of each component of a station table.
  function stations(table){
    const slopes=table.map((r,i)=>r.map((v,j)=>{
      const a=table[i-1],b=table[i+1];
      const x=a?(v-a[j])/(r[0]-a[0]):0,y=b?(b[j]-v)/(b[0]-r[0]):0;
      return !a?y:!b?x:x*y>0?2*x*y/(x+y):0;
    }));
    return t=>{
      let k=0;
      while(k<table.length-2&&t>table[k+1][0])k++;
      const a=table[k],b=table[k+1],d=b[0]-a[0],u=clamp((t-a[0])/d),v=1-u;
      return a.map((x,i)=>lerp(x,b[i],u*u*(3-2*u))+d*u*v*(v*slopes[k][i]-u*slopes[k+1][i]));
    };
  }
  function loft(id,name,rings,rgb=sat){
    const n=rings[0].length,pos=[],ix=[];
    for(const ring of rings)for(const p of ring)pos.push(p.x,p.y,p.z);
    for(let i=0;i<rings.length-1;i++)for(let j=0;j<n;j++){
      const a=i*n+j,b=i*n+(j+1)%n;
      ix.push(a,a+n,b,b,a+n,b+n);
    }
    const last=(rings.length-1)*n;
    for(const start of [0,last]){
      const center=new V(),c=pos.length/3;
      for(let i=0;i<n;i++)center.add(rings[start/n][i]);
      pos.push(...center.divideScalar(n).toArray());
      for(let i=0;i<n;i++){
        const a=start+i,b=start+(i+1)%n;
        if(start)ix.push(c,b,a);else ix.push(c,a,b);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ix);
    S.fieldNormals(g);g.computeBoundingBox();
    const color='#'+rgb.map(x=>x.toString(16).padStart(2,'0')).join('');
    return {n,count:rings.length,p:{kind:'skin',name:'外皮・'+name,id:'skin_'+id,finish:{color,metal:0,gloss:.28}},mesh:g,rgb};
  }
  const ring=(n,fn)=>Array.from({length:n},(_,j)=>fn(Math.cos(tau*j/n),Math.sin(tau*j/n)));
  const sample=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
  function perimeter(points){
    return points.reduce((s,p,i)=>s+p.distanceTo(points[(i+1)%points.length]),0);
  }
  const cache=new WeakMap();
  function surface(model,doc,fast=false){
    if(!fast&&cache.has(model))return cache.get(model);
    const q=P.settings(doc),v=doc.values,H=v.torso,F=q.fat,B=q.skin;
    const rows=[],frames=model.frames,root=frames.get('root'),skull=frames.get('skull');
    const bone=v.bone/100,head=v.head/100;
    const profile={L:{},R:{}};
    // Fold individual belly edits into a section estimate, weighting large
    // muscles by their reference section. No anatomy meshes are needed here.
    for(const side of ['L','R'])for(const [key,,ids] of P.areas){
      let amount=0,area=0;
      for(const id of ids.split(' ')){
        const p=model.parts.get(side+id).p,m=p.muscle.params,ref=p.muscleSpecs;
        const refArea=ref.find(a=>a[0]==='width')[2]*ref.find(a=>a[0]==='height')[2];
        const ratios=p.profile.map(a=>a[1]*a[2]),base=p.base.map(a=>a[1]*a[2]);
        const size=Math.sqrt(Math.max(...ratios)/Math.max(...base));
        area+=refArea;amount+=m.width*m.height*size*size;
      }
      profile[side][key]=clamp(Math.sqrt(amount/area)*q.regions[key][side]/100,.45,2.35);
    }
    const hipFat=F*q.hip/100,bellyFat=F*q.belly/100,limbFat=F*q.limb/100;
    const hip=v.hips/182,chest=v.chest/285,depth=v.depth/194;
    const W=v.shoulders/2,Q=v.chest/2,R=v.depth/2;
    const trunk=stations([
      [-.169,17,14,17],[-.156,64,35,42],[-.117,117*hip,59,78],[-.05,149*hip,77,99],
      [.028,157*hip,82,107],[.13,151*hip,90,94],[.24,133*hip,92,83],
      [.34,119*(.5*chest+.5*hip),90*depth,80*depth],[.43,.90*Q,91*depth,86*depth],
      [.56,1.01*Q,.97*R,1.04*R],[.69,1.09*Q,1.08*R,1.13*R],
      [.8,1.13*Q,1.11*R,1.14*R],[.9,Math.max(1.07*Q,.91*W),1.01*R,1.07*R],
      [.986,W+3,.84*R,.87*R],[1.032,W-12,.66*R,.73*R],
      [1.067,.61*W,.54*R,.64*R],[1.118,55,.44*R,.57*R],
      [1.16,46*head,42*head,51*head],[1.255,46*head,40*head,53*head]
    ]);
    // layer 0 is the underlying body, 1 the top of the adipose layer, 2 the skin.
    function cross(t,layer,world){
      const [,x0,front,rear]=trunk(t),abs=bell(t,.335,.256),pec=bell(t,.794,.14);
      const seat=bell(t,.035,.206),back=bell(t,.72,.255),neck=bell(t,1.19,.12);
      const f=layer>0?1:0,b=layer===2?B:0;
      const blend=smooth((t+.169)/.11),hard=Math.exp(-F/22);
      const mix=smooth((t-.02)/.56);
      const m=world?root.clone().multiply(new T.Matrix4().makeRotationFromEuler(
        new T.Euler((v.lean||0)*Math.PI/180*mix,v.twist*Math.PI/180*mix,(v.roll||0)*Math.PI/180*mix,'YXZ'))):null;
      const y=t<=1?t*H:t<1.119?H+(t-1)*40/.119:H+40+(t-1.119)*(v.neck-37)/.136;
      return ring(fast?48:88,(c,s)=>{
        const u=Math.abs(c),l=smooth(c*5+.5);
        const gain=k=>lerp(profile.R[k],profile.L[k],l)-1;
        const base=1+.09*(bone-1);
        const lateral=gain('seat')*seat*19+gain('core')*abs*16+gain('back')*back*26+
          gain('shoulder')*bell(t,.963,.085)*16+gain('neck')*neck*21;
        const fat=f*(F*(.56+.29*abs+.22*back-.41*neck)+.46*hipFat*seat+.5*bellyFat*abs);
        const width=x0*base+blend*(lateral+fat+b);
        // A shallow sternum groove and abdominal segments fade with fat depth.
        const plates=bell(u,.47,.37)*(1-.71*bell(u,0,.145));
        const clavicle=bell(t,.963+.036*u,.019)*bell(u,.41,.34);
        const six=bell(t,.472,.19)*bell(u,.237,.199)*(.57+.43*Math.cos((t-.39)*H/52*tau));
        const relief=hard*(10*plates*pec+(6+14*gain('core'))*six+5*clavicle);
        const belly=abs*(18*gain('core')+f*bellyFat*(1.3-.37*u*u));
        let z;
        if(s>=0){
          const muscle=gain('pec')*pec*(15+48*plates)+gain('neck')*neck*14;
          const fat=f*F*(.53+.36*pec-.32*neck)+f*hipFat*seat*.32;
          z=s*(front*base+blend*(muscle+belly+fat+b+relief))*(1+.145*c*c);
        }else{
          const ridge=hard*(5*bell(u,.34,.29)*back-4*bell(u,0,.13));
          const muscle=gain('back')*back*37+gain('seat')*seat*41+gain('neck')*neck*17;
          const fat=f*(F*(.65+.22*abs-.49*neck)+hipFat*seat*.67);
          z=s*(rear*base+blend*(muscle+ridge+fat+b))*(1+.105*c*c);
        }
        const p=new V(c*width,y,z-neck*6);
        return world?p.applyMatrix4(m):p;
      });
    }
    const levels=[['chest','胸囲',.795],['waist','腹囲',.34],['hip','腰囲',.035]];
    const sections=levels.map(([key,label,t])=>{
      const outlines=[0,1,2].map(i=>cross(t,i,false));
      return {key,label,t,outlines,mm:perimeter(outlines[2])};
    });
    const ts=[...new Set([...sample(fast?50:98,i=>lerp(-.169,1.255,i)),...levels.map(a=>a[2])])].sort((a,b)=>a-b);
    rows.push(loft('torso','体幹',ts.map(t=>cross(t,2,true))));
    rows[0].times=ts;
    // The face is a featureless moulded mask with a nose bridge and chin.
    const face=stations([[-36,9,93,65],[-31,30,96,35],[-23,47,99,10],[-10,58,99,-27],
      [9,64,98,-52],[33,73,99,-84],[52,78,96,-99],[72,80,96,-104],[105,84,98,-105],
      [134,78,91,-100],[162,62,73,-84],[181,36,40,-52],[190,6,4,-15]]);
    function mask(t){
      const [,rx,front,back]=face(t),jaw=bell(t,-6,40);
      return ring(fast?32:56,(x,z)=>{
        const side=x>0?'L':'R',neck=profile[side].neck-1;
        const fat=F*(.055+.19*jaw)*smooth((t+36)/20);
        const rad=(rx+fat+(B-2)+jaw*neck*12)*head;
        const bridge=bell(t,38,21)*bell(x,0,.135)*18;
        const brow=bell(t,77,10)*bell(Math.abs(x),.34,.28)*3;
        const eye=bell(t,62,13)*bell(Math.abs(x),.34,.23)*5;
        const depth=z>0?(front-back)*.5*z+z*(bridge+brow-eye+fat):(front-back)*.5*z+fat*z;
        return framePoint(skull,x*rad,t*head,((front+back)*.5+depth)*head);
      });
    }
    rows.push(loft('head','頭部',sample(fast?26:52,t=>mask(lerp(-36,190,t))),light));
    for(const side of ['L','R']){
      const sign=side==='L'?1:-1,lab=sign===1?'左':'右',r=profile[side];
      const frame=k=>frames.get(side+k),loc=(k,x,y,z)=>framePoint(frame(k),x*sign,y,z);
      const length=k=>-model.source.frames.find(f=>f.id===side+k).origin[1];
      const part=(id,label,rings,rgb)=>rows.push(loft(side+id,lab+label,rings,rgb));
      const delta=(r.shoulder-1),arm=(r.arm-1),leg=(r.leg-1),seat=r.seat-1;
      // Radii vary independently in the transverse and sagittal directions.
      // t=0 at the root, 1 at the elbow/knee and 2 at the wrist/ankle.
      const armProfile=stations([
        [-.143,3,4,-4,0],[-.136,17,20,-4,0],[-.118,29,34,-3,0],[-.05,44,51,2,0],
        [.065,52,61,6,0],[.18,49,59,6,-1],[.34,40,51,5,-2],[.52,37,50,4,-1],
        [.68,36,46,2,2],[.84,31,38,1,1],[.98,31,33,0,-1],
        [1.07,37,35,1,0],[1.23,39,36,4,1],[1.46,34,29,5,1],[1.72,30,22,3,0],
        [1.91,27,17,1,0],[2.04,27,17,0,1]]);
      const legProfile=stations([
        [-.108,14,15,0,-12],[-.055,50,68,5,-14],[.035,76,97,8,-7],
        [.18,81,92,9,1],[.35,77,86,11,4],[.56,66,74,7,7],[.75,54,60,1,11],
        [.91,47,49,-7,8],[1,45,48,-8,4],[1.08,44,44,-7,2],[1.25,49,54,-1,-8],
        [1.39,49,57,2,-13],[1.57,42,49,2,-12],[1.79,32,37,1,-6],
        [1.94,29,32,0,-2],[2.04,31,32,0,-2]]);
      function limb(isArm){
        const upper=isArm?'upper':'thigh',lower=isArm?'lower':'shin',tip=isArm?'palm':'sole';
        const A=length(lower),D=length(tip),table=isArm?armProfile:legProfile;
        const qa=new T.Quaternion().setFromRotationMatrix(frame(upper)),qb=new T.Quaternion().setFromRotationMatrix(frame(lower));
        const bend=isArm?v[side+'elbow']:v[side+'knee'];
        const start=isArm?-.143:-.108;
        const times=sample(fast?36:65,i=>lerp(start,2.04,i));
        if(isArm)times.splice(1,0,-.139,-.132,-.12);
        const rings=times.map(t=>{
          const [,u,w,cx,cz]=table(t),blend=smooth((t-.83)/.34);
          const cap=smooth((t-start)/.115),a=bell(t,.1,.225),b=bell(t,.5,.29),c=bell(t,1.29,.34);
          const radial=isArm?(delta*40*a+arm*(30*b+21*c)):(seat*24*a+leg*(36*b+25*c+18*a));
          const fatty=isArm?(limbFat*(.15+.48*b+.31*c+.31*a)):(limbFat*(.14+.73*b+.39*c+.42*a)+hipFat*.16*a);
          const thick=cap*(fatty+B+8*(bone-1));
          const center=t<=1?loc(upper,0,-t*A,0):loc(lower,0,-(t-1)*D,0);
          const rot=qa.clone().slerp(qb,blend);
          const flex=bell(t,1,.16),fold=smooth(bend/125)*flex;
          const tone=Math.exp(-F/24),peak=isArm?arm:leg;
          return ring(fast?24:36,(x,z)=>{
            const belly=isArm?bell(t,.53,.235)*z:bell(t,.43,.225)*x;
            const detail=tone*(1+peak)*belly*4;
            const inner=1-(isArm?.24:.35)*smooth(-x)*smooth((1-t)/.65);
            const wx=(u+inner*(thick+cap*radial)+detail)*x;
            const inside=Math.max(0,(isArm?1:-1)*z);
            const wz=(w+thick+1.21*cap*radial+detail+bell(t,.54,.2)*(isArm?bend/11:0))*z*(1-.62*fold*inside);
            return new V(sign*(cx+wx),0,cz+wz).applyQuaternion(rot).add(center);
          });
        });
        part(upper,isArm?'腕':'脚',sign>0?rings.reverse():rings);
        rows.at(-1).times=sign>0?times.reverse():times;
      }
      limb(true);limb(false);
      const hand=v.hand/100,foot=v.foot/100;
      const palm=stations([[-104,14,5,0],[-91,37,12,0],[-70,45,17,3],[-49,42,18,4],[-26,31,18,1],[5,25,15,0]]);
      const glove=(2+B+.095*limbFat+3*arm)*hand;
      const handRings=sample(fast?11:19,t=>{
        const [y,x,z,c]=palm(lerp(-104,5,t));
        return ring(fast?16:28,(u,w)=>loc('palm',c*hand+u*(x*hand+glove),y*hand,w*(z*hand+glove)));
      });
      part('palm','手掌',sign>0?handRings:handRings.reverse(),light);
      for(let digit=0;digit<5;digit++){
        const grip=v[side+'grip']??v.grip??0,paths=grip||model.preview?
          S.anatomy.handPath(doc,grip===v.grip?v:{...v,grip},side,digit):null;
        const point=i=>paths?paths[i]:model.parts.get(side+'finger'+digit+'_'+i).p.path;
        const a=point(0)[1],end=point(digit?3:2)[1];
        const radius=(digit===0?11.5:digit===4?7.4:9)+.035*limbFat+.38*B;
        const nudge=digit?[-1,1.4,0,-1,-2][digit]:0;
        const finger=sample(fast?7:13,t=>{
          if(grip){
            const f=t*(paths.length-1),j=Math.min(paths.length-1,1+Math.floor(f));
            const [a,b]=paths[j].map(p=>new V(...p)),dir=b.clone().sub(a).normalize();
            const tangent=j>1?new V(...paths[j-1][1]).sub(new V(...paths[j-1][0])).normalize():dir;
            const next=j+1<paths.length?new V(...paths[j+1][1]).sub(new V(...paths[j+1][0])).normalize():dir;
            const along=(f+1-j),axis=dir.clone().add(tangent).lerp(dir.clone().add(next),along).normalize();
            const q=new T.Quaternion().setFromUnitVectors(new V(0,1,0),axis.negate());
            const center=a.lerp(b,along),r=radius*hand*(1-.1*t)*(.25+.75*Math.sqrt(clamp((1-t)*12)));
            return ring(fast?8:14,(c,s)=>new V(c*r,0,s*r).applyQuaternion(q).add(center).applyMatrix4(frame('palm')));
          }
          const u=lerp(-.29,1,t);
          const x=lerp(a[0],end[0],u)+sign*nudge*t*hand;
          const z=lerp(a[2],end[2],u),y=lerp(a[1],end[1]-6*hand,u);
          const rr=radius*hand*(1-.2*t)*(.23+.77*Math.sqrt(clamp((1-t)*8)));
          return ring(fast?8:14,(c,s)=>framePoint(frame('palm'),x+c*rr,y,z+s*rr));
        });
        part('digit'+digit,'第'+(digit+1)+'指',finger.reverse(),light);
      }
      const toeEnd=Math.max(...[0,1,2,3,4].map(i=>model.parts.get(side+'toe'+i+'_'+(i?3:2)).p.path[1][2]))/foot;
      const toe=toeEnd+13;
      const shoe=stations([[-62,7,9,-45,0],[-50,25,26,-46,0],[-25,34,41,-34,0],
        [0,36,45,-30,0],[38,38,36,-39,0],[85,44,25,-48,1],
        [toe*.64,54,23,-54,0],[toe*.8,51,21,-56,-6],[toe*.95,37,16,-60,-18],[toe,8,6,-61,-25]]);
      const boot=sample(fast?19:36,t=>{
        const [z,w,r,y,x]=shoe(lerp(-62,toe,t));
        const bend=v[side+'toeBend']||0;
        return ring(fast?20:32,(c,s)=>{
          let a=Math.max(-76,y+s*(r+B+limbFat*.075)),b=z;
          if(bend&&z>112){
            a+=62;b-=112;
            [a,b]=[a*Math.cos(bend)-b*Math.sin(bend)-62,b*Math.cos(bend)+a*Math.sin(bend)+112];
          }
          return loc('sole',(x+c*(w+B+.08*limbFat+leg*3))*foot,a*foot,b*foot);
        });
      });
      // Plane X,Y, path +Z. Reflection reverses the winding.
      part('sole','足部',sign>0?boot.reverse():boot,light);
    }
    const result={rows,sections,height:P.height(v),profile};
    if(!fast)cache.set(model,result);
    return result;
  }
  P.loft=loft;P.surface=surface;
})(AltSolid,THREE);
