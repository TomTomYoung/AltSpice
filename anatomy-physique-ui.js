// Bind body-level controls to the existing design, history and export pipeline.
(function(S,C){
  'use strict';
  const A=S.anatomy,P=A.physique;
  A.physiqueUI=function({panel,state,el,button,control,apply,renderPanel,skinStage,switchTab}){
    let group='muscles',side='L',level=1;
    const edit=d=>d.physique??=P.defaults();
    const rebuild=fn=>{if(apply(fn))renderPanel()};
    const cm=value=>(value/10).toFixed(1);
    const current=()=>state().layer==='skin'&&skinStage.displayed||P.surface(state().model,state().doc);
    function build(){
      const {model,doc}=state(),q=P.settings(doc),v=doc.values;
      const form=el('div',panel,null,'physique');
      button(form,'最大パンチを探索　／　サンドバッグ FEM',()=>switchTab('impact'),'bagEnter').id='startImpact';
      if(state().layer==='skin')skinStage.controls(form);
      const bar=el('div',form,null,'physTemplates');
      for(const [id,title] of P.presets){
        const b=button(bar,title,()=>rebuild(d=>P.preset(d,id)),'');
        b.dataset.preset=id;
        b.title='全身の寸法・筋倍率・外皮を「'+title+'」に変更。個別の編集と姿勢は維持します。';
      }
      // Reuse the dimensions from the beginning of the edit, avoiding
      // proportional drift from repeatedly rounding each intermediate sample.
      control(form,'身長目安',+cm(P.height(v)),145,200,1,'cm',(d,n)=>P.setHeight(d.values,n,v),'height');
      const field=key=>{
        const [,title,,lo,hi,unit='mm']=A.specs.find(a=>a[0]===key);
        control(form,key==='muscle'?'全身の筋':title,v[key],lo,hi,1,unit,(d,n)=>d.values[key]=n,key);
      };
      const layer=([key,title,,lo,hi,unit])=>control(form,title,q[key],lo,hi,1,unit,(d,n)=>edit(d)[key]=n,key);
      field('muscle');layer(P.layers[0]);
      const nav=el('div',form,null,'seg physNav');
      for(const [k,title] of [['muscles','部位別の筋'],['layers','脂肪・皮膚'],['frame','骨格'],['soft','物理・服']]){
        const b=button(nav,title,()=>{group=k;renderPanel()},'');
        b.dataset.phys=k;b.setAttribute('aria-pressed',k===group);
      }
      if(group==='muscles'){
        const row=el('div',form,null,'physSides');
        const label=el('label',row),link=el('input',label);
        link.type='checkbox';link.id='physLink';link.checked=q.linked;label.append('左右連動');
        link.onchange=()=>rebuild(d=>edit(d).linked=link.checked);
        const pair=el('div',row,null,'seg');
        for(const [k,title] of [['L','左'],['R','右']]){
          const b=button(pair,title,()=>{side=k;renderPanel()},'');
          b.dataset.physSide=k;b.setAttribute('aria-pressed',k===side);
        }
        const other=side==='L'?'R':'L';
        button(row,side==='L'?'左 → 右':'右 → 左',()=>rebuild(d=>{
          for(const region of Object.values(edit(d).regions))region[other]=region[side];
        })).title='選択側の8部位の倍率を反対側にすべてコピー';
        for(const [key,title,ids] of P.areas){
          control(form,title,q.regions[key][side],55,175,1,'%',(d,n)=>P.regionScale(edit(d),key,side,n),'region-'+key);
          form.lastChild.title=ids.split(' ').map(id=>model.parts.get(side+id).p.name).join('、');
        }
        el('p',form,'左右は人形から見た向きです。連動中は動かした部位だけ左右が揃います。矢印で全8部位を複写できます。');
        el('p',form,'全身の筋倍率に部位の倍率を掛けて筋腹を太くします。付着点や個別の作図値は維持します。');
      }else if(group==='layers'){
        P.layers.slice(1).forEach(layer);
        const bar=el('div',form,null,'physGirth');
        for(let i=0;i<3;i++){
          const b=button(bar,'',()=>{level=i;update(current())},'');
          b.dataset.girth=i;
        }
        const host=el('div',form,null,'physCross');
        host.append(C.svg('svg',{viewBox:'0 0 212 140',role:'img'}));
        const key=el('div',host);
        ['皮膚','皮下脂肪','筋・骨側'].forEach(label=>el('span',key,label));
        el('p',form,'前側が上です。周囲長は人形の外周を測った値です。皮下脂肪は基準厚に配分と部位ごとの係数を掛けます。');
      }else if(group==='soft'){
        const settings=P.tissue(doc);
        for(const [k,title,lo,hi] of [['softness','脂肪の柔らかさ',30,180],['tension','皮膚の張り',40,180],['hem','スカート丈',78,120],['flare','裾の広がり',40,175]]){
          control(form,title,settings[k],lo,hi,1,'%',(d,n)=>d.tissue={...P.tissue(d),[k]:n},'soft-'+k);
        }
        el('p',form,'人形の「圧縮色」は青緑が0、赤が12 mm以上のへこみです。静止後に骨・筋を囲む保護面を再計算します。');
        el('p',form,'アルちゃんのスポーツトップスとスパッツは固定です。丈と裾の設定は白ワンピースに反映されます。');
      }else{
        for(const key of ['shoulders','chest','depth','hips','bone'])field(key);
        el('p',form,'「身長目安」は直立時の設計値です。腕や脚だけの長さは「寸法」で変更できます。');
      }
      el('p',form,'見本は共通寸法・筋倍率・外皮をまとめて変更します。体型は教育用の模式表現です。');
      if(group==='layers')update(current());
    }
    function update(surface){
      const svg=panel.querySelector('.physCross svg');
      if(!svg)return;
      const {sections}=surface;
      panel.querySelectorAll('[data-girth]').forEach((b,i)=>{
        b.setAttribute('aria-pressed',i===level);
        b.textContent=sections[i].label+' '+cm(sections[i].mm)+' cm';
      });
      const {label,outlines}=sections[level];
      svg.replaceChildren();svg.setAttribute('aria-label',label+'の横断面、上が前側');
      const outer=outlines[2],zs=outer.map(p=>p.z),z=(Math.min(...zs)+Math.max(...zs))/2;
      const scale=Math.min(100/Math.max(...outer.map(p=>Math.abs(p.x))),65/Math.max(...zs.map(v=>Math.abs(v-z))));
      for(const i of [2,1,0]){
        const points=outlines[i].map(p=>[106+p.x*scale,70-(p.z-z)*scale].join(',')).join(' ');
        svg.append(C.svg('polygon',{points,fill:['#83b9c1','#efbc68','#135768'][i],
          stroke:['#347986','none','#135768'][i],'stroke-width':i===2?1.2:.6}));
      }
    }
    return {build,update};
  };
})(AltSolid,AltCAD);
