// Planar strip. Geometry: mm. E: N/mm². Torque: N mm. Energy: mJ. Polar inertia: kg m².
(function (root) {
  'use strict';
  const positive = v => Number.isFinite(v) && v > 0;
  function spec(kind, {scale = 1, b, t, E = 190000} = {}) {
    const hair = kind === 'hair';
    if (!hair && kind !== 'main') throw new RangeError('spring kind');
    b ??= hair ? .22 : .67;
    t ??= .144 * scale;
    // A thinner strip shares the same equilibrium only on the contact-free branch.
    if (![t,scale,b,E].every(positive) || (hair ? t > .144 * scale : t !== .144 * scale))
      throw new RangeError('Thickness outside reference geometry. Recompute contact first.');
    const [inner,outer,arbor,wall] = (hair ? [.76,4.7,.68,5.8] : [.78,4.33,.68,4.55]).map(x=>x*scale);
    return Object.freeze({kind,scale,inner,outer,arbor,wall,b,t,E,turns:4,zero:hair?44:0,
      EI:E*b*t**3/12, factor:E/190000*(b/(hair ? .22 : .67))*(t/.144)**3/scale});
  }
  function offset(points, t) {
    const left=[], right=[];
    points.forEach(([x,y],i)=>{
      const [a,b]=points[Math.max(0,i-1)], [c,d]=points[Math.min(points.length-1,i+1)];
      const m=t/(2*Math.hypot(c-a,d-b));
      left.push([x-m*(d-b),y+m*(c-a)]);
      right.push([x+m*(d-b),y-m*(c-a)]);
    });
    return [...right,...left.reverse()];
  }
  // ≤384 contour vertices for the solid editor. Retain both end sections.
  function neutral(s, segments=180) {
    if (!Number.isInteger(segments) || segments<80 || segments>191) throw new RangeError('CAD sampling');
    return offset(Array.from({length:segments+1},(_,j)=>{
      const a=j/segments*2*Math.PI*s.turns, r=s.inner+(s.outer-s.inner)*j/segments;
      return [r*Math.cos(a),r*Math.sin(a)];
    }),s.t);
  }
  function polar(points, height, [cx,cy]=[0,0], density=7800) {
    if (!positive(height) || !positive(density)) throw new RangeError('density or height');
    let sum=0, [a,b]=points.at(-1);a-=cx;b-=cy;
    for(const [x,y] of points) {
      const c=x-cx,d=y-cy;
      sum+=(a*d-c*b)*(a*a+a*c+c*c+b*b+b*d+d*d);
      a=c;b=d;
    }
    return Math.abs(sum)*height*density*1e-15/12;
  }
  function bind(s, table) {
    if (table.kind !== s.kind || table.t.length!==89 || table.pts.length!==89 ||
        Math.abs(table.B*s.factor*s.scale-s.EI)>1e-6*Math.max(1,s.EI))
      throw new RangeError('Spring table mismatch');
    function interpolate(q, read) {
      let x=q*20+s.zero;
      if (!Number.isFinite(x) || x < -1e-9 || x > 88+1e-9) throw new RangeError('Angle outside spring table: '+q);
      x=Math.max(0,Math.min(88,x));
      const i=Math.min(87,Math.floor(x));
      return read(i,x-i);
    }
    const scalar=(v,q)=>interpolate(q,(i,r)=>s.factor*((1-r)*v[i]+r*v[i+1]));
    const center=q=>interpolate(q,(i,r)=>{
      const a=table.pts[i],b=table.pts[i+1];
      const coord=j=>((1-r)*a[j]+r*b[j])*s.scale/1e5;
      return Array.from({length:a.length/2},(_,j)=>[coord(2*j),coord(2*j+1)]);
    });
    return Object.freeze({s,k:table.k*s.factor,torque:q=>scalar(table.t,q),energy:q=>scalar(table.u,q),
      center,profile:q=>offset(center(q),s.t)});
  }
  const api = Object.freeze({spec,neutral,bind,polar});
  root.AltSpring = api;
  if (root.AltSolid) root.AltSolid.spring = api;
  if (typeof module==='object' && module.exports) module.exports=api;
})(globalThis);
