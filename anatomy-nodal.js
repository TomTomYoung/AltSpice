// Full-order, quasi-static, updated loads on a moving developed path.
// All distances in mm, stresses in N/mm². No shared modal coordinates.
(function(P){
  'use strict';
  function kernel(){
    const {abs,max,min,sqrt,hypot,cos,sin,PI}=Math;
    const zeros=n=>new Float64Array(n),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const sub=(a,b)=>a.map((x,i)=>x-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const unit=a=>{const n=hypot(...a)||1;return a.map(x=>x/n)};
    const width=42,size=189,lo=21,hi=168,count=104,stride=12;
    // Banded LDL^T of the reference tangent, only as a preconditioner.
    // No elimination of internal degrees of freedom in the nonlinear problem.
    function factor(K){
      for(let i=lo;i<hi;i++){
        const b=i*width;
        for(let j=max(lo,i-width+1);j<i;j++){
          let x=K[b+i-j];
          for(let k=max(lo,i-width+1);k<j;k++)x-=K[b+i-k]*K[j*width+j-k]*K[k*width];
          K[b+i-j]=x/K[j*width];K[b]-=x*K[b+i-j];
        }
        if(!(K[b]>0))throw Error('節点剛性の分解に失敗しました');
      }
    }
    function solve(o){
      const {K,step:s}=o;
      const g=o.dynamic?o.dynamic.pull(o):o.grad;
      for(let i=lo;i<hi;i++){
        const b=i*width,end=min(i-lo,width-1);let x=g[i];
        for(let k=1;k<=end;k++)x-=K[b+k]*s[i-k];
        s[i]=x;
      }
      for(let i=lo;i<hi;i++)s[i]/=K[i*width];
      for(let i=hi-1;i>=lo;i--){
        const b=i*width,end=min(i-lo,width-1),x=s[i];
        for(let k=1;k<=end;k++)s[i-k]-=K[b+k]*x;
      }
      if(o.dynamic)o.dynamic.push(o);
    }
    function build(row,L,geometry,options={}){
      const {stations,belly}=geometry.build(row,L);
      const ref=[],faces=[],tets=[],sheet=[],K=zeros(hi*width),bundles=[];
      const {p,mode,side}=row.solid;
      const idx=(k,i)=>7*k+1+(i+6)%6;
      for(const [z,w,h] of stations){
        ref.push([0,0,z]);
        for(let i=0;i<6;i++)ref.push([w*cos(i*PI/3),h*sin(i*PI/3),z]);
      }
      function stiff(ids,gr,v,mu,kappa){
        for(let a=0;a<ids.length;a++)for(let b=0;b<ids.length;b++){
          const u=gr[a],w=gr[b],q=mu*dot(u,w);
          for(let i=0;i<3;i++)for(let j=0;j<3;j++){
            const m=3*ids[a]+i,n=3*ids[b]+j;
            if(m<hi&&n>=lo&&n<=m)K[m*width+m-n]+=v*((i===j?q:0)+kappa*u[i]*w[j]);
          }
        }
      }
      function tet(ids,k,i){
        const [a,b,c,d]=ids.map(n=>ref[n]),u=sub(b,a),v=sub(c,a),w=sub(d,a);
        const det=dot(u,cross(v,w)),V=abs(det)/6;
        if(!(V>1e-10))throw Error('四面体の体積が不足しています');
        const gr=[cross(v,w),cross(w,u),cross(u,v)].map(x=>x.map(y=>y/det));
        gr.unshift(gr[0].map((x,t)=>-x-gr[1][t]-gr[2][t]));
        const tendon=k<2||k>=6,mu=tendon?112:.024,kappa=tendon?310:.084;
        stiff(ids,gr,V,mu,1.34*kappa);
        const fiber=tendon?null:belly[tets.length-36];
        tets.push({ids:ids.map(n=>n*3),gr,V,k,i,mu,kappa,fiber});
      }
      function face(ids,layer){
        const [a,b,c]=ids.map(n=>ref[n]),u=sub(b,a),v=sub(c,a);
        const normal=cross(u,v),A=hypot(...normal)/2;
        const t=unit(u),r=unit(cross(normal,u)),h=dot(r,v);
        const dx=1/hypot(...u),dy=-dot(t,v)*dx/h;
        const g1=t.map((x,i)=>x*dx+dy*r[i]),g2=r.map(x=>x/h);
        const gr=[g1.map((x,i)=>-x-g2[i]),g1,g2];
        const mu=.042*(options.membrane??1),volume=.38*A;
        if(layer>=0){
          stiff(ids,gr,volume,mu,0);
          sheet.push({ids:ids.map(n=>n*3),gr,volume,mu,t,r,layer});
        }
        faces.push({ids,A,layer});
      }
      for(let k=0;k<8;k++)for(let i=0;i<6;i++){
        const u=idx(k,i),v=idx(k,i+1),a=min(u,v),b=max(u,v),c=k*7;
        tet([c,a,b,b+7],k,i);tet([c,a,a+7,b+7],k,i);tet([c,c+7,a+7,b+7],k,i);
        if(u<v){face([u,v,v+7],k);face([u,v+7,u+7],k)}
        else{face([u,v,u+7],k);face([v,v+7,u+7],k)}
      }
      for(let i=0;i<6;i++){
        face([0,idx(0,i+1),idx(0,i)],-1);face([56,idx(8,i),idx(8,i+1)],-1);
      }
      // Embedded active fibres. Each material point is barycentrically
      // attached to a triangular slice. All loads use the same shape functions.
      const rad=PI/180,tilt=Math.tan(rad*p.angle),span=stations[6][0]-stations[2][0];
      const pennate=['uni','bi','multi'].includes(mode);
      for(let i=0;i<p.count;i++){
        const phi=2*PI*(i+.5)/p.count,X=cos(phi),Y=sin(phi);
        const path=[];
        for(let k=2;k<=6;k++){
          const [z,w,h]=stations[k],u=(z-stations[2][0])/span,bow=sin(PI*u);
          const twist=rad*p.twist*side*u;
          const direction=mode==='uni'?side:mode==='multi'?Math.sign(cos(2*phi)):Math.sign(X);
          const fan=mode==='fan'?1-.55*(p.from>p.to?u:1-u):1;
          const x=.51*X*fan+(pennate?.48:.19)*direction*tilt*(.5-u);
          const y=.48*Y+bow*p.bow*.008*(i%2?1:-1);
          const a=cos(twist)*x-sin(twist)*y,b=sin(twist)*x+cos(twist)*y;
          const sector=(Math.floor(Math.atan2(b,a)*3/PI)+6)%6;
          const q=sector*PI/3;
          const f=max(0,(a*sin(q+PI/3)-b*cos(q+PI/3))/sin(PI/3));
          const g=max(0,(-a*sin(q)+b*cos(q))/sin(PI/3));
          const scale=min(1,.90/(f+g||1));
          const ids=[7*k,idx(k,sector),idx(k,sector+1)];
          const weights=[1-(f+g)*scale,f*scale,g*scale];
          const pos=[0,1,2].map(j=>ids.reduce((s,n,l)=>s+weights[l]*ref[n][j],0));
          path.push({ids:ids.map(n=>3*n),weights,pos});
        }
        for(let k=1;k<path.length;k++){
          const a=path[k-1],b=path[k],l=hypot(...sub(a.pos,b.pos));
          bundles.push({a,b,l,k});
        }
      }
      const reference=K.slice();
      const activeK=zeros(K.length);
      for(const e of bundles){
        const {a,b,l}=e,v=sub(b.pos,a.pos);
        for(let i=0;i<6;i++)for(let j=0;j<6;j++){
          const x=i<3?a:b,y=j<3?a:b;
          const c=(x===y?1:-1)*x.weights[i%3]*y.weights[j%3]/(p.count*l);
          for(let h=0;h<3;h++)for(let k=0;k<3;k++){
            const r=x.ids[i%3]+h,t=y.ids[j%3]+k;
            if(r>=t)activeK[r*width+r-t]+=c*((h===k?1:0)-v[h]*v[k]/(l*l));
          }
        }
      }
      const X=Float64Array.from(ref.flat());
      return {stations,ref,X,K,reference,activeK,linearization:-1,faces,tets,sheet,bundles,row,L,span,grad:zeros(size),step:zeros(size),
        u:zeros(size),world:zeros(size),contact:zeros(size),w:zeros(size),stress:zeros(144),
        membrane:zeros(96),frame:zeros(81),centres:zeros(27),carrier:[],g:zeros(9),P:zeros(9)};
    }

    function gradient(F,el,u){
      F.fill(0);
      for(let i=0;i<el.ids.length;i++){
        const a=el.ids[i],b=el.gr[i],x=u[a],y=u[a+1],z=u[a+2];
        F[0]+=x*b[0];F[1]+=x*b[1];F[2]+=x*b[2];
        F[3]+=y*b[0];F[4]+=y*b[1];F[5]+=y*b[2];
        F[6]+=z*b[0];F[7]+=z*b[1];F[8]+=z*b[2];
      }
    }
    function scatter(g,el,P,w){
      for(let i=0;i<el.ids.length;i++){
        const a=el.ids[i],b=el.gr[i],x=w*b[0],y=w*b[1],z=w*b[2];
        g[a]+=P[0]*x+P[1]*y+P[2]*z;
        g[a+1]+=P[3]*x+P[4]*y+P[5]*z;
        g[a+2]+=P[6]*x+P[7]*y+P[8]*z;
      }
    }
    function measure(P,F,J){
      const a=P[0]*(1+F[0])+P[1]*F[1]+P[2]*F[2];
      const b=P[3]*F[3]+P[4]*(1+F[4])+P[5]*F[5];
      const c=P[6]*F[6]+P[7]*F[7]+P[8]*(1+F[8]);
      const d=.5*(P[0]*F[3]+P[1]*(1+F[4])+P[2]*F[5]+P[3]*(1+F[0])+P[4]*F[1]+P[5]*F[2]);
      const e=.5*(P[0]*F[6]+P[1]*F[7]+P[2]*(1+F[8])+P[6]*(1+F[0])+P[7]*F[1]+P[8]*F[2]);
      const f=.5*(P[3]*F[6]+P[4]*F[7]+P[5]*(1+F[8])+P[6]*F[3]+P[7]*(1+F[4])+P[8]*F[5]);
      return sqrt(.5*((a-b)**2+(b-c)**2+(a-c)**2)+3*(d*d+e*e+f*f))/J;
    }
    function fibrePoint(a,u,k){
      return a.pos[k]+a.weights[0]*u[a.ids[0]+k]+a.weights[1]*u[a.ids[1]+k]+a.weights[2]*u[a.ids[2]+k];
    }
    // Quadratic in the displacement gradient of the path frame plus
    // finite-volume and quartic terms. A logarithmic barrier prevents inversion.
    function evaluate(o,drive,record=false){
      const {u,grad:g,P,g:F,tets,sheet,bundles}=o;
      let energy=0,minJ=Infinity,vol=0,v0=0,peak=0,coreEnergy=0;
      g.fill(0);
      for(let n=0;n<tets.length;n++){
        const el=tets[n],{V,mu,kappa}=el;
        gradient(F,el,u);
        const a=1+F[0],b=F[1],c=F[2],d=F[3],e=1+F[4],f=F[5],h=F[6],i=F[7],j=1+F[8];
        P[0]=e*j-i*f;P[1]=f*h-d*j;P[2]=d*i-e*h;
        const J=a*P[0]+b*P[1]+c*P[2];
        if(!(J>0))return Infinity;
        minJ=min(minJ,J);vol+=V*J;v0+=V;
        P[3]=c*i-b*j;P[4]=a*j-c*h;P[5]=b*h-a*i;
        P[6]=b*f-c*e;P[7]=c*d-a*f;P[8]=a*e-b*d;
        const tr=F[0]+F[4]+F[8];
        let H=0;for(let k=0;k<9;k++)H+=F[k]*F[k];
        const bulk=.30*kappa,barrier=.04*kappa;
        energy+=V*(mu*(.5*H+.025*H*H)+.5*kappa*tr*tr+.5*bulk*(J-1)**2+barrier*(J-1-Math.log(J)));
        const s=mu*(1+.1*H),p=bulk*(J-1)+barrier*(1-1/J);
        for(let k=0;k<9;k++)P[k]=p*P[k]+s*F[k];
        P[0]+=kappa*tr;P[4]+=kappa*tr;P[8]+=kappa*tr;
        scatter(g,el,P,V);
        if(record){
          o.stress[n]=measure(P,F,J);
          if(n===143)coreEnergy=energy;
          if(n>=144){
            const k=(n-144)/3|0;
            o.membrane[k]=max((n-144)%3?o.membrane[k]:0,o.stress[n]);
            peak=max(peak,o.stress[n]);
          }
        }
      }
      // Bonded triangular fascia continuum with a finite in-plane strain term.
      let sheetEnergy=0;
      for(let n=0;n<sheet.length;n++){
        const el=sheet[n],{mu,volume}=el;
        gradient(F,el,u);
        let H=0;for(let k=0;k<9;k++)H+=F[k]*F[k];
        const q=mu*(1+.5*H);
        sheetEnergy+=mu*volume*(.5*H+.125*H*H);
        scatter(g,el,F,q*volume);
        if(record){o.membrane[n]=q*sqrt(H);peak=max(peak,o.membrane[n])}
      }
      const energy3d=energy-coreEnergy;
      energy+=sheetEnergy;
      const T=drive/o.row.solid.p.count;
      let l=0,ref=0,derivative=0;
      for(let n=0;n<bundles.length;n++){
        const r=bundles[n],a=r.a,b=r.b;
        const x=fibrePoint(b,u,0)-fibrePoint(a,u,0),y=fibrePoint(b,u,1)-fibrePoint(a,u,1),z=fibrePoint(b,u,2)-fibrePoint(a,u,2);
        const len=sqrt(x*x+y*y+z*z+1e-12);
        derivative+=z/len*(b.pos[2]-a.pos[2]);
        energy+=T*(len-r.l);l+=len;ref+=r.l;
        for(let k=0;k<3;k++){
          const m=a.ids[k],p=b.ids[k],f=T*a.weights[k]/len,h=T*b.weights[k]/len;
          g[m]-=f*x;g[m+1]-=f*y;g[m+2]-=f*z;
          g[p]+=h*x;g[p+1]+=h*y;g[p+2]+=h*z;
        }
      }
      if(o.dynamic)energy+=o.dynamic.inertia(o);
      for(let k=0;k<u.length;k++){
        energy-=o.contact[k]*u[k];g[k]-=o.contact[k];
      }
      o.derivative=derivative/(o.span*o.row.solid.p.count);o.minJ=minJ;o.J=vol/v0;o.fibre=l/ref;o.sheetEnergy=o.dynamic?energy3d:sheetEnergy;o.peak=peak;
      return energy;
    }
    // Reuse the last displacement, prescribe only the two bone footprints.
    function equilibrium(o,length,drive,iterations=20,tol=.0004){
      const {u,grad:g,step:s,w}=o;
      if(o.linearization<0||abs(drive-o.linearization)>.42*(.07*o.row.force+drive)){
        for(let k=0;k<o.K.length;k++)o.K[k]=o.reference[k]+drive*o.activeK[k];
        if(o.dynamic)o.dynamic.diagonal(o);
        factor(o.K);
        o.linearization=drive;
      }
      const change=length-o.L-u[hi+2];
      for(let i=0;i<size;i+=3){
        const z=o.X[i+2],t=min(1,max(0,(z-o.stations[2][0])/o.span));
        u[i+2]+=change*t;
      }
      if(o.dynamic)o.dynamic.predict(o);
      let W=evaluate(o,drive);
      if(!Number.isFinite(W))throw Error(o.row.id+' 付着点変位が大きすぎます');
      let it=0;
      for(;it<iterations;it++){
        solve(o);
        let work=0;
        for(let i=lo;i<hi;i++)work+=s[i]*g[i];
        if(o.dynamic)for(let i=size;i<u.length;i++)work+=s[i]*g[i];
        if(work<tol*tol*o.L)break;
        w.set(u);
        let alpha=.97,next;
        for(let n=0;n<18;n++){
          for(let i=lo;i<hi;i++)u[i]=w[i]-alpha*s[i];
          if(o.dynamic)for(let i=size;i<u.length;i++)u[i]=w[i]-alpha*s[i];
          next=evaluate(o,drive);
          if(next<W-.0001*work*alpha)break;
          alpha*=.48;
        }
        if(!Number.isFinite(next)||next>W+1e-7)throw Error(o.row.id+' の節点反復が不安定です');
        W=next;
      }
      evaluate(o,drive,true);
      let T=0,res=0;
      for(let i=hi+2;i<size;i+=3)T+=g[i];
      for(let i=lo;i<hi;i++)res+=g[i]*g[i];
      o.endT=T;
      T=0;
      for(let i=2;i<size;i+=3)T+=(g[i]+o.contact[i])*min(1,max(0,(o.X[i]-o.stations[2][0])/o.span));
      if(o.dynamic)for(let i=size;i<u.length;i++){
        res+=g[i]*g[i];
        if(i%3===2)T+=(g[i]+o.contact[i])*o.weights[Math.floor((i-size)/18)];
      }
      o.residual=sqrt(res/(hi-lo+u.length-size));o.it=it;
      o.T=max(0,T);o.reaction=T;
      return o.T;
    }
    const band=2.4;
    function setup(o,j,points,R){
      o.j=j;o.force=zeros(size);o.patchPressure=zeros(108);o.patch=zeros(54);o.box=zeros(6);o.boxes=zeros(o.faces.length*6);
      o.weights=zeros(9);o.axes=[];o.old=zeros(size);
      const p=points(j);let k=1,z=0;
      for(let n=0;n<9;n++){
        let len=1000*hypot(...sub(p[k],p[k-1]));
        while(z+len<o.stations[n][0]&&k+1<p.length){
          z+=len;k++;len=1000*hypot(...sub(p[k],p[k-1]));
        }
        const a=o.stations[n][0];
        o.carrier.push({k,q:min(1,max(0,(a-z)/max(len,1e-9)))});
        o.weights[n]=min(1,max(0,(a-o.stations[2][0])/o.span));
      }
      locate(o,points,R,true);
    }
    // Each section is transported by the guide bones. Every vertex
    // has an additional, independent 3-D displacement in this frame.
    function locate(o,points,R,init=false){
      const path=points(o.j),p=o.centres;
      for(let n=0;n<9;n++){
        const {k,q}=o.carrier[n],a=path[k-1],b=path[k];
        for(let d=0;d<3;d++)p[3*n+d]=1000*(a[d]+q*(b[d]-a[d]));
      }
      const m=9*o.row.path[0].link;
      let x;
      for(let n=0;n<9;n++){
        const i=3*max(0,n-1),j=3*min(8,n+1),t=unit([p[j]-p[i],p[j+1]-p[i+1],p[j+2]-p[i+2]]);
        if(!n){
          if(init){
            const candidates=[0,3,6].map(k=>[R[m+k],R[m+k+1],R[m+k+2]]);
            o.axis=candidates.map(v=>abs(dot(t,v))).indexOf(min(...candidates.map(v=>abs(dot(t,v)))));
          }
          const k=m+3*o.axis;
          x=[R[k],R[k+1],R[k+2]];
        }
        if(abs(dot(x,t))>.999)x=abs(t[0])<.8?[1,0,0]:[0,1,0];
        const y=unit(cross(t,x));x=cross(y,t);
        o.frame.set(x,n*9);o.frame.set(y,n*9+3);o.frame.set(t,n*9+6);
      }
    }
    function transform(o){
      const {frame:R,world:w,u,X,centres:p,box:b,boxes:bb}=o;
      const delta=u[hi+2];
      for(let n=0;n<9;n++){
        const i=9*n;
        for(let k=21*n;k<21*n+21;k+=3){
          const x=X[k]+u[k],y=X[k+1]+u[k+1],z=u[k+2]-delta*o.weights[n];
          for(let d=0;d<3;d++)w[k+d]=p[3*n+d]+R[i+d]*x+R[i+d+3]*y+R[i+d+6]*z;
        }
      }
      b.fill(Infinity,0,3);b.fill(-Infinity,3);
      for(let i=0;i<o.faces.length;i++){
        const ids=o.faces[i].ids;
        for(let k=0;k<3;k++){
          const a=w[ids[0]*3+k],c=w[ids[1]*3+k],d=w[ids[2]*3+k];
          const l=bb[6*i+k]=min(a,c,d),h=bb[6*i+3+k]=max(a,c,d);
          b[k]=min(l,b[k]);b[k+3]=max(h,b[k+3]);
        }
      }
      const patch=o.patch;
      for(let i=0;i<54;i+=6)for(let k=0;k<3;k++){
        let l=Infinity,h=-Infinity;
        for(let j=12*i+k;j<12*(i+6);j+=6){l=min(l,bb[j]);h=max(h,bb[j+3])}
        patch[i+k]=l;patch[i+3+k]=h;
      }
      o.force.fill(0);o.patchPressure.fill(0);o.pressure=o.fascia=o.pairs=0;
    }
    function overlaps(a,i,b,j,d){
      return a[i]<=b[j+3]+d&&b[j]<=a[i+3]+d&&a[i+1]<=b[j+4]+d&&b[j+1]<=a[i+4]+d&&a[i+2]<=b[j+5]+d&&b[j+2]<=a[i+5]+d;
    }
    // Closest material point on a closed triangle (including its edges).
    function closest(w,ids,x,y,z,r){
      const i=ids[0]*3,j=ids[1]*3,k=ids[2]*3;
      const a=w[j]-w[i],b=w[j+1]-w[i+1],c=w[j+2]-w[i+2];
      const d=w[k]-w[i],e=w[k+1]-w[i+1],f=w[k+2]-w[i+2];
      x-=w[i];y-=w[i+1];z-=w[i+2];
      const A=a*x+b*y+c*z,B=d*x+e*y+f*z,C=a*a+b*b+c*c,D=d*d+e*e+f*f,E=a*d+b*e+c*f;
      let u=0,v=0;
      if(A<=0&&B<=0){}
      else if(A>=C&&B-E<=A-C)u=1;
      else if(B>=D&&A-E<=B-D)v=1;
      else if(B*C<=A*E&&A>=0&&A<=C)u=A/max(C,1e-14);
      else if(A*D<=B*E&&B>=0&&B<=D)v=B/max(D,1e-14);
      else if((A-C)*(B-D)<=(B-E)*(A-E)&&B-E>=A-C&&A-E>=B-D){
        v=(B-E-A+C)/max(C+D-2*E,1e-14);u=1-v;
      }else{
        const det=max(C*D-E*E,1e-14);
        u=(D*A-E*B)/det;v=(C*B-E*A)/det;
      }
      r[0]=1-u-v;r[1]=u;r[2]=v;
      r[3]=x-u*a-v*d;r[4]=y-u*b-v*e;r[5]=z-u*c-v*f;
      return r[3]**2+r[4]**2+r[5]**2;
    }
    function add(f,id,q,x,y,z){
      f[id]+=q*x;f[id+1]+=q*y;f[id+2]+=q*z;
    }
    const tmp=zeros(6),best=zeros(6);
    // Three symmetric integration sites on every exterior face, both ways.
    function contact(a,b,stiffness){
      const w=a.world,bb=b.boxes;
      for(let i=0;i<a.faces.length;i++){
        if(i%12===0&&!overlaps(a.patch,i/2,b.box,0,band)){i+=11;continue}
        if(!overlaps(a.boxes,6*i,b.box,0,band))continue;
        const s=a.faces[i],ii=s.ids;
        for(let l=0;l<3;l++){
          const u=3*ii[l],v=3*ii[(l+1)%3],t=3*ii[(l+2)%3];
          const x=(4*w[u]+w[v]+w[t])/6,y=(4*w[u+1]+w[v+1]+w[t+1])/6,z=(4*w[u+2]+w[v+2]+w[t+2])/6;
          let d=band*band,ids=null;
          for(let z0=0;z0<54;z0+=6){
            const patch=b.patch;
            if(x<patch[z0]-band||x>patch[z0+3]+band||y<patch[z0+1]-band||y>patch[z0+4]+band||z<patch[z0+2]-band||z>patch[z0+5]+band)continue;
            for(let j=12*z0;j<12*(z0+6);j+=6){
            if(x<bb[j]-band||x>bb[j+3]+band||y<bb[j+1]-band||y>bb[j+4]+band||z<bb[j+2]-band||z>bb[j+5]+band)continue;
            const f=b.faces[j/6].ids,dist=closest(b.world,f,x,y,z,tmp);
            if(dist<d){best.set(tmp);d=dist;ids=f}
            }
          }
          if(!ids)continue;
          const len=sqrt(d+.04),p=stiffness*max(0,band-len)**2;
          if(!p)continue;
          const q=p*s.A/(6*len),dx=best[3]*q,dy=best[4]*q,dz=best[5]*q;
          add(a.force,u,2/3,dx,dy,dz);add(a.force,v,1/6,dx,dy,dz);add(a.force,t,1/6,dx,dy,dz);
          for(let n=0;n<3;n++)add(b.force,3*ids[n],-best[n],dx,dy,dz);
          a.patchPressure[i]+=1000*p/3;a.pressure=max(a.pressure,a.patchPressure[i]);a.pairs++;
        }
      }
    }
    // Continuous ribbons of membrane triangles sewn to neighbouring sheaths.
    function bridges(a,b,mesh){
      if(!overlaps(a.box,0,b.box,0,12))return;
      const pos=(o,i)=>Array.from(o.world.subarray(3*i,3*i+3));
      let near=144,pair;
      for(let i=15;i<49;i++)if(i%7)for(let j=15;j<49;j++)if(j%7){
        const dx=a.world[i*3]-b.world[j*3],dy=a.world[i*3+1]-b.world[j*3+1],dz=a.world[i*3+2]-b.world[j*3+2];
        const d=dx*dx+dy*dy+dz*dz;
        if(d<near){near=d;pair=[i,j]}
      }
      if(!pair)return;
      const [i,j]=pair,idx=(n,k)=>n+(n%7===1&&k<0?5:n%7===6&&k>0?-5:k);
      const t=(o,n)=>sub(pos(o,idx(n,1)),pos(o,idx(n,-1)));
      const s=dot(t(a,i),t(b,j))>=0?1:-1;
      function triangle(aa,bb,cc){
        const [v,w,z]=[aa,bb,cc].map(([o,n])=>pos(o,n));
        const x=sub(w,v),y=sub(z,v),p=unit(x),q=unit(cross(cross(x,y),p)),h=dot(y,q),l=hypot(...x);
        if(h<1||l<1||hypot(...y)>55)return;
        mesh.push({a:aa[0],b:bb[0],c:cc[0],i:3*aa[1],j:3*bb[1],k:3*cc[1],l,h,r:dot(p,y)/l});
      }
      for(const k of [-1,0]){
        const v=[a,idx(i,k)],w=[a,idx(i,k+1)],x=[b,idx(j,s*k)],y=[b,idx(j,s*(k+1))];
        triangle(v,w,x);triangle(w,y,x);
      }
    }
    // Membrane metric in reference chart. Smooth tensile energy in two
    // material directions and shear. Interior edges share their end nodes.
    function bridge(e,k){
      const {a,b,c,i,j,k:n,l,h,r}=e;
      const x=b.world[j]-a.world[i],y=b.world[j+1]-a.world[i+1],z=b.world[j+2]-a.world[i+2];
      const u=(c.world[n]-a.world[i]-r*x)/h,v=(c.world[n+1]-a.world[i+1]-r*y)/h,w=(c.world[n+2]-a.world[i+2]-r*z)/h;
      const L=hypot(x,y,z)/l,H=hypot(u,v,w),shear=(x*u+y*v+z*w)/l;
      const t=k*.5*l*h,aa=t*max(0,L-1)/max(L,1e-9),bb=t*max(0,H-1)/max(H,1e-9),cc=t*.24*shear/max(1,abs(shear));

      let total=0;
      for(let d=0;d<3;d++){
        const p=[x,y,z][d]/l,q=[u,v,w][d];
        const B=(bb*q+cc*p)/h,A=(aa*p+cc*q)/l-r*B;
        a.force[i+d]+=A+B;b.force[j+d]-=A;c.force[n+d]-=B;
        total+=(a===b?B:A+B)**2;
      }
      const f=sqrt(total);
      a.fascia+=f;c.fascia+=f;
    }
    function assemble(m,rest,points,apply,geometry,R,dynamic){
      const solids=m.muscles.map((row,j)=>build(row,rest[j]*1000,geometry,m));
      const ribbons=[],packed=new Float32Array(count*stride),reactions=zeros(45);
      const scratch=zeros(3),v=zeros(3),extra=new Float32Array(3*count);
      for(let i=0;i<count;i++){
        const o=solids[i];setup(o,i,points,R);transform(o);
        for(let j=0;j<i;j++)if(o.row.id[0]===solids[j].row.id[0])bridges(o,solids[j],ribbons);
      }
      const volume=dynamic?.create(m,solids,ribbons,bridges,transform);
      let next,steps,minJ,error,contactPeak,fasciaPeak,iterations,maxIt,contacts,energy,previous;
      function reset(){
        next=-Infinity;steps=error=contactPeak=fasciaPeak=iterations=maxIt=contacts=energy=0;minJ=1;previous=null;
        volume?.reset();
        for(const o of solids){o.u.fill(0);o.contact.fill(0);o.linearization=-1}
      }
      function interfaces(){
        for(const o of solids)transform(o);
        if(volume){volume.before(bridge);return}
        const stiffness=.00022*(m.compression??1);
        for(let i=1;i<count;i++){
          const a=solids[i];
          if(stiffness)for(let j=0;j<i;j++){
            const b=solids[j];
            if(!overlaps(a.box,0,b.box,0,band))continue;
            contact(a,b,stiffness);contact(b,a,stiffness);
          }
        }
        for(const e of ribbons)bridge(e,.0035*(m.fascia??1));
      }
      function project(o){
        const {frame:R,force:f,contact:g}=o,path=o.row.path;
        for(let n=0;n<9;n++){
          const {k,q}=o.carrier[n],j=9*n;
          for(let i=21*n;i<21*n+21;i+=3){
            const x=f[i],y=f[i+1],z=f[i+2];
            for(let d=0;d<3;d++)g[i+d]=R[j+3*d]*x+R[j+3*d+1]*y+R[j+3*d+2]*z;
            if(!x&&!y&&!z)continue;
            for(let d=0;d<3;d++){scratch[d]=.001*o.world[i+d];v[d]=f[i+d]}
            apply(reactions,path[k-1].link,scratch,v,1-q);
            apply(reactions,path[k].link,scratch,v,q);
          }
        }
      }
      function snapshot(){
        if(!previous){
          const u=new Float32Array(count*size);
          for(let j=0;j<count;j++)u.set(solids[j].u.subarray(0,size),j*size);
          previous={u,extra:extra.slice(),...volume?.snapshot()};
        }
        return previous;
      }
      function update(t,length,active,capacity,tension,out,release){
        if(t+1e-10>=next){
          const after=release&&t-release>.16;
          const dt=(m.solidStep||.004)*(after&&!volume?2:1);
          next=t+dt;steps++;previous=null;
          for(const o of solids)locate(o,points,R);
          interfaces();reactions.fill(0);
          let film=0;
          for(let j=0;j<count;j++){
            const o=solids[j],off=j*stride,drive=active[j]*capacity[j],L=length[j]*1000;
            if(!volume)project(o);
            tension[j]=equilibrium(o,L,drive,m.maxIterations||28,m.tolerance||.00013);
            error=max(error,o.residual);minJ=min(minJ,o.minJ);contacts+=o.pairs;
            iterations+=o.it;maxIt=max(maxIt,o.it);
            contactPeak=max(contactPeak,o.pressure);fasciaPeak=max(fasciaPeak,o.fascia);
            const p=o.u,x=o.X;
            const radius=(k,d)=>hypot(x[k]+p[k]-x[d]-p[d],x[k+1]+p[k+1]-x[d+1]-p[d+1]);
            packed[off]=radius(87,96)/(2*o.stations[4][1])-1;
            packed[off+1]=(radius(90,102)+radius(93,99))/(2*sqrt(3)*o.stations[4][2])-1;
            let ext=0,start=0,end=0;
            for(let k=0;k<21;k+=3)ext+=(p[44+k]+p[170+k]-p[128+k])/7;
            for(let k=0;k<18;k++){start=max(start,o.stress[k]);end=max(end,o.stress[143-k])}
            packed[off+2]=ext;packed[off+3]=o.pressure;packed[off+4]=o.fascia;
            packed[off+5]=start;packed[off+6]=end;packed[off+7]=o.fibre;
            packed[off+8]=o.J;packed[off+9]=o.minJ;packed[off+10]=drive;packed[off+11]=L;
            extra[j*3]=o.peak;extra[j*3+1]=o.pairs;extra[j*3+2]=o.residual;
            film+=o.sheetEnergy;
            if(o.residual>(volume?.limit??.25))throw Error(o.row.id+' の節点残差が許容範囲外です');
          }
          if(volume){
            volume.after(project,bridge);
            for(let j=0;j<count;j++){
              const o=solids[j],off=j*stride;
              packed[off+3]=o.pressure;packed[off+4]=o.fascia;
              extra[j*3+1]=o.pairs;
              contactPeak=max(contactPeak,o.pressure);fasciaPeak=max(fasciaPeak,o.fascia);contacts+=o.pairs;
            }
          }
          energy=max(energy,film*.001);
        }
        // At intermediate skeletal substeps use the local derivative of
        // the integrated fibre work, keeping the last passive reaction.
        for(let j=0;j<count;j++){
          const o=solids[j],base=packed[stride*j+10];
          tension[j]=max(0,o.reaction+o.derivative*(active[j]*capacity[j]-base));
        }
        for(let i=0;i<45;i++)out[i]+=reactions[i];
      }
      const stats=()=>({nodal:true,steps,minJ,error,contactPeak,fasciaPeak,bridges:ribbons.length,contacts,energy,
        elements:count*144,nodes:count*63,free:count*147,membranes:count*96+ribbons.length,
        faces:count*108,iterations,maxIt,stations:solids.map(o=>o.stations),...volume?.stats()});
      reset();
      return {solids,update,reset,stats,snapshot,packed,reactions,ribbons,volume,get time(){return next}};
    }
    return {build,solve,evaluate,equilibrium,assemble,closest,fibrePoint,setup,locate,transform,contact};
  }
  P.nodal={factory:kernel,...kernel()};
})(AltSolid.anatomy.physique);
