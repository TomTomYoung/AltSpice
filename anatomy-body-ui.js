(function(S,T,C){
  'use strict';
  const B=S.bodyFEM,V=T.Vector3,$=id=>document.getElementById(id);
  const fmt=x=>Math.abs(x)<1e-14?'0':Math.abs(x)<.0001||Math.abs(x)>9999?x.toExponential(2):String(+x.toPrecision(4));
  const signed=x=>(x>1e-14?'+':'')+fmt(x);
  const unit=k=>k==='move'?'mm':'MPa';
  const vector=v=>v.toArray().map(signed).join(' / ');
  const range=(a,key)=>a.peak[key].value;
  function displayed(a,key,cut,level,gain,limit){
    const {mesh,fields,row,displacements}=a;
    const {g,box,bricks,nodes}=mesh;
    const xyz=[],colors=[],ids=[],ix=[],edges=[],contour=[];
    function triangle(l,m,n,id,back=false){
      const index=xyz.length/3,rgb=S.bite.heat(Math.sqrt(fields[key][id]/Math.max(1e-30,limit)));
      for(const p of [l,m,n]){xyz.push(p.x,p.y,p.z);colors.push(...rgb)}
      ix.push(index,index+1,index+2);ids.push(id);
      if(back){
        ix.push(index,index+2,index+1);ids.push(id);
      }
    }
    if(cut){
      const h=box.min.y+(box.max.y-box.min.y)*level;
      // Intersect the original unvoxelised surface with this same plane.
      // Keep the outer part of cut cells visible but subdued, and indicate
      // the exact cross section explicitly with a contour.
      const pos=g.attributes.position,idx=g.index.array;
      const v=new V(),w=new V();
      for(let i=0;i<idx.length;i+=3){
        const points=[];
        for(let j=0;j<3;j++){
          v.fromBufferAttribute(pos,idx[i+j]);w.fromBufferAttribute(pos,idx[i+(j+1)%3]);
          if((v.y<h)!==(w.y<h))points.push(v.clone().lerp(w,(h-v.y)/(w.y-v.y)));
        }
        if(points.length===2)contour.push(points);
      }
      for(const b of bricks)for(let k=0;k<6;k++){
        const t=b.tets[k],points=[];
        for(let j=0;j<4;j++)for(let r=j+1;r<4;r++){
          const l=nodes[t[j]],m=nodes[t[r]];
          if((l.y<h)===(m.y<h))continue;
          points.push(l.clone().lerp(m,(h-l.y)/(m.y-l.y)));
        }
        if(points.length<3)continue;
        const mid=points.reduce((v,p)=>v.add(p),new V()).divideScalar(points.length);
        points.sort((p,q)=>Math.atan2(p.z-mid.z,p.x-mid.x)-Math.atan2(q.z-mid.z,q.x-mid.x));
        for(let j=0;j<points.length;j++)edges.push([points[j],points[(j+1)%points.length]]);
        for(let j=2;j<points.length;j++)triangle(points[0],points[j-1],points[j],6*b.index+k,true);
      }
    }else{
      // Interpolate the displacement on each original vertex by tetrahedral
      // shape functions. Colour every face by its centroid's containing cell.
      const pos=g.attributes.position,ind=g.index.array;
      const origin=Array.from({length:pos.count},(_,j)=>new V().fromBufferAttribute(pos,j));
      const moved=origin.map(v=>{
        const {b,s,weights}=mesh.locate(v),q=v.clone();
        for(let j=0;j<4;j++)q.addScaledVector(displacements[b.tets[s][j]],gain*weights[j]);
        return q;
      });
      const mid=new V();
      for(let j=0;j<ind.length;j+=3){
        const l=ind[j],m=ind[j+1],n=ind[j+2];
        const {b,s}=mesh.locate(mid.copy(origin[l]).add(origin[m]).add(origin[n]).divideScalar(3));
        triangle(moved[l],moved[m],moved[n],b.index*6+s);
      }
    }
    const out=new T.BufferGeometry();
    out.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    out.setIndex(ix);out.computeVertexNormals();out.computeBoundingBox();
    if(!ix.length)out.boundingBox.copy(box);
    return {mesh:out,p:row.p,vertexRGB:new Uint8Array(colors),cellIds:ids,edges,contour};
  }
  const param=B.parameters;
  const axes=['+X','-X','+Y','-Y','+Z','-Z'];
  function input(d,row){
    const q=d.bodyFEM?.[row.p.id]||{};
    return {from:0,to:B.pair(row,q.from??0),...B.defaults,...q};
  }
  S.anatomy.bodyUI=function({panel,el,button,control,choose,apply,renderPanel,scene,view,state,focus,note,save}){
    let key='vm',cut=false,gain=1,level=.5,current,answer,stat,probe,baseline,baseResult,source,baselineSolve;
    const activate=()=>{current=null;answer=null};
    function orient(){view.orient(cut?0:18,cut?89.999:10)}
    function updateMode(c){
      cut=c;focus();orient();scene();
    }
    function commit(update){
      const {row}=state();
      if(apply(d=>{const records=d.bodyFEM??={};records[row.p.id]={...input(d,row),...update}})){
        renderPanel();scene();
      }
    }
    function select(parent,title,list,value,onchange,id){
      const e=el('select',parent);
      for(const [k,name] of list)e.add(new Option(name,k));
      e.id=id;e.setAttribute('aria-label',title);e.value=value;e.onchange=()=>onchange(e.value);return e;
    }
    function build(){
      const {model,row,doc}=state(),{p,muscle}=row,m=!!muscle;
      if(current!==p.id){
        current=p.id;cut=false;level=.5;gain=m?1:100;probe=null;orient();
      }
      const opt=input(doc,row);
      select(panel,'解析する骨・筋',model.rows.filter(r=>r.ends).map(({p})=>[p.id,(p.muscle?'筋  ':'骨  ')+p.name]),
        p.id,choose,'bfPart');
      const modes=el('div',panel,null,'shapeActions');
      button(modes,'表面',()=>updateMode(false),'').id='bfSurface';
      button(modes,'内部断面',()=>updateMode(true),'').id='bfCut';
      button(modes,'最大位置',()=>{
        probe=answer.peak[key].id;
        const {box}=answer.mesh;
        level=(answer.centers[probe].y-box.min.y)/(box.max.y-box.min.y);
        updateMode(true);
      },'').id='bfPeak';
      const metric=el('div',panel,null,'bfMetric');
      select(metric,'指標',Object.entries(B.metrics),key,v=>{key=v;probe=null;scene()},'bfMetric');
      const fine=el('label',metric),check=el('input',fine);
      check.type='checkbox';check.checked=opt.fine;check.id='bfFine';el('span',fine,'細分割');
      check.onchange=()=>commit({fine:check.checked});
      const slice=el('div',panel,null,'femOptions');slice.id='bfSlice';
      el('span',slice,'断面位置');
      const slider=el('input',slice);
      Object.assign(slider,{type:'range',min:.1,max:99.9,step:.1,id:'bfLevel'});
      slider.setAttribute('aria-label','部品長軸の断面位置');
      slider.oninput=()=>{level=+slider.value/100;probe=null;scene()};
      el('span',slice).id='bfPercent';
      const deform=el('div',panel,null,'femOptions');deform.id='bfDeform';
      el('span',deform,'変位の表示倍率');
      select(deform,'変位の表示倍率',[0,1,5,10,25,100,500,1000].map(k=>[k,k===0?'変形前':k+' 倍']),gain,
        v=>{gain=+v;scene()},'bfGain');
      const box=el('div',panel,null,'endMetrics');
      for(const id of ['bfMax','bfMove','bfVector','bfTilt','bfReaction','bfProbe','bfDiff'])el(id==='bfMax'?'b':'div',box).id=id;
      const bar=el('div',panel,null,'shapeActions');
      button(bar,'基準を記録',()=>{
        const {doc,model}=state();
        baseline={model,doc};baselineSolve=B.study(model,doc.bodyFEM);
        baseResult=stat;scene();note('全310部品の形状・荷重・材料を基準にしました。');
      },'').id='bfBase';
      button(bar,'分割を比較',compare,'').id='bfCompare';
      button(bar,'310点の一覧',report,'').id='bfReport';
      el('p',panel).id='bfConvergence';
      const lead=el('div',panel,m?'起始と停止を支持':'片持ち荷重試験','subhead');
      button(lead,'この部品を戻す',()=>{
        if(apply(d=>{if(d.bodyFEM)delete d.bodyFEM[p.id]})){renderPanel();scene()}
      });
      if(!m){
        for(const [k,title] of [['from','固定部'],['to','荷重部']]){
          const wrap=el('div',panel,null,'femOptions');
          el('span',wrap,title);
          select(wrap,title,p.ends.map((e,i)=>[i,e.name]),opt[k],v=>{
            const other=k==='from'?'to':'from';
            commit({[k]:+v,[other]:opt[other]===+v?opt[k]:opt[other]});
          },'bf'+k);
        }
        const dir=el('div',panel,null,'femOptions');el('span',dir,'荷重方向');
        select(dir,'荷重方向',axes.map((t,i)=>[t,t+'  '+['左','右','上','下','前','後'][i]]),opt.axis,
          v=>commit({axis:v}),'bfAxis');
        const muscles=model.rows.filter(r=>r.muscle&&[0,1].some(i=>r.p.path.at(-i).on===p.id));
        if(muscles.length){
          const l=el('label',panel,null,'bfLinked'),linked=el('input',l);
          linked.id='bfLinked';linked.type='checkbox';linked.checked=opt.linked;
          linked.onchange=()=>commit({linked:linked.checked});el('span',l,'付着する '+muscles.length+' 筋の反力を加える');
          if(opt.linked){
            const list=el('details',panel);el('summary',list,'反力の内訳と筋の編集');
            el('div',list).id='bfMuscles';
          }
        }else el('p',panel,'この骨に接続された筋はありません。外力のみを計算します。');
      }
      const fields=el('div',panel,null,'shapeFields biteForm');
      for(const k of (m?['active','muscleE','tendonE','nu']:['load','boneE','nu'])){
        const [name,lo,hi,step,u]=param[k];
        control(fields,name,opt[k],lo,hi,step,u,(d,v)=>{
          const settings=d.bodyFEM??={};
          (settings[p.id]??={})[k]=v;
        },'bf-'+k);
      }
      if(m)for(const i of [0,1])button(panel,(i?'停止  ':'起始  ')+p.attachments[i],()=>choose(p.path.at(-i).on));
      el('p',panel).id='bfStats';
      button(panel,'要素ごとの CSV',elements).id='bfElements';
      el('p',panel,'部品別の微小変形試験です。筋の反力は骨に一方向に渡します。全身の関節接触は含みません。材料・荷重は作例の仮定値です。');
      el('p',panel,'色は平方根目盛です。断面の白線は実形状、暗部は形状外の格子です。P95 は体積重み付き95パーセンタイルです。最大位置は支持部・粗い格子の影響を受けます。「分割を比較」で感度を確認してください。');
    }
    function inspect(){
      const a=answer,i=probe??a.peak[key].id,v=a.centers[i].clone().applyMatrix4(a.mesh.world);
      const b=a.mesh.bricks[Math.floor(i/6)];
      $('bfProbe').textContent='要素 '+(i+1)+'  '+b.region+'  '+fmt(a.fields[key][i])+' '+unit(key)+
        ' ｜ '+(b.weights[i%6]?'内部標本':'補助格子')+' XYZ  '+vector(v)+' mm';
    }
    function calculate(){
      const {model,row,doc}=state();
      if(answer?.row!==row||source!==doc){
        answer=B.study(model,doc.bodyFEM)(row);stat=B.summary(answer);
        baseResult=baseline?B.summary(baselineSolve(baseline.model.parts.get(row.p.id))):null;
        source=doc;probe=null;$('bfConvergence').textContent='';
      }
    }
    function annotate(draw,{W,H,short,project,add,dot,names}){
      const y=short?21:62,x=W/2,step=short?1.4:2.3;
      if(cut){
        const path=list=>list.map(([a,b])=>'M'+project(a).join(' ')+'L'+project(b).join(' ')).join('');
        add('path',{d:path(draw.edges),stroke:'#173344','stroke-width':.55,opacity:.52,fill:'none'});
        // Stitch the independently intersected surface edges into even-odd loops.
        const key=p=>p.x.toFixed(6)+'/'+p.z.toFixed(6),adj=new Map(),used=new Set();
        for(const pair of draw.contour)for(const v of pair){
          if(!adj.has(key(v)))adj.set(key(v),[]);
          adj.get(key(v)).push(pair);
        }
        let mask='M0 0H'+W+'V'+H+'H0Z';
        for(const start of draw.contour)if(!used.has(start)){
          let p=start[0],pair=start;
          mask+='M'+project(p).join(' ');
          while(pair){
            used.add(pair);
            p=key(pair[0])===key(p)?pair[1]:pair[0];
            mask+='L'+project(p).join(' ');
            if(key(p)===key(start[0]))break;
            pair=adj.get(key(p)).find(e=>!used.has(e));
          }
          mask+='Z';
        }
        add('path',{d:mask,'fill-rule':'evenodd',fill:'#122c40','fill-opacity':.72});
        add('path',{d:path(draw.contour),stroke:'#fffdf0','stroke-width':1.6,fill:'none'});
      }
      function label(x,y,str,anchor='middle',size=12){
        add('text',{x,y,'text-anchor':anchor,'font-size':size,fill:'#fff',stroke:'#112738',
          'stroke-width':3,'paint-order':'stroke'}).textContent=str;
      }
      label(x-28*step,y,B.metrics[key]+'  0','end',short?10:12);
      label(x+28*step,y,fmt(limit())+' '+unit(key),'start',short?10:12);
      for(let j=0;j<50;j++)add('rect',{x:x+(j-25)*step,y:y-8,width:step+1,height:8,
        fill:'rgb('+S.bite.heat(j/49).join(',')+')'});
      label(x,y+11,fmt(limit()*.25),'middle',10);
      if(!names)return;
      const a=answer;
      if(!cut)for(const i of [a.from,a.to]){
        const p=a.patch[i].center;
        const [u,v]=project(p.clone().addScaledVector(a.displacement(p),gain).applyMatrix4(a.mesh.local));
        dot(u,v,4,i===a.from?'#5dd8e4':'#ffbf62');
        const str=a.row.muscle?(i?'停止':'起始'):(i===a.from?'支持':'荷重');
        label(u+(u<x?-10:10),v+3,str,u<x?'end':'start',11);
      }
      if(probe!=null){
        const loc=a.centers[probe].clone();
        if(!cut)loc.addScaledVector(a.displacement(loc.clone().applyMatrix4(a.mesh.world))
          .applyMatrix3(new T.Matrix3().setFromMatrix4(a.mesh.local)),gain);
        const [u,v]=project(loc);
        add('circle',{cx:u,cy:v,r:6,stroke:'white',fill:'none','stroke-width':2});
        label(u,v-10,'#'+(probe+1)+'  '+fmt(a.fields[key][probe])+' '+unit(key));
      }
      label(x,H-(short?15:54),cut?'未変形断面  '+fmt(level*100)+'%':'変位 × '+gain, 'middle',11);
    }
    function limit(){
      return Math.max(range(stat,key),baseResult?range(baseResult,key):0);
    }
    function update(){
      try{
        calculate();
        const {row,focused}=state(),a=answer;
        $('bfSurface').setAttribute('aria-pressed',focused&&!cut);$('bfCut').setAttribute('aria-pressed',focused&&cut);
        $('bfSlice').hidden=!cut;$('bfDeform').hidden=cut;
        $('bfPercent').textContent=fmt(level*100)+'%';$('bfLevel').value=level*100;
        $('bfMax').textContent=B.metrics[key]+'  最大 '+fmt(range(stat,key))+' '+unit(key)+'　P95 '+fmt(stat.p95[key]);
        $('bfMove').textContent='最大節点変位 '+fmt(a.maxMove)+' mm';
        $('bfVector').textContent='XYZ  '+vector(a.vector)+' mm';
        $('bfTilt').textContent=row.muscle?'両端の支持節点を固定':'端部間の傾き '+fmt(a.angle)+'°  軸別 '+vector(a.rotationVector)+'°';
        $('bfReaction').textContent=(row.muscle?'起始':'支持')+'反力 '+fmt(stat.reaction)+' N ｜ '+stat.count+' 要素';
        $('bfDiff').textContent=baseResult?'基準差  最大 '+signed(range(stat,key)-range(baseResult,key))+' '+unit(key)+
          ' ｜ 変位 '+signed(stat.maxMove-baseResult.maxMove)+' mm'+(row.muscle?'':' ｜ 傾き '+signed(a.angle-baseResult.angle)+'°'):'';
        $('bfStats').textContent='格子 '+a.mesh.counts.join(' × ')+' ｜ '+stat.nodes+' 節点 ｜ 体積差 '+signed((stat.ratio-1)*100)+
          '% ｜ 力の残差 '+fmt(a.residual)+' N ｜ 最大ひずみノルム '+fmt(stat.maxStrain*100)+'%';
        if($('bfMuscles')){
          const list=$('bfMuscles');list.replaceChildren();
          for(const f of a.pulls)button(list,state().model.parts.get(f.id).p.name+' '+fmt(f.vector.length())+' N',()=>choose(f.id));
        }
        inspect();$('bfPeak').disabled=false;
        const warn=stat.maxStrain>.05||Math.abs(stat.ratio-1)>.05;
        note(warn?'大きなひずみまたは体積差があります。荷重と分割を確認してください。':
          '局所座標で表示。位置・変位は全身 XYZ。立体をクリックして要素を選択。',warn);
        if(!focused)return null;
        const draw=displayed(a,key,cut,level,gain,limit());
        return {terminal:true,body:true,fem:true,mode:cut?'slice':'body',
          rows:[draw],measure:fmt(a.maxMove)+' mm',annotate:args=>annotate(draw,args),
          probe:i=>{probe=i;inspect();scene()}};
      }catch(err){
        answer=null;note(err.message,true);
        for(const n of ['bfMax','bfMove','bfVector','bfTilt','bfReaction','bfProbe','bfDiff','bfStats'])$(n).textContent='';
        $('bfMax').textContent='解析を完了できませんでした';$('bfPeak').disabled=true;
        return null;
      }
    }
    function compare(){
      if(!answer)return;
      const {row,model,doc}=state(),id=row.p.id;
      try{
        const settings={...doc.bodyFEM,[id]:{...answer.opt,fine:!answer.opt.fine}};
        const other=B.summary(B.study(model,settings)(row));
        const [lo,hi]=stat.opt.fine?[other,stat]:[stat,other];
        const diff=(u,v)=>u?signed((v/u-1)*100)+'%':'—';
        $('bfConvergence').textContent='標準 → 細分割  '+lo.count+' → '+hi.count+' 要素。最大節点変位 '+
          fmt(lo.maxMove)+' → '+fmt(hi.maxMove)+' mm（'+diff(lo.maxMove,hi.maxMove)+'）。'+B.metrics[key]+
          ' 最大 '+fmt(range(lo,key))+' → '+fmt(range(hi,key))+' '+unit(key)+'（'+diff(range(lo,key),range(hi,key))+
          '）。P95 '+fmt(lo.p95[key])+' → '+fmt(hi.p95[key])+'。差が大きい場合は定量値の解釈に注意してください。';
      }catch(err){note(err.message,true)}
    }
    function csv(lines,name){
      const data=lines.map(line=>line.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
      save(new Blob(['\ufeff'+data],{type:'text/csv;charset=utf-8'}),name+'.csv');
    }
    function elements(){
      if(!answer)return;
      const a=answer,m=a.mesh;
      const lines=[['part','element','material','X_mm','Y_mm','Z_mm','volume_mm3','quadrature_weight','E_MPa',
        'local_XX_MPa','local_YY_MPa','local_ZZ_MPa','local_XY_MPa','local_YZ_MPa','local_ZX_MPa',
        'vm_MPa','tension_MPa','compression_MPa','shear_MPa','move_mm','uX_mm','uY_mm','uZ_mm']];
      for(let i=0;i<a.centers.length;i++){
        const b=m.bricks[Math.floor(i/6)],q=a.centers[i].clone().applyMatrix4(m.world);
        lines.push([current,i+1,b.region,...q.toArray(),m.vol*b.weights[i%6],b.weights[i%6],b.E,...a.tensor.subarray(i*6,i*6+6),
          ...Object.keys(B.metrics).map(k=>a.fields[k][i]),...a.displacement(q).toArray()]);
      }
      csv(lines,'FEM-'+current);
    }
    async function report(){
      const {model,doc}=state(),list=model.rows.filter(q=>q.ends).sort((a,b)=>+!!b.muscle- +!!a.muscle);
      const table=$('bodyTable'),dialog=$('bodyReport'),buttonCSV=$('bodyCSV');
      const tableNode=el('table',document.createElement('div'));
      table.replaceChildren(tableNode);
      const header=el('tr',el('thead',tableNode));
      for(const t of ['部品','変位 mm','差 mm','傾き °','最大 MPa','差 MPa','P95 MPa','反力 N','要素'])el('th',header,t);
      const body=el('tbody',tableNode),run=B.study(model,doc.bodyFEM),start=baselineSolve;
      const lines=[['id','name','support','loadSite','axis','load_N','active_MPa','linkedCount','nu','boneE_MPa','muscleE_MPa','tendonE_MPa',
        'elements','nodes','maxMove_mm','dx_mm','dy_mm','dz_mm','tilt_deg','rotX_deg','rotY_deg','rotZ_deg','vm_MPa','p95_MPa',
        'peakX_mm','peakY_mm','peakZ_mm','reaction_N','rx_N','ry_N','rz_N','mx_Nmm','my_Nmm','mz_Nmm',
        'maxStrain','volumeRatio','residual_N','imbalance_N','moment_Nmm','deltaMove_mm','deltaVM_MPa','deltaTilt_deg','error']];
      buttonCSV.disabled=true;dialog.showModal();
      const token={};dialog.run=token;
      let errors=0;
      for(const [i,row] of list.entries()){
        if(!dialog.open||dialog.run!==token)return;
        const {p}=row,t=el('tr',body);
        button(el('td',t),p.name,()=>{dialog.close();choose(p.id)});
        try{
          const a=B.summary(run(row)),b=start&&B.summary(start(baseline.model.parts.get(p.id)));
          const dm=b?a.maxMove-b.maxMove:null,dv=b?a.peak.vm.value-b.peak.vm.value:null;
          for(const value of [fmt(a.maxMove),b?signed(dm):'—',fmt(a.angle),fmt(a.peak.vm.value),b?signed(dv):'—',
            fmt(a.p95.vm),fmt(a.reaction),a.count])el('td',t,value);
          const o=a.opt;
          lines.push([a.id,a.name,a.from,a.to,p.muscle?'':o.axis,p.muscle?'':o.load,p.muscle?o.active:'',a.links,o.nu,o.boneE,o.muscleE,o.tendonE,
            a.count,a.nodes,a.maxMove,...a.vector.toArray(),a.angle,...a.rotationVector.toArray(),a.peak.vm.value,a.p95.vm,
            ...a.point.toArray(),a.reaction,...a.reactionVector.toArray(),...a.reactionMoment.toArray(),
            a.maxStrain,a.ratio,a.residual,a.imbalance,a.moment,dm,dv,b?a.angle-b.angle:null,'']);
        }catch(e){
          el('td',t,e.message).colSpan=8;errors++;
          lines.push([p.id,p.name,...Array(lines[0].length-3).fill(''),e.message]);
        }
        $('bodyProgress').textContent=(i+1)+' / '+list.length+' 点 ｜ 失敗 '+errors+' 点 ｜ 応力はミーゼス。差は記録した基準との比較です。';
        if(i%3===0)await new Promise(done=>setTimeout(done,0));
      }
      buttonCSV.disabled=false;buttonCSV.onclick=()=>csv(lines,'AltSpice-Body-FEM');
    }
    return {activate,build,update};
  };
})(AltSolid,THREE,AltCAD);
