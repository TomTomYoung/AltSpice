(function(S,C){
  'use strict';
  const A=S.anatomy, $=id=>document.getElementById(id), all=s=>[...document.querySelectorAll(s)];
  const panel=$('panel'), editor=$('editor'), clone=C.clone, one=x=>x.toFixed(1);
  let doc=A.defaults(), model=A.build(doc), selected='Lbiceps', tab='size', layer='split';
  let compare=false, referenceKey, referenceBone;
  let focused=false, filter='all', station=0, checkpoint, saved=JSON.stringify(doc);
  const back=[], forward=[], view=A.view(choose), current=()=>model.parts.get(selected);
  const note=(msg='模式図 · 寸法と付着点は作図用の近似値です。',bad=false)=>{
    $('status').classList.toggle('error',bad);$('status').textContent=msg;
  };
  function el(tag,parent,text,cls){
    const node=document.createElement(tag);
    if(text!=null)node.textContent=text;
    if(cls)node.className=cls;
    parent.append(node);
    return node;
  }
  function button(parent,text,fn,cls='link'){
    const b=el('button',parent,text,cls);
    b.onclick=fn;
    return b;
  }
  function sync(){
    $('undo').disabled=!back.length;
    $('redo').disabled=!forward.length;
    if($('attachFocus'))$('attachFocus').textContent=focused?'全身に戻す':'付着点を拡大';
    $('focus').textContent=focused?'組立に戻る':tab==='bone'?'骨を単独表示':'選択部を拡大';
    if($('outline'))$('outline').setAttribute('aria-pressed',compare&&focused);
    $('focus').setAttribute('aria-pressed',focused);
    for(const [kind,value] of [['layer',layer],['tab',tab],['filter',filter]])
      all('[data-'+kind+']').forEach(b=>b.setAttribute('aria-pressed',b.dataset[kind]===value));
  }
  function scene(){
    const r=current();
    $('title').textContent=r.p.name;
    $('tag').textContent=r.p.kind==='bone'?'骨':'筋';
    $('length').textContent=one(r.length)+' mm';
    $('width').textContent=one(Math.max(...r.profile.map(a=>a[1])))+' mm';
    if($('extent')){
      const size=r.mesh.boundingBox.getSize(new THREE.Vector3());
      $('extent').textContent=size.toArray().map(one).join(' × ')+' mm';
    }
    let outline;
    if(compare&&focused&&tab==='bone'){
      const original=clone(doc);
      if(original.edits[selected])delete original.edits[selected].shape;
      const key=JSON.stringify([selected,original]);
      if(key!==referenceKey){
        const source=A.design(original);
        source.parts=source.parts.filter(p=>p.id===selected);
        referenceBone=S.buildSections(source).rows[0];
        referenceKey=key;
      }
      outline=referenceBone;
    }
    view.update(model,selected,layer,focused,tab==='bone',outline);
    diagram();
    sync();
  }
  function tree(){
    const host=$('tree'), q=$('search').value.toLowerCase().replace(/\s/g,'');
    const expanded=new Set([...host.querySelectorAll('details[open]')].map(e=>e.dataset.region));
    const isFirst=!host.children.length;
    host.replaceChildren();
    const groups=new Map();
    const sorted=[...model.rows].sort((a,b)=>(a.p.kind===b.p.kind?0:a.p.kind==='bone'?-1:1));
    for(const {p} of sorted) {
      if(filter!=='all' && filter!==p.kind)continue;
      if(q && !(p.name+p.region+p.id).replace(/\s/g,'').toLowerCase().includes(q))continue;
      if(!groups.has(p.region))groups.set(p.region,[]);
      groups.get(p.region).push(p);
    }
    for(const [key,items] of groups){
      const d=el('details',host),t=el('summary',d,key);
      el('span',t,items.length);d.dataset.region=key;
      d.open=!!q || expanded.has(key) || (isFirst && key===current().p.region);
      for(const p of items) {
        const b=button(d,p.name,()=>choose(p.id),'node '+p.kind);
        b.dataset.id=p.id;b.setAttribute('aria-pressed',p.id===selected);
      }
    }
    if(!groups.size)el('p',host,'一致する部品がありません。');
  }
  function locate(){
    all('.node').forEach(b=>b.setAttribute('aria-pressed',b.dataset.id===selected));
    const b=$('tree').querySelector('[aria-pressed=true]');
    if(!b)return;
    b.parentElement.open=true;
    const host=$('tree'), box=host.getBoundingClientRect(), rect=b.getBoundingClientRect();
    if(rect.top<box.top||rect.bottom>box.bottom)host.scrollTop+=rect.top-box.top-box.height*.35;
  }
  function choose(id){
    if(!model.parts.has(id))return;
    if(focused && selected!==id)view.fit();
    selected=id;station=0;
    const p=current().p;
    if((layer==='split'&&p.side==='R'&&p.kind==='muscle') ||
      (['bone','muscle'].includes(layer)&&layer!==p.kind))layer='both';
    if(!$('tree').querySelector('[data-id="'+id+'"]')){
      $('search').value='';filter='all';tree();
    }
    $('library').classList.remove('visible');
    locate();
    switchTab(tab==='bone'&&p.kind==='muscle'?'size':tab);
    if(tab!=='bone')note(p.kind==='muscle'?'「接続」で起始・停止の骨と付着位置を編集できます。':'「骨形状」でこの骨の形を編集できます。');
  }
  function setLayer(mode){
    focused=false;view.fit();layer=mode;
    const p=current().p;
    if(mode==='bone'&&p.kind==='muscle')selected=p.path[0].on;
    if(mode==='muscle'&&p.kind==='bone')selected=model.rows.find(r=>r.p.path.some(a=>a.on===p.id))?.p.id||'Lbiceps';
    if(mode==='split' && p.kind==='muscle'&&p.side==='R')selected='L'+selected.slice(1);
    choose(selected);
  }
  function remember(old){
    if(JSON.stringify(doc)===JSON.stringify(old))return;
    back.push(old);
    if(back.length>60)back.shift();
    forward.length=0;sync();
  }
  function apply(mutate,live=false){
    const next=clone(doc);
    try{
      mutate(next);
      const nextModel=A.build(next), old=doc;
      doc=next;model=nextModel;
      if(!live)remember(old);
      scene();note('組立と断面図を更新しました。');
      return true;
    }catch(e){
      note(e.message,true);
      return false;
    }
  }
  function restore(from,to){
    if(!from.length)return;
    to.push(doc);doc=from.pop();model=A.build(doc);
    checkpoint=null;renderPanel();scene();note('設計を復元しました。');
  }
  $('undo').onclick=()=>restore(back,forward);
  $('redo').onclick=()=>restore(forward,back);
  function switchTab(target){
    if(target==='bone'&&(tab!=='bone'||current().p.kind!=='bone')){
      focused=true;view.fit();tab='bone';
      if(current().p.kind!=='bone')return choose('Lfemur');
    }
    tab=target;editor.scrollTop=0;renderPanel();scene();
    if(tab==='bone')note('骨形状の変更は、組立と筋の付着点にも反映されます。');
  }
  all('[data-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
  all('[data-layer]').forEach(b=>b.onclick=()=>setLayer(b.dataset.layer));
  all('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;tree();sync()});
  $('search').oninput=tree;
  $('browse').onclick=()=>{$('library').classList.toggle('visible');locate()};
  document.addEventListener('pointerdown',e=>{
    if(!$('library').contains(e.target) && e.target!==$('browse'))$('library').classList.remove('visible');
  });
  $('focus').onclick=()=>{focused=!focused;view.fit();scene()};
  $('fit').onclick=()=>{focused=false;view.front();scene()};
  $('info').onclick=()=>$('about').showModal();

  function diagram(){
    const host=$('drawing'),r=current();
    host.replaceChildren();host.classList.toggle('open',tab==='draft');
    if(tab==='pose'||tab==='links'||tab==='bone')return;
    const lead=el('div',host,'展開図　幅・厚さ','subhead');
    button(lead,tab==='draft'?'三面図を開く':'断面を編集',()=>tab==='draft'?showSheet():switchTab('draft'));
    const svg=C.svg('svg',{viewBox:'0 0 300 142','aria-label':'経路に沿った幅と厚さの分布'});
    host.append(svg);
    const add=(tag,attrs)=>{const n=C.svg(tag,attrs);svg.append(n);return n};
    const text=(x,y,str,anchor='start')=>{add('text',{x,y,fill:'#415c6b','font-size':10,'text-anchor':anchor}).textContent=str};
    const max=Math.max(...r.profile.flatMap(a=>a.slice(1)));
    const scale=22/max;
    const X=t=>42+245*t;
    for(const [k,base,title] of [[0,33,'幅'],[1,91,'厚さ']]){
      text(5,base+3,title);
      const pts=[];
      for(let i=0;i<=100;i++){
        const t=i/100;
        pts.push([X(t),base-r.interpolate(t)[k]*scale]);
      }
      const polygon=pts.concat(pts.slice().reverse().map(([x,y])=>[x,base*2-y]));
      const color=k?'#367599':'#02756c';
      add('polygon',{points:polygon.map(p=>p.join(',')).join(' '),fill:color,'fill-opacity':.12,stroke:color,'stroke-width':1.4});
      add('line',{x1:35,x2:293,y1:base,y2:base,stroke:'#7896a6','stroke-width':.7,'stroke-dasharray':'6 3'});
      r.profile.forEach((p,i)=>{
        const x=X(p[0]),y=base-scale*p[k+1];
        add('line',{x1:x,x2:x,y1:y,y2:2*base-y,stroke:color,'stroke-opacity':.42});
        const dot=add('circle',{cx:x,cy:y,r:i===station&&tab==='draft'?4:2.8,fill:i===station&&tab==='draft'?'#e88725':color,stroke:'white'});
        dot.onclick=()=>{
          station=i;switchTab('draft');
          const row=panel.querySelector('.datum.active');
          row?.querySelectorAll('input')[k+1].focus({preventScroll:true});
          row?.scrollIntoView({block:'nearest'});
        };
      });
    }
    text(42,134,'0');text(165,134,'中心線に沿う距離（mm）','middle');text(294,134,one(r.length),'end');
  }
  function numeric(parent,value,min,max,step,title){
    const e=el('input',parent);
    Object.assign(e,{type:'number',min,max,step,value});
    e.setAttribute('aria-label',title);
    return e;
  }
  function control(parent,title,value,min,max,step,unit,change,key){
    const row=el('div',parent,null,'row');
    const name=el('span',row,title);
    const range=el('input',row);
    Object.assign(range,{type:'range',min,max,step,value});
    range.setAttribute('aria-label',title+' 調整');
    const num=numeric(row,value,min,max,'any',title);
    if(key){range.dataset.param=key;num.dataset.number=key}
    el('span',row,unit);
    let last=value;
    num.onchange=()=>{
      const v=num.valueAsNumber;
      if(!Number.isFinite(v)||v<min||v>max){note(name.textContent+' は '+min+'〜'+max+' です。',true);num.value=last;return}
      if(apply(d=>change(d,v))){range.value=v;last=v}else num.value=last;
    };
    range.oninput=()=>{
      if(!checkpoint)checkpoint=doc;
      const v=+range.value;
      if(apply(d=>change(d,v),true)){num.value=v;last=v}else range.value=last;
    };
    range.onchange=range.onblur=range.onpointercancel=()=>{
      if(checkpoint){remember(checkpoint);checkpoint=null}
    };
  }
  function heading(text,reset,fn){
    const h=el('div',panel,text,'subhead');
    button(h,reset,()=>{if(apply(fn))renderPanel()});
  }
  function parameters(){
    const pose=tab==='pose', list=pose?A.pose:A.specs;
    heading(pose?'関節角度':'全身の寸法',pose?'直立に戻す':'標準寸法に戻す',
      d=>list.forEach(([k,,v])=>d.values[k]=v));
    const p=current().p;
    const side=p.side||'L';
    const joints={'頭頸部':['turn'],'胸郭':['twist'],'体幹':['twist'],'手':[side+'wrist',side+'elbow'],
      '骨盤・下肢':[side+'knee',side+'hip'],'足':[side+'ankle',side+'knee']};
    const preferred=pose?(joints[p.region]||[side+'elbow',side+'knee']):
      ({'頭頸部':['head','neck'],'体幹':['torso','chest'],'胸郭':['chest','depth'],
        '手':['hand','fore'],'足':['foot','shin'],'脊柱':['torso','neck'],'骨盤・下肢':['thigh','shin','hips']}[p.region]||['arm','fore']);
    const priority=k=>preferred.indexOf(k)<0?10:preferred.indexOf(k);
    const ordered=list.slice().sort(([a],[b])=>priority(a)-priority(b));
    for(const [key,name,,min,max,unit='mm'] of ordered)
      control(panel,name,doc.values[key],min,max,1,unit,(d,v)=>d.values[key]=v,key);
    el('p',panel,pose?'左右は人体から見た向きです。角度は作図用の範囲です。':'長さは関節中心間の距離です。断面倍率は個別の作図寸法に掛けます。');
  }
  const edit=d=>d.edits[selected]??={};
  function draft(){
    const p=current().p;
    heading('断面の作図寸法','標準断面に戻す',d=>{delete edit(d).profile;station=0});
    button(panel,'原図を保存',()=>save(json(S.sectionSheet(current())),'Sections-'+selected+'.cad.json'));
    const file=el('input',panel);file.type='file';file.hidden=true;file.accept='.json';
    file.onchange=async()=>{
      const f=file.files[0];file.value='';
      if(!f)return;
      try{
        C.check(f.size<2e6,'2 MB 未満の断面原図を開いてください。');
        const drawing=JSON.parse(await f.text());
        const profile=S.readSectionSheet(drawing,selected);
        if(apply(d=>edit(d).profile=profile)){station=0;renderPanel();diagram();note('断面原図から立体を再生成しました。')}
      }catch(e){note(e.message,true)}
    };
    button(panel,'原図を読込',()=>file.click());
    el('p',panel,'「原図を保存」で出した CAD JSON を製図で開き、折れ線の頂点を上下に動かして保存すると、ここで再読込できます。');
    el('p',panel,'位置は始端からの距離の割合です。幅と厚さは全体倍率を掛ける前の直径です。');
    const head=el('div',panel,null,'datum');
    for(const k of ['#','位置 %','幅 mm','厚さ mm',''])el('span',head,k);
    p.drawing.forEach((a,i)=>{
      const row=el('div',panel,null,'datum'+(i===station?' active':''));
      el('span',row,i+1);
      const end=!i||i===p.drawing.length-1;
      a.forEach((value,j)=>{
        const v=j?value:+(100*value).toFixed(5);
        const input=numeric(row,v,j?.01:0,j?450:100,'any','断面'+(i+1)+['位置','幅','厚さ'][j]);
        input.disabled=!j&&end;
        input.onfocus=()=>{
          station=i;panel.querySelector('.datum.active')?.classList.remove('active');row.classList.add('active');diagram();
        };
        input.onchange=()=>{
          const x=input.valueAsNumber;
          if(!apply(d=>{
            const target=edit(d);
            target.profile??=clone(p.drawing);
            target.profile[i][j]=j?x:x/100;
          }))input.value=j?current().p.drawing[i][j]:current().p.drawing[i][0]*100;
        };
      });
      const remove=button(row,'−',()=>{
        if(apply(d=>{
          edit(d).profile=clone(current().p.drawing);
          edit(d).profile.splice(i,1);
        })){station=Math.max(0,i-1);renderPanel();diagram()}
      },'');
      remove.disabled=end;remove.setAttribute('aria-label','断面'+(i+1)+'を削除');
    });
    button(panel,'選択断面の隣に追加',()=>{
      const r=current(), a=clone(r.p.drawing), i=Math.min(station,a.length-2);
      const t=(a[i][0]+a[i+1][0])/2;
      const factor=r.profile[i][1]/a[i][1];
      a.splice(i+1,0,[t,...r.interpolate(t).map(x=>+(x/factor).toFixed(4))]);
      if(apply(d=>edit(d).profile=a)){station=i+1;renderPanel();diagram()}
    },'');
    el('p',panel,'上の点または数値欄で断面を選びます。始端と終端の位置は固定です。');
  }
  function links(){
    const p=current().p;
    const chain=[];
    for(let f=p.frame;f;){
      const obj=model.source.frames.find(n=>n.id===f);
      chain.unshift(obj.label);f=obj.parent;
    }
    el('h3',panel,'基準座標の親子関係');
    el('p',panel,chain.join(' → '));
    if(p.kind==='bone'){
      el('h3',panel,'この骨に付く筋');
      const children=model.rows.filter(r=>r.p.path.some(a=>a.on===selected));
      for(const {p:q} of children)button(panel,q.name,()=>choose(q.id));
      if(!children.length)el('p',panel,'この作例で付着する筋はありません。');
      return;
    }
    heading('骨表面の付着点','接続を戻す',d=>{delete edit(d).anchors;delete edit(d).guides});
    const ends=[p.path[0],p.path.at(-1)];
    const mutate=(d,i,k,v)=>{
      const e=edit(d);e.anchors??=clone(ends);e.anchors[i][k]=v;
    };
    ends.forEach((a,i)=>{
      const name=i?'停止':'起始';
      const label=el('div',panel,null,'subhead');el('h3',label,name);
      const select=document.createElement('select');
      select.setAttribute('aria-label',name+'の骨');
      for(const {p:b} of model.rows)if(b.kind==='bone')select.add(new Option(b.name,b.id));
      select.value=a.on;
      select.onchange=()=>{
        if(!apply(d=>mutate(d,i,'on',select.value)))select.value=a.on;
        else renderPanel();
      };
      button(label,'この骨を選択',()=>choose(select.value));
      panel.append(select);
      control(panel,name+'位置',+(100*a.t).toFixed(5),0,100,.1,'%',(d,v)=>mutate(d,i,'t',v/100));
      control(panel,name+'角度',a.angle,-360,360,1,'°',(d,v)=>mutate(d,i,'angle',v));
    });
    button(panel,focused?'全身に戻す':'付着点を拡大',()=>$('focus').click(),'').id='attachFocus';
    el('p',panel,'位置は骨の始端からの割合です。角度は骨の断面の幅方向を 0° として測ります。');
    const guides=p.path.slice(1,-1);
    if(guides.length){
      const section=el('details',panel);
      el('summary',section,'筋の通過点を移動');
      guides.forEach((g,i)=>{
        el('h3',section,(i+1)+'　'+model.source.frames.find(f=>f.id===g.frame).label+'基準');
        ['X','Y','Z'].forEach((axis,j)=>{
          const value=doc.edits[selected]?.guides?.[i][j]??0;
          control(section,axis+' 変位',value,-200,200,1,'mm',(d,v)=>{
            const e=edit(d);e.guides??=guides.map(()=>[0,0,0]);e.guides[i][j]=v;
          });
        });
      });
    }
  }
  function bonePanel(){
    const p=current().p;
    const list=el('select',panel);
    list.id='boneList';list.setAttribute('aria-label','編集する骨');
    const common=el('optgroup',list);common.label='よく使う骨';
    const groups=new Map();
    const sample=new Set(['Lfemur','Lpelvis','Lumb3','Lhumerus','Lscapula','frontal','jaw','Ltibia','Lrib1','Lstapes','Lcarp7','Ltars1','Lfinger2_1','sphenoid']);
    for(const {p:q} of model.rows){
      if(q.kind!=='bone')continue;
      if(!groups.has(q.region)){
        const g=el('optgroup',list);g.label=q.region;groups.set(q.region,g);
      }
      const group=sample.has(q.id)?common:groups.get(q.region);
      group.append(new Option(q.name+'　'+q.shapeSpecs.length+' 項目',q.id));
    }
    list.value=selected;
    list.onchange=()=>{focused=true;choose(list.value)};
    const bar=el('div',panel,null,'shapeActions');
    const outline=button(bar,'初期輪郭',()=>{
      compare=focused?!compare:true;
      if(!focused){focused=true;view.fit()}
      scene();
      note(compare?'橙線がこの骨の初期輪郭です。姿勢と全身寸法は現在の値です。':'初期輪郭を隠しました。');
    },'');
    outline.id='outline';outline.setAttribute('aria-pressed',compare&&focused);
    outline.title='この骨の形状編集前の輪郭を橙線で重ねます';
    if(p.side){
      const opposite=(p.side==='L'?'R':'L')+selected.slice(1);
      button(bar,'反対側へ複写',()=>{
        const src=doc.edits[selected]?.shape||{};
        if(apply(d=>{(d.edits[opposite]??={}).shape=clone(src)}))
          note(model.parts.get(opposite).p.name+' に骨形状を複写しました。');
      },'').id='mirrorBone';
    }
    button(bar,'初期形状',()=>{
      if(apply(d=>{delete edit(d).shape}))renderPanel();
    },'').id='resetBone';
    const actions=el('div',panel,null,'shapeActions sheetActions');
    button(actions,'部品図を開く',showSheet,'').id='openBoneSheet';
    const source=el('input',actions);
    source.type='file';source.hidden=true;source.accept='.json';source.id='boneCAD';
    button(actions,'図面から反映',()=>source.click(),'').title='同じ骨の CAD JSON から設定値を取り込みます';
    source.onchange=async()=>{
      const file=source.files[0];source.value='';
      if(!file)return;
      try{
        C.check(file.size<16e6,'16 MB 未満の部品図を選んでください。');
        const shape=A.readBoneSheet(JSON.parse(await file.text()),p);
        C.check(selected===p.id,'選択した骨が変わりました。');
        if(apply(d=>edit(d).shape=shape)){
          renderPanel();
          note(p.name+' の部品図から設定値を取り込みました。');
        }
      }catch(e){note(e.message,true)}
    };
    const size=el('div',panel,'外寸 XYZ','dimensions');
    el('b',size).id='extent';
    const form=el('div',panel,null,'shapeFields');
    const params=p.sculpt.params;
    const general=['wide','thick','bend','depthBend','turn','full','ridge'];
    const fields=p.shapeSpecs.slice().sort((a,b)=>+general.includes(a[0])- +general.includes(b[0]));
    for(const [key,label,initial,min,max,unit,inc] of fields){
      control(form,label,params[key],min,max,inc,unit,(d,v)=>{
        (edit(d).shape??={})[key]=v;
      },'shape-'+key);
      form.lastChild.title=label+'　'+min+'〜'+max+' '+unit+'　初期値 '+initial;
    }
    el('p',panel,'部品図の CAD JSON を製図で開き、寸法表の「設定値」を編集して保存すると、「図面から反映」でこの骨に読み込めます。');
    el('p',panel,'外寸は現在の姿勢での幅・高さ・奥行です。「初期輪郭」は骨形状だけを初期値にした輪郭を橙線で重ねます。部位の寸法は原図補正と倍率を掛ける前の設計値です。');
    if('lengthOffset' in params)el('p',panel,'長さの補正は「寸法」の関節間距離に足します。前腕と下腿はそれぞれ2本の骨が一緒に伸縮します。');
    if(selected.endsWith('ulna')||selected.endsWith('fibula')){
      const partner=p.side+(selected.endsWith('ulna')?'radius':'tibia');
      button(panel,model.parts.get(partner).p.name+'で長さを補正',()=>choose(partner));
    }
    if(p.side)el('p',panel,'左右は別々に編集できます。「反対側へ複写」は対になる骨の形状設定を上書きします。断面図と姿勢は変わりません。');
  }
  function renderPanel(){
    panel.replaceChildren();
    if(tab==='bone')bonePanel();
    else if(tab==='links')links();
    else if(tab==='draft')draft();
    else parameters();
  }

  function save(blob,name){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  const json=d=>new Blob([JSON.stringify(d,null,2)],{type:'application/json'});
  $('save').onclick=()=>{
    save(json(doc),'AltSpice-Anatomy.json');saved=JSON.stringify(doc);
    note('再編集用の設計 JSON を書き出しました。');
  };
  $('open').onclick=()=>$('file').click();
  $('file').onchange=async e=>{
    const f=e.target.files[0];e.target.value='';
    if(!f)return;
    try{
      C.check(f.size<2e6,'2 MB 未満の人体設計 JSON を選択してください。');
      const next=JSON.parse(await f.text()), nextModel=A.build(next),old=doc;
      doc=next;model=nextModel;saved=JSON.stringify(doc);remember(old);
      station=0;renderPanel();scene();note('保存した設計を復元しました。');
    } catch(err){note('読み込めません。'+err.message,true)}
  };
  window.addEventListener('beforeunload',e=>{
    if(saved!==JSON.stringify(doc)){e.preventDefault();e.returnValue=''}
  });
  $('export').onclick=()=>{
    $('exportName').textContent=current().p.name+'　／　表示中 '+view.rows.length+' 点';
    $('files').showModal();
  };
  function sheet(){
    const rows=model.exportRows([current()]);
    rows[0].g.computeBoundingBox();
    const d=S.drawing(rows);
    rows[0].g.dispose();
    return d;
  }
  function showSheet(){
    try{
      const d=sheet(), dialog=$('sheet'), host=$('paper');
      host.replaceChildren(C.sheetSVG(d,d.items));
      dialog.showModal();
    }catch(e){note(e.message,true)}
  }
  $('sheetExport').onclick=()=>{$('sheet').close();$('export').click()};
  all('[data-save]').forEach(b=>b.onclick=async()=>{
    const kind=b.dataset.save;
    $('files').close();
    try{
      if(kind==='glb'||kind==='all'){
        const rows=(kind==='all'?model.rows:view.rows).map(r=>({p:r.p,g:r.mesh}));
        save(new Blob([S.glb(rows)],{type:'model/gltf-binary'}),'Anatomy-'+kind+'.glb');

      }else if(kind==='solid'){
        save(json(S.sectionPart(model,selected)),'Anatomy-'+selected+'.3d.json');
      }else if(kind==='atlas'){
        save(await view.snapshot(),'Anatomy.png');
      }else{
        const d=sheet(), name='Anatomy-'+selected;
        if(kind==='cad')save(json(d),name+'.cad.json');
        if(kind==='svg')save(new Blob([new XMLSerializer().serializeToString(C.sheetSVG(d,d.items))],
          {type:'image/svg+xml'}),name+'.svg');
        if(kind==='dxf')save(new Blob([C.writeDXF(d,d.items)],{type:'application/dxf'}),name+'.dxf');
      }
      note('書き出しました。');
    }catch(e){note(e.message,true)}
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape')$('library').classList.remove('visible');
    if(!(e.ctrlKey||e.metaKey)||document.querySelector('dialog[open]'))return;
    const key=e.key.toLowerCase();
    if(key==='s'){e.preventDefault();$('save').click()}
    if(e.target.tagName!=='INPUT'&&key==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click()}
  });
  const bones=model.rows.filter(r=>r.p.kind==='bone').length;
  $('count').textContent='骨 '+bones+' 点　筋 '+(model.rows.length-bones)+' 点';
  tree();renderPanel();scene();note();
})(AltSolid,AltCAD);
