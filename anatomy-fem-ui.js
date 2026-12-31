// Inspect the same tetrahedra used in the solver. Each rendered triangle
// carries an element id, so a picked value is not a smoothed vertex colour.
(function(S,T){
  'use strict';
  const F=S.fem,V=T.Vector3,$=id=>document.getElementById(id);
  const fmt=(x,d=3)=>(Math.abs(x)<.5*10**-d?0:x).toFixed(d);
  const signed=x=>(x>=.0005?'+':'')+fmt(x);
  const order=[18,17,16,15,14,13,12,11,21,22,23,24,25,26,27,28,
    48,47,46,45,44,43,42,41,31,32,33,34,35,36,37,38];
  const modes={outer:'骨側',inner:'歯根側',slice:'横断面',arch:'歯列の傾斜'};
  function stressRow(t,key,mode,level,maximum){
    const {x,n,index,cells}=t.mesh,points=[],rgb=[],ids=[],ix=[];
    function tri(a,b,c,id){
      const k=points.length/3,col=S.bite.heat(t.field[key][id]/maximum);
      for(const p of [a,b,c]){points.push(p.x,p.y,p.z);rgb.push(...col)}
      ix.push(k,k+1,k+2);ids.push(id);
      if(mode==='slice'){
        for(const p of [a,c,b]){points.push(p.x,p.y,p.z);rgb.push(...col)}
        ix.push(k+3,k+4,k+5);ids.push(id);
      }
    }
    if(mode==='slice'){
      // Intersect all six edges with a plane in the undeformed material frame.
      const mid=new V(),edges=[[0,1],[1,2],[2,0],[0,3],[1,3],[2,3]];
      for(let i=0;i<cells.length;i+=4){
        const ring=[];
        for(const [u,v] of edges){
          const a=x[cells[i+u]],b=x[cells[i+v]];
          if((a.y<level)===(b.y<level))continue;
          ring.push(a.clone().lerp(b,(level-a.y)/(b.y-a.y)));
        }
        if(ring.length<3)continue;
        mid.set(0,0,0);
        for(const p of ring)mid.add(p);
        mid.divideScalar(ring.length);
        ring.sort((a,b)=>Math.atan2(a.z-mid.z,a.x-mid.x)-Math.atan2(b.z-mid.z,b.x-mid.x));
        for(let k=2;k<ring.length;k++)tri(ring[0],ring[k-1],ring[k],i/4);
      }
    }else{
      // First tet of the inner prism touches cementum, last of the outer
      // touches bone. Both skins are viewed from the outside.
      const outer=mode==='outer',s=outer?2*n:0;
      for(let i=0;i<index.length;i+=3){
        tri(x[index[i]+s],x[index[i+1]+s],x[index[i+2]+s],2*i+(outer?5:0));
      }
    }
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.Float32BufferAttribute(points,3));mesh.setIndex(ix);
    mesh.computeVertexNormals();mesh.computeBoundingBox();
    if(!points.length)mesh.boundingBox.setFromPoints(x);
    return {mesh,p:t.node.p,vertexRGB:new Uint8Array(rgb),cellIds:ids};
  }
  function display(answer,t,mode,key,level,gain,probe,shared){
    const rows=[],arrows=[],single=mode!=='arch',num=t.num;
    const all=[...answer.teeth.values()],peak=t.field.peak[key];
    let maximum,marker,unit;
    if(single){
      maximum=shared?Math.max(...all.map(v=>v.field.peak[key].value)):peak.value;
      unit='応力';
      if(mode==='outer'){
        // Retain the high-resolution crown, hiding the original apices so
        // they cannot pierce the independently discretised FEM skin.
        const tooth=t.node.tooth,mesh=tooth.dental.local.clone(),ix=mesh.index.array;
        const pos=mesh.attributes.position,top=[],cut=-t.node.p.params.margin-.25;
        for(let i=0;i<ix.length;i+=3){
          if(Math.max(pos.getY(ix[i]),pos.getY(ix[i+1]),pos.getY(ix[i+2]))>cut)top.push(ix[i],ix[i+1],ix[i+2]);
        }
        mesh.setIndex(top);
        rows.push({...tooth,mesh,rgb:[248,240,214]});
      }
      rows.push(stressRow(t,key,mode,level,maximum||1));
      if(peak.id>=0){
        const p=F.centroid(t.mesh,peak.id);
        if(mode!=='slice'||Math.abs(p.y-level)<1e-5)marker=p;
      }
      if(mode==='outer'){
        const h=t.node.tooth.p.tooth.params.height;
        arrows.push({a:new V(0,-4,0),b:new V(0,h,0),
          tip:new V(t.dx,0,t.dz).multiplyScalar((h+4)*gain*Math.PI/180).add(new V(0,h,0)),num});
      }
    }else{
      maximum=Math.max(...all.map(v=>v.tilt));unit='傾斜角';
      for(const v of all){
        if(v.node.p.upper!==t.node.p.upper)continue;
        const tooth=v.node.tooth,q=v.q,m=tooth.dental.mat;
        const u=new V().fromArray(q).multiplyScalar(gain/v.k);
        const w=new V().fromArray(q,3).multiplyScalar(gain/(10*v.k));
        const rot=new T.Matrix4().makeRotationAxis(w.clone().normalize(),w.length()).setPosition(u);
        const change=m.clone().multiply(rot).multiply(m.clone().invert());
        const mesh=tooth.mesh.clone().applyMatrix4(change);
        rows.push({...tooth,mesh,rgb:v.tilt?S.bite.heat(v.tilt/maximum):[157,181,194]});
        const a=new V(0,tooth.p.tooth.params.height,0);
        const tip=a.clone().addScaledVector(new V(v.dx,0,v.dz),3.6/(maximum||1));
        arrows.push({a:a.applyMatrix4(m),tip:tip.applyMatrix4(m),num:v.num});
      }
    }
    return {fem:true,rows,maximum,marker,unit,arrows,num,mode,single,gain,probe,
      title:single?(mode==='slice'?'横断面　深さ '+fmt(-level*t.k,2)+' mm':modes[mode]+'の応力'):
        (t.node.p.upper?'上顎':'下顎')+'　傾斜・移動 ×'+gain};
  }
  // Rotation indicators are projected in the same camera as the actual meshes.
  function annotate(view,{project,add,dot,text,W,H,Y,short,names}){
    const s=short?10:12,ink='#fff1b4';
    for(const {a,b,tip,num} of view.arrows){
      const [x,y]=project(a),[u,v]=project(tip);
      if(b){
        const [i,j]=project(b);
        add('line',{x1:x,y1:y,x2:i,y2:j,stroke:'white','stroke-width':2,'stroke-dasharray':'5 4'});
      }
      const r=Math.atan2(v-y,u-x);
      if(Math.hypot(u-x,v-y)>1){
        for(const [stroke,width] of [['#102e41',4],[ink,2]]){
          add('line',{x1:x,y1:y,x2:u,y2:v,stroke,'stroke-width':width});
          for(const q of [-.55,.55])add('line',{x1:u,y1:v,x2:u-6*Math.cos(r+q),y2:v-6*Math.sin(r+q),stroke,'stroke-width':width});
        }
      }
      if(names&&!b){
        const dist=Math.hypot(u-x,v-y);
        const label=text(x-(dist>1?Math.cos(r)*12:0),y+4-(dist>1?Math.sin(r)*12:0),String(num),'middle',num===view.num?s+3:s);
        if(num===view.num)label.setAttribute('fill','#ffe271');
        label.dataset.part='tooth'+num;
      }
    }
    if(view.marker&&names){
      const [x,y]=project(view.marker);
      for(const r of [8,5])add('circle',{cx:x,cy:y,r,fill:'none',stroke:r===8?'#15344a':'#fff','stroke-width':2});
      const sign=x<W*.52?1:-1;
      add('line',{x1:x+sign*8,y1:y,x2:x+sign*34,y2:y,stroke:'#fff','stroke-width':1.5});
      text(x+sign*38,y+4,'最大',sign===1?'start':'end',s);
    }
    text(W/2,Y+(short?14:19),view.title+(view.mode==='outer'?'　歯軸の傾斜 ×'+view.gain:''),'middle',s);
  }
  F.annotate=annotate;
  S.anatomy.femUI=function({panel,el,button,control,heading,choose,apply,renderPanel,scene,view,focus,state,save}){
    let currentNum,mode='outer',key='vm',gain=25,fine=false,nu=.3,shared=false,last,answer,reference,depth=null,probed;
    function setView(value){
      mode=value;focus();
      const num=mode==='arch'?state().num:null;
      if(mode==='arch')view.orient(0,num<30?-89.99:89.99);
      else if(mode==='slice')view.orient(0,89.99);
      else view.orient(-28,6);
    }
    function activate(){setView('outer')}
    function select(host,label,entries,current,fn){
      const input=el('select',host);
      input.setAttribute('aria-label',label);
      for(const [k,v] of Object.entries(entries))el('option',input,v).value=k;
      input.value=current;input.onchange=()=>fn(input.value);return input;
    }
    function build(){
      const {model,num,doc}=state(),node=model.ligaments.get(num);
      if(currentNum!==num){
        currentNum=num;depth=null;probed=null;
        if(mode==='arch')setView('arch');
      }
      const views=el('div',panel,null,'seg modes femViews');
      for(const [k,label] of Object.entries(modes)){
        const b=button(views,label,()=>{setView(k);probed=null;scene()},'');b.dataset.femView=k;
      }
      const metric=el('div',panel,null,'femOptions');
      select(metric,'応力指標',F.metrics,key,v=>{key=v;depth=null;scene()}).id='femMetric';
      const check=el('label',metric),box=el('input',check);
      box.type='checkbox';box.checked=shared;box.onchange=()=>{shared=box.checked;scene()};
      check.append('全歯で色を統一');
      const row=el('div',panel,null,'forceStats');
      for(const [k,label] of [['load',num+' の荷重'],['tilt','傾斜角'],['peak','膜の最大応力']]){
        const h=el('div',row);el('span',h,label);el('b',h).id='fe-'+k;
      }
      el('div',panel,null,'femDirection').id='femDir';
      const tip=el('div',panel,null,'femPeak');
      el('div',tip).id='femLocation';
      button(tip,'最大点の断面',()=>{depth=null;setView('slice');probed=null;scene()},'').id='toPeak';
      const cut=el('div',panel,null,'femOptions');cut.id='femCut';
      const slice=el('input',cut);
      Object.assign(slice,{type:'range',min:1,max:999,step:1,id:'femDepth'});
      slice.setAttribute('aria-label','横断面の深さ');
      slice.oninput=()=>{depth=+slice.value/1000;probed=null;scene()};
      el('span',cut).id='cutRead';
      el('div',panel,null,'forceProps').id='femProbe';
      const ref=el('div',panel,null,'forceSummary');
      button(ref,'基準を記録',capture,'').id='femBase';
      button(ref,'32本の比較・CSV',report,'').id='openFEM';
      el('div',panel,null,'forceProps').id='femChange';
      const arch=el('div',panel,null,'archTitle');
      el('span',arch,'右');el('span',arch,'傾斜角　上顎 ／ 下顎');el('span',arch,'左');
      const grid=el('div',panel,null,'odontogram loadGrid');
      for(const n of order){
        const b=button(grid,n,()=>{focus();choose('tooth'+n)},'');
        b.dataset.femTooth=n;b.setAttribute('aria-pressed',n===num);
      }
      heading('噛み合わせ','顎を閉じる',d=>{for(const [k,,v] of S.teeth.motion)d.values[k]=v});
      const motion=el('div',panel,null,'shapeFields biteForm');
      for(const [k,label,def,lo,hi,unit,inc] of S.teeth.motion){
        control(motion,label,doc.values[k]??def,lo,hi,inc,unit,(d,v)=>d.values[k]=v,'fem-'+k);
      }
      for(const [k,label,lo,hi,unit,inc] of [['seat',num+' の高さ',-2,2,'mm',.01],['incline',num+' の頬側傾斜',-15,15,'°',.1]]){
        control(motion,label,node.tooth.p.tooth.params[k],lo,hi,inc,unit,(d,v)=>{
          const item=d.edits[node.p.parent]??={};(item.tooth??={})[k]=v;
        },'fem-'+k);
      }
      for(const [k,label,,lo,hi,unit,inc] of S.bite.drive.slice(0,2)){
        control(motion,label,model.drive[k],lo,hi,inc,unit,(d,v)=>(d.bite??={})[k]=v,'fem-'+k);
      }
      const actions=el('div',panel,null,'shapeActions biteActions');
      for(const [label,value] of [['脱力',0],['弱い収縮 3%',3],['標準 60%',60]]){
        button(actions,label,()=>{if(apply(d=>{d.bite={...d.bite,right:value,left:value}}))renderPanel()},'');
      }
      heading(num+' の歯根膜','この膜を戻す',d=>{if(d.edits[node.p.parent])delete d.edits[node.p.parent].pdl});
      const form=el('div',panel,null,'shapeFields biteForm');
      for(const [k,label,,lo,hi,unit,inc] of S.bite.support.slice(0,5)){
        control(form,label,node.p.params[k],lo,hi,inc,unit,(d,v)=>{
          const item=d.edits[node.p.parent]??={};(item.pdl??={})[k]=v;
        },'fem-'+k);
      }
      el('h3',panel,'計算と表示');
      const opts=el('div',panel,null,'femOptions');
      select(opts,'メッシュ',{'0':'標準分割','1':'細分割'},+fine,v=>{fine=!!+v;scene()}).id='femFine';
      select(opts,'ポアソン比',{'0.2':'ν = 0.20','0.3':'ν = 0.30','0.4':'ν = 0.40'},nu,v=>{nu=+v;scene()});
      select(opts,'傾斜の表示倍率',{'1':'実寸','10':'×10','25':'×25','50':'×50'},gain,v=>{gain=+v;scene()});
      el('div',panel,null,'forceProps').id='femStats';
      el('p',panel,'歯根と骨の間を厚さ方向に2層の四面体で分割。骨側固定、歯は剛体、歯根膜は等方線形弾性。静的な鉛直接触です。「咬合力」の硬化・粘性は使いません。');
      el('p',panel,'膜の色は変形前の形状に表示します。白い破線が元の歯軸、矢印が負荷による傾きです。最大の印は裏側や内部も透視します。横断面は歯冠から見た向きです。');
      el('p',panel,'大ひずみや鋭い分岐では最大値が不安定です。弱い収縮や細分割で比較してください。基準と表示設定はこの画面の使用中のみ保持します。教育用の近似計算です。');
      if(last===model)update(true);
    }

    function capture(){
      if(!answer)return;
      reference=new Map();
      for(const [n,t] of answer.teeth){
        const {tilt,dx,dz,direction,load}=t;
        const peaks={};
        for(const k in F.metrics){
          const p=t.field.peak[k];
          peaks[k]={value:p.value,site:F.location(t,p.id)};
        }
        reference.set(n,{tilt,dx,dz,direction,load,peaks});
      }
      scene();
    }
    function update(readoutOnly=false){
      const {model,num,focused}=state();
      if(last!==model||fine!==answer?.fine||nu!==answer?.nu){
        try{
          answer=F.solve(model,{fine,nu});last=model;probed=null;
          $('femBase').disabled=$('openFEM').disabled=false;
        }catch(e){
          answer=last=null;
          $('status').textContent=e.message;$('status').classList.add('error');
          for(const id of ['fe-load','fe-tilt','fe-peak','femLocation','femDir','femChange','femProbe','femStats'])$(id).textContent='—';
          for(const b of panel.querySelectorAll('[data-fem-tooth]')){b.style.background='';b.title=''}
          $('femCut').hidden=true;
          $('toPeak').disabled=$('femBase').disabled=$('openFEM').disabled=true;
          return null;
        }
      }
      const t=answer.teeth.get(num),peak=t.field.peak[key],base=reference?.get(num);
      const max=Math.max(...Array.from(answer.teeth.values(),v=>v.tilt));
      const margin=t.node.p.params.margin,len=t.mesh.depth-margin;
      const plane=depth!=null?-margin-depth*len:peak.id>=0?F.centroid(t.mesh,peak.id).y:-margin-.5*len;
      $('femDepth').value=1000*(-plane-margin)/len;$('cutRead').textContent=fmt(-plane*t.k,2)+' mm';
      $('femCut').hidden=mode!=='slice';
      for(const b of panel.querySelectorAll('[data-fem-view]'))b.setAttribute('aria-pressed',focused&&mode===b.dataset.femView);
      for(const b of panel.querySelectorAll('[data-fem-tooth]')){
        const entry=answer.teeth.get(+b.dataset.femTooth);
        b.style.background=entry.tilt<1e-7?'#edf2f5':'rgb('+S.bite.heat(entry.tilt/max).join(',')+')';
        b.title=entry.node.tooth.p.name+'　'+fmt(entry.tilt)+'° '+entry.direction;
      }
      $('fe-load').textContent=fmt(t.load,2)+' N';$('fe-tilt').textContent=fmt(t.tilt)+'°';
      $('fe-peak').textContent=fmt(peak.value)+' MPa';
      $('femDir').textContent=t.tilt<1e-7?'傾斜なし':t.direction+'　遠心 '+signed(t.dx)+'°　頬唇 '+signed(t.dz)+'°';
      $('femLocation').textContent=peak.id<0?'応力なし':'最大　'+F.location(t,peak.id);
      $('toPeak').disabled=peak.id<0;
      const probe=id=>{
        probed=id;
        const msg=id!=null?'要素 '+(id+1)+'　'+fmt(t.field[key][id],5)+' MPa　'+F.location(t,id):
          'P95　'+fmt(F.percentile(t,key))+' MPa　'+(mode==='arch'?'矢印は歯冠の傾き。長さは全歯の最大角を基準に表示':'膜をクリックして要素を検査');
        $('femProbe').textContent=msg;
      };
      probe(probed);
      $('femBase').textContent=base?'基準を更新':'基準を記録';
      $('femChange').textContent=base?'基準 '+fmt(base.tilt)+'° '+base.direction+'　差 '+signed(t.tilt-base.tilt)+'° / '+
        signed(peak.value-base.peaks[key].value)+' MPa':'基準を記録してから噛み合わせを変えると差を表示します。';
      $('femStats').textContent='総咬合力 '+fmt(answer.total,2)+' N　全 '+answer.count.toLocaleString()+' 要素　'+
        num+' 番 '+t.mesh.cells.length/4+' 要素（間隔 '+fmt(t.mesh.step*t.k,2)+' mm）　最大ひずみノルム '+
        fmt(t.field.maxStrain*100,1)+'%　残差 '+answer.error.toExponential(1)+' N';
      $('status').classList.toggle('error',!!answer.warnings.length);
      $('status').textContent=answer.warnings.join(' · ')||'静的 FEM　総咬合力 '+fmt(answer.total,2)+' N　'+(answer.total?'収束':'接触荷重なし');
      return focused&&!readoutOnly?display(answer,t,mode,key,plane,gain,probe,shared):null;
    }
    function exportCSV(rows,name){
      save(new Blob(['\ufeff'+rows.map(row=>row.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),name+'.csv');
    }
    function elements(t){
      const rows=[['FDI','要素','層','重心X_mm','重心Y_mm','重心Z_mm','体積_mm3','σxx_MPa','σyy_MPa','σzz_MPa','τxy_MPa','τyz_MPa','τzx_MPa',
        ...Object.values(F.metrics).map(k=>k+'_MPa')]];
      for(let i=0;i<t.mesh.cells.length/4;i++){
        const x=F.centroid(t.mesh,i).multiplyScalar(t.k);
        rows.push([t.num,i+1,i%6<3?'歯根側':'骨側',...x.toArray(),t.mesh.grad[13*i+12]*t.k**3,
          ...t.field.tensor.subarray(i*6,i*6+6),...Object.keys(F.metrics).map(k=>t.field[k][i])]);
      }
      exportCSV(rows,'AltSpice-PDL-'+t.num);
    }
    function report(){
      const {num}=state(),host=$('femTable');host.replaceChildren();
      $('femCaption').textContent=F.metrics[key]+'　総咬合力 '+fmt(answer.total,2)+' N　'+
        (reference?'差は現在 − 記録した基準':'基準未記録')+'　'+answer.warnings.join(' · ');
      const table=el('table',host),head=el('tr',el('thead',table)),body=el('tbody',table);
      const labels=['歯','荷重 N','傾斜 °','方向','遠心 °','頬唇 °','最大','P95','最大点'];
      if(reference)labels.push('基準 °','基準方向','角度差 °','最大差','基準の最大点');
      for(const label of labels)el('th',head,label);
      const csv=[[...labels,'応力指標_MPa','軸回転_deg','移動X_µm','移動Y_µm','移動Z_µm','最大要素','最大X_mm','最大Y_mm','最大Z_mm','最大ひずみノルム',
        'E_MPa','ν','要素数','対合歯','総咬合力_N','基準遠心_deg','基準頬唇_deg','基準荷重_N','基準最大_MPa']];
      for(const n of order){
        const t=answer.teeth.get(n),tr=el('tr',body),p=t.field.peak[key],ref=reference?.get(n);
        const values=[n,fmt(t.load,2),fmt(t.tilt,4),t.direction,signed(t.dx),signed(t.dz),fmt(p.value,5),
          fmt(F.percentile(t,key),5),F.location(t,p.id)];
        if(ref)values.push(fmt(ref.tilt,4),ref.direction,signed(t.tilt-ref.tilt),signed(p.value-ref.peaks[key].value),ref.peaks[key].site);
        if(n===num)tr.className='picked';
        button(el('td',tr),n,()=>{$('femReport').close();focus();choose('tooth'+n)},'');
        for(const v of values.slice(1))el('td',tr,v);
        csv.push([...values,F.metrics[key],t.twist,...t.q.slice(0,3).map(v=>1000*v),p.id+1,
          ...(p.id>=0?F.centroid(t.mesh,p.id).multiplyScalar(t.k).toArray():['','','']),t.field.maxStrain,t.E,nu,t.mesh.cells.length/4,
          Array.from(t.opposing.keys()).join('/'),answer.total,ref?.dx,ref?.dz,ref?.load,ref?.peaks[key].value]);
      }
      $('femCSV').onclick=()=>exportCSV(csv,'AltSpice-FEM-32');
      $('tensorCSV').onclick=()=>elements(answer.teeth.get(num));
      $('femReport').showModal();
    }
    return {build,update,activate};
  };
})(AltSolid,THREE);
