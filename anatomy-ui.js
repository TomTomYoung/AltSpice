(function(S,C){
  'use strict';
  const A=S.anatomy, $=id=>document.getElementById(id), all=s=>[...document.querySelectorAll(s)];
  const panel=$('panel'), editor=$('editor'), clone=C.clone, one=x=>x.toFixed(1);
  const avatarRoute=()=>/^#alchan(?:-(walk|bend|run|squat|sit|jump|power|straight|bag|bag-straight|bag-fem|bag-fem-straight|bag-nodal|bag-nodal-straight|bag-dynamic|bag-dynamic-straight))?$/.exec(location.hash);
  const character=!!avatarRoute();
  let doc=A.defaults();
  if(character){doc.tissue={...A.physique.tissue(doc),style:'dress'};Object.assign(doc.values,{turn:-12,shoulders:331,chest:252,depth:172,hips:178,muscle:87,bone:94,Lraise:16,Rraise:16})}
  let model=A.build(doc,character||location.hash==='#physique'?'skin':location.hash==='#skull'?'head':'split'), selected='Lbiceps', tab='size', layer='split';
  let muscleMode='fibres';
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
  const ui={panel,el,button,control,heading,choose,apply,renderPanel,scene,view,
    focus:()=>focused=true,state:()=>({model,doc,layer,row:current(),num:current().p.tooth?.number,focused}),save,note,showSheet,switchTab};
  const skinStage=ui.skinStage=A.physique.stage({...ui,cover:()=>layer==='skin'&&tab!=='impact'});
  const impactUI=A.impactUI(ui);
  const physiqueUI=A.physiqueUI(ui),bodyUI=A.bodyUI(ui),endUI=A.endsUI(ui),forceUI=A.forceUI(ui),femUI=A.femUI(ui),analysisTab=()=>tab==='force'||tab==='fem';
  function sync(){
    $('undo').disabled=!back.length;
    $('redo').disabled=!forward.length;
    if($('attachFocus'))$('attachFocus').textContent=focused?'全身に戻す':'付着点を拡大';
    $('focus').textContent=layer==='skin'?'内部':tab==='physique'?'外皮へ':focused?'組立に戻る':tab==='skull'?'頭蓋を拡大':tab==='bone'?'骨を単独表示':'選択部を拡大';
    if($('outline'))$('outline').setAttribute('aria-pressed',compare&&focused);
    $('focus').setAttribute('aria-pressed',focused);
    for(const [kind,value] of [['layer',layer],['tab',tab==='body'?'ends':tab],['filter',filter]])
      all('[data-'+kind+']').forEach(b=>b.setAttribute('aria-pressed',b.dataset[kind]===value));
  }
  function scene(){
    if(tab==='impact'){impactUI.show();sync();return}
    if(layer==='skin'&&skinStage.active){
      const skin=skinStage.present(model,doc);
      view.update(model,selected,layer,false,false,null,false,false,null,null,skin);
      return;
    }
    const r=current(),whole=layer==='skin'||tab==='physique';
    $('length').previousElementSibling.textContent=whole?'身長目安':'中心線長';
    $('width').previousElementSibling.textContent=whole?'腹囲':'原図幅';
    if(whole){
      const surface=layer==='skin'?skinStage.present(model,doc,!!checkpoint):A.physique.surface(model,doc);
      if(tab==='physique')physiqueUI.update(surface);
      $('title').textContent=layer==='skin'&&surface.style!=='form'?'アルちゃん':'全身モデル';
      $('tag').textContent=document.querySelector('[data-layer="'+layer+'"]').textContent;
      $('length').textContent=one(surface.height/10)+' cm';
      $('width').textContent=one(surface.sections[1].mm/10)+' cm';
      $('drawing').replaceChildren();$('drawing').classList.remove('open');
      view.update(model,selected,layer,false,false,null,false,false,null,null,surface);
      sync();return;
    }
    $('title').textContent=r.p.name;
    $('tag').textContent=r.p.tooth?'歯':r.p.kind==='bone'?'骨':'筋';
    refreshBite();
    $('length').textContent=one(r.length)+' mm';
    $('width').textContent=one(Math.max(...r.profile.map(a=>a[1])))+' mm';
    refreshSkull();
    if($('extent')){
      const size=r.mesh.boundingBox.getSize(new THREE.Vector3());
      $('extent').textContent=size.toArray().map(one).join(' × ')+' mm';
    }
    let outline;
    if(compare&&focused&&tab==='bone'){
      const original=clone(doc);
      if(original.edits[selected]){
        delete original.edits[selected].shape;
        delete original.edits[selected].ends;
      }
      const key=JSON.stringify([selected,original]);
      if(key!==referenceKey){
        const source=A.design(original);
        source.parts=source.parts.filter(p=>p.id===selected);
        referenceBone=S.buildSections(source).rows[0];
        referenceKey=key;
      }
      outline=referenceBone;
    }
    const muscle=tab==='muscle'&&!!r.muscle;
    if(muscle)refreshMuscle();
    const analysis=tab==='force'?forceUI.update():tab==='fem'?femUI.update():tab==='ends'?endUI.update():tab==='body'?bodyUI.update():null;
    view.update(model,selected,layer,focused,tab==='bone'||(muscle&&muscleMode!=='bones'),outline,
      muscle&&muscleMode!=='shell',tab==='skull',tab==='teeth'&&dentalView,analysis);
    diagram();
    sync();
  }
  function tree(){
    const host=$('tree'), q=$('search').value.toLowerCase().replace(/\s/g,'');
    const expanded=new Set([...host.querySelectorAll('details[open]')].map(e=>e.dataset.region));
    const isFirst=!host.children.length;
    host.replaceChildren();
    const groups=new Map();
    const order={bone:0,muscle:1,tooth:2,ligament:3};
    const sorted=[...model.rows,...model.ligaments.values()].sort((a,b)=>order[a.p.kind]-order[b.p.kind]);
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
    const key=analysisTab()&&filter!=='tooth'?'pdl'+current().p.tooth?.number:selected;
    all('.node').forEach(b=>b.setAttribute('aria-pressed',b.dataset.id===key));
    const b=$('tree').querySelector('[aria-pressed=true]');
    if(!b)return;
    b.parentElement.open=true;
    const host=$('tree'), box=host.getBoundingClientRect(), rect=b.getBoundingClientRect();
    if(rect.top<box.top||rect.bottom>box.bottom)host.scrollTop+=rect.top-box.top-box.height*.35;
  }
  function choose(id){
    if(!model.parts.has(id))return;
    const membrane=model.parts.get(id).p.kind==='ligament';
    if(membrane)id=model.parts.get(id).p.parent;
    if(focused && selected!==id)view.fit();
    selected=id;station=0;
    const p=current().p;
    if((layer==='split'&&p.side==='R'&&p.kind==='muscle') ||
      (['bone','muscle'].includes(layer)&&layer!==p.kind&&!(layer==='bone'&&p.tooth)))layer='both';
    if(!membrane&&!$('tree').querySelector('[data-id="'+id+'"]')){
      $('search').value='';filter='all';tree();
    }
    $('library').classList.remove('visible');
    locate();
    if(p.tooth){
      if(tab==='fem'){focused=true;return switchTab('fem')}
      if(membrane||tab==='force'){
        focused=true;
        if(membrane)forceUI.activate();
        return switchTab('force');
      }
      if(dentalView==='upper'&&!p.tooth.upper)setDentalView('lower');
      else if(dentalView==='lower'&&p.tooth.upper)setDentalView('upper');
      return switchTab('teeth');
    }
    if(tab==='physique'||layer==='skin')return switchTab(p.kind==='muscle'?'muscle':'bone');
    if(tab==='ends'||tab==='body'){focused=true;return switchTab(tab)}
    const mismatch=analysisTab()||tab==='teeth'?true:tab==='skull'?!A.skullBone(p):['bone','muscle'].includes(tab)&&tab!==p.kind;
    switchTab(mismatch?'size':tab);
    if(!['bone','muscle','skull'].includes(tab))note(p.kind==='muscle'?'「筋形状」で起始・停止、筋腹、腱と線維を編集できます。':'「骨形状」でこの骨の形を編集できます。');
  }
  function setLayer(mode){
    if(tab==='impact')switchTab('physique');
    skinStage.stop();
    if(mode==='skin'&&tab!=='pose'&&tab!=='physique')return switchTab('physique');
    focused=false;view.fit();layer=mode;
    if(tab==='physique'||tab==='pose'){renderPanel();scene();return}
    const p=current().p;
    if(mode==='bone'&&p.kind==='muscle')selected=p.path[0].on;
    if(mode==='muscle'&&p.kind!=='muscle')selected=model.rows.find(r=>r.p.path.some(a=>a.on===p.id))?.p.id||'Lbiceps';
    if(mode==='split' && p.kind==='muscle'&&p.side==='R')selected='L'+selected.slice(1);
    choose(selected);
  }
  function remember(old){
    if(JSON.stringify(doc)===JSON.stringify(old))return;
    back.push(old);
    if(back.length>60)back.shift();
    forward.length=0;sync();
  }
  const editScope=()=>layer==='skin'?'skin':tab==='physique'&&layer==='split'?'split':tab==='skull'&&focused?'headEdit':undefined;
  function apply(mutate,live=false){
    skinStage.stop();
    const next=clone(doc);
    try{
      mutate(next);
      const scope=editScope();
      const part=scope&&JSON.stringify(next.values)===JSON.stringify(doc.values)?selected:null;
      const nextModel=A.build(next,scope,part), old=doc;
      doc=next;model=nextModel;
      if(!live)remember(old);
      scene();
      if(tab==='teeth'){
        const pair=lastBite.pairs.find(q=>[q.a,q.b].includes(current().p.tooth.number));
        const result=pair?pair.a+' × '+pair.b+'　'+pair.gap.toFixed(2)+' mm':'対合歯なし';
        note(result+'　／　全体の干渉 '+lastBite.overlaps.length+' 組',lastBite.overlaps.length>0);
      }else if(!analysisTab()&&tab!=='body')note('組立と断面図を更新しました。');
      return true;
    }catch(e){
      note(e.message,true);
      return false;
    }
  }
  function restore(from,to){
    skinStage.stop();
    if(!from.length)return;
    to.push(doc);doc=from.pop();model=A.build(doc,editScope());
    checkpoint=null;renderPanel();scene();note('設計を復元しました。');
  }
  $('undo').onclick=()=>restore(back,forward);
  $('redo').onclick=()=>restore(forward,back);
  function switchTab(target){
    if(tab==='impact'){impactUI.stop();view.front()}
    skinStage.stop();
    if(layer==='skin'&&target!=='physique'&&target!=='pose')layer='both';
    if(analysisTab()){
      forceUI.stop();
      if(target!==tab){focused=false;view.front()}
    }
    if(tab==='teeth'&&target!=='teeth'){focused=false;view.front()}
    if(tab==='skull'&&target!=='skull'){focused=false;view.fit()}
    if(tab==='body'&&target!=='body'){focused=false;view.front()}
    if(target==='impact'){focused=false;layer='skin';view.orient(-76,14)}
    else if(target==='physique'){focused=false;layer='skin';view.fit()}
    else if(tab==='physique'&&target!=='pose'&&target!=='size')layer='both';
    if(target==='body'&&tab!=='body'){
      tab=target;focused=true;bodyUI.activate();
      if(current().p.tooth)return choose('Lfemur');
    }
    if(tab==='ends'&&target!=='ends'){focused=false;view.front()}
    if(target==='ends'&&tab!=='ends'){
      tab=target;focused=true;endUI.activate();
      if(current().p.tooth)return choose('Lfemur');
    }
    if(target==='fem'&&tab!=='fem'){
      tab='fem';femUI.activate();
      if(!current().p.tooth)return choose('tooth16');
    }
    if(target==='force'&&tab!=='force'){
      forceUI.activate();tab='force';
      if(!current().p.tooth)return choose('tooth16');
    }
    if(target==='teeth'&&tab!=='teeth'){
      setDentalView('jaws');tab=target;
      if(!current().p.tooth)return choose('tooth16');
    }
    if(target==='skull'&&tab!=='skull'){
      focused=true;view.front();tab='skull';
      if(!A.skullBone(current().p))return choose('frontal');
    }
    if(target==='muscle'&&(tab!=='muscle'||!current().muscle)){
      focused=true;view.fit();tab='muscle';
      if(!current().muscle)return choose(model.rows.find(r=>r.p.path.some(a=>a.on===selected))?.p.id||'Lbiceps');
    }
    if(target==='bone'&&(tab!=='bone'||current().p.kind!=='bone')){
      focused=true;view.fit();tab='bone';
      if(current().p.kind!=='bone')return choose('Lfemur');
    }
    tab=target;editor.scrollTop=0;renderPanel();scene();
    if(current().p.tooth)locate();
    if(tab==='physique')note('「外皮」「筋のみ」「骨と筋」で同じ体型を見比べられます。');
    if(tab==='ends')note('端部の局所座標で表示中。ドラッグで回転、右ドラッグで移動。');
    if(tab==='teeth')note('歯番号で選択 · 緑は近接、赤は干渉。歯冠の上下間隔を表示します。');
    if(tab==='skull')note('「側面」で額と後頭部、「上面」で左右の幅を確認できます。');
    if(tab==='muscle')note('代表線維束を赤、腱と腱膜を象牙色で表示します。');
    if(tab==='bone')note('骨形状の変更は、組立と筋の付着点にも反映されます。');
  }
  all('[data-tab]').forEach(b=>b.onclick=()=>{
    if(['skull','teeth','force','fem'].includes(b.dataset.tab)&&!focused){focused=true;view.fit()}
    switchTab(b.dataset.tab);
  });
  all('[data-layer]').forEach(b=>b.onclick=()=>setLayer(b.dataset.layer));
  all('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;tree();sync()});
  $('search').oninput=tree;
  $('browse').onclick=()=>{$('library').classList.toggle('visible');locate()};
  document.addEventListener('pointerdown',e=>{
    if(!$('library').contains(e.target) && e.target!==$('browse'))$('library').classList.remove('visible');
  });
  $('focus').onclick=()=>{if(layer==='skin')return setLayer('both');if(tab==='physique')return setLayer('skin');focused=!focused;view.fit();scene()};
  $('fit').onclick=()=>{focused=false;view.front();scene()};
  $('info').onclick=()=>$('about').showModal();

  function diagram(){
    const host=$('drawing'),r=current();
    host.replaceChildren();host.classList.toggle('open',tab==='draft');
    if(r.p.tooth||tab==='physique'||tab==='body'||tab==='ends'||tab==='pose'||tab==='links'||tab==='bone'||tab==='muscle'||tab==='skull')return;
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
    // Collapse pointer bursts to the latest value. Always commit the final
    // sample before history is recorded, including a click without a move.
    let queued=0;
    function sample(){
      queued=0;
      if(!checkpoint||!range.isConnected)return;
      const v=+range.value;
      if(v===last)return;
      if(apply(d=>change(d,v),true)){num.value=v;last=v}
      else range.value=num.value=last;
    }
    range.oninput=()=>{
      if(!checkpoint)checkpoint=doc;
      num.value=range.value;
      if(!queued)queued=requestAnimationFrame(()=>{
        if(checkpoint&&range.isConnected)view.live(true);
        sample();
      });
    };
    range.onchange=range.onblur=range.onpointercancel=()=>{
      if(queued){cancelAnimationFrame(queued);sample()}
      if(checkpoint){
        remember(checkpoint);checkpoint=null;
        if(layer==='skin')scene();
      }
      view.live(false);
    };
  }
  function heading(text,reset,fn){
    const h=el('div',panel,text,'subhead');
    button(h,reset,()=>{if(apply(fn))renderPanel()});
  }
  function parameters(){
    const pose=tab==='pose', list=pose?[...A.pose,...A.motionPose]:A.specs;
    if(pose&&layer==='skin')skinStage.controls(panel,true);
    heading(pose?'関節角度':'全身の寸法',pose?'直立に戻す':'標準寸法に戻す',
      d=>{list.forEach(([k,,v])=>d.values[k]=v);if(pose)d.values.stool=0});
    const p=current().p;
    const side=p.side||'L';
    const joints={'頭頸部':['turn'],'胸郭':['twist'],'体幹':['twist'],'手':[side+'wrist',side+'elbow'],
      '骨盤・下肢':[side+'knee',side+'hip'],'足':[side+'ankle',side+'knee']};
    const preferred=pose?(joints[p.region]||[side+'elbow',side+'knee']):
      ({'頭頸部':['head','neck'],'体幹':['torso','chest'],'胸郭':['chest','depth'],
        '手':['hand','fore'],'足':['foot','shin'],'脊柱':['torso','neck'],'骨盤・下肢':['thigh','shin','hips']}[p.region]||['arm','fore']);
    const priority=k=>preferred.indexOf(k)<0?10:preferred.indexOf(k);
    const ordered=list.slice().sort(([a],[b])=>priority(a)-priority(b));
    for(const [key,name,initial,min,max,unit='mm'] of ordered)
      control(panel,name,(doc.values[key]??initial),min,max,1,unit,(d,v)=>d.values[key]=v,key);
    el('p',panel,pose?'左右は人体から見た向きです。角度は作図用の範囲です。':'長さは関節中心間の距離です。断面倍率は個別の作図寸法に掛けます。');
  }
  const edit=d=>d.edits[selected]??={};
  function draft(){
    if(current().p.tooth){
      el('h3',panel,'歯軸を通る縦断面と歯冠等高線');
      button(panel,'部品図を開く',showSheet);
      button(panel,'歯列で調整',()=>switchTab('teeth'));
      return;
    }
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
    if(p.tooth){
      el('h3',panel,'植立する骨');
      button(panel,model.parts.get(p.tooth.parent).p.name,()=>choose(p.tooth.parent));
      return;
    }
    if(p.kind==='bone'){
      const teeth=model.rows.filter(r=>r.p.tooth?.parent===p.id);
      if(teeth.length){
        el('h3',panel,'歯列');
        for(const r of teeth)button(panel,r.p.tooth.number,()=>choose(r.p.id));
      }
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
  function musclePanel(){
    const {p}=current(),list=el('select',panel),groups=new Map();
    list.id='muscleList';list.setAttribute('aria-label','編集する筋');
    for(const {p:q} of model.rows){
      if(q.kind!=='muscle')continue;
      if(!groups.has(q.region)){
        const group=el('optgroup',list);group.label=q.region;groups.set(q.region,group);
      }
      groups.get(q.region).append(new Option(q.name+'　'+q.muscle.name,q.id));
    }
    list.value=selected;
    list.onchange=()=>{focused=true;choose(list.value)};
    const bar=el('div',panel,null,'shapeActions');
    for(const [key,label] of [['shell','筋腹と腱'],['fibres','線維束'],['bones','骨と線維']]){
      const b=button(bar,label,()=>{
        if(!focused||key==='bones'||muscleMode==='bones')view.fit();
        muscleMode=key;focused=true;scene();
      },'');
      b.dataset.muscleView=key;
    }
    const actions=el('div',panel,null,'shapeActions sheetActions');
    button(actions,'部品図を開く',showSheet,'').id='openMuscleSheet';
    const source=el('input',actions);
    source.type='file';source.hidden=true;source.accept='.json';source.id='muscleCAD';
    button(actions,'図面から反映',()=>source.click(),'').title='同じ筋の部品図から付着先と設定値を取り込みます';
    button(actions,'初期形状',()=>{
      if(apply(d=>{delete edit(d).muscle;delete edit(d).anchors}))renderPanel();
    },'').id='resetMuscle';
    source.onchange=async()=>{
      const file=source.files[0];source.value='';
      if(!file)return;
      try{
        C.check(file.size<16e6,'16 MB 未満の部品図を選んでください。');
        const values=A.readMuscleSheet(JSON.parse(await file.text()),p);
        C.check(selected===p.id,'選択した筋が変わりました。');
        if(apply(d=>Object.assign(edit(d),values))){
          renderPanel();scene();note(p.name+' の付着先と設定値19項目を読み込みました。');
        }
      }catch(e){note(e.message,true)}
    };
    const box=el('div',panel);box.id='muscleReadout';
    const measure=el('div',box);
    el('span',measure,'起始腱');el('span',measure,'筋腹');el('span',measure,'停止腱');
    const track=el('div',box,null,'bar');el('span',track);el('span',track);
    const lengths=el('div',box);
    for(const key of ['prox','belly','dist'])el('b',lengths).id='mm-'+key;
    el('div',box).id='bellyChange';
    const pair=el('div',panel,null,'connectNote');
    button(pair,p.attachments.join(' → '),()=>switchTab('links')).title='接続で付着先を変更';
    // Only list joints where some, but not all, path points move together.
    const moving=p.path.map(a=>{
      let frame=a.on?model.parts.get(a.on).p.frame:a.frame;
      const chain=[];
      while(frame){
        chain.push(frame);
        frame=model.source.frames.find(v=>v.id===frame).parent;
      }
      return chain;
    });
    const names={turn:'skull',twist:'body',raise:'upper',swing:'upper',elbow:'lower',wrist:'palm',
      hip:'thigh',knee:'shin',ankle:'sole'};
    const group=(label,extra)=>{
      const h=el('h3',panel,label,'muscleGroup');
      if(extra)el('small',h,extra);
      return el('div',panel,null,'shapeFields muscleForm');
    };
    let form;
    for(const [key,label,,min,max] of [...A.pose].reverse()){
      const frame=names[key]||key[0]+names[key.slice(1)];
      if(!moving.some(a=>a.includes(frame))||moving.every(a=>a.includes(frame)))continue;
      form??=group('関節を動かす','姿勢と連動');
      control(form,label,doc.values[key],min,max,1,'°',(d,v)=>d.values[key]=v,'motion-'+key);
    }
    const fields=p.muscleSpecs,params=p.muscle.params;
    for(const [label,extra,indices] of [
      ['筋線維',p.muscle.name+'配列',[15,16,17,18,14]],
      ['筋腹','基準寸法',[9,10,11,12,13]],
      ['腱','標準姿勢の経路長に対する比率',[6,7,8]],
      ['起始',p.attachments[0],[0,1,4]],['停止',p.attachments[1],[2,3,5]]
    ]){
      const target=group(label,extra);
      for(const i of indices){
        const [key,name,,min,max,unit]=fields[i];
        control(target,name,params[key],min,max,unit==='mm'||[0,2].includes(i)?.1:1,unit,(d,v)=>{
          const e=edit(d);
          if(i<4){
            e.anchors??=clone([p.path[0],p.path.at(-1)]);
            e.anchors[i>>1][i%2?'angle':'t']=i%2?v:v/100;
          }else (e.muscle??={})[key]=v;
        },'muscle-'+key);
      }
    }
    el('p',panel,'骨の変更と経路の調整は「接続」で行えます。「初期形状」は付着先と19項目を戻し、通過点・断面図・姿勢は残します。');
    el('p',panel,'線維は走行を示す代表束です。傾斜は基準姿勢での目安で、筋腹に収まる範囲で変化します。付着幅は骨面に投影する前の値です。');
    refreshMuscle();
  }
  function refreshMuscle(){
    if(!$('muscleReadout')||!current().muscle)return;
    const m=current().muscle;
    for(const k of ['prox','belly','dist'])$('mm-'+k).textContent=one(m[k])+' mm';
    const [a,b]=all('#muscleReadout .bar span');
    a.style.width=100*m.a+'%';b.style.width=100*(m.b-m.a)+'%';
    $('bellyChange').textContent='標準比 '+one(m.belly/m.restBelly*100)+' %　筋腹断面 '+one(m.peak.w)+' × '+one(m.peak.h)+' mm';
    all('[data-muscle-view]').forEach(b=>b.setAttribute('aria-pressed',focused&&b.dataset.muscleView===muscleMode));
  }
  let dentalView='jaws',lastBite,lastModel;
  function setDentalView(mode){
    dentalView=mode;focused=true;
    const opening=doc.values.opening||0;
    view.orient(mode==='single'?12:0,mode==='upper'?-89.999:mode==='lower'?89.999-opening:mode==='single'?27:0);
  }
  function teethPanel(){
    const {p}=current(),{tooth}=p;
    const modes=el('div',panel,null,'seg modes');
    for(const [key,label] of [['jaws','上下顎'],['arches','歯列のみ'],['upper','上顎'],['lower','下顎'],['single','単歯']]){
      const b=button(modes,label,()=>{
        setDentalView(key);
        if((key==='upper'&&!tooth.upper)||(key==='lower'&&tooth.upper))choose('tooth'+(50-10*Math.floor(tooth.number/10)+tooth.number%10));
        else scene();
      },'');
      b.dataset.dental=key;
    }
    const header=el('div',panel,null,'archTitle');
    el('span',header,'右');el('span',header,'永久歯 32 本　上顎 ／ 下顎');el('span',header,'左');
    const grid=el('div',panel,null,'odontogram');
    for(const q of [1,2,4,3])for(let j=1;j<=8;j++){
      const n=q*10+(q===1||q===4?9-j:j),id='tooth'+n;
      const b=button(grid,n,()=>{focused=true;choose(id)},'');
      b.dataset.fdi=n;b.title=model.parts.get(id).p.name;
      b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',id===selected);
    }
    const tools=el('div',panel,null,'shapeActions sheetActions');
    button(tools,'部品図を開く',showSheet,'').id='openToothSheet';
    const input=el('input',tools);
    input.type='file';input.hidden=true;input.id='toothCAD';input.accept='.json';
    button(tools,'図面から反映',()=>input.click(),'');
    input.onchange=async()=>{
      const f=input.files[0];input.value='';
      if(!f)return;
      try{
        C.check(f.size<16e6,'16 MB 未満の部品図を選んでください。');
        const tooth=A.readToothSheet(JSON.parse(await f.text()),p);
        C.check(selected===p.id,'選択した歯が変わりました。');
        if(apply(d=>edit(d).tooth=tooth)){renderPanel();note('この歯の設定値を取り込みました。')}
      }catch(e){note(e.message,true)}
    };
    const info=el('div',panel,null,'biteBox');
    const canvas=el('canvas',info);
    canvas.id='biteMap';canvas.setAttribute('aria-label','頭蓋座標で上から見た咬合近接図');
    canvas.title='位置を選んで歯を表示';
    canvas.onclick=e=>{
      const r=canvas.getBoundingClientRect(),o=lastBite;
      const j=Math.floor((e.clientX-r.x)*o.w/r.width)+Math.floor((e.clientY-r.y)*o.h/r.height)*o.w;
      const n=(tooth.upper?o.top:o.bottom).id[j]||o.top.id[j]||o.bottom.id[j];
      if(n){focused=true;choose('tooth'+n)}
    };
    const readout=el('div',info);
    el('strong',readout,'最小隙間');
    el('b',readout).id='gap';
    el('span',readout,null,'contact').id='nearCount';
    el('span',readout,null,'overlap').id='interfereCount';
    button(readout,'咬合図を拡大',showContacts,'').id='inspectBite';
    el('div',panel,null,'pairList').id='pairs';
    heading('下顎の位置','閉じる',d=>{for(const [k,,v] of S.teeth.motion)d.values[k]=v});
    const form=el('div',panel,null,'shapeFields biteForm');
    for(const [key,label,def,lo,hi,unit,inc] of S.teeth.motion)
      control(form,label,doc.values[key]??def,lo,hi,inc,unit,(d,v)=>d.values[key]=v,'jaw-'+key);
    const actions=el('div',panel,null,'shapeActions');
    button(actions,'15° 開く',()=>{if(apply(d=>{d.values.opening=15;d.values.lift=0}))renderPanel()},'').id='openJaw';
    button(actions,'初接触に合わせる',()=>{
      const y=+(lastBite.min+(doc.values.lift||0)).toFixed(2);
      if(apply(d=>d.values.lift=y))renderPanel();
    },'').id='firstBite';
    heading(tooth.number+' の形状','この歯を戻す',d=>{delete edit(d).tooth});
    let group;
    for(const [key,label,,lo,hi,unit] of p.toothSpecs){
      const title={width:'歯冠',c0:'咬頭と溝',edge:'切縁と隆線',r0:'歯根',seat:'植立位置と角度'}[key];
      if(title){
        el('div',panel,title,'muscleGroup');group=el('div',panel,null,'shapeFields biteForm');
      }
      control(group,label,tooth.params[key],lo,hi,unit==='%'?1:.05,unit||'mm',
        (d,v)=>(edit(d).tooth??={})[key]=v,'tooth-'+key);
    }
    el('p',panel,'咬頭高は歯冠の基準面から測ります。図面と設定値は頭部倍率を掛ける前の寸法です。');
    el('p',panel,'上顎下面と下顎上面の上下間隔を頭蓋座標で集計。−0.03〜0.12 mm を近接、それ未満を干渉とします。初接触は下顎の上下移動だけで最小隙間を 0 に近づけます。咬合力や横方向の衝突を求める機能はありません。');
    refreshBite();
  }
  function showContacts(){
    const o=lastBite,canvas=$('contactField'),ctx=canvas.getContext('2d'),rows=$('antagonists');
    canvas.width=o.w;canvas.height=o.h;
    const img=ctx.createImageData(o.w,o.h),label=$('probe');
    const colors=[[255,88,92],[42,235,166],[255,205,91],[94,185,243],[115,144,175],[52,77,102]];
    for(let i=0;i<o.gaps.length;i++){
      const g=o.gaps[i];
      if(!o.top.id[i]&&!o.bottom.id[i])continue;
      const rgb=colors[g<-.03?0:g<=.12?1:g<=.5?2:g<=1?3:Number.isFinite(g)?4:5];
      img.data.set(rgb,i*4);img.data[i*4+3]=255;
    }
    const buttons=new Map();
    function probe(x,y,lock=false){
      const j=x+y*o.w,a=o.top.id[j],b=o.bottom.id[j],g=o.gaps[j],key=a*100+b;
      const msg=a&&b?'上下間隔 '+g.toFixed(2)+' mm':'対向なし';
      label.textContent='上 '+(a||'—')+'　下 '+(b||'—')+'　'+msg;
      for(const [id,row] of buttons)row.setAttribute('aria-pressed',id===key);
      ctx.putImageData(img,0,0);
      if(!lock&&!a&&!b)return;
      ctx.lineWidth=2;ctx.strokeStyle='white';
      ctx.beginPath();ctx.arc(x,y,11,0,Math.PI*2);ctx.stroke();
    }
    rows.replaceChildren();
    for(const p of o.pairs){
      const b=button(rows,p.a+' × '+p.b,()=>probe(p.x,p.y,true),o.classify(p.gap));
      el('span',b,p.gap.toFixed(2)+' mm');buttons.set(p.a*100+p.b,b);
    }
    const pick=e=>{
      const r=canvas.getBoundingClientRect();
      probe(Math.floor((e.clientX-r.x)*o.w/r.width),Math.floor((e.clientY-r.y)*o.h/r.height));
    };
    canvas.onpointermove=canvas.onpointerdown=pick;
    const n=current().p.tooth.number,p=o.pairs.find(q=>q.a===n||q.b===n)||o.pairs[0];
    if(p)probe(p.x,p.y,true);else probe(0,0);
    $('occlusal').showModal();
  }
  function refreshBite(){
    if(!$('biteMap'))return;
    if(model!==lastModel){lastBite=S.teeth.occlusion(model);lastModel=model}
    const o=lastBite,n=current().p.tooth.number;
    for(const b of all('[data-dental]'))b.setAttribute('aria-pressed',focused&&b.dataset.dental===dentalView);
    const text=v=>Number.isFinite(v)?v.toFixed(2)+' mm':'投影なし';
    $('gap').textContent=text(o.min);$('gap').className=o.classify(o.min);
    $('nearCount').textContent='近接　'+o.contacts.length+' 組';
    $('interfereCount').textContent='干渉　'+o.overlaps.length+' 組';
    const lift=o.min+(doc.values.lift||0);
    $('firstBite').disabled=lift< -4||lift>3;
    $('firstBite').title=$('firstBite').disabled?'下顎の移動範囲外です。開口角を小さくしてください。':'上下移動で隙間を 0 に合わせる';
    const find=(q,num)=>q.a===num||q.b===num;
    for(const b of all('[data-fdi]')){
      const pair=o.pairs.find(q=>find(q,+b.dataset.fdi));
      b.className=o.classify(pair?.gap);
    }
    const pairs=$('pairs');pairs.replaceChildren();
    el('strong',pairs,n+' の対合歯');
    for(const q of o.pairs.filter(q=>find(q,n))){
      const other=q.a===n?q.b:q.a;
      button(pairs,other+'　'+text(q.gap),()=>choose('tooth'+other),o.classify(q.gap));
    }
    if(pairs.children.length===1)el('span',pairs,'投影の重なりなし');
    const c=$('biteMap'),ctx=c.getContext('2d');
    c.width=o.w;c.height=o.h;
    const img=ctx.createImageData(o.w,o.h),colors=[[43,73,94],[105,137,155],[197,218,227],[255,190,77],[48,232,185],[255,83,90]];
    for(let i=0;i<o.gaps.length;i++){
      const a=o.top.id[i],b=o.bottom.id[i],g=o.gaps[i];
      if(!a&&!b)continue;
      const col=colors[g<-.03?5:g<=.12?4:a===n||b===n?3:a&&b?2:a?1:0];
      img.data.set(col,i*4);img.data[i*4+3]=255;
    }
    ctx.putImageData(img,0,0);
    for(const pair of [...o.contacts,...o.overlaps]){
      ctx.fillStyle=pair.gap<-.03?'#ff525b':'#21e9b7';ctx.strokeStyle='#172b35';ctx.lineWidth=3;
      ctx.beginPath();ctx.arc(pair.x,pair.y,11,0,Math.PI*2);ctx.fill();ctx.stroke();
    }
  }
  const skullSizes=new WeakMap();
  function refreshSkull(){
    if(!$('skullSize'))return;
    if(!skullSizes.has(model)){
      const box=new THREE.Box3(),inv=model.frames.get('skull').clone().invert(),q=new THREE.Vector3();
      for(const r of model.rows)if(A.skullBone(r.p)){
        const a=r.mesh.attributes.position;
        for(let i=0;i<a.count;i++)box.expandByPoint(q.fromBufferAttribute(a,i).applyMatrix4(inv));
      }
      const {x,y,z}=box.getSize(q);
      skullSizes.set(model,[x,y,z].map(one).join(' × ')+' mm');
    }
    $('skullSize').textContent=skullSizes.get(model);
  }
  function skullPanel(){
    const p=current().p;
    heading('頭蓋の輪郭　22点','輪郭を戻す',d=>{
      for(const [key,,v] of A.skull)d.values[key]=v;
    });
    const preview=el('div',panel,null,'subhead');
    const comparison=el('a',preview,'実物CTと3方向で比較');
    comparison.className='link';comparison.style.color='#05685e';
    comparison.href='skull-comparison.html';
    comparison.target='_blank';comparison.rel='noopener';
    button(preview,'斜め 45°',()=>{focused=true;view.orient(45,0);scene();sync()});
    const size=el('div',panel,'幅 × 高さ × 奥行','dimensions');
    el('b',size).id='skullSize';refreshSkull();
    const group=el('div',panel,null,'shapeFields');
    for(const [key,label,def,lo,hi] of A.skull)
      control(group,label,doc.values[key]??def,lo,hi,.5,'mm',(d,v)=>d.values[key]=v,'skull-'+key);
    const lead=el('div',panel,'骨ごとの調整','subhead');
    button(lead,'単独で編集',()=>switchTab('bone'));
    const list=el('select',panel);list.id='cranialList';list.setAttribute('aria-label','頭蓋骨を選択');
    for(const {p:q} of model.rows)if(A.skullBone(q))list.add(new Option(q.name,q.id));
    list.value=selected;
    list.onchange=()=>{focused=true;choose(list.value)};
    const sheets=el('div',panel,null,'subhead');
    button(sheets,'部品図を開く',showSheet);
    button(sheets,'局所断面図',()=>showSheet(true)).id='openCranialSection';
    const form=el('div',panel,null,'shapeFields');
    for(const [key,label,,min,max,unit,inc] of p.shapeSpecs)
      control(form,label,p.sculpt.params[key],min,max,inc,unit,(d,v)=>{
        (edit(d).shape??={})[key]=v;
      },'shape-'+key);
    button(panel,'この骨を初期形状に',()=>{if(apply(d=>{delete edit(d).shape}))renderPanel()});
    const credit=el('p',panel,'BodyParts3D © ライフサイエンス統合データベースセンター　断面再構成・寸法補正　');
    el('a',credit,'CC BY-SA 2.1 Japan').href='https://creativecommons.org/licenses/by-sa/2.1/jp/';
    el('p',panel,'上の7項目は頭部倍率を掛ける前の調整量です。全体の値は「設計を保存」で残せます。部品図の寸法表には選択した骨の個別設定が入ります。');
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
    if(A.skullBone(p))button(actions,'局所断面図',()=>showSheet(true),'');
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
    if(tab==='ends'||tab==='body'){
      const nav=el('div',panel,null,'seg endNav');
      for(const [key,label] of [['ends','端部形状'],['body','骨筋FEM']]){
        const b=button(nav,label,()=>switchTab(key),'');
        b.dataset.endTab=key;b.setAttribute('aria-pressed',tab===key);
      }
      if(tab==='body')bodyUI.build();else endUI.build();
    }
    else if(tab==='impact')impactUI.build();
    else if(tab==='physique')physiqueUI.build();
    else if(tab==='force')forceUI.build();
    else if(tab==='fem')femUI.build();
    else if(tab==='teeth')teethPanel();
    else if(tab==='skull')skullPanel();
    else if(tab==='muscle')musclePanel();
    else if(tab==='bone')bonePanel();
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
    skinStage.stop(true);
    save(json(doc),'AltSpice-Anatomy.json');saved=JSON.stringify(doc);
    note('再編集用の設計 JSON を書き出しました。');
  };
  $('open').onclick=()=>{skinStage.stop(true);$('file').click()};
  $('file').onchange=async e=>{
    const f=e.target.files[0];e.target.value='';
    if(!f)return;
    try{
      C.check(f.size<2e6,'2 MB 未満の人体設計 JSON を選択してください。');
      const next=JSON.parse(await f.text()), nextModel=A.build(next,layer==='skin'?'skin':undefined),old=doc;
      doc=next;model=nextModel;saved=JSON.stringify(doc);remember(old);
      station=0;renderPanel();scene();note('保存した設計を復元しました。');
    } catch(err){note('読み込めません。'+err.message,true)}
  };
  window.addEventListener('beforeunload',e=>{
    if(saved!==JSON.stringify(doc)){e.preventDefault();e.returnValue=''}
  });
  let exportSections=false;
  $('export').onclick=()=>{
    exportSections=false;
    skinStage.stop(true);impactUI.pause();forceUI.stop();
    for(const b of all('[data-save]'))b.disabled=layer==='skin'&&!['glb','all','atlas'].includes(b.dataset.save);
    document.querySelector('[data-save=all]').textContent=layer==='skin'?'外皮と骨・筋・歯・歯根膜　GLB':'骨・筋・歯・歯根膜の全ノード　GLB';
    $('exportName').textContent=(layer==='skin'?'外皮（全ノードには内部も含む）':current().p.name)+'　／　表示中 '+view.rows.length+' 点'+
      (tab==='impact'?'。表示中の立体はバッグと現在の外皮、全ノードは設計時の組立です。':tab==='fem'?'。表示中の立体は歯列の表示倍率、または変形前の応力分布を反映します。':tab==='force'?'。負荷時の形状は「表示中の立体」を選択。部品図と3D設計は歯の原図、全ノードは無負荷の組立です。':'');
    $('files').showModal();
  };
  function sheet(local=false){
    if(local===true&&current().p.sculpt?.field?.atlas)return S.skull.sheet(model,current());
    if(tab==='ends')return endUI.sheet();
    const rows=model.exportRows([current()]);
    rows[0].g.computeBoundingBox();
    const d=S.drawing(rows);
    rows[0].g.dispose();
    return d;
  }
  function showSheet(local=false){
    try{
      const d=sheet(local===true), dialog=$('sheet'), host=$('paper');
      dialog.dataset.sections=d.skullSheet?'1':'0';
      host.replaceChildren(C.sheetSVG(d,d.items));
      dialog.showModal();
    }catch(e){note(e.message,true)}
  }
  $('sheetExport').onclick=()=>{
    $('sheet').close();$('export').click();
    exportSections=$('sheet').dataset.sections==='1';
    if(exportSections)$('exportName').textContent=current().p.name+'　／　局所断面図（CAD・SVG・DXF）';
  };
  all('[data-save]').forEach(b=>b.onclick=async()=>{
    const kind=b.dataset.save;
    $('files').close();
    try{
      if(kind==='glb'||kind==='all'){
        const separate=kind==='glb'&&focused&&tab==='muscle';
        const visible=muscleMode==='shell'?S.muscleShell:S.muscleLayers;
        const visibleRows=layer==='skin'&&(tab!=='impact'||kind==='all')?skinStage.exact().rows:view.rows;
        const rows=(kind==='all'?[...model.rows,...model.ligaments.values(),...(layer==='skin'?visibleRows:[])]:visibleRows)
          .flatMap(r=>separate&&r===current()?visible(r):[r]).map(S.bite.exportRow);
        save(new Blob([S.glb(rows)],{type:'model/gltf-binary'}),'Anatomy-'+kind+'.glb');

      }else if(kind==='solid'){
        save(json(S.sectionPart(model,selected)),'Anatomy-'+selected+'.3d.json');
      }else if(kind==='atlas'){
        save(await view.snapshot(),'Anatomy.png');
      }else{
        const d=sheet(exportSections), name='Anatomy-'+selected+(d.skullSheet?'-sections':d.endSheet?'-E'+(d.endSheet.site+1):'');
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
  const teeth=model.rows.filter(r=>r.p.tooth).length;
  $('count').textContent='骨 '+bones+'　筋 '+(model.rows.length-bones-teeth)+'　歯 '+teeth+'　膜 '+model.ligaments.size;
  function route(){
    const avatar=avatarRoute();
    if(avatar){
      if(doc.tissue?.style!=='dress')apply(d=>d.tissue={...A.physique.tissue(d),style:'dress'});
      if(avatar[1]?.startsWith('bag')){
        impactUI.mode(avatar[1].endsWith('straight'),avatar[1].includes('fem'),avatar[1].includes('nodal'),avatar[1].includes('dynamic'));
        return switchTab('impact');
      }
      switchTab('physique');
      if(avatar[1]){
        view.orient(avatar[1]==='power'?-53:65,0);
        skinStage.toggle(avatar[1]);
      }
    }else if(location.hash==='#physique'){
      switchTab('physique');
    }else if(location.hash==='#body-fem'){
      focused=true;switchTab('body');
    }else if(location.hash==='#ends'){
      focused=true;switchTab('ends');
    }else if(location.hash==='#fem'){
      focused=true;switchTab('fem');
    }else if(location.hash==='#bite'){
      focused=true;switchTab('force');
    }else if(location.hash==='#teeth'){
      setDentalView('jaws');switchTab('teeth');
    }else if(location.hash==='#skull'){
      focused=true;view.front();switchTab('skull');
    }else {renderPanel();scene();note()}
  }
  tree();route();
  window.addEventListener('hashchange',route);
})(AltSolid,AltCAD);
