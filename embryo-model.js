// AltSpice | fixed-reference early fly embryo, distance in µm and time in min.
(function (g) {
  'use strict';
  const R = g.FlyReference, N = 6078, A = 250, B = 85, TAU = Math.PI * 2;
  const {sin, cos, exp, sqrt, abs, max, min, floor, round, hypot} = Math;
  const lerp = (x,y,f) => x+(y-x)*f;
  const clamp = (f,lo=0,hi=1) => max(lo,min(hi,f));
  function ramp(t,a,b) { const f=clamp((t-a)/(b-a)); return f*f*(3-2*f); }
  function sample(a,i) {
    i=clamp(i,0,a.length-1);
    return lerp(a[floor(i)],a[min(a.length-1,floor(i)+1)],i-floor(i));
  }
  const norm = a => a.map(x=>x/Math.max(...a));
  const bcd=norm(R.bcd), eve=norm(R.eve), rna=norm(R.rna);
  // Fixed exon alignment to P06602. No sequence editing, search or gene design.
  function referenceProduct(){
    const seq=R.dna, exon=seq.slice(4831,4970)+seq.slice(5041,6208);
    const aa='FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
    let peptide='';
    for(let i=0;i+2<exon.length;i+=3){
      let code=0;
      for(let j=0;j<3;j++) code=4*code+'TCAG'.indexOf(exon[i+j]);
      if(aa[code]==='*') break;
      peptide+=aa[code];
    }
    if(seq.length!==R.end-R.start+1 || peptide.length!==376 || !peptide.startsWith('MHGYRTYNME'))
      throw Error('参照配列が一致しません。');
    const bp=seq.slice(4731,6208).length;
    return {peptide, bp, gc:seq.match(/[GC]/g).length/seq.length, delay:bp/1540+peptide.length/(5*60)};
  }
  const product=referenceProduct();
  // Distinct from TFData: Bicoid diffusion, source and first-order loss in 101 bins.
  function chemistry(D=210){
    const frames=[], dt=0.025, dx=5;
    if(!(D>=0&&D<=400)) throw Error('D outside stable range');
    let u=new Float64Array(101), next=u.slice(), p=new Float64Array(rna.length);
    for(let k=0;k<=240*40;k++){
      if(k%10===0) frames.push({b:u.slice(),p:p.slice()});
      const time=k*dt, delayed=time-product.delay;
      const gate=ramp(delayed,120,148)*(1-ramp(delayed,165,184));
      for(let i=0;i<=100;i++){
        const lap=(u[i?i-1:1]+u[i<100?i+1:99]-2*u[i])/(dx*dx);
        const source=.097*exp(-.5*((i-3)/3.8)**2)*(1-ramp(time,134,180));
        next[i]=u[i]+dt*(D*lap+source-u[i]/45);
        // T6 is a spatial template, not a time course. No extrapolation to stripe 1.
        if(i<rna.length)p[i]+=dt*((gate*rna[i])-p[i])/8;
      }
      [u,next]=[next,u];
    }
    return frames;
  }
  // A staggered ellipsoid lattice with near-equal meridian spacing. Adjacent
  // rings are joined by advancing their two azimuths (including the seam).
  function surface(){
    const arc=[0], steps=2400, nr=82;
    for(let i=1;i<=steps;i++){
      const u=Math.PI*(i-.5)/steps;
      arc[i]=arc[i-1]+Math.PI/steps*hypot(A*sin(u),B*cos(u));
    }
    const alpha=[0]; let j=1;
    for(let i=1;i<nr;i++){
      const d=arc[steps]*i/nr;
      while(arc[j]<d) j++;
      alpha.push(Math.PI*(j-1+(d-arc[j-1])/(arc[j]-arc[j-1]))/steps);
    }
    alpha.push(Math.PI);
    const sum=alpha.reduce((s,u)=>s+sin(u),0), rings=[], pos=[], normal=[], tris=[];
    let count=0, base=0;
    alpha.forEach((u,r)=>{
      count+=sin(u)*(N-2)/sum;
      const n=r===0||r===nr?1:round(count)-base;
      if(r!==0&&r!==nr)base+=n;
      const ids=[], off=r%2*.5;
      for(let k=0;k<n;k++){
        const v=TAU*(k+off)/n, x=-cos(u), y=-sin(u)*cos(v), z=sin(u)*sin(v);
        ids.push(pos.length/3);
        pos.push(x*A,y*B,z*B);
        const l=hypot(x/A,y/B,z/B);
        normal.push(x/A/l,y/B/l,z/B/l);
      }
      rings.push({ids,off,u});
    });
    for(let r=1;r<=nr;r++){
      const a=rings[r-1], b=rings[r], m=a.ids.length,n=b.ids.length;
      const ia=i=>a.ids[i%m], ib=i=>b.ids[i%n];
      let i=0,j=0;
      while(i<m||j<n){
        if(j===n||(i<m&&(i+.5+a.off)/m<=(j+.5+b.off)/n)){
          if(m>1)tris.push(ia(i),ia(i+1),ib(j));
          i++;
        } else {
          if(n>1)tris.push(ia(i),ib(j+1),ib(j));
          j++;
        }
      }
    }
    const byEdge=new Map(), pairs=[], adj=Array.from({length:N},()=>[]);
    for(let f=0;f<tris.length;f+=3)for(let k=0;k<3;k++){
      const a=tris[f+k],b=tris[f+(k+1)%3],key=min(a,b)*N+max(a,b);
      if(byEdge.has(key)){
        pairs.push(byEdge.get(key),f/3,a,b); adj[a].push(b);adj[b].push(a);
        byEdge.delete(key);
      }else byEdge.set(key,f/3);
    }
    if(pos.length!==3*N||byEdge.size||tris.length!==6*N-12)throw Error('surface topology');
    return {pos:Float32Array.from(pos),normal:Float32Array.from(normal),
      tris:Uint16Array.from(tris),pairs:Uint16Array.from(pairs),adj,rings};
  }
  const starts=[0,8,16,24,32,40,47,54,61,68,77,87,99,120];
  const counts=starts.map((_,i)=>i<9 ? 2**i : Math.ceil(N/(2**(13-i))));
  // Retain each parent-child path when the user seeks in either direction.
  // Split the cortical destinations recursively, keeping only prospective cortical nuclei.
  function lineage(mesh){
    const levels=counts.map(()=>[]), p=mesh.pos;
    const ends=counts.map(n=>new Int32Array(n+1));
    for(let i=0;i<=N;i++)ends[13][i]=i;
    for(let l=12;l>=0;l--) for(let i=0;i<=counts[l];i++){
      ends[l][i]=ends[l+1][round(i*counts[l+1]/counts[l])];
    }
    function split(ids,level,parent){
      const n=ids.length,center=[0,0,0],lo=[A,A,A],hi=[-A,-A,-A];
      for(const id of ids)for(let j=0;j<3;j++){
        const x=p[id*3+j];center[j]+=x/n;lo[j]=min(lo[j],x);hi[j]=max(hi[j],x);
      }
      const here=levels[level].push({center,parent,id:ids[0]})-1;
      if(n===1&&level===13)return;
      let ax=0;
      for(let j=1;j<3;j++)if(hi[j]-lo[j]>hi[ax]-lo[ax])ax=j;
      ids.sort((a,b)=>p[3*a+ax]-p[3*b+ax]);
      const first=levels[level+1].length;
      const chunk=ends[level+1][first+1]-ends[level+1][first];
      split(ids.slice(0,chunk),level+1,here);
      if(n>chunk)split(ids.slice(chunk),level+1,here);
    }
    split(Array.from({length:N},(_,i)=>i),0,0);
    return levels;
  }
  // Overdamped advection in a prescribed expanding field, then cortical capture.
  function nuclei(mesh){
    const lv=lineage(mesh), frames=[]; let xyz,level=-1;
    for(let k=0;k<=512;k++){
      const t=k/4;
      if(t===starts[level+1]){
        const old=xyz;
        level++;
        xyz=new Float32Array(lv[level].length*3);
        lv[level].forEach(({parent},i)=>{
          if(old) xyz.set(old.subarray(3*parent,3*parent+3),3*i);
          else xyz[0]=-28;
        });
      }
      const L=lv[level], cortical=ramp(t,44,70), spread=ramp(t,0,62);
      frames.push({xyz:xyz.slice(),level});
      for(let i=0;i<L.length;i++){
        const c=L[i].center, l=hypot(c[0]/A,c[1]/B,c[2]/B)||1;
        for(let j=0;j<3;j++){
          const reach=j===0?.09+.78*spread:.09+.36*spread;
          const attract=lerp(c[j]*reach-(j===0?28*(1-spread):0),c[j]/l,cortical);
          const tau=level>=9?1.12:2.4;
          xyz[i*3+j]+=(attract-xyz[i*3+j])*(1-exp(-.25/tau));
        }
      }
    }
    return {frames,order:lv[13].map(x=>x.id)};
  }
  function cellular(t){
    const age=max(0,t-120);
    return min(35,.2*min(30,age)+1.2*max(0,age-30));
  }
  // 3-D elastic graph. Linear superposition lets the ventral load be
  // adjusted without recomputing the other two independent load systems.
  function elastic(mesh){
    const modes=Array.from({length:3},()=>new Float32Array(N*3)), {pos,normal,adj}=mesh;
    const gauss=x=>exp(-x*x*.5);
    for(let i=0;i<N;i++){
      const k=i*3,x=pos[k]/A,y=pos[k+1]/B,z=pos[k+2]/B;
      const a=Math.atan2(z,-y), taper=(1-ramp(abs(x),.52,.85));
      const radial=-49*gauss(a/.235)*taper, tang=-28*a*gauss(a/.50)*taper;
      modes[0][k+1]=-cos(a)*radial+sin(a)*tang;
      modes[0][k+2]=sin(a)*radial+cos(a)*tang;
      const head=-18*gauss((x+.34+.06*y)/.046)*(1-ramp(y,.32,.88));
      for(let d=0;d<3;d++)modes[1][k+d]=head*normal[k+d];
      const flow=32*gauss((x-.32)/.46);
      modes[2][k]=-flow*y;
      modes[2][k+1]=flow*x*B/A;
    }
    const frames=[], u=new Float32Array(3*N), v=u.slice(), du=u.slice(), dv=u.slice();
    for(let step=0;step<=240;step++){
      if(step%4===0)frames.push([u.slice(),v.slice()]);
      const t=step*.25;
      const w0=.19*ramp(t,0,7)+.81*ramp(t,6,16);
      const w1=ramp(t,1,12)*(1-.77*ramp(t,24,55)),w2=ramp(t,6,60);
      for(let i=0;i<N;i++){
        const ns=adj[i];
        for(let j=0;j<3;j++){
          const k=i*3+j;
          let l=0,m=0;
          for(let h=0;h<ns.length;h++){const z=3*ns[h]+j;l+=u[z];m+=v[z];}
          du[k]=.25*(modes[0][k]*w0-u[k]+1.85*(l/ns.length-u[k]));
          dv[k]=.25*(modes[1][k]*w1+modes[2][k]*w2-v[k]+1.85*(m/ns.length-v[k]));
        }
      }
      for(let k=0;k<u.length;k++){u[k]+=du[k];v[k]+=dv[k];}
    }
    return frames;
  }
  function build(){
    const mesh=surface(), early=nuclei(mesh), mech=elastic(mesh);
    let D=210, chem=chemistry(D);
    const tissue=mesh.pos.slice(), core=tissue.slice(), b=new Float32Array(101),e=new Float32Array(rna.length);
    function state(t,force=1,diff=210){
      t=clamp(t,0,240);force=clamp(force,0,1.1);
      if(diff!==D){chem=chemistry(diff);D=diff;}
      const ci=floor(t*4), frac=t*4-ci, ca=chem[ci], cb=chem[min(ci+1,960)];
      for(let i=0;i<=100;i++){b[i]=lerp(ca.b[i],cb.b[i],frac);if(i<rna.length)e[i]=t<=120+product.delay?0:lerp(ca.p[i],cb.p[i],frac);}
      const ef=early.frames[min(512,ci)], en=early.frames[min(512,ci+1)];
      const s=max(0,t-180), m=mech[floor(s)],n=mech[min(60,floor(s)+1)],f=s-floor(s);
      const h=cellular(t),depth=3.5+h*.22;
      let inv=0;
      for(let k=0;k<tissue.length;k++){
        const inward=force*lerp(m[0][k],n[0][k],f);
        if(k%3===1)inv=max(inv,inward);
        tissue[k]=mesh.pos[k]+inward+lerp(m[1][k],n[1][k],f);
        core[k]=tissue[k]-mesh.normal[k]*depth;
      }
      const count=ef.xyz.length/3;
      if(t<128){
        for(let i=0;i<count;i++)for(let j=0;j<3;j++){
          const id=ef.level===13?early.order[i]:i, k=id*3+j;
          let x=ef.xyz[3*i+j];
          if(ef.level===en.level)x=lerp(x,en.xyz[3*i+j],frac);
          const r=hypot(ef.xyz[3*i]/A,ef.xyz[3*i+1]/B,ef.xyz[3*i+2]/B);
          core[k]=lerp(x*(1-ramp(t,55,70)*r*depth/B),core[k],ramp(t,120,128));
        }
      }
      return {t,level:ef.level+1,count,inv,h,force,D,tissue,core,b,e};
    }
    return {mesh,state};
  }
  g.FlyModel={A,B,N,build,product,starts,counts,sample,ramp,clamp,cellular,eve,rna,bcd};
})(globalThis);
