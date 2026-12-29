// Convex contact for two rotors on parallel fixed axes. Consistent length units.
(function(root) {
  'use strict';
  function polygon(points,[x,y]) {
    if (!Number.isFinite(x)||!Number.isFinite(y)||points.length<3) throw new RangeError('Convex polygon required');
    let sign=0;
    const verts=points.map(([a,b],i)=>{
      const [u,v]=points[(i+1)%points.length],[c,d]=points[(i+2)%points.length];
      const h=Math.hypot(u-a,v-b),cross=(u-a)*(d-b)-(v-b)*(c-a);
      if (!(h>0 && Number.isFinite(h))) throw new RangeError('Invalid edge');
      if (Math.abs(cross)>1e-13) {
        const s=Math.sign(cross);
        if (sign && s!==sign) throw new RangeError('Convex polygon required');
        sign=s;
      }
      return {a:a-x,b:b-y,u:(v-b)/h,v:(a-u)/h,x:a,y:b,n:0,m:0};
    });
    if(!sign)throw new RangeError('Zero area');
    for(const v of verts){
      v.u*=sign;v.v*=sign;
      if (verts.some(p=>(p.a-v.a)*v.u+(p.b-v.b)*v.v>1e-10))
        throw new RangeError('Self-intersecting or non-convex polygon');
    }
    return move({verts,x,y},0);
  }
  function move(body,angle) {
    const c=Math.cos(angle),s=Math.sin(angle);
    for(const p of body.verts){
      p.x=body.x+c*p.a-s*p.b;p.y=body.y+s*p.a+c*p.b;
      p.n=c*p.u-s*p.v;p.m=s*p.u+c*p.v;
    }
    return body;
  }
  // Test both polygons' outward face normals, retaining the least penetration.
  // At a flat tie the midpoint of the incident support is used.
  function detect(A,B,tolerance=0) {
    let gap=-Infinity,n=0,m=0,x=0,y=0;
    for(let side=0;side<2;side++){
      const ref=side?B:A,incident=side?A:B,sign=side?-1:1;
      for(const p of ref.verts){
        let min=Infinity,px=0,py=0;
        for(const q of incident.verts){
          const d=(q.x-p.x)*p.n+(q.y-p.y)*p.m;
          if(d<min-1e-13){min=d;px=q.x;py=q.y}
          else if(Math.abs(d-min)<=1e-13){px=(px+q.x)*.5;py=(py+q.y)*.5}
        }
        if(min>tolerance)return null;
        if(min>gap){gap=min;n=sign*p.n;m=sign*p.m;x=px;y=py}
      }
    }
    return contact(A,B,gap,n,m,x,y);
  }
  function contact(A,B,gap,n,m,x,y) {
    return {gap,n,m,x,y,a:(y-A.y)*n-(x-A.x)*m,b:(x-B.x)*m-(y-B.y)*n};
  }
  // Apply a frictionless perfectly inelastic normal impulse. Use the same
  // inverse-inertia metric to correct interpenetration, without restitution.
  function resolve(c,i,j,q,v,I) {
    if(i===j || !(I[i]>0 && I[j]>0 && Number.isFinite(I[i]) && Number.isFinite(I[j])))
      throw new RangeError('Two finite positive inertias required');
    const {a,b,gap}=c;
    const w=a*a/I[i]+b*b/I[j];
    if(!(w>0) || gap>0)return 0;
    q[i]-=a/I[i]*(gap/w);q[j]-=b/I[j]*(gap/w);
    const speed=a*v[i]+b*v[j];
    const impulse=Math.max(0,-speed/w);
    v[i]+=a/I[i]*impulse;v[j]+=b/I[j]*impulse;
    return impulse;
  }
  const api={polygon,move,detect,resolve,contact};
  if(root.AltSolid)root.AltSolid.rotorContact=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
