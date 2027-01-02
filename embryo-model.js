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
  // Axisymmetric incompressible trial flow. psi = a X r^2 (1-X^2-r^2)
  // in scaled ellipsoid coordinates. Momentum of this mode relaxes with drag.
  function disperse(p,cut){
    const head=new Int32Array(4096),next=new Int32Array(p.length/3);
    const id=(x,y,z)=>((x*73^y*271^z*503)&4095);
    for(let i=0;i<p.length;i+=3){
      const a=floor(p[i]/cut),b=floor(p[i+1]/cut),c=floor(p[i+2]/cut);
      for(let l=a-1;l<=a+1;l++)for(let m=b-1;m<=b+1;m++)for(let n=c-1;n<=c+1;n++){
        for(let h=head[id(l,m,n)];h;h=next[h-1]){
          const j=(h-1)*3,dx=p[i]-p[j],dy=p[i+1]-p[j+1],dz=p[i+2]-p[j+2];
          const dd=dx*dx+dy*dy+dz*dz;
          if(dd>=cut*cut||dd<1e-10)continue;
          const k=.28*(cut/sqrt(dd)-1);
          p[i]+=dx*k;p[i+1]+=dy*k;p[i+2]+=dz*k;
          p[j]-=dx*k;p[j+1]-=dy*k;p[j+2]-=dz*k;
        }
      }
      const cell=id(a,b,c);next[i/3]=head[cell];head[cell]=i/3+1;
    }
  }
  function nuclei(mesh,flow=1){
    const lv=lineage(mesh),frames=[];
    let xyz,level=-1,a=0;
    for(let k=0;k<=512;k++){
      const t=k/4;
      if(t===starts[level+1]){
        const old=xyz;level++;xyz=new Float32Array(lv[level].length*3);
        lv[level].forEach(({parent},i)=>{
          if(old)xyz.set(old.subarray(3*parent,3*parent+3),3*i);
          else xyz[0]=-28;
        });
      }
      const L=lv[level],cortex=ramp(t,44,71),spread=ramp(t,0,62);
      const period=(starts[level+1]||180)-starts[level],cycle=(t-starts[level])/period;
      a+=.25*(.026*flow*(1-cortex)*sin(TAU*cycle)-a)/.94;
      frames.push({xyz:xyz.slice(),level,a});
      if(k===512)break;
      for(let i=0;i<L.length;i++){
        const c=L[i].center,l=hypot(c[0]/A,c[1]/B,c[2]/B)||1;
        const j=i*3,X=xyz[j]/A,Y=xyz[j+1]/B,Z=xyz[j+2]/B,r2=Y*Y+Z*Z;
        const dv=1-3*X*X-r2;
        xyz[j]+=.5*A*a*X*(1-X*X-2*r2);
        xyz[j+1]-=.25*B*a*Y*dv;xyz[j+2]-=.25*B*a*Z*dv;
        for(let m=0;m<3;m++){
          const reach=m===0?.09+.78*spread:.09+.36*spread;
          const dest=lerp(c[m]*reach-(m===0?28*(1-spread):0),c[m]/l,cortex);
          xyz[j+m]+=(dest-xyz[j+m])*(1-exp(-.25/(level>=9?1.45:3.65)));
        }
      }
      if(cycle<.55||k%4===0)disperse(xyz,level<9?10:6.1);
      for(let j=0;j<xyz.length;j+=3){
        const r=hypot(xyz[j]/A,xyz[j+1]/B,xyz[j+2]/B);
        if(r>1){xyz[j]/=r;xyz[j+1]/=r;xyz[j+2]/=r;}
      }
    }
    // Transfer the actual terminal tangential displacements onto the cortex.
    const ids=lv[13].map(n=>n.id), base=mesh.pos.slice(),capacity=new Float32Array(N);
    for(let i=0;i<N;i++){
      const j=ids[i]*3,l=3*i, x=xyz[l],y=xyz[l+1],z=xyz[l+2],r=hypot(x/A,y/B,z/B)||1;
      base[j]=x/r;base[j+1]=y/r;base[j+2]=z/r;
    }
    for(let i=0;i<N;i++){
      let size=0,ref=0;
      for(const f of mesh.adj[i]){
        for(let j=0;j<3;j++){
          size+=(base[i*3+j]-base[f*3+j])**2;
          ref+=(mesh.pos[i*3+j]-mesh.pos[f*3+j])**2;
        }
      }
      capacity[i]=clamp(sqrt(ref/size),.8,1.2);
    }
    return {frames,base,capacity,ids};
  }
  // Bcd transport includes normalized uptake by the evolving nuclear distribution.
  function chemistry(early,D,refB){
    if(!(D>=50&&D<=400))throw RangeError('D');
    const frames=[], dt=.025, dx=5;
    let u=new Float64Array(101),next=u.slice(),p=new Float64Array(58);
    const den=new Float64Array(101), signal=new Float64Array(58),target=signal.slice();
    let frozen=null;
    for(let k=0;k<=9600;k++){
      const t=k*dt,flow=early.frames[min(512,floor(k/10))];
      if(k%40===0&&k<=5120){
        den.fill(0);
        for(let j=0;j<flow.xyz.length;j+=3){
          const bin=clamp(50+flow.xyz[j]/5,0,100);
          for(let m=max(0,round(bin)-4);m<=min(100,round(bin)+4);m++)
            den[m]+=exp(-.5*((m-bin)/1.6)**2)/244;
        }
      }
      // Read the AP coordinate through the log-concentration deviation from
      // the nominal Bcd field. This is a bounded empirical registration,
      // not a gene network. The reference RNA profile supplies six peaks.
      if(k===4800){
        frozen=u.slice();
        const control=refB||frozen;
        for(let i=0;i<58;i++){
          const x=35.5+i;
          const dv=Math.log((sample(frozen,x)+.025)/(sample(control,x)+.025));
          const shift=3.5*Math.tanh(1.4*dv);
          const amp=1+.23*Math.tanh(dv);
          target[i]=sample(rna,i-shift)*amp;
        }
      }
      if(k%10===0)frames.push({b:u.slice(),p:p.slice()});
      const delay=t-product.delay;
      const gate=ramp(delay,120,148)*(1-ramp(delay,165,184));
      for(let i=0;i<=100;i++){
        const left=i===0?u[1]:u[i-1],right=i===100?u[99]:u[i+1];
        const lap=(right+left-2*u[i])/(dx*dx);
        const X=i/50-1,v=2*A*flow.a*X*(1-X*X)*.23;
        const adv=v*(v>0?u[i]-left:right-u[i])/dx;
        const src=.099*exp(-.5*((i-4)/4.3)**2)*(1-ramp(t,134,180));
        next[i]=u[i]+dt*(D*lap-adv+src-u[i]*(1/51+.004*den[i]));
        if(i<58){
          signal[i]+=dt*(gate*target[i]-signal[i])/2.8;
          p[i]+=dt*(signal[i]-p[i])/7;
        }
      }
      [u,next]=[next,u];
    }
    return {frames,frozen,target};
  }
  function topology(tris){
    const link=new Map(),pairs=[],adj=Array.from({length:N},()=>[]);
    for(let f=0;f<tris.length;f+=3)for(let j=0;j<3;j++){
      const a=tris[f+j],b=tris[f+(j+1)%3],key=min(a,b)*N+max(a,b);
      if(link.has(key)){
        pairs.push(link.get(key),f/3,a,b);adj[a].push(b);adj[b].push(a);link.delete(key);
      }else link.set(key,f/3);
    }
    if(link.size||pairs.length!==12*N-24)throw Error('tissue mesh is not closed');
    return {tris,pairs:Uint16Array.from(pairs),adj};
  }
  const dist=(p,i,j)=>sqrt((p[3*i]-p[3*j])**2+(p[3*i+1]-p[3*j+1])**2+(p[3*i+2]-p[3*j+2])**2);
  // Local neighbor exchange on the deformed triangulation, never change an
  // edge twice within a sweep. Only shorten oblique stretched diagonals.
  function determinant(p,i,j,k){
    i*=3;j*=3;k*=3;
    return p[i]*(p[j+1]*p[k+2]-p[k+1]*p[j+2])+p[i+1]*(p[j+2]*p[k]-p[k+2]*p[j])+p[i+2]*(p[j]*p[k+1]-p[k]*p[j+1]);
  }
  function exchange(net,p,base,original){
    const {pairs,adj}=net,tris=net.tris.slice(),busy=new Uint8Array(N);let n=0;
    for(let k=0;k<pairs.length;k+=4){
      const f=3*pairs[k],g=3*pairs[k+1],a=pairs[k+2],b=pairs[k+3];
      if(busy[a]||busy[b]||adj[a].length<5||adj[b].length<5)continue;
      const c=tris[f]+tris[f+1]+tris[f+2]-a-b,d=tris[g]+tris[g+1]+tris[g+2]-a-b;
      if(c<0||d<0||busy[c]||busy[d]||adj[c].includes(d))continue;
      const old=dist(p,a,b),alt=dist(p,c,d);
      if(old<1.15*dist(base,a,b)||alt<3.4||alt>.91*old)continue;
      if(alt<.72*max(dist(p,c,b),dist(p,b,d),dist(p,d,a),dist(p,a,c)))continue;
      if(max(determinant(base,a,c,d),determinant(base,b,d,c),determinant(original,a,c,d),determinant(original,b,d,c))>-900)continue;
      // Preserve winding: face g contains a -> b -> d; f contains b -> a -> c.
      tris.set([a,c,d],f);tris.set([b,d,c],g);busy[a]=busy[b]=busy[c]=busy[d]=1;n++;
    }
    return {net:n?topology(tris):net,n};
  }
  function volume(p,tris){
    let v=0;
    for(let k=0;k<tris.length;k+=3){
      const i=3*tris[k],j=3*tris[k+1],l=3*tris[k+2];
      v+=p[i]*(p[j+1]*p[l+2]-p[j+2]*p[l+1])+p[i+1]*(p[j+2]*p[l]-p[j]*p[l+2])+p[i+2]*(p[j]*p[l+1]-p[j+1]*p[l]);
    }
    return abs(v)/6;
  }
  function membrane(early,mesh,chem){
    const pol=new Float32Array(N), depth=pol.slice(), maturity=pol.slice();
    const states=[{depth:depth.slice(),mean:0}];
    // Integrate each wall from its local catchment and *past* field samples.
    for(let k=0;k<60;k++){
      const e=chem.frames[4*(120+k)].p;let sum=0;
      for(let i=0;i<N;i++){
        const x=50+(k<8?mesh.pos:early.base)[3*i]/5;
        const q=x<35.5||x>92.5?0:abs(sample(e,x-34.5)-sample(e,x-36.5));
        pol[i]=.94*pol[i]+.06*q;
        const density=k<8?1:early.capacity[i]**.65;
        depth[i]=min(35,depth[i]+(k<32?.18:1.13)*density*(1+.035*q));
        sum+=depth[i];
        if(k>=50)maturity[i]+=depth[i]/350;
      }
      states.push({depth:depth.slice(),mean:sum/N});
    }
    return {states,maturity,pol};
  }
  // Local inequality constraint: keep the projected signed area above 10%
  // of each reference triangle. Corrections follow the area gradients.
  function preserveArea(p,base,tris){
    for(let k=0;k<tris.length;k+=3){
      const i=3*tris[k],j=3*tris[k+1],l=3*tris[k+2];
      const ux=base[j]-base[i],uy=base[j+1]-base[i+1],uz=base[j+2]-base[i+2];
      const vx=base[l]-base[i],vy=base[l+1]-base[i+1],vz=base[l+2]-base[i+2];
      const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
      const a=p[j]-p[i],b=p[j+1]-p[i+1],c=p[j+2]-p[i+2];
      const d=p[l]-p[i],e=p[l+1]-p[i+1],f=p[l+2]-p[i+2];
      const gap=.10*(x*x+y*y+z*z)-(x*(b*f-c*e)+y*(c*d-a*f)+z*(a*e-b*d));
      if(gap<=0)continue;
      const u=[e*z-f*y,f*x-d*z,d*y-e*x],v=[y*c-z*b,z*a-x*c,x*b-y*a];
      let n=0;
      for(let h=0;h<3;h++)n+=u[h]**2+v[h]**2+(u[h]+v[h])**2;
      if(n>0)for(let h=0;h<3;h++){
        p[i+h]-=gap/n*(u[h]+v[h]);p[j+h]+=gap/n*u[h];p[l+h]+=gap/n*v[h];
      }
    }
  }
  function mechanics(mesh,early,mem,force,step=.25){
    const {base}=early, {normal}=mesh;
    let net=mesh,nSwap=0;
    const p=base.slice(),du=p.slice(),frames=[],dim=3*N;
    const normalLoad=new Float32Array(dim),ceph=normalLoad.slice(),inter=ceph.slice();
    const gauss=x=>exp(-.5*x*x),v0=volume(base,net.tris);
    for(let i=0;i<N;i++){
      const j=3*i,x=base[j]/A,y=base[j+1]/B,z=base[j+2]/B;
      const a=Math.atan2(z,-y),taper=1-ramp(abs(x),.54,.84);
      // Independent dorsoventral driver. AP polarity instead drives lateral rearrangement.
      const inward=60*gauss(a/.25)*taper,tang=-8*a*gauss(a/.49)*taper;
      normalLoad[j+1]=cos(a)*inward+sin(a)*tang;
      normalLoad[j+2]=-sin(a)*inward+cos(a)*tang;
      const head=-17*gauss((x+.34+.06*y)/.054)*(1-ramp(y,.32,.85));
      for(let d=0;d<3;d++)ceph[j+d]=head*normal[j+d];
      const slip=42*gauss((x-.22)/.54)*(1+.4*mem.pol[i]);
      inter[j]=-slip*y;inter[j+1]=slip*x*B/A;
      inter[j+2]=-9*z*gauss(y/.64)*mem.pol[i];
    }
    const per=round(1/step);
    for(let k=0;k<=60*per;k++){
      const t=k*step;
      if(k%per===0){
        if(t>4&&t%4===0){const x=exchange(net,p,base,mesh.pos);net=x.net;nSwap+=x.n;}
        for(let relax=0;relax<4;relax++)preserveArea(p,relax%2?mesh.pos:base,net.tris);
        let depth=0,ap=0,n=0;
        for(let i=0;i<N;i++){
          const j=3*i;
          if(abs(base[j])<10&&base[j+1]<-75)depth=max(depth,p[j+1]-base[j+1]);
          if(base[j+1]<-32&&base[j]>-30&&base[j]<120){ap+=p[j]-base[j];n++;}
        }
        frames.push({pos:p.slice(),net,swaps:nSwap,inv:depth,ap:ap/n,vol:volume(p,net.tris)/v0});
      }
      if(k===60*per)break;
      const w=force*(.23*ramp(t,0,11)+.77*ramp(t,11,19)),h=ramp(t,1,12)*(1-.75*ramp(t,24,55)),g=ramp(t,4,60);
      const pressure=clamp((1-volume(p,net.tris)/v0)*135,-3.5,5);
      for(let i=0;i<N;i++){
        const j=3*i,f=mem.maturity[i];
        for(let d=0;d<3;d++){
          const z=j+d;
          du[z]=f*(w*normalLoad[z]+h*ceph[z]+g*inter[z])-(p[z]-base[z])+pressure*normal[z]*(1-.94*min(1,abs(normalLoad[j+1])/12));
        }
      }
      for(let q=0;q<net.pairs.length;q+=4){
        const a=net.pairs[q+2],b=net.pairs[q+3],i=a*3,j=b*3;
        const l=max(.01,dist(p,a,b)),l0=dist(base,a,b);
        const traction=(.32*(l-l0)+.72*min(0,l-3.6))/l;
        for(let d=0;d<3;d++){
          const z=p[j+d]-p[i+d];
          const F=traction*z+.18*(z-(base[j+d]-base[i+d]));
          du[i+d]+=F;du[j+d]-=F;
        }
      }
      for(let j=0;j<dim;j+=3){
        for(let d=0;d<3;d++)p[j+d]+=step*du[j+d];
        const r=sqrt((p[j]/A)**2+((p[j+1]/B)**2+(p[j+2]/B)**2));
        if(r>1.023){for(let d=0;d<3;d++)p[j+d]*=1.023/r;}
      }
    }
    return frames;
  }
  function build(options={}){
    const mesh=surface(),standard=nuclei(mesh),standardChem=chemistry(standard,210);
    const tissue=mesh.pos.slice(),core=tissue.slice(),wall=new Float32Array(N);
    const b=new Float32Array(101),e=new Float32Array(58);
    let cached=null;
    function solve(force=1,D=210,flow=1){
      if(!(force>=0&&force<=1.1&&flow>=0&&flow<=1))throw RangeError('load or flow');
      if(cached&&cached.force===force&&cached.D===D&&cached.flow===flow)return cached;
      const early=flow===1?standard:cached?.flow===flow?cached.early:nuclei(mesh,flow);
      const chem=D===210&&flow===1?standardChem:cached?.D===D&&cached.early===early?cached.chem:chemistry(early,D,standardChem.frozen);
      const mem=chem===cached?.chem?cached.mem:membrane(early,mesh,chem);
      const mech=mechanics(mesh,early,mem,force,options.step);
      cached={mesh,early,chem,mem,mech,force,D,flow,comparison:!!options.comparison};
      if(g.FlyLate)cached.late=g.FlyLate.integrate(cached);
      return cached;
    }
    function state(t,force=1,D=210,flow=1){
      const r=solve(force,D,flow),{early,chem,mech,mem,late}=r;
      t=clamp(t,0,late?.end??240);
      const et=min(t,240),ci=floor(et*4),frac=et*4-ci,ca=chem.frames[ci],cb=chem.frames[min(ci+1,960)];
      for(let i=0;i<=100;i++)b[i]=lerp(ca.b[i],cb.b[i],frac);
      for(let i=0;i<58;i++)e[i]=t<=120+product.delay?0:lerp(ca.p[i],cb.p[i],frac);
      const ef=early.frames[min(512,ci)],en=early.frames[min(512,ci+1)],count=ef.xyz.length/3;
      const mt=clamp(et-120,0,60),fm=mem.states[floor(mt)],gm=mem.states[min(60,floor(mt)+1)];
      const h=lerp(fm.mean,gm.mean,mt%1);
      const tt=max(0,et-180),q=mech[floor(tt)],n=mech[min(60,floor(tt)+1)],w=tt%1;
      const attach=ramp(t,120,128);
      for(let i=0;i<N;i++){
        wall[i]=lerp(fm.depth[i],gm.depth[i],mt%1);
        for(let j=i*3;j<i*3+3;j++){
          tissue[j]=lerp(mesh.pos[j],lerp(q.pos[j],n.pos[j],w),attach);
          core[j]=tissue[j]-mesh.normal[j]*(3.5+wall[i]*.22);
        }
      }
      if(t<128){
        for(let i=0;i<count;i++){
          const id=ef.level===13?early.ids[i]:i,j=i*3;
          const rad=hypot(ef.xyz[j]/A,ef.xyz[j+1]/B,ef.xyz[j+2]/B);
          for(let d=0;d<3;d++){
            const k=id*3+d,x=lerp(ef.xyz[j+d],ef.level===en.level?en.xyz[j+d]:ef.xyz[j+d],frac);
            core[k]=lerp(x*(1-ramp(t,55,70)*rad*3.5/B),core[k],attach);
          }
        }
      }
      const s={t,level:ef.level+1,count,h,inv:lerp(q.inv,n.inv,w),ap:lerp(q.ap,n.ap,w),volume:lerp(q.vol,n.vol,w),
        swaps:q.swaps,net:q.net,flow,modeSpeed:ef.a,wall,force,D,tissue,core,b,e,adjusted:chem.target};
      if(t>240&&late)g.FlyLate.pose(s,r);
      // A caller may retain snapshots on opposite sides of a stage boundary.
      if(late?.coupling){
        if(t===240)late.coupling.pose(s,g.FlyLate.at(late,t));
        for(const name of ['tissue','wall','core','b','e'])s[name]=s[name].slice();
      }
      return s;
    }
    return {mesh,state,solve};
  }
  g.FlyModel={A,B,N,build,product,starts,counts,sample,ramp,clamp,eve,rna,bcd,volume};
})(globalThis);
