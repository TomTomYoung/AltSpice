// Developed view of a single material mesh. One colour scale, independent
// of frame and muscle. Lines follow the deformed fibre at each element.
(function(P){
  'use strict';
  const F=P.activeSolids;
  const scale=[ [24,57,85],[20,132,148],[68,195,168],[250,202,90],[235,98,53],[169,28,55] ];
  function ink(v){
    const x=Math.max(0,Math.min(4.999,(Math.log10(Math.max(.001,v))+3)));
    const i=Math.floor(x);
    return 'rgb('+scale[i].map((s,k)=>Math.round(s+(scale[i+1][k]-s)*(x-i))).join(',')+')';
  }
  function draw(c,o,a,offset=0,roll=.32){
    const x=a[offset],y=a[offset+1],h=a[offset+2],L=a[offset+11];
    const {out,fibres}=F.field(o,L,a[offset+10],x,y,h);
    const ctx=c.getContext('2d'),W=c.width,H=c.height;
    ctx.fillStyle='#10293f';ctx.fillRect(0,0,W,H);
    const {sides:n,stations,lp,ld,lb}=o,dh=h*o.split[0],dt=h-dh;
    const z=[0,.43*lp+dh*o.t[0].b,lp+dh,0,0,0,L-ld-dt,L-.43*ld-dt*o.t[1].b,L];
    for(let i=3;i<=5;i++)z[i]=z[2]+(z[6]-z[2])*(stations[i][0]-lp)/lb;
    const w=.815*W/Math.max(o.L,L),r=Math.min(3*w,.26*H/Math.max(o.rx,o.ry));
    const cs=Math.cos(roll),sn=Math.sin(roll);
    const xy=(u,v,t)=>[.083*W+w*t+.22*r*(u*sn+v*cs),.45*H-r*(u*cs-v*sn)+.078*r*(u*sn+v*cs)];
    const projection=stations.map(([,rx,ry,f],k)=>Array.from({length:n},(_,i)=>{
      const u=rx*(1+f*x)*Math.cos(i*2*Math.PI/n),v=ry*(1+f*y)*Math.sin(i*2*Math.PI/n);
      return [...xy(u,v,z[k]),u*sn+v*cs];
    }));
    const faces=[];
    for(let k=0;k<8;k++)for(let i=0;i<n;i++){
      const j=(i+1)%n,q=projection[k],p=projection[k+1],t=(k*n+i)*3;
      const a=q[i],b=q[j],d=p[i],e=p[j];
      faces.push({v:[a,b,e,d],depth:a[2]+b[2]+e[2]+d[2],t,k});
    }
    const line=(a,b,color,width=1.5)=>{
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
    };
    for(const {v,t,k} of faces.sort((a,b)=>a.depth-b.depth)){
      for(const [i,j,l,ix] of [[0,1,2,0],[0,2,3,1]]){
        ctx.fillStyle=ink(out[t+ix]);ctx.strokeStyle='#abd9e997';ctx.lineWidth=1;
        ctx.beginPath();for(const u of [i,j,l])ctx.lineTo(v[u][0],v[u][1]);ctx.closePath();ctx.fill();ctx.stroke();
      }
      if(k>=2&&k<6){
        const f=fibres[t-6*n+1],u=Math.min(23,.36*w*(z[k+1]-z[k]));
        const a=.25*(v[0][0]+v[1][0]+v[2][0]+v[3][0]),b=.25*(v[0][1]+v[1][1]+v[2][1]+v[3][1]);
        const slope=(f[0]*cs-f[1]*sn)*r/w,dx=u*f[2],dy=-u*slope;
        line([a-dx,b-dy],[a+dx,b+dy],'#fff7cb',2.4);
      }
    }
    ctx.font='21px system-ui,sans-serif';ctx.fillStyle='#dbf3fc';ctx.fillText('起始',17,29);
    ctx.textAlign='right';ctx.fillText('停止',W-17,29);
    ctx.textAlign='center';ctx.fillStyle='#c8e4eb';ctx.fillText('相当応力  MPa',W/2,29);
    for(let i=0;i<=100;i++){
      ctx.fillStyle=ink(10**(-3+i/20));ctx.fillRect((.07+.0085*i)*W,H-50,.0085*W+1,12);
    }
    ctx.fillStyle='#daf0ff';ctx.font='19px system-ui,sans-serif';
    for(let i=0;i<=5;i++)ctx.fillText(['0.001','0.01','0.1','1','10','100'][i],(.07+.17*i)*W,H-12);
    ctx.textAlign='left';
    return out;
  }
  P.activeView={draw,ink};
})(AltSolid.anatomy.physique);
