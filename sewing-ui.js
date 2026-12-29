document.addEventListener('DOMContentLoaded',()=>{
  'use strict';
  const S=AltSew,C=AltCAD, $=id=>document.getElementById('sew-'+id);
  const dialog=document.createElement('dialog');
  dialog.id='sew';
  dialog.setAttribute('aria-label','洋裁・型紙');
  dialog.innerHTML=`
    <div class="sew-top"><strong>洋裁・型紙</strong>
      <select id="sew-source" aria-label="輪郭の作り方"><option value="sample">スカートの半身</option><option value="cad">製図の選択線</option></select>
      <button id="sew-close">閉じる</button>
    </div>
    <div class="sew-main">
      <div id="sew-controls">
        <section><h3>縫い代 <small>mm</small></h3>
          <label>基本幅<input type="number" id="sew-allow" min="0" max="100" step=".5"></label>
          <label data-sample>裾の折り返し<input type="number" id="sew-hem" min="0" max="100" step=".5"></label>
          <label data-custom>逆側へ付ける<input type="checkbox" id="sew-flip"></label>
          <p data-custom>直線や曲線を選択して開きます。閉じた輪郭では外側、開いた線では進行方向の右側が基準です。</p>
          </section>
        <section data-sample>
          <h3>印と裁ち方</h3>
          <label>中心をわ裁ち<input id="sew-fold" type="checkbox"></label>
          <label>地の目を表示<input id="sew-grain" type="checkbox"></label>
          <label>合印　脇の上から %<input id="sew-notch" type="number" min="5" max="95"></label>
          <label>ダーツ幅 mm<input id="sew-dart" type="number" min="0" max="50"></label>
          <label>中心からの位置 %<input id="sew-dartAt" type="number" min="10" max="85"></label>
          <label>ダーツ長 mm<input id="sew-depth" type="number" min="20" max="250"></label>
          <p>幅 0 でダーツを省略。わ裁ちを外すと中心に縫い代が付きます。左右を反転して裁ってください。</p>
        </section>
        <button id="sew-reset">初期値に戻す</button>
      </div>
      <div class="sew-view">
        <div class="sew-key"><b>━　裁断線</b><b>┄　縫い線</b><b data-sample style="color:#a23e22">印・ダーツ</b><span id="sew-info"></span></div>
        <div id="sew-paper"></div>
        <div id="sew-note" role="status"></div>
      </div>
    </div>
    <div class="sew-bottom">
      <button id="sew-svg">実寸 SVG</button>
      <button id="sew-dxf">DXF</button>
      <button id="sew-apply">製図へ反映</button>
    </div>`;
  document.body.append(dialog);
  let selection=[], result, settings;
  const custom=()=>$('source').value==='cad';
  function load(values){
    for(const [k,v] of Object.entries(S.defaults)){
      const el=$(k);
      el[typeof v==='boolean'?'checked':'value']=values[k]??v;
    }
    draw();
  }
  function render(items,pad=18){
    const [x,y,X,Y]=C.bounds(items), w=X-x+pad*2,h=Y-y+pad*2;
    const svg=C.svg('svg',{xmlns:'http://www.w3.org/2000/svg',width:w+'mm',height:h+'mm',
      viewBox:[x-pad,y-pad,w,h].join(' '),'stroke-linejoin':'round','stroke-linecap':'round'});
    for(const e of items) svg.append(C.drawItem(e,{scale:1,layers:S.layers()}));
    return svg;
  }
  function draw(){
    dialog.querySelectorAll('[data-custom]').forEach(e=>e.hidden=!custom());
    dialog.querySelectorAll('[data-sample]').forEach(e=>e.hidden=custom());
    result=null;
    $('info').textContent='';
    $('paper').replaceChildren();
    try {
      settings={};
      for(const [k,v] of Object.entries(S.defaults)){
        const el=$(k);
        C.check(el.closest('[hidden]') || el.checkValidity() && (el.type!=='number'||el.value!==''||el.closest('[hidden]')),
          '「'+el.parentNode.textContent.trim()+'」の範囲と入力値を確認してください。');
        settings[k]=typeof v==='boolean'?el.checked:Number(el.value);
      }
      const r=S.pattern(settings,custom()?S.chain(selection):null);
      $('paper').append(render(r.items));
      $('info').textContent='輪郭長 '+r.length.toFixed(1)+' mm';
      $('note').textContent=custom()?'選択した線を残して裁断線を追加します。':'反映すると製図が切り替わります。「戻す」で元の図面に戻せます。';
      result=r;
    } catch(e){$('note').textContent=e.message;}
    $('note').classList.toggle('error',!result);
    for(const id of ['apply','svg','dxf']) $(id).disabled=!result;
  }
  function save(name,data){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([data]));
    link.download=name;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  }
  $('svg').onclick=()=>save('Pattern.svg',new XMLSerializer().serializeToString(render(result.items)));
  $('dxf').onclick=()=>{
    const d=S.documentFor(result.items);
    save('Pattern.dxf',C.writeDXF(d,d.items));
  };
  $('apply').onclick=()=>{
    try {
      const d=S.documentFor(result.items,custom()?AltDraft.document():null);
      if(AltDraft.open(d,'型紙を反映しました。戻すと以前の状態に戻ります。')) dialog.close();
    }catch(e){$('note').textContent=e.message;}
  };
  $('close').onclick=()=>dialog.close();
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  $('source').onchange=draw;
  $('controls').oninput=draw;
  $('reset').onclick=()=>load(S.defaults);
  function open(){
    selection=AltDraft.selection();
    $('source').value=selection.length?'cad':'sample';
    if(!dialog.open) dialog.showModal();
    if(!settings) load(S.defaults); else draw();
  }
  $('open').onclick=open;
  function route(){
    if(location.hash==='#sewing'){
      document.getElementById('cad-mode').click();
      open();
    }
  }
  dialog.onclose=()=>{
    if(location.hash==='#sewing'&&location.protocol.startsWith('http')) history.replaceState(null,'','#cad');
  };
  window.addEventListener('hashchange',route);
  route();
});
