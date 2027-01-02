// Plane intersections are evaluated on the displayed triangles, not on a
// material ring which may have moved several segments away from the plane.
(function(g){
  function section(v,f,X,emit){
    for(let i=0;i<f.length;i+=3){
      const a=3*f[i],b=3*f[i+1],c=3*f[i+2];
      if((v[a]>X)===(v[b]>X)&&(v[b]>X)===(v[c]>X))continue;
      let Y,Z;
      for(let j=0;j<3;j++){
        const l=3*f[i+j],r=3*f[i+(j+1)%3];
        if((v[l]>X)===(v[r]>X))continue;
        const h=(X-v[l])/(v[r]-v[l]);
        const y=v[l+1]+(v[r+1]-v[l+1])*h,z=v[l+2]+(v[r+2]-v[l+2])*h;
        if(Y===undefined){Y=y;Z=z;}else emit(Y,Z,y,z);
      }
    }
  }
  function plot(a,s,u,organs){
    const X=s.late?.offset||0;
    a.lineCap='round';
    function draw(v,f,color,w){
      a.beginPath();
      section(v,f,X,(y,z,Y,Z)=>{
        if(v===s.tissue&&s.late?.gap>0&&y>0&&Math.abs(z)<s.late.gap/2)return;
        a.moveTo(z*u,-y*u);a.lineTo(Z*u,-Y*u);
      });
      a.strokeStyle=color;a.lineWidth=w;a.stroke();
    }
    draw(s.tissue,s.net.tris,'#64e7d2',1.75);
    a.fillStyle='#79cbc8';
    for(let j=0;j<s.core.length;j+=3)if(Math.abs(s.core[j]-X)<3.55&&s.skin[j/3]){
      a.beginPath();a.arc(s.core[j+2]*u,-s.core[j+1]*u,1.05,0,2*Math.PI);a.fill();
    }
    if(organs)for(const o of s.organs){
      a.globalAlpha=o.opacity;
      const color='#'+o.color.toString(16).padStart(6,'0');
      if(o.mesh)draw(o.mesh.v,o.mesh.f,color,2);
      else for(let i=1;i<o.path.length;i++){
        const p=o.path[i-1],q=o.path[i];
        if(p[0]<=X&&q[0]>X){
          const t=(X-p[0])/(q[0]-p[0]);
          a.fillStyle=color;a.beginPath();
          a.arc((p[2]+(q[2]-p[2])*t)*u,-(p[1]+(q[1]-p[1])*t)*u,Math.max(1.25,o.width*u/2),0,2*Math.PI);
          a.fill();
        }
      }
    }
    a.globalAlpha=1;
  }
  // Shared depth buffer for the two renderer backends. Crop to the bounds of
  // the organ meshes. Interpolate depth in orthographic screen coordinates.
  function render(a,s,proj,cut,clip,pr){
    const parts=s.organs.filter(o=>o.mesh&&o.opacity>0);
    if(!parts.length)return;
    const scale=Math.min(2,pr*1.5);
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    const list=parts.map(o=>{
      const {v,f}=o.mesh,p=[];
      for(let j=0;j<v.length;j+=3){
        const [x,y,d]=proj([v[j],v[j+1],v[j+2]]);
        const X=x*scale,Y=y*scale;
        left=Math.min(left,X);top=Math.min(top,Y);right=Math.max(right,X);bottom=Math.max(bottom,Y);
        p.push([X,Y,d*scale,v[j]]);
      }
      return {o,p,f};
    });
    left=Math.max(0,Math.floor(left));top=Math.max(0,Math.floor(top));
    const w=Math.min(Math.ceil(a.canvas.width*scale/pr),Math.ceil(right))-left;
    const h=Math.min(Math.ceil(a.canvas.height*scale/pr),Math.ceil(bottom))-top;
    if(w<=0||h<=0)return;
    const canvas=render.buf??=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d'),image=ctx.createImageData(w,h),pixels=image.data;
    const z=new Float32Array(w*h).fill(-Infinity);
    for(const {o,p,f} of list){
      const rgb=[o.color>>16,(o.color>>8)&255,o.color&255];
      for(let j=0;j<f.length;j+=3){
        const A=p[f[j]],B=p[f[j+1]],C=p[f[j+2]];
        const bx=B[0]-A[0],by=B[1]-A[1],bz=B[2]-A[2],cx=C[0]-A[0],cy=C[1]-A[1],cz=C[2]-A[2];
        const det=bx*cy-by*cx;
        if(Math.abs(det)<1e-8)continue;
        const nx=by*cz-bz*cy,ny=bz*cx-bx*cz;
        const l=Math.hypot(nx,ny,det);
        const diffuse=Math.max(0,Math.sign(det)*(-.36*nx-.61*ny+.70*det)/l);
        const light=.51+.58*diffuse,shine=44*diffuse**12+30*(1-Math.abs(det)/l)**2;
        const x0=Math.max(left,Math.floor(Math.min(A[0],B[0],C[0]))),x1=Math.min(left+w,Math.ceil(Math.max(A[0],B[0],C[0])));
        const y0=Math.max(top,Math.floor(Math.min(A[1],B[1],C[1]))),y1=Math.min(top+h,Math.ceil(Math.max(A[1],B[1],C[1])));
        for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
          const X=x+.5-A[0],Y=y+.5-A[1],u=(X*cy-Y*cx)/det,v=(bx*Y-by*X)/det;
          if(u<0||v<0||u+v>1)continue;
          if(cut&&A[3]+u*(B[3]-A[3])+v*(C[3]-A[3])>clip)continue;
          const idx=(y-top)*w+x-left,d=A[2]+u*bz+v*cz;
          if(d<z[idx])continue;
          z[idx]=d;
          for(let k=0;k<3;k++)pixels[4*idx+k]=rgb[k]*light+shine;
          pixels[4*idx+3]=248*o.opacity;
        }
      }
    }
    ctx.putImageData(image,0,0);a.globalAlpha=1;
    a.drawImage(canvas,left/scale,top/scale,w/scale,h/scale);
  }
  g.FlySections={plot,section,render};
})(globalThis);
