// Planar motion of prismatic parts, using their full polygon outlines and Z spans.
// Coordinates and point velocities in this module are SI. No animation phase input.
(function(root) {
  'use strict';
  const U=1/3000, gravity=9.81;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  const density={木材:680,鋼:7850,真鍮:8500};
  function properties(part, pivot=[0,0]) {
    const pts=part.points;
    let A=0,X=0,Y=0,J=0;
    for(let i=0;i<pts.length;i++){
      const a=pts[i], b=pts[(i+1)%pts.length];
      const x=U*(a[0]-pivot[0]),y=U*(a[1]-pivot[1]);
      const u=U*(b[0]-pivot[0]),v=U*(b[1]-pivot[1]),d=x*v-u*y;
      A+=d; X+=d*(x+u); Y+=d*(y+v);
      J+=d*(x*x+x*u+u*u+y*y+y*v+v*v);
    }
    const rho=density[part.material || AltLocks.palette[part.kind][0]];
    const mass=Math.abs(A)*.5*U*part.depth*rho;
    if(!(mass>0)) throw Error('質量を求められません　'+part.name);
    return {mass,x:X/(3*A),y:Y/(3*A),inertia:mass*J/(6*A)};
  }
  // Exact decomposition for orthogonal notches. For curved strips, join the
  // corresponding vertices of their two boundaries, keeping the original facets.
  function split(part){
    const pts=part.points, len=pts.length;
    if(part.strip){
      const r=[];
      for(let i=0;i<len/2-1;i++)r.push([pts[i],pts[i+1],pts[len-2-i],pts[len-1-i]]);
      return r;
    }
    let pos=false,neg=false,ortho=true;
    for(let i=0;i<len;i++){
      const [x,y]=pts[i],[u,v]=pts[(i+1)%len],[s,t]=pts[(i+2)%len];
      const z=(u-x)*(t-v)-(s-u)*(v-y);
      if(z>1e-8)pos=true;
      if(z< -1e-8)neg=true;
      if(x!==u && y!==v)ortho=false;
    }
    if(!pos || !neg)return [pts];
    if(!ortho){
      if(part.name==='木鍵の柄')return [[pts[0],pts[1],pts[6],pts[7],pts[8],pts[9]],
        [pts[1],pts[2],pts[5],pts[6]],[pts[2],pts[3],pts[4],pts[5]]];
      throw Error('輪郭の分割が必要です　'+part.name);
    }
    const Y=[...new Set(pts.map(a=>a[1]))].sort((a,b)=>a-b),out=[];
    for(let j=1;j<Y.length;j++){
      const a=Y[j-1], b=Y[j], h=(a+b)/2, X=[];
      for(let i=0;i<len;i++){
        const p=pts[i],q=pts[(i+1)%len];
        if((p[1]>h)!==(q[1]>h))X.push(p[0]);
      }
      X.sort((u,v)=>u-v);
      for(let i=0;i<X.length;i+=2)out.push([[X[i],a],[X[i+1],a],[X[i+1],b],[X[i],b]]);
    }
    return out;
  }

  function axis(name,unit='m'){
    return {name,unit,m:0,q:0,v:0,F:0,k:0,d:0,load:0,inv:0};
  }
  function body(name,x=null,y=null,rot=null,pivot=[0,0]){
    return {name,x,y,rot,pivot,mass:0,mx:0,my:0,beam:null};
  }
  function attach(b,p) {
    const m=properties(p,b.pivot);
    if(b.x)b.x.m+=m.mass;
    if(b.y)b.y.m+=m.mass;
    if(b.rot)b.rot.m+=m.inertia;
    b.mass+=m.mass;b.mx+=m.mass*m.x;b.my+=m.mass*m.y;
  }
  function collider(b,p){
    return split(p).map(ps=>({
      b,p,loZ:p.z-p.depth/2,hiZ:p.z+p.depth/2,
      v:ps.map(([x,y])=>({u:x*U,w:y*U,x:0,y:0,nx:0,ny:0})),
      x0:0,y0:0,x1:0,y1:0
    }));
  }
  function update(c){
    const b=c.b, x=b.x?.q||0,y=b.y?.q||0;
    const ang=b.rot?.q||0,co=Math.cos(ang),si=Math.sin(ang);
    const px=b.pivot[0]*U,py=b.pivot[1]*U;
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    for(const v of c.v){
      if(b.beam){
        const a=b.beam.nodes[v.idx];
        v.x=a.x+x;v.y=a.y+v.offset;
      }else if(ang!==0){
        v.x=px+co*(v.u-px)-si*(v.w-py);
        v.y=py+si*(v.u-px)+co*(v.w-py);
      }else {v.x=v.u+x;v.y=v.w+y;}
      x0=Math.min(v.x,x0);x1=Math.max(v.x,x1);
      y0=Math.min(v.y,y0);y1=Math.max(v.y,y1);
    }
    c.x0=x0;c.x1=x1;c.y0=y0;c.y1=y1;
    if(!c.normals || b.rot || b.beam){
      for(let i=0;i<c.v.length;i++){
        const v=c.v[i],w=c.v[(i+1)%c.v.length];
        const dx=w.x-v.x,dy=w.y-v.y,h=Math.sqrt(dx*dx+dy*dy);
        v.nx=dy/h;v.ny=-dx/h;
      }
      c.normals=true;
    }
  }
  // Separating axes of both polygons. Clip the support features along their
  // tangent to locate a point on the actual overlap rather than on an infinite face.
  function sat(a,b,margin){
    if(a.x0>b.x1+margin||b.x0>a.x1+margin||a.y0>b.y1+margin||b.y0>a.y1+margin)return;
    let gap=-Infinity,nx,ny,plane;
    for(let k=0;k<2;k++)for(const v of (k?a:b).v){
      const x=v.nx,y=v.ny;
      let al=Infinity,ar=-Infinity,bl=Infinity,br=-Infinity;
      for(const z of a.v){
        const s=z.x*x+z.y*y;al=Math.min(al,s);ar=Math.max(ar,s);
      }
      for(const z of b.v){
        const s=z.x*x+z.y*y;bl=Math.min(bl,s);br=Math.max(br,s);
      }
      const g=bl-ar,h=al-br;
      if(g>margin || h>margin)return;
      if(g>gap){gap=g;nx=x;ny=y;plane=(ar+bl)/2;}
      if(h>gap){gap=h;nx=-x;ny=-y;plane=-(br+al)/2;}
    }
    let l=-Infinity,r=Infinity;
    for(let j=0;j<2;j++){
      let s=Infinity,t=-Infinity;
      for(const v of (j?b:a).v){
        if(Math.abs(v.x*nx+v.y*ny-plane-(j?.5:-.5)*gap)>1e-8)continue;
        const z=v.y*nx-v.x*ny;
        s=Math.min(s,z);t=Math.max(t,z);
      }
      l=Math.max(l,s);r=Math.min(r,t);
    }
    const center=l>r ? (()=>{
      // For a vertex versus a tilted edge, project the vertex onto the face.
      const vertex=(c,offset)=>{
        let min=Infinity,max=-Infinity;
        for(const v of c.v)if(Math.abs(v.x*nx+v.y*ny-plane-offset)<1e-8){
          const z=v.y*nx-v.x*ny;min=Math.min(min,z);max=Math.max(max,z);
        }
        return [max-min,(max+min)*.5];
      };
      const s=vertex(a,-gap/2),t=vertex(b,gap/2);
      return s[0]<t[0]?s[1]:t[1];
    })():(l+r)*.5;
    return {gap,nx,ny,x:nx*plane-ny*center,y:ny*plane+nx*center};
  }
  // Contact Jacobian, including the moving spring roots. Shared coordinates
  // cancel for internal contacts on the same translating assembly.
  function jacobian(c,a,b) {
    const terms=[];
    function add(q,dx,dy){
      if(!q)return;
      let row=terms.find(t=>t.q===q);
      if(!row){row={q,n:0,t:0};terms.push(row);}
      row.n+=dx*c.nx+dy*c.ny;
      row.t+=dy*c.nx-dx*c.ny;
    }
    for(const [collider,sg] of [[a,-1],[b,1]]){
      const s=collider.b;
      add(s.x,sg,0);add(s.y,0,sg);
      if(s.rot)add(s.rot,sg*(s.pivot[1]*U-c.y),sg*(c.x-s.pivot[0]*U));
      if(s.beam){
        const i=collider.v[0].idx,p=s.beam.nodes[i],v=s.beam.nodes[i+1];
        const u=clamp((c.x-p.x-s.x.q)/(v.x-p.x),0,1);
        add(s.beam.axis,sg*(p.dx+(v.dx-p.dx)*u),sg*(p.dy+(v.dy-p.dy)*u));
      }
    }
    return terms;
  }
  const dot=(row,key)=>{
    let v=0;
    for(const t of row)v+=t[key]*t.q.v;
    return v;
  };
  function weight(row,key){
    let d=0;
    for(const t of row)d+=t[key]*t[key]*t.q.inv;
    return d;
  }
  function impulse(row,key,v){
    for(const t of row)t.q.v+=v*t.q.inv*t[key];
  }
  function world(axes,shapes,beams,mu,dt,iterations) {
    const pairs=[],dynamic=[];
    for(let i=0;i<shapes.length;i++){
      const a=shapes[i];
      if(a.b.x||a.b.y||a.b.rot)dynamic.push(a);
      update(a);
      for(let j=0;j<i;j++){
        const b=shapes[j];
        if(a.b===b.b||Math.min(a.hiZ,b.hiZ)<=Math.max(a.loZ,b.loZ))continue;
        if(!(a.b.x||a.b.y||a.b.rot||b.b.x||b.b.y||b.b.rot))continue;
        pairs.push([a,b]);
      }
    }
    if(axes.some(q=>!(q.m>0)))throw Error('可動部に質量がありません');
    const margin=.00055;
    function step(){
      for(const s of beams)s.update();
      for(const c of dynamic)update(c);
      for(const q of axes){
        // Implicit spring and damping. Prescribed input is a limited force, never a coordinate.
        q.inv=1/(q.m+dt*(q.d+dt*q.k));
        q.v=(q.v*q.m+dt*(q.F-q.k*q.q))*q.inv;
        q.drag=0;
      }
      let penetration=0, worst='';
      const contacts=[];
      for(const [a,b] of pairs){
        const c=sat(a,b,margin);
        if(!c)continue;
        if(-c.gap>penetration){penetration=-c.gap;worst=a.p.name+' × '+b.p.name;}
        const row=jacobian(c,a,b),w=weight(row,'n');
        if(w<1e-13)continue;
        const target=-(c.gap<0?.32:1)*c.gap/dt;
        if(c.gap>1e-8 && dot(row,'n')>target+.25)continue;
        let coupling=0;
        for(const j of row)coupling+=j.q.inv*j.n*j.t;
        contacts.push({...c,row,w,coupling,wt:weight(row,'t'),target,normal:0,tangent:0,a:a.p.name,b:b.p.name});
      }
      for(let k=0;k<iterations;k++){
        let change=0;
        for(const q of axes){
          if(!q.load)continue;
          const limit=mu*q.load*dt;
          const drag=clamp(q.drag-q.v/q.inv,-limit,limit);
          q.v+=(drag-q.drag)*q.inv;
          change=Math.max(change,Math.abs(drag-q.drag));q.drag=drag;
        }
        for(const c of contacts){
          // Solve the 2x2 normal/tangent block together. A single-axis
          // projection can converge very slowly for a thin flexible member.
          const {row,w,wt,coupling:b}=c;
          const rhs=c.target-dot(row,'n')+w*c.normal+b*c.tangent;
          const tang=-dot(row,'t')+b*c.normal+wt*c.tangent;
          let next=0,ft=0;
          if(rhs>0){
            const det=w*wt-b*b;
            if(det>1e-12*w*wt){
              next=(rhs*wt-tang*b)/det;
              ft=(tang*w-rhs*b)/det;
            }else next=-1;
            if(next<0 || Math.abs(ft)>mu*next){
              const side=mu*Math.sign(tang*w-rhs*b);
              const denom=w+b*side;
              if(denom>1e-10*w){
                next=rhs/denom;
                ft=side*next;
              }else{
                next=Math.max(0,(rhs-b*c.tangent)/w);
                ft=wt>1e-14?clamp((tang-b*next)/wt,-mu*next,mu*next):0;
              }
            }
          }
          const dn=next-c.normal,df=ft-c.tangent;
          if(dn!==0)impulse(row,'n',dn);
          if(df!==0)impulse(row,'t',df);
          c.normal=next;c.tangent=ft;
          change=Math.max(change,Math.abs(dn),Math.abs(df));
        }
        if(k>1 && change<1e-12)break;
      }
      let loss=0,normal=0,friction=0,residual=0,major;
      for(const c of contacts){
        residual=Math.max(residual,c.target-dot(c.row,'n'));
        if(!c.normal)continue;
        if(!major||major.normal<c.normal)major=c;
        normal+=c.normal;friction+=Math.abs(c.tangent);
        loss+=Math.max(0,-c.tangent*dot(c.row,'t'));
      }
      for(const q of axes){
        loss+=Math.max(0,-q.drag*q.v);
        q.q+=q.v*dt;
        if(!Number.isFinite(q.q))throw Error('積分値が収束しません');
      }
      return {penetration,worst,loss,normal,friction,residual,major,contacts};
    }
    return {step,pairs};
  }
  root.LockContact={U,gravity,clamp,axis,body,properties,attach,collider,world,sat,update};
})(globalThis);
