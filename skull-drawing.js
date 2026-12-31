// Three feature-specific cross sections from the current evaluated solid.
// Orthogonal intercepts are lengths in the chosen direction, not normal thickness.
(function(S,T,C){
  'use strict';
  const V=T.Vector3,axis=i=>new V().setComponent(i,1);
  function slices(model,row){
    const {p,mesh}=row,field=p.sculpt.field;
    const data=S.skullData[field.atlas],kind=p.id.replace(/^[LR]/,'');
    const inv=model.frames.get(p.frame).clone().invert();
    const g=mesh.toNonIndexed().applyMatrix4(inv),scale=p.sculpt.detail?.scale||field.unit;
    const side=p.sculpt.side;
    const result=S.skull.sites[kind].map(([x,y,z,dir,r,label],j)=>{
      const point=new V(side*x,y,z).multiplyScalar(scale);
      // Bind the datum to the same neutral section map used by the editable surface.
      const origin=row.sitePoints?.[j]?.clone().applyMatrix4(inv)||point;
      const normal=j===0?(dir===1?2:1):j===1?(dir===0?2:0):(Math.abs(dir)===2?1:2);
      // Horizontal, sagittal and frontal cuts, expressed in the same body axes.
      const n=axis(normal);
      const u=(normal===1?new V(0,0,-1):new V(0,1,0)).cross(n);
      const v=u.clone().cross(n);
      const segments=S.section(g,n,origin);
      const ax=axis(Math.abs(dir));
      const intercept=Math.abs(ax.dot(u))>.5?0:1;
      const hits=[];
      for(const [a,b] of segments){
        const f=a[1-intercept],h=b[1-intercept];
        if((f>0)!==(h>0))hits.push((h*a[intercept]-f*b[intercept])/(h-f));
      }
      hits.sort((a,b)=>a-b);
      let span=null;
      for(let i=1;i<hits.length;i+=2){
        const a=hits[i-1],b=hits[i];
        if(b-a<.02)continue;
        if(!span||Math.abs(a+b)<Math.abs(span[0]+span[1]))span=[a,b];
      }
      const thickness=span&&Math.abs(span[0]+span[1])<r*2*scale?span[1]-span[0]:null;
      return {label,normal,origin,span,thickness,segments,intercept,dir,r,scale,axes:[u,v]};
    });
    g.dispose();
    return {result,data};
  }
  function sheet(model,row){
    const {result,data}=slices(model,row),p=row.p;
    const doc=C.empty();doc.paper='A3';
    const bounds=result.map(q=>{
      const box=new T.Box2();
      for(const seg of q.segments)for(const a of seg)box.expandByPoint(new T.Vector2(...a));
      return {mid:box.getCenter(new T.Vector2()),size:box.getSize(new T.Vector2())};
    });
    const k=doc.scale=Math.ceil(Math.max(.05,...bounds.map(b=>Math.max(b.size.x/116,b.size.y/125)))*100)/100;
    const pt=(x,y)=>[x*k,y*k];
    const item=(kind,points,props)=>C.insert(doc,{k:kind,p:points,...props});
    doc.layers[0].color='#173850';
    doc.layers[1].color='#496478';
    doc.layers[2].color='#008479';doc.layers[2].dash='solid';
    const label=(x,y,t,size=3.2,layer=1)=>item('text',[pt(x,y)],{text:t,layer,size:size*k,weight:600});
    const line=(a,b,layer=0,width=.24)=>{if(C.dist(a,b)>.00001)item('line',[a,b],{layer,width:width*k})};
    const rule=y=>line(pt(10,y),pt(410,y),1,.17);
    label(11,16,'AltSpice    /    '+p.name+'　局所断面図',6.3,0);
    label(278,15,'FMA '+data.fma+'   ·   '+p.id+'   /   A3   /   mm',4);
    rule(23);
    label(11,31,'原断面の間隔   '+data.step+' mm      ｜      図面縮尺   1 : '+k+'      ｜      選択骨の組立後の表面を、骨の所属座標系で切断',3.6);
    const meta=doc.skullSheet={id:p.id,fma:data.fma,sections:[]};
    for(const [j,q] of result.entries()){
      const left=12+134*j,center=left+64,{mid}=bounds[j];
      const map=a=>[center*k+a[0]-mid.x,126*k+a[1]-mid.y];
      label(left,45,'ABC'[j]+'    '+['骨板','稜線','窪み'][j]+'   /   '+q.label,4.5,0);
      const coord=q.origin.getComponent(q.normal);
      label(left,53,['矢状断','水平断','前額断'][q.normal]+'    '+'XYZ'[q.normal]+' = '+coord.toFixed(2)+' mm',3.5);
      for(const [a,b] of q.segments)line(map(a),map(b),0,.33);
      if(!q.segments.length)label(left,128,'この位置では骨と交差しません');
      else{
        const [x,y]=map([0,0]).map(q=>q/k);
        if(x>=left&&x<=left+128&&y>55&&y<196){
          line(pt(x-2,y),pt(x+2,y),2);line(pt(x,y-2),pt(x,y+2),2);
        }
        if(j===0&&q.thickness){
          const [a,b]=q.span.map(t=>map(q.intercept?[0,t]:[t,0]));
          line(a,b,2,.84);
        }
      }
      const xyz=q.origin.toArray().map(v=>v.toFixed(1));
      label(left,198,'基準点  XYZ     '+xyz.join('    '),3.25);
      label(left,208,j===0?(q.thickness?'断面の通過長   '+q.thickness.toFixed(2)+' mm  （'+'XYZ'[q.dir]+'方向）':'基準線の交差なし'):
        (j===1?'稜線の起伏   '+p.sculpt.params.edgeLift:'深さ補正   '+p.sculpt.params.hollow)+' mm',4,2);
      meta.sections.push({site:q.label,plane:q.normal,xyz:q.origin.toArray(),length:j===0?q.thickness:null});
    }
    rule(216);
    label(11,228,'部品図と共通の設定値',4.2,0);
    label(81,228,'CAD の緑色の数字を変更し、人体設計で同じ骨に読み込むと再作図できます。',3.2);
    doc.boneSheet={version:1,id:p.id,fields:[]};
    for(const [i,[key,title,,, ,unit]] of p.shapeSpecs.entries()){
      const x=12+134*Math.floor(i/6),y=237+6.2*(i%6);
      label(x,y,title,3.25);
      const e=label(x+74,y,String(p.sculpt.params[key]),3.5,2);label(x+92,y,unit,3.25);
      doc.boneSheet.fields.push({key,entity:e.id});
    }
    rule(274);
    label(11,281,'緑の十字は作図基準点。A の緑線は基準点近くの骨内を通る区間で、面に垂直な最小厚とは異なります。図示した値は作図用です。',3.1);
    label(11,289,'BodyParts3D, © The Database Center for Life Science  /  CC BY-SA 2.1 Japan  /  AltSpice 断面再構成・寸法補正',3.1);
    return C.valid(doc);
  }
  Object.assign(S.skull,{slices,sheet});
})(AltSolid,THREE,AltCAD);
