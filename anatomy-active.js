// Reduced total-Lagrangian solids on the developed muscle paths. mm, N, MPa.
// Self-contained so the exact same kernel can run in the simulation worker.
(function(P){
  'use strict';
  function activeSolids(){
    const {min,max,abs,cos,sin,PI,sqrt,hypot}=Math;
    const vec=n=>new Float64Array(n),rad=PI/180;
    const mu=.006,bulk=1.65,sheath=.095,E=460,G=96;
    const sub=(a,b)=>a.map((u,i)=>u-b[i]);
    const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const mix=(x,y,t)=>x+(y-x)*t;
    function tetra(nodes){
      const [p,q,r,s]=nodes.map(a=>a.x);
      const a=sub(q,p),b=sub(r,p),c=sub(s,p);
      const co=[cross(b,c),cross(c,a),cross(a,b)],det=dot(a,co[0]);
      if(!(abs(det)>1e-12))throw Error('筋の要素体積を確認してください');
      function grad(f){
        const t=nodes.map(f);
        return [0,1,2].map(i=>((t[1]-t[0])*co[0][i]+(t[2]-t[0])*co[1][i]+(t[3]-t[0])*co[2][i])/det);
      }
      return {v:abs(det)/6,grad};
    }
    // Static condensation of the tendon middle ring. The centre and rim
    // stretch independently. Keep the unit Dirichlet solution as a Ritz mode.
    function tendon(elements){
      const K=vec(9);
      for(const e of elements){
        for(let i=0;i<3;i++)for(let j=0;j<3;j++){
          const a=e.b[i],b=e.b[j];
          K[3*i+j]+=e.v*(G*(a[0]*b[0]+a[1]*b[1])+E*a[2]*b[2]);
        }
      }
      const det=K[0]*K[4]-K[1]*K[3];
      const a=(K[1]*K[5]-K[4]*K[2])/det,b=(K[3]*K[2]-K[0]*K[5])/det;
      let linear=0,cubic=0;
      for(const e of elements){
        const [x,y,z]=e.g=e.b[2].map((v,i)=>v+a*e.b[0][i]+b*e.b[1][i]);
        linear+=e.v*(G*(x*x+y*y)+E*z*z);
        cubic+=e.v*E*24*z**4;
      }
      const gradients=elements.map(e=>e.g[2]);
      return {linear,cubic,elements,a,b,minGradient:min(...gradients),maxGradient:max(...gradients)};
    }
    function build(row,L,sides=6){
      const {mode,p,side,scale}=row.solid;
      const ratio=min(.01,.76/(p.prox+p.dist));
      const lp=ratio*L*p.prox,ld=ratio*L*p.dist,lb=L-lp-ld;
      const peak=p.peak*.01,full=.60+.003*p.full;
      const rx=scale*p.width*.5,ry=scale*p.height*.5;
      const stations=[],belly=[],ends=[[],[]],grid=[];
      const neck=(w)=>min(rx*.8,w*.42+rx*.08);
      // Nodes at the two bony footprints are fixed across the cross-section.
      function ring(z,w,h,free=0){
        const n=grid.length;
        stations.push([z,w,h,free]);
        grid.push(Array.from({length:sides+1},(_,i)=>{
          const theta=(i-1)*2*PI/sides;
          return {n,i,x:[i?w*cos(theta):0,i?h*sin(theta):0,z],free};
        }));
      }
      const thick=.5*p.thick;
      ring(0,p.from*.5,thick);
      ring(.43*lp,p.from*.39,.82*thick);
      ring(lp,neck(p.from),thick*1.34);
      ring(lp+lb*peak*.5,full*rx,full*ry,1);
      ring(lp+lb*peak,rx,ry,1);
      ring(lp+lb*(1+peak)*.5,full*rx,full*ry,1);
      ring(L-ld,neck(p.to),thick*1.34);
      ring(L-.43*ld,p.to*.39,.82*thick);
      ring(L,p.to*.5,thick);
      let volume=0,projection=0;
      for(let k=0;k<8;k++)for(let i=0;i<sides;i++){
        const l=grid[k],r=grid[k+1],a=min(i+1,(i+1)%sides+1),b=max(i+1,(i+1)%sides+1);
        // Consistent face diagonals across the periodic seam.
        for(const nodes of [[l[0],l[a],l[b],r[b]],[l[0],l[a],r[a],r[b]],[l[0],r[0],r[a],r[b]]]){
          const {v:tetVolume,grad}=tetra(nodes);
          // Correct quadrature weights for the inscribed polygon area.
          const v=tetVolume*2*PI/(sides*sin(2*PI/sides));
          if(k<2||k>=6){
            const end=k<2?0:1,mid=end?7:1;
            const basis=[grad(n=>+(n.n===mid&&!n.i)),grad(n=>+(n.n===mid&&!!n.i)),grad(n=>+(n.n===(end?6:2)))];
            ends[end].push({v,b:basis,foot:nodes.some(n=>n.n===(end?8:0)),i,k});
            continue;
          }
          const [A,B,C]=grad(n=>n.free*n.x[0]),[D,H,Q]=grad(n=>n.free*n.x[1]);
          const u=(nodes.reduce((s,n)=>s+n.x[2],0)/4-lp)/lb;
          const phi=(i+.5)*2*PI/sides;
          let dir=side;
          if(mode==='bi')dir=-Math.sign(cos(phi)||1);
          if(mode==='multi')dir=cos(phi)>.45||cos(phi)<0&&cos(phi)>-.45?-1:1;
          if(mode==='fan')dir=cos(phi)*(p.from>p.to?-1:1);
          const tilt=p.angle*rad*dir,twist=side*p.twist*rad*u;
          const lateral=sin(tilt),bow=.01*p.bow*cos(PI*u)*sin(phi);
          const x=lateral*cos(twist)-bow*sin(twist),y=lateral*sin(twist)+bow*cos(twist),z=cos(tilt);
          const norm=hypot(x,y,z),fx=x/norm,fy=y/norm,fz=z/norm;
          belly.push({v,A,B,C,D,H,Q,i,k,fx,fy,fz});
          volume+=v;projection+=v*fz*fz;
        }
      }
      const t=ends.map(tendon),sum=t[0].linear+t[1].linear;
      // Partition total extension by small-strain compliance. Each end
      // retains its own nonuniform strain field and nonlinear energy.
      const split=[t[1].linear/sum,t[0].linear/sum];
      let linear=0,cubic=0;
      t.forEach((e,i)=>{linear+=e.linear*split[i]**2;cubic+=e.cubic*split[i]**4});
      const data=[];
      for(const e of belly){
        const {v,A,B,C,D,H,Q,fx,fy,fz}=e;
        data.push(v/volume,A,H,A*H-B*D,A*A+B*B+C*C,D*D+H*H+Q*Q,fx,fy,fz,
          A*fx+B*fy+C*fz,D*fx+H*fy+Q*fz);
      }
      return {L,lb,lp,ld,rx,ry,volume,split,linear,cubic,projection,t,belly,stations,sides,
        data:Float64Array.from(data),x:0,y:0,h:0,pressure:0,fascia:0,load:0,radius:sqrt(rx*ry)};
    }

    // Galerkin residual and consistent tangent. x,y are transverse amplitudes.
    // z is the belly stretch, h the extension of both tendons together.
    // F = I + [x grad(Nx); y grad(Ny); (z-1)e3]. Use elementwise log J
    // for the barrier and one mean dilatation per belly to avoid locking.
    function evaluate(o,length,drive,x,y,h,energy=false){
      const {lb,L,data:a,volume}=o,z=1+(length-L-h)/lb;
      if(z<=.02)return false;
      const act=drive*lb/o.projection;
      let gx=0,gy=0,gz=0,xx=0,xy=0,yy=0,xz=0,yz=0,zz=0;
      let vol=0,vx=0,vy=0,vxy=0,low=Infinity,W=0,stretch=0;
      for(let i=0;i<a.length;i+=11){
        const w=a[i],A=a[i+1],H=a[i+2],K=a[i+3],U=a[i+4],V=a[i+5];
        const m=1+x*A+y*H+x*y*K,dx=A+y*K,dy=H+x*K,J=m*z;
        if(J<=.008)return false;
        low=min(low,J);
        vol+=w*m;vx+=w*dx;vy+=w*dy;vxy+=w*K;
        const fx=a[i+6],fy=a[i+7],fz=a[i+8],u=a[i+9],v=a[i+10];
        const p=fx+u*x,q=fy+v*y,r=fz*z,lam=sqrt(p*p+q*q+r*r);
        const ax=u*p/lam,ay=v*q/lam,az=fz*r/lam;
        const b=mu*w,c=act*w,d=c/lam,rx=dx/m,ry=dy/m;
        gx+=b*(A+x*U-rx)+c*ax;gy+=b*(H+y*V-ry)+c*ay;gz+=c*az;
        xx+=b*(U+rx*rx)+d*(u*u-ax*ax);
        yy+=b*(V+ry*ry)+d*(v*v-ay*ay);
        xy+=b*(rx*ry-K/m)-d*ax*ay;
        xz-=d*ax*az;yz-=d*ay*az;zz+=d*(fz*fz-az*az);
        stretch+=w*lam;
        if(energy)W+=b*((2*(x*A+y*H)+x*x*U+y*y*V+z*z-1)*.5-Math.log(J))+c*(lam-1);
      }
      const J=z*vol,c=bulk*(J-1),a1=z*vx,b1=z*vy;
      gx+=c*a1;gy+=c*b1;gz+=mu*(z-1/z)+c*vol;
      xx+=bulk*a1*a1;yy+=bulk*b1*b1;xy+=bulk*a1*b1+c*z*vxy;
      xz+=bulk*a1*vol+c*vx;yz+=bulk*b1*vol+c*vy;zz+=bulk*vol*vol+mu*(1+1/(z*z));
      const T=h*(o.linear+o.cubic*h*h),stiff=o.linear+3*o.cubic*h*h;
      // Cross-sectional ovalisation energy of the enclosing fascia.
      gx+=sheath*(x-y);gy-=sheath*(x-y);xx+=sheath;yy+=sheath;xy-=sheath;
      const load=.5*o.radius*o.load/volume;
      gx+=load;gy+=load;
      const gh=T/volume-gz/lb;
      const hh=stiff/volume+zz/(lb*lb),xh=-xz/lb,yh=-yz/lb;
      // Schur complement with a unilateral slack tendon.
      const free=h>0||gh<0;
      const inv=free?1/hh:0;
      const X=xx-xh*xh*inv,Y=yy-yh*yh*inv,B=xy-xh*yh*inv;
      const U=gx-gh*xh*inv,V=gy-gh*yh*inv,det=X*Y-B*B;
      if(!(det>0&&X>0))return false;
      o.dx=(V*B-U*Y)/det;o.dy=(U*B-V*X)/det;
      o.dh=free?-(gh+xh*o.dx+yh*o.dy)/hh:0;
      o.minJ=low;o.J=J;o.stretch=stretch;o.z=z;o.T=T;o.axial=gz*volume/lb;
      o.error=max(abs(gx),abs(gy),free?abs(gh*lb):0);
      if(energy){
        o.W=volume*(W+.5*sheath*(x-y)**2+.5*bulk*(J-1)**2+load*(x+y))+.5*o.linear*h*h+.25*o.cubic*h**4;
        o.residual=[gx*volume,gy*volume,gh*volume];
      }
      return true;
    }
    function solve(o,length,drive){
      let {x,y,h}=o;
      for(let i=0;i<15;i++){
        if(!evaluate(o,length,drive,x,y,h)){
          if(i===0){x=y=h=0;continue}
          throw Error('筋の要素の変形限界を超えました。');
        }
        if(o.error<2e-7)break;
        if(i===14)throw Error('筋の平衡計算が収束しません。');
        const s=min(1,.16/max(abs(o.dx),abs(o.dy),1e-15));
        x+=s*o.dx;y+=s*o.dy;h=max(0,h+s*o.dh);
      }
      for(let k=0;k<2;k++){
        const e=o.t[k],du=o.split[k]*h*(k?-1:1);
        if(1+du*e.minGradient<=0||1+du*e.maxGradient<=0)throw Error('腱の要素が反転しました。');
      }
      o.x=x;o.y=y;o.h=h;
      return o.T;
    }
    // Push the axial and shear reactions to the deformed footprint.
    // Use the equivalent stress in the constrained axial/shear subspace.
    function endStress(o,k,field){
      const du=o.h*o.split[k]*(k?-1:1);
      let peak=0;
      for(const e of o.t[k].elements){
        const [x,y,z]=e.g,strain=z*du;
        const normal=E*strain*(1+24*strain*strain)+G*du*du*(x*x+y*y)/(1+strain);
        const shear=G*du/(1+strain);
        const vm=sqrt(normal*normal+3*shear*shear*(x*x+y*y));
        if(e.foot)peak=max(peak,vm);
        if(field)field.push(vm);
      }
      return peak;
    }
    function field(o,length,drive,x,y,h){
      const z=1+(length-o.L-h)/o.lb;
      const out=[],fibres=[];
      const prev=o.h;o.h=h;
      endStress(o,0,out);
      const act=drive*o.lb/o.projection;
      for(const e of o.belly){
        const {A,B,C,D,H,Q,fx,fy,fz}=e;
        const a=1+A*x,b=B*x,c=C*x,d=D*y,f=1+H*y,g=Q*y;
        const u=a*fx+b*fy+c*fz,v=d*fx+f*fy+g*fz,w=z*fz;
        const l=hypot(u,v,w),J=z*(a*f-b*d),s=act/l;
        const xx=mu*(a*a+b*b+c*c)+s*u*u,yy=mu*(d*d+f*f+g*g)+s*v*v,zz=mu*z*z+s*w*w;
        const xy=mu*(a*d+b*f+c*g)+s*u*v,xz=mu*c*z+s*u*w,yz=mu*g*z+s*v*w;
        out.push(sqrt(.5*((xx-yy)**2+(yy-zz)**2+(zz-xx)**2)+3*(xy*xy+xz*xz+yz*yz))/J);
        fibres.push([u/l,v/l,w/l]);
      }
      endStress(o,1,out);o.h=prev;
      return {out,fibres};
    }

    const stride=12;
    function assemble(m,rest,points,apply){
      const solids=m.muscles.map((row,j)=>build(row,1000*rest[j],m.sectors));
      const packed=new Float32Array(stride*solids.length),reactions=vec(45);
      const sites=[],neighbors=[],near=[];
      let next=-Infinity,steps=0,minJ=1,error=0,contactPeak=0,fasciaPeak=0,gapError=0;
      for(let j=0;j<solids.length;j++){
        const o=solids[j],a=points(j);
        for(const n of [3,4,5]){
          const [z,w,h]=o.stations[n];
          let t=z;
          for(let k=1;k<a.length;k++){
            const l=1000*hypot(...sub(a[k],a[k-1]));
            if(l>=t||k===a.length-1){
              const u=min(1,t/max(l,1e-8));
              sites.push({j,o,k,u,radius:sqrt(w*h),center:vec(3),force:vec(3),a:a[k-1],b:a[k]});
              break;
            }
            t-=l;
          }
        }
      }
      function distance(a,b){
        const x=a.center[0]-b.center[0],y=a.center[1]-b.center[1],z=a.center[2]-b.center[2];
        return sqrt(x*x+y*y+z*z);
      }
      function locate(){
        for(let j=0;j<104;j++)points(j);
        for(const a of sites)for(let i=0;i<3;i++)a.center[i]=1000*mix(a.a[i],a.b[i],a.u);
      }
      locate();
      const count=sites.length,overlap=vec(count*count);
      for(let i=0;i<count;i++)for(let k=0;k<i;k++){
        const a=sites[i],b=sites[k];
        if(a.j===b.j)continue;
        const d=distance(a,b),gap=d-a.radius-b.radius;
        overlap[i*count+k]=max(0,-gap);
        if(gap<8&&d>1&&m.muscles[a.j].id[0]===m.muscles[b.j].id[0])
          neighbors.push({a,b,d});
      }
      // Conservative search envelope, checked against the solved radii below.
      function pairs(){
        near.length=0;
        for(let i=0;i<count;i++){
          const a=sites[i],p=a.center;
          for(let k=0;k<i;k++){
            const b=sites[k],q=b.center,limit=2.5*(a.radius+b.radius);
            if(abs(p[1]-q[1])>=limit||abs(p[0]-q[0])>=limit||abs(p[2]-q[2])>=limit||a.j===b.j)continue;
            const d=distance(a,b);
            if(d<limit)near.push(i,k,d,overlap[i*count+k]);
          }
        }
      }
      function pair(a,b,d,normal,tension){
        const v=normal-tension,f=v/max(.001,d);
        a.o.load+=v*a.radius/a.o.radius;b.o.load+=v*b.radius/b.o.radius;
        a.o.fascia+=tension;b.o.fascia+=tension;
        const pressure=1000*normal/(PI*min(a.radius,b.radius)**2);
        a.o.pressure=max(a.o.pressure,pressure);b.o.pressure=max(b.o.pressure,pressure);
        for(let i=0;i<3;i++){
          const u=(a.center[i]-b.center[i])*f;
          a.force[i]+=u;b.force[i]-=u;
        }
      }
      function interfaces(){
        for(const o of solids)o.load=o.pressure=o.fascia=0;
        for(const a of sites){a.force.fill(0);a.r=a.radius*(1+.5*(a.o.x+a.o.y))}
        for(let i=0;i<near.length;i+=4){
          const a=sites[near[i]],b=sites[near[i+1]],d=near[i+2];
          const delta=a.r+b.r-near[i+3]-d;
          if(delta>0)pair(a,b,d,delta*.14*(m.compression??1),0);
        }
        for(const {a,b,d} of neighbors){
          const l=distance(a,b);
          const gap=l-d-(a.r-a.radius)-(b.r-b.radius);
          if(gap>0)pair(a,b,l,0,.035*gap*(m.fascia??1));
        }
      }
      function reset(){
        next=-Infinity;steps=0;minJ=1;gapError=0;error=contactPeak=fasciaPeak=0;
        for(const o of solids)o.x=o.y=o.h=0;
      }
      function update(t,length,active,capacity,tension,out,release){
        if(t+1e-10>=next){
          steps++;next=t+(m.solidStep||.001)*(release&&t-release>.15?2:1);
          locate();pairs();
          interfaces();
          for(let sweep=0;sweep<6;sweep++){
            for(let j=0;j<104;j++){
              const o=solids[j];
              if(sweep&&abs(o.load-o.used)<.0001)continue;
              o.used=o.load;
              solve(o,1000*length[j],active[j]*capacity[j]);
            }
            interfaces();
            let residual=0;
            for(const o of solids)residual=max(residual,abs(o.load-o.used));
            if(residual<.001||sweep===5)gapError=max(gapError,residual);
            if(residual<.001)break;
            if(sweep===5&&residual>.01)throw Error('筋間接触が収束しません。');
          }
          reactions.fill(0);
          for(const a of sites){
            const path=m.muscles[a.j].path;
            apply(reactions,path[a.k-1].link,a.a,a.force,1-a.u);
            apply(reactions,path[a.k].link,a.b,a.force,a.u);
          }
          for(let j=0;j<104;j++){
            const o=solids[j],off=j*stride;

            if(1+.5*(o.x+o.y)>2.5)throw Error('筋腹が接触探索の上限を超えました。');
            tension[j]=o.T;minJ=min(minJ,o.minJ);error=max(error,o.error);
            contactPeak=max(contactPeak,o.pressure);fasciaPeak=max(fasciaPeak,o.fascia);
            packed[off]=o.x;packed[off+1]=o.y;packed[off+2]=o.h;
            packed[off+3]=o.pressure;packed[off+4]=o.fascia;
            packed[off+5]=endStress(o,0);packed[off+6]=endStress(o,1);
            packed[off+7]=o.stretch;packed[off+8]=o.J;packed[off+9]=o.minJ;
            packed[off+10]=active[j]*capacity[j];packed[off+11]=1000*length[j];
          }
        }
        for(let j=0;j<45;j++)out[j]+=reactions[j];
      }
      const stats=()=>({steps,minJ,error,gapError,contactPeak,fasciaPeak,bridges:neighbors.length,
        elements:solids.length*24*solids[0].sides,stations:solids.map(o=>o.stations),split:solids.map(o=>o.split)});
      return {reset,update,packed,stats,solids,neighbors,sites,reactions,get time(){return next}};
    }
    return {assemble,build,solve,evaluate,endStress,field,stride};
  }
  P.activeSolids={factory:activeSolids,...activeSolids()};
})(AltSolid.anatomy.physique);
