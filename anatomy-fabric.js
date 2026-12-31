// Constraints on the render chart of the moving skirt. The fitted bodice,
// waistband and sleeves are kinematic cloth obstacles. All lengths in mm.
(function(S,T){
  'use strict';
  const P=S.anatomy.physique,{min,max,sqrt,abs,floor,round}=Math;
  const clearance=7,gap=4,threshold=.12;
  function topology(rows,N,H,pattern){
    const nodes=[],faces=[],links=[];
    const point=(id,j,i,x,w)=>({id,j,i,x:0,y:0,z:0,px:0,py:0,pz:0,index:x,w});
    // A single column at the seam. Render vertex N is copied from vertex 0.
    function panel(id,n,h,cols,levels,movable){
      const start=nodes.length;
      for(let j=0;j<=levels;j++)for(let i=0;i<cols;i++){
        const k=3*(round(j*h/levels)*(n+1)+round(i*n/cols));
        nodes.push(point(id,j,i,k,movable&&j?1:0));
        if(j){
          const a=start+j*cols+i,b=start+j*cols+(i+1)%cols;
          faces.push([a-cols,b-cols,a],[a,b-cols,b]);
        }
      }
    }
    panel('look_skirt',N,H,N,H,true);
    const size=nodes.length;
    for(const row of rows){
      if(!/^look_(bodice|belt|sleeve[RL])$/.test(row.p.id))continue;
      const {n,h}=row.chart;
      panel(row.p.id,n,h,min(24,n),min(12,h),false);
    }
    // The warp and weft limits are derived once from the cut pattern,
    // independently of the moving 3D guide. Reserve fabric in the pleats.
    for(let j=0;j<=H;j++){
      const t=j/H,hoop=4*pattern.width(t)/N*(1+.06*t+.14*t*t);
      const warp=pattern.data.length/H;
      for(let i=0;i<N;i++){
        const a=j*N+i,b=j*N+(i+1)%N;
        if(j){
          links.push(a,b,hoop,0,a-N,a,warp,1);
          const bias=sqrt(hoop*hoop+warp*warp);
          links.push(a-N,b,bias,2,b-N,a,bias,2);
        }
      }
    }
    const state={nodes,faces,size,N,H,edges:Float32Array.from(links),first:true};
    let self=0,layers=0;
    const resolve=SewWalk.selfContact({nodes,faces,cellSize:32,
      filter(p,a){
        if(p.id!=='look_skirt'&&a.id!=='look_skirt')return false;
        // The two top rows share the stitched waistband with the bodice.
        if(p.id!==a.id&&min(p.id==='look_skirt'?p.j:99,a.id==='look_skirt'?a.j:99)<2)return false;
        return true;
      },
      onHit(p,a){if(p.id===a.id)self++;else layers++}
    },gap);
    state.contact=()=>{self=layers=0;resolve();return [self,layers]};
    return state;
  }
  // Body proxy: tapered capsules from posed limb stations, plus oblate
  // stations for abdomen/seat. Use the same shapes for residual checks.
  function proxy(body){
    const out=[];
    for(const [id,part] of body.parts){
      const torso=id==='torso';
      if(!torso&&!part.leg&&!part.arm&&!id.endsWith('palm'))continue;
      const rings=part.rings,jump=torso?2:part.leg?2:part.arm?3:5;
      for(let j=0;j<rings.length-1;j+=jump){
        const a=rings[j],b=rings[min(j+jump,rings.length-1)];
        if(torso&&a.t>.58)break;
        const u=a.mid,v=b.mid.clone().sub(u),k=1/max(.01,v.lengthSq());
        const seat=torso&&a.t<.16;
        const radius=r=>torso?max(r.rx,r.rz)+(seat?4:0):r.r+4;
        const r=radius(a),R=radius(b),d=max(r,R)+clearance+4;
        const scale=torso?max(.45,(a.rz+b.rz+(seat?15:0))/max(1,a.rx+b.rx)):1;
        out.push({u,v,k,r,R,scale,z:torso?a.z:null,
          x0:min(u.x,b.mid.x)-d,x1:max(u.x,b.mid.x)+d,
          y0:min(u.y,b.mid.y)-(torso?40:d),y1:max(u.y,b.mid.y)+(torso?40:d),
          z0:min(u.z,b.mid.z)-d,z1:max(u.z,b.mid.z)+d});
      }
    }
    out.drapes=[];
    for(const id of ['Lthigh','Rthigh']){
      const m=body.joints.get(id),f=new T.Vector3(0,0,1).transformDirection(m);
      if(f.y<.12)continue;
      const mid=new T.Vector3().setFromMatrixPosition(m),side=id[0]==='L'?1:-1;
      const along=new T.Vector3(0,-1,0).transformDirection(m);
      const length=mid.distanceTo(new T.Vector3().setFromMatrixPosition(body.joints.get(id[0]+'shin')));
      const sections=body.parts.get(id).rings.filter(r=>r.t>=0&&r.t<=1);
      const radii=new Float32Array(32);
      for(let i=0;i<32;i++)for(const q of sections)radii[i]=max(radii[i],max(q.rx,q.rz)-abs(i/31-q.t)*length*.4+9);
      out.drapes.push({f,side,mid,along,length,radii});
    }
    return out;
  }
  // A front panel crossing an entire thigh during a large time step
  // cannot be recovered by a nearest-surface test alone. Close the space
  // between the paired thighs and project to the upper or lateral face.
  function sweep(state,shapes){
    const {nodes,N,size}=state;
    for(const {f,side,mid,along,length,radii} of shapes.drapes){
      for(let i=N;i<size;i++){
        const p=nodes[i],x=p.x-mid.x,y=p.y-mid.y,z=p.z-mid.z;
        if(z<0||side*p.x< -35||side*x>180)continue;
        const l=along.x*x+along.y*y+along.z*z;
        if(l<0||l>length+100)continue;
        const r=radii[min(31,round(l/length*31))],u=side*x,h=f.x*x+f.y*y+f.z*z;
        const a=max(0,u),b=max(0,h),e=max(0,l-length);
        const d2=a*a+b*b+e*e;
        if(d2>=r*r)continue;
        if(h<0&&u<r&&l<length+27&&z>50){
          if(side*p.x<mid.x*side+10){p.x+=f.x*(r-h);p.y+=f.y*(r-h);p.z+=f.z*(r-h)}
          else p.x+=side*(r-u);
        }else if(a+b+e>1){
          const d=r/sqrt(d2)-1;
          p.x+=d*(side*a+f.x*b+along.x*e);p.y+=d*(f.y*b+along.y*e);p.z+=d*(f.z*b+along.z*e);
        }else if(u>h&&side*p.x>36)p.x+=side*(r-u);
        else {p.x+=f.x*(r-h);p.y+=f.y*(r-h);p.z+=f.z*(r-h)}
      }
    }
  }
  function project(state,shapes,push,margin){
    if(push)sweep(state,shapes);
    let count=0,deep=0;
    const {nodes,N,size}=state;
    // Reject complete strips that cannot meet a given capsule.
    const minY=state.minY??=new Float32Array(state.H+1),maxY=state.maxY??=new Float32Array(state.H+1);
    for(let j=1;j<=state.H;j++){
      let lo=Infinity,hi=-Infinity;
      for(let i=j*N;i<(j+1)*N;i++){const y=nodes[i].y;lo=min(lo,y);hi=max(hi,y)}
      minY[j]=lo;maxY[j]=hi;
    }
    for(const g of shapes){
      const {u,v,k,r,R,z,scale}=g;
      for(let band=1;band<=state.H;band++){
        if(maxY[band]<g.y0||minY[band]>g.y1)continue;
        for(let i=band*N;i<(band+1)*N;i++){
          const p=nodes[i];
          if(p.x<g.x0||p.x>g.x1||p.y<g.y0||p.y>g.y1||p.z<g.z0||p.z>g.z1)continue;
          let x=p.x-u.x,y=p.y-u.y,w=p.z-u.z;
          const t=min(1,max(0,(x*v.x+y*v.y+w*v.z)*k));
          x-=t*v.x;y-=t*v.y;w-=t*v.z;
          if(z){
            const extra=(x*z.x+y*z.y+w*z.z)*(1/scale-1);
            x+=extra*z.x;y+=extra*z.y;w+=extra*z.z;
          }
          const radius=r+t*(R-r)+margin,d2=x*x+y*y+w*w;
          if(d2>=radius*radius)continue;
          const d=sqrt(d2)||.001;
          let shift=(radius-d)/d;
          if(z){
            const inv=(x*z.x+y*z.y+w*z.z)*(scale-1);
            x+=inv*z.x;y+=inv*z.y;w+=inv*z.z;
          }
          deep=max(deep,shift*sqrt(x*x+y*y+w*w));count++;
          if(push){
            p.x+=x*shift;p.y+=y*shift;p.z+=w*shift;
            minY[band]=min(minY[band],p.y);maxY[band]=max(maxY[band],p.y);
          }
        }
      }
    }
    return {count,deep};
  }
  // Prevent compression of a whole span into a zero-length pleat.
  // The permitted direction rotates from downwards to the top of the
  // raised thigh, so the creased fabric can still fan out sideways.
  function unfold(state,v,warp){
    const {nodes,N,H}=state;
    const lift=max(0,v.Lhip,v.Rhip)*Math.PI/180;if(lift<.46)return;
    for(let i=0;i<N;i++){
      const q=Math.sin(2*Math.PI*i/N);
      if(q<.01)continue;
      const angle=min(1.55,lift*1.21*q);
      const y=-Math.cos(angle),z=Math.sin(angle);
      const pitch=warp*.31*max(0,q);
      for(let k=i+N;k<=i+N*H;k+=N){
        const a=nodes[k-N],b=nodes[k];
        const d=pitch*max(0,1.3-k/(H*N))-(b.y-a.y)*y-(b.z-a.z)*z;
        if(d>0){
          b.y+=d*y;b.z+=d*z;
        }
      }
    }
  }
  function constrain(state,iteration){
    const {nodes,edges:e}=state,reverse=iteration%2,step=reverse?-4:4;
    for(let i=reverse?e.length-4:0;i>=0&&i<e.length;i+=step){
      const a=nodes[e[i]],b=nodes[e[i+1]],d=e[i+2],bias=e[i+3]===2;
      const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,d2=x*x+y*y+z*z;
      const rest=d*(bias?1.17:1.002);
      if(d2<rest*rest)continue;
      const t=(1-rest/sqrt(d2))*(bias?.17:1.47)/(a.w+b.w);
      a.x+=a.w*x*t;a.y+=a.w*y*t;a.z+=a.w*z*t;
      b.x-=b.w*x*t;b.y-=b.w*y*t;b.z-=b.w*z*t;
    }
  }
  function measure(state){
    const {nodes,edges:e}=state;
    let maxStrain=0,over=0,edges=0;
    for(let i=0;i<e.length;i+=4){
      if(e[i+3]===2)continue;
      const a=nodes[e[i]],b=nodes[e[i+1]];
      const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
      const strain=sqrt(x*x+y*y+z*z)/e[i+2]-1;
      maxStrain=max(maxStrain,strain);
      if(strain>threshold)over++;
      edges++;
    }
    return {over,edges,maxStrain};
  }
  function fabric(body,cloth,N,H,model,doc){
    body.joints=model.frames;
    const rows=body.rows,byId=new Map(rows.map(row=>[row.p.id,row.mesh.attributes.position.array]));
    const state=cloth.fabric??=topology(rows,N,H,body.pattern);
    const {nodes,size}=state,shapes=proxy(body),skirt=rows.at(-1),xyz=skirt.mesh.attributes.position.array;
    for(let i=0;i<nodes.length;i++){
      const p=nodes[i],a=byId.get(p.id),k=p.index;
      p.px=p.x;p.py=p.y;p.pz=p.z;
      p.x=a[k];p.y=a[k+1];p.z=a[k+2];
      if(state.first){p.px=p.x;p.py=p.y;p.pz=p.z}
    }
    state.first=false;
    const before=measure(state),initial=project(state,shapes,true,clearance);
    let self=0,layers=0,bodyHits=initial.count;
    const v=doc.values,warp=body.pattern.data.length/H;
    const passes=body.fast?96:205;
    for(let it=0;it<passes;it++){
      constrain(state,it);
      if(it===1||it===19||it===passes-3){
        const [a,b]=state.contact();self+=a;layers+=b;
      }
      if(it%6===5||it===passes-1){
        unfold(state,v,warp);
        bodyHits+=project(state,shapes,true,clearance).count;
      }
      if(it%12===11&&measure(state).maxStrain<.105)break;
    }
    // If a tight edge remains, iterate again using the spare
    // collision margin. No change to cut lengths or to the audit limit.
    for(let it=0;it<24&&measure(state).maxStrain>.108;it++){
      for(let j=0;j<5;j++)constrain(state,j);
      unfold(state,v,warp);bodyHits+=project(state,shapes,true,3).count;
    }
    const residual=project(state,shapes,false,0);
    for(let i=0;i<size;i++){
      const p=nodes[i],k=p.index;
      xyz[k]=p.x;xyz[k+1]=p.y;xyz[k+2]=p.z;
      if(!p.i)xyz.set(xyz.subarray(k,k+3),k+3*N);
    }
    // Diagnostics use a dry pass, restoring every position afterwards.
    const [remSelf,remLayers]=state.contact();
    for(let i=0;i<size;i++){
      const p=nodes[i],k=p.index;p.x=xyz[k];p.y=xyz[k+1];p.z=xyz[k+2];
    }
    const sim=cloth.sim;
    // The renderer may sample the same 60 Hz cloth step many times
    // during slow motion. Feed corrections back once per solver step.
    if(cloth.correctedTick!==sim.ticks)sim.samples.forEach(({i},j)=>{
      if(!sim.mass[j])return;
      for(let a=0;a<3;a++){
        const k=3*j+a,delta=.62*(xyz[3*i+a]-sim.x[k]);
        sim.x[k]+=delta;sim.prev[k]+=delta*.93;
      }
    });
    cloth.correctedTick=sim.ticks;
    S.fieldNormals(skirt.mesh);skirt.mesh.computeBoundingBox();
    body.fabric={...measure(state),before:before.maxStrain,initial:initial.count,deep:residual.deep,
      inside:residual.count,bodyHits,self,layers,remSelf,remLayers,points:size-N,threshold,gap};
  }
  P.fabric=fabric;
  P.fabricTools={topology,proxy,project,measure};
})(AltSolid,THREE);
