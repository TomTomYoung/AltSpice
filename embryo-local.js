// Local volume diagnostic on a material surface, independent of global rescaling.
// Dual surface area and area-weighted vertex normals at each of the same IDs.
(function(g){
  'use strict';
  function surface(p,f){
    const normal=new Float64Array(p.length),area=new Float64Array(p.length/3);
    for(let k=0;k<f.length;k+=3){
      const a=3*f[k],b=3*f[k+1],c=3*f[k+2];
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
      const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
      const X=y*w-z*v,Y=z*u-x*w,Z=x*v-y*u,A=Math.hypot(X,Y,Z)/6;
      for(let j=k;j<k+3;j++){
        const i=3*f[j];normal[i]+=X;normal[i+1]+=Y;normal[i+2]+=Z;
        area[f[j]]+=A;
      }
    }
    return {normal,area};
  }
  function tet(a,i,b,j,c,l,d,o){
    const u=b[j]-a[i],v=b[j+1]-a[i+1],w=b[j+2]-a[i+2];
    const x=c[l]-a[i],y=c[l+1]-a[i+1],z=c[l+2]-a[i+2];
    const X=d[o]-a[i],Y=d[o+1]-a[i+1],Z=d[o+2]-a[i+2];
    return ((v*z-w*y)*X+(w*x-u*z)*Y+(u*y-v*x)*Z)/6;
  }
  // A diagnostic skin 1 µm thick at 240 min. Each shared quad uses the same
  // diagonal, chosen by ID. Positive sign follows the model's inward winding.
  function layer(p,f,material,blend=2){
    const {normal,area}=surface(p,f),q=new Float64Array(p.length);
    for(let j=0;j<p.length;j+=3){
      // Material direction (weight 2) stabilizes the inset at a sharp fold.
      const L=Math.hypot(normal[j],normal[j+1],normal[j+2]);
      for(let k=j;k<j+3;k++)normal[k]=normal[k]/L-blend*material[k];
      const r=1/Math.hypot(normal[j],normal[j+1],normal[j+2]);
      for(let k=j;k<j+3;k++)q[k]=p[k]+normal[k]*r;
    }
    const values=new Float64Array(f.length/3);
    let inverted=0;
    for(let k=0;k<f.length;k+=3){
      let i=3*f[k],j=3*f[k+1],l=3*f[k+2],sg=1;
      if(i>j){[i,j]=[j,i];sg=-sg;}
      if(j>l){[j,l]=[l,j];sg=-sg;}
      if(i>j){[i,j]=[j,i];sg=-sg;}
      const a=sg*tet(p,i,p,j,p,l,q,l),b=sg*tet(p,i,p,j,q,l,q,j),c=sg*tet(p,i,q,i,q,j,q,l);
      inverted+=(a<=0)+(b<=0)+(c<=0);
      values[k/3]=a+b+c;
    }
    return {area,values,inverted};
  }
  function inspect(p,f,ref,material){
    const {values,inverted}=layer(p,f,material);
    let min=Infinity,max=-Infinity,sum=0,negative=0;
    for(let i=0;i<values.length;i++){
      const ratio=values[i]/ref.values[i];
      min=Math.min(min,ratio);max=Math.max(max,ratio);
      negative+=ratio<=0;sum+=Math.abs(ratio-1);
    }
    return {min,max,meanAbs:sum/values.length,negative,inverted};
  }
  g.FlyLocal={inspect,layer};
})(globalThis);
