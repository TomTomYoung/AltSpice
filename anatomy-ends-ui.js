(function(S,T,C){
  'use strict';
  const E=S.ends,V=T.Vector3,$=id=>document.getElementById(id);
  const fmt=n=>n.toFixed(n<3?2:1);
  const boneRGB=[232,220,195],teal=[59,207,186];
  function display(model,row,i,mode){
    const {p}=row,site=p.ends[i];
    const {bone,mat,r,w,h,foot,center}=E.coordinates(model,row,i);
    const surface=mode==='surface',whole=mode==='whole',raw=mode==='raw';
    const mesh=bone.mesh.clone().applyMatrix4(mat),pos=mesh.attributes.position;
    const rows=[{p:bone.p,mesh,rgb:boneRGB}];
    if(!foot&&!raw){
      const colors=rows[0].vertexRGB=new Uint8Array(pos.count*3),v=new V();
      for(let j=0;j<pos.count;j++){
        v.fromBufferAttribute(pos,j);
        const rho=(v.x/w)**2+(v.z/h)**2+(v.y/Math.min(w,h))**2;
        const a=Math.min(1,Math.max(0,(1.15-rho)*3))*.72;
        for(let k=0;k<3;k++)colors[j*3+k]=boneRGB[k]*(1-a)+teal[k]*a;
      }
    }
    let loop;
    if(foot){
      const pts=foot.points.map(a=>new V(...a).add(center).applyMatrix4(mat));
      loop=foot.loop.map(k=>pts[k]);
      if(surface){
        const patch=new T.BufferGeometry().setFromPoints(pts);
        patch.setIndex(foot.faces);patch.computeVertexNormals();patch.computeBoundingBox();
        const colors=new Uint8Array(pts.length*3);
        for(let j=0;j<pts.length;j++)colors.set(teal,j*3);
        rows.push({p:{...p,name:p.name+' '+site.name+'面'},mesh:patch,vertexRGB:colors,bias:.002});
      }else if(mode==='bundles'){
        for(const [j,b] of E.bundles(row,i).entries()){
          const rgb=j%2?[253,197,123]:[251,229,180],g=b.mesh.applyMatrix4(mat);
          const colors=new Uint8Array(g.attributes.position.count*3);
          for(let k=0;k<colors.length;k+=3)colors.set(rgb,k);
          rows.push({p:{...p,name:p.name+' '+site.name+'腱束 '+(j+1)},mesh:g,vertexRGB:colors});
        }
      }else{
        // Isolate the selected tendon so a more distant belly does not mask its attachment.
        const tendon=(whole?row.mesh.clone():i?E.envelope(row,row.muscle.j,row.rings.length-1):
          E.envelope(row,0,row.muscle.i)).applyMatrix4(mat);
        const a=tendon.attributes.color,colors=new Uint8Array(a.count*3),col=new T.Color();
        for(let j=0;j<a.count;j++){
          col.fromBufferAttribute(a,j).convertLinearToSRGB();
          const t=col.g;
          const stripe=whole?0:6*Math.cos(j*2*Math.PI/3);
          colors.set([Math.min(255,col.r*255+stripe),t*210+stripe,col.b*183+stripe],j*3);
        }
        rows.push({p,mesh:tendon,vertexRGB:colors});
      }
    }
    const width=(surface?2.83:foot?3.9:3.35)*r;
    const o=new V(0,foot&&!surface?r*.5:0,0),size=new V(width,width,width);
    if(whole){
      const box=new T.Box3();
      for(const a of rows)box.union(a.mesh.boundingBox);
      box.getCenter(o);box.getSize(size);
    }
    const name=site.name+(foot?'  ·  '+bone.p.name:'  ·  '+E.profiles[site.type]);
    const measure=foot?fmt(foot.area)+' mm²':'編集域 '+fmt(2*w)+' × '+fmt(2*h)+' mm';
    const annotate=({W,H,short,project,add,dot,names,scale})=>{
      if(!names)return;
      const y=short?53:69;
      const label=(x,y,t,size=12)=>{
        const e=add('text',{x,y,'text-anchor':'middle',fill:'#fff','font-weight':600,
          'font-size':size,stroke:'#102535','stroke-width':3,'paint-order':'stroke'});
        e.textContent=t;
      };
      label(W/2,y,name,short?12:15);
      if(loop&&!whole){
        add('polygon',{points:loop.map(p=>project(p).join(',')).join(' '),fill:'none',
          stroke:surface?'#fff6c5':'#163f44','stroke-width':surface?1.4:3});
        if(!surface)add('polygon',{points:loop.map(p=>project(p).join(',')).join(' '),fill:'none',
          stroke:'#8bffe7','stroke-width':1.5,'stroke-dasharray':'4 2'});
      }
      if(!raw){
        const [x,cy]=project(new V());
        dot(x,cy,whole?4:3,'#ffc654');
      }
      const length=Math.min(W*.2,105)/scale,pow=10**Math.floor(Math.log10(length));
      const mm=[5,2,1].find(k=>k*pow<=length)*pow;
      const x=W/2,y0=H-(short?55:66),a=x-scale*mm*.5,b=x+scale*mm*.5;
      for(const [stroke,weight] of [['#152e3a',4],['white',1.5]])
        add('path',{d:'M'+a+' '+(y0-4)+'v8m0-4H'+b+'m0-4v8',stroke,'stroke-width':weight,fill:'none'});
      label(x,y0-7,Number(mm.toPrecision(3))+' mm',11);
    };
    return {terminal:true,rows,center:o,size,annotate,measure};
  }
  S.anatomy.endsUI=function({panel,el,button,control,heading,choose,apply,renderPanel,scene,view,
      focus,state,note,showSheet,save}){
    let index=0,id,mode;
    const preset=()=>{
      const muscle=state().row.muscle;
      if(mode==='surface')view.orient(0,89.999);
      else if(mode==='whole')view.orient(15,18);
      else if(muscle){
        const {row,model}=state(),{mat}=E.coordinates(model,row,index);
        const v=row.rings[index?muscle.j:muscle.i].center.clone().applyMatrix4(mat);
        // Look across the tendon, with its proximal path clear of the insertion.
        const angle=Math.atan2(-v.z,v.x)*180/Math.PI;
        view.orient(angle,30);
      }else view.orient(22,49);
    };
    function select(i){
      index=i;focus();preset();renderPanel();scene();
    }
    const sheet=()=>E.sheet(state().model,state().row,index);
    function build(){
      const {model,row}=state(),{p}=row;
      if(id!==p.id){id=p.id;mode='detail';index=0;preset()}
      const list=el('select',panel);list.id='endPart';list.setAttribute('aria-label','端部を編集する骨・筋');
      const groups=new Map();
      for(const {p:q} of model.rows)if(q.ends){
        const key=(q.muscle?'筋':'骨')+'  /  '+q.region;
        if(!groups.has(key)){const g=el('optgroup',list);g.label=key;groups.set(key,g)}
        groups.get(key).append(new Option(q.name,q.id));
      }
      list.value=p.id;list.onchange=()=>choose(list.value);
      const sites=el('div',panel,null,'endSites');
      p.ends.forEach(({name},i)=>{
        const b=button(sites,name,()=>select(i),'');
        b.dataset.site=i;b.setAttribute('aria-pressed',i===index);
      });
      const modes=el('div',panel,null,'shapeActions');
      for(const [k,l] of [['detail',p.muscle?'骨と腱':'局所拡大'],['surface',p.muscle?'付着面':'面の正面'],
          ...(p.muscle?[['bundles','腱束']]:[]),[p.muscle?'whole':'raw',p.muscle?'筋全長':'骨の色'],...(!p.muscle?[['whole','骨全体']]:[])]){
        const b=button(modes,l,()=>{mode=k;focus();preset();scene()},'');
        b.dataset.endView=k;
      }
      const metrics=el('div',panel,null,'endMetrics');
      el('b',metrics).id='endName';el('span',metrics).id='endSize';
      const actions=el('div',panel,null,'shapeActions');
      button(actions,'端部図を開く',showSheet,'').id='endSheet';
      button(actions,'CAD 保存',()=>save(new Blob([JSON.stringify(sheet())],{type:'application/json'}),
        'Anatomy-'+id+'-E'+(index+1)+'.cad.json'),'').id='endSave';
      const file=el('input',panel);file.hidden=true;file.type='file';file.accept='.json';file.id='endFile';
      button(actions,'図面から反映',()=>file.click(),'');
      file.onchange=async()=>{
        const f=file.files[0],i=index;file.value='';if(!f)return;
        try{
          C.check(f.size<8e6,'8 MB 未満の端部図を指定してください。');
          const data=E.read(JSON.parse(await f.text()),p,i);
          C.check(p.id===state().row.p.id&&index===i,'部位が変わりました。');
          if(apply(d=>E.set(d,p,i,data))){renderPanel();note('端部図の設定値を反映しました。')}
        }catch(e){note(e.message,true)}
      };
      heading(p.ends[index].name+'の形状','この部位を戻す',d=>E.set(d,p,index));
      const group=el('div',panel,null,'shapeFields biteForm'),params=E.values(p,index);
      for(const [key,name,,lo,hi,unit,step] of E.specs(p,index)){
        control(group,name,params[key],lo,hi,step,unit,
          (d,v)=>E.set(d,p,index,{[key]:v}),'end-'+key);
      }
      if(p.muscle)button(panel,p.attachments[index]+'を編集',()=>choose(p.path.at(-index).on));
      if(p.side){
        const opposite=(p.side==='L'?'R':'L')+id.slice(1);
        button(panel,'この部位を反対側へ複写',()=>{
          const q=state().model.parts.get(opposite).p;
          if(apply(d=>E.set(d,q,index,E.values(state().row.p,index))))note(q.name+'に選択部位の設定を複写しました。');
        }).id='endMirror';
      }
      el('p',panel,p.muscle?'「骨と腱」は選んだ側の腱を筋腹との境で切り出します。「腱束」は骨面からの代表的な走行です。緑の線は付着面の外周です。幅と奥行は骨面に沿わせた後の投影寸法、面積は三角形の合計です。位置と方位は「接続」で調整できます。':
        '緑は編集域の目安です。周縁と中央の起伏を別々に調整できます。個別の長さや突起の寸法は「骨形状」で設定します。');
      el('p',panel,'端部図は現在の立体から切り出した断面です。CAD の緑色の設定値を編集して再読込できます。模式形状です。');
    }
    function update(){
      const {model,row,focused}=state(),{w,h,foot}=row.ends[index],site=row.p.ends[index];
      for(const b of panel.querySelectorAll('[data-end-view]'))b.setAttribute('aria-pressed',focused&&b.dataset.endView===mode);
      $('endName').textContent=site.name+'  /  '+(foot?row.p.attachments[index]:E.profiles[site.type]);
      $('endSize').textContent=(mode==='bundles'?row.muscle.recipe.params.count+' 束  ':foot?'付着面  ':'編集域  ')+fmt(2*w)+' × '+fmt(2*h)+' mm'+
        (foot?'　'+fmt(foot.area)+' mm²'+(foot.scale<1?'（骨面に合わせて縮小）':''):'');
      return focused?display(model,row,index,mode):null;
    }
    return {activate:()=>{if(id===state().row.p.id)preset();else id=null},build,update,sheet};
  };
})(AltSolid,THREE,AltCAD);
