// Local working drawings cut through the very same posed mesh as the viewer.
(function(S,T,C){
  'use strict';
  const {check}=C,E=S.ends,V=T.Vector3;
  function specs(p,i){
    if(!p.muscle)return E.boneSpec;
    const width=p.muscleSpecs[i?5:4];
    return [[...width,.1],...E.tendonSpec(p.id.slice(1),i)];
  }
  function set(doc,p,i,params){
    const e=doc.edits[p.id]??={},a=e.ends??={};
    if(!params){
      delete a[i];
      if(p.muscle&&e.muscle)delete e.muscle[i?'to':'from'];
      return;
    }
    for(const [k,v] of Object.entries(params)){
      if(k==='from'||k==='to')(e.muscle??={})[k]=v;
      else (a[i]??={})[k]=v;
    }
  }
  function values(p,i){
    const params={...p.ends[i].params};
    if(p.muscle){
      const key=i?'to':'from';params[key]=p.muscle.params[key];
    }
    return params;
  }
  function coordinates(model,row,i){
    const {center,x,normal,w,h,foot}=row.ends[i];
    const z=x.clone().cross(normal).normalize(),y=normal.clone().cross(z).normalize();
    const mat=new T.Matrix4().makeBasis(y,normal,z).setPosition(center).invert();
    const bone=foot?model.parts.get(row.p.path.at(-i).on):row;
    const r=Math.max(w,h,.1);
    return {bone,mat,r,w,h,foot,center};
  }
  // Plane-triangle intersection, then window clip in local metric coordinates.
  function cuts(mesh,mat,dir,level,limit,emit){
    const a=mesh.attributes.position,idx=mesh.index.array;
    const p=new Float64Array(3*a.count),v=new V();
    for(let i=0;i<a.count;i++){
      v.fromBufferAttribute(a,i).applyMatrix4(mat);
      const j=i*3;
      p[j]=dir===2?v.z:v.x;p[j+1]=dir===1?v.z:-v.y;
      p[j+2]=(dir===0?v.z:dir===1?v.y:v.x)-level;
    }
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3;
      if((p[a+2]<0)===(p[b+2]<0)&&(p[a+2]<0)===(p[c+2]<0))continue;
      let A,B;
      for(let k=0;k<3;k++){
        const m=idx[i+k]*3,n=idx[i+(k+1)%3]*3;
        if((p[m+2]<0)===(p[n+2]<0))continue;
        const f=p[m+2]/(p[m+2]-p[n+2]);
        const q=[p[m]+(p[n]-p[m])*f,p[m+1]+(p[n+1]-p[m+1])*f];
        if(!A)A=q;else B=q;
      }
      let lo=0,hi=1;
      for(let j=0;j<2;j++){
        const d=B[j]-A[j];
        if(Math.abs(d)<1e-12){if(Math.abs(A[j])>limit)hi=-1;continue}
        const u=(-limit-A[j])/d,v=(limit-A[j])/d;
        lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
      }
      if(lo<hi){
        const point=t=>[A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t];
        emit(point(lo),point(hi));
      }
    }
  }
  function sheet(model,row,i){
    const {p}=row,{bone,mat,r,foot,center,w,h}=coordinates(model,row,i);
    const site=p.ends[i],d=C.empty(),L=r*1.48,s=d.scale=Math.max(.01,Math.ceil(1000*L/58)/1000);
    d.paper='A3';d.grid=s;
    [['骨断面','#145678'],['腱・付着面','#b8532c'],['基準線','#94adba'],['注記','#17364a'],['設定値','#00816c']].forEach(([name,color],j)=>{
      d.layers[j]={...d.layers[0],name,color,locked:j!==4,dash:j===2?'center':'solid'};
    });
    const label=(x,y,text,size=4,layer=3)=>C.insert(d,{k:'text',layer,text,p:[[x*s,y*s]],size:size*s});
    const line=(a,b,layer,width=.29)=>{
      if(Math.hypot(a[0]-b[0],a[1]-b[1])>1e-6)C.insert(d,{k:'line',p:[a,b],layer,width});
    };
    const rule=(x,y,u,v)=>line([x*s,y*s],[u*s,v*s],2,.15);
    const fmt=v=>Number(v.toFixed(3));
    label(12,14,'AltSpice   /   '+p.name+'    ・    '+site.name+(foot?'    /    '+bone.p.name:'    /    '+E.profiles[site.type]),6);
    label(332,14,p.id+'    E'+(i+1),4.6);
    rule(12,20,408,20);
    for(const [pos,title] of ['A－A    幅方向の断面',foot?'付着外周    骨面への投影':'等深線    局所接平面に平行','B－B    奥行方向の断面'].entries()){
      const x=74+136*pos,y=99;
      label(x-58,31,title,4.5);rule(x-60,y,x+60,y);rule(x,y-60,x,y+60);
      const draw=(mesh,level,layer,width)=>cuts(mesh,mat,pos,level,L,(a,b)=>{
        const coord=q=>[x*s+q[0],y*s+q[1]];
        line(coord(a),coord(b),layer,width);
      });
      if(pos===1){
        if(foot){
          const pts=foot.loop.map(k=>{
            const v=new V(...foot.points[k]).add(center).applyMatrix4(mat);
            return [x*s+v.x,y*s+v.z];
          });
          C.insert(d,{k:'poly',layer:1,p:pts,closed:true,width:.45});
        }else for(const [j,t] of [0,-.16,-.36].entries())draw(bone.mesh,t*r,0,[.52,.32,.17][j]);
        label(x+53,y-2,'A');label(x+2,y-54,'B');
      }else{
        draw(bone.mesh,0,0,.47);
        if(foot)draw(row.mesh,0,1,.34);
      }
    }
    rule(12,166,408,166);
    const params=values(p,i);
    d.endSheet={version:1,id:p.id,site:i,fields:[]};
    for(const x of [15,148]){
      label(x,179,'形状パラメータ');label(x+72,179,'設定値');label(x+98,179,'単位');
    }
    specs(p,i).forEach(([key,name,,,,unit],j)=>{
      const x=15+133*Math.floor(j/4),y=193+j%4*13;
      label(x,y,name);label(x+98,y,unit);
      const e=label(x+72,y,String(params[key]),4.5,4);
      d.endSheet.fields.push({key,entity:e.id});
    });
    label(283,179,'現在の組立寸法    /    mm');
    label(283,193,(foot?'付着幅 × 奥行':'編集域の幅 × 奥行')+'    '+fmt(2*w)+' × '+fmt(2*h));
    label(283,206,foot?'骨面に沿った面積    '+fmt(foot.area)+' mm²':'等深線    0 / −'+fmt(r*.16)+' / −'+fmt(r*.36));
    label(283,219,'中心 XYZ    '+center.toArray().map(fmt).join('   '));
    label(283,232,'表示範囲    ±'+fmt(L)+' mm');
    rule(12,244,408,244);
    label(14,256,'断面の上方が骨の外側です。青は骨、赤褐色は腱。断面と投影は選択部を中心に切り出しています。');
    label(14,267,'緑の設定値を編集し、同じ部品の同じ部位で「図面から反映」を選ぶと形状を更新できます。');
    label(14,284,'人体設計    /    局所詳細図　　　　模式形状・寸法は作図用の近似値です。',3.8);
    return C.valid(d);
  }
  function read(d,p,i){
    C.valid(d);
    const m=d.endSheet,list=specs(p,i),used=new Set(),params={};
    check(m?.version===1&&m.id===p.id&&m.site===i&&d.unit==='mm'&&Array.isArray(m.fields)&&m.fields.length===list.length,
      '選択した部品と部位に対応する端部図を開いてください。');
    for(const [key,name,,lo,hi] of list){
      const ref=m.fields.find(f=>f.key===key),e=d.items.find(t=>t.id===ref?.entity);
      check(e?.k==='text'&&!used.has(e.id)&&/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(e.text.trim())&&+e.text>=lo&&+e.text<=hi,
        name+' は '+lo+'〜'+hi+' で設定してください。');
      used.add(e.id);params[key]=+e.text;
    }
    return params;
  }
  // Each strand starts on an actual cap triangle and samples the same
  // non-circular cross-sections as the outer sheath. Do not infer stress.
  function bundles(row,i){
    const {muscle:m,sides:n,rings}=row,{foot:f,center}=row.ends[i];
    const a=m.sweep.attributes.position,params=m.recipe.params;
    const path=i?rings.slice(m.j).reverse():rings.slice(0,m.i+1);
    const vertices=f.points.map(p=>new V(...p).add(center)),faces=f.faces;
    const tri=new T.Triangle(),v=new V();
    function closest(point){
      let min=Infinity,hit=new V();
      for(let j=0;j<faces.length;j+=3){
        tri.set(vertices[faces[j]],vertices[faces[j+1]],vertices[faces[j+2]]).closestPointToPoint(point,v);
        const d=v.distanceToSquared(point);
        if(d<min){min=d;hit.copy(v)}
      }
      return hit;
    }
    const count=params.count,D=Math.max(.035,Math.min(params.dia,.53*params.thick,
      .6*Math.sqrt(f.area/count),.62*Math.sqrt(params.thick*(i?params.to:params.from)/count)));
    const result=[];
    for(let j=0;j<count;j++){
      const slot=j*2.39996323*n/(2*Math.PI)%n,k=Math.floor(slot);
      const radius=.82*Math.sqrt((j+.5)/count),points=[];
      for(const r of path){
        const edge=new V().fromBufferAttribute(a,r.start+k)
          .lerp(v.fromBufferAttribute(a,r.start+(k+1)%n),slot-k);
        const point=r.center.clone().lerp(edge,radius);
        if(!points.length)points.push(closest(point));
        else if(points.at(-1).distanceTo(point)>1e-4)points.push(point);
      }
      if(points.length<2)continue;
      // Limit the sweep controls for unusually dense custom profiles.
      const trace=points.length>48?Array.from({length:48},(_,u)=>points[Math.round(u*(points.length-1)/47)]):points;
      const g=S.sections(trace,[[0,D*.12,D*.12],[.12,D*.82,D*.82],[.6,D,D],[1,D*.72,D*.72]],
        path[0].x,8,Math.min(96,trace.length*2));
      result.push({mesh:g.mesh,origin:trace[0]});
    }
    return result;
  }
  Object.assign(E,{specs,values,set,coordinates,sheet,read,bundles});
})(AltSolid,THREE,AltCAD);
