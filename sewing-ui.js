document.addEventListener('DOMContentLoaded',()=>{
  'use strict';
  const S=AltSew,C=AltCAD, $=id=>document.getElementById('sew-'+id);
  const D={...S.defaults,...SewTop.defaults,...SewShirt.defaults,...SewTrousers.defaults};
  const dialog=document.createElement('dialog');
  dialog.id='sew';
  dialog.setAttribute('aria-label','洋裁・型紙');
  dialog.innerHTML=`
    <div class="sew-top"><strong>洋裁・型紙</strong>
      <select id="sew-source" aria-label="輪郭の作り方"><option value="pantFront">ズボン・前身頃</option><option value="pantBack">ズボン・後ろ身頃</option><option value="sample">スカートの半身</option><option value="front">上衣・前身頃</option><option value="back">上衣・後身頃</option><option value="sleeve">長袖・袖山と袖口</option><option value="cad">製図の選択線</option></select>
      <button id="sew-fit" data-sample>3D 試着</button>
      <button id="sew-studio">立体試着室</button>
      <button id="sew-close">閉じる</button>
    </div>
    <div class="sew-main">
      <div id="sew-fittools" hidden>
        <h3>着せる人形</h3>
        <select id="sew-model" aria-label="人形"><option value="">トルソー</option></select>
        <button id="sew-import">LH の GLB / OBJ を開く</button>
        <input type="file" hidden id="sew-obj" accept=".obj,.glb">
        <div id="sew-gait">
          <button id="sew-walk" aria-pressed="false">歩行開始</button>
          <select id="sew-speed" aria-label="歩行速度"><option value=".5">0.5 倍速</option><option value="1" selected>標準速度</option><option value="1.25">1.25 倍速</option></select>
          <button id="sew-profile">横から</button>
          <p id="sew-how"></p>
        </div>
        <label>上衣<select id="sew-topStyle"><option value="long">長袖シャツ</option><option value="bare">ノースリーブ</option></select></label>
        <label>ボトムス<select id="sew-bottomStyle"><option value="pants">ズボン</option><option value="skirt">スカート</option></select></label>
        <p id="sew-measure"></p>
        <button id="sew-measureFit">人形に合わせて型紙を引く</button>
        <button id="sew-original" hidden>前の型紙に戻す</button>
        <p id="sew-sizecheck"></p>
        <h3>布と縫い合わせ</h3>
        <label>生地の近似<select id="sew-fabric"><option value="cotton">綿</option><option value="silk">絹</option><option value="denim">デニム</option></select></label>
        <label>上衣の色<input id="sew-shirtColor" type="color" value="#263f63"></label>
        <label>ボトムスの色<input id="sew-color" type="color" value="#137f83"></label>
        <label>上下の布の衝突<input type="checkbox" id="sew-contact" checked></label>
        <label>同じ布の折り返しの衝突<input type="checkbox" id="sew-self" checked></label>
        <label>布の網目<input type="checkbox" id="sew-wire"></label>
        <div class="sew-buttons"><button id="sew-replay">縫い直す</button><button id="sew-pause">一時停止</button><button id="sew-wind">風を送る</button>
        <button id="sew-settle">1.5 秒後を表示</button><button id="sew-front">正面</button><button id="sew-zoom">腰を拡大</button></div>
        <p>ドラッグで回転、ホイールで拡大。歩行時は肩と腰が動きます。「1.5 秒後を表示」で静止姿勢に戻ります。</p>
        <p>人形を変えると採寸し直します。歩行は LH-187-Kit の Game 内の GLB、静止姿勢は Model 内の OBJ に対応。長袖は身頃の袖ぐりに左右の袖を付け、袖下を縫い閉じます。</p>
      </div>
      <div id="sew-controls">
        <div class="sew-sizes" data-sample>
          <select id="sew-size" aria-label="出力するサイズ" hidden></select>
          <div id="sew-choice" role="group" aria-label="サイズ展開"></div>
          <label>5サイズを重ねる<input type="checkbox" id="sew-compare"></label>
          <details><summary>サイズ間隔を変更（mm）</summary>
            <label>胴囲の差<input id="sew-stepW" type="number" min="0" max="200"></label>
            <label>腰囲の差<input id="sew-stepH" type="number" min="0" max="200"></label>
            <label>丈の差<input id="sew-stepL" type="number" min="-100" max="100"></label>
          </details>
        </div>
        <section data-upper>
          <label>長袖にする<input type="checkbox" id="sew-sleeves"></label>
          <div data-sleeve>
            <h3>袖の寸法　M 基準 <small>mm</small></h3>
            <label>袖丈<input id="sew-sleeveLength" type="number" min="110" max="950"></label>
            <label>袖幅（全周）<input id="sew-bicep" type="number" min="120" max="900"></label>
            <label>袖口まわり<input id="sew-cuff" type="number" min="70" max="650"></label>
            <label>袖口の折り返し<input id="sew-cuffHem" type="number" min="0" max="70"></label>
            <p>肩の合印を基準に左右を反転して 2 枚。袖山を前後の袖ぐりに合わせ、袖下から脇を閉じます。</p>
          </div>
        </section>
        <section data-upper><h3>上衣の原型　M 基準 <small>mm</small></h3>
          <label>胸囲<input id="sew-chest" type="number" min="360" max="2000"></label>
          <label>胸のゆとり<input id="sew-easeC" type="number" min="0" max="450"></label>
          <label>肩幅<input id="sew-shoulder" type="number" min="120" max="750"></label>
          <label>着丈<input id="sew-topLength" type="number" min="130" max="950"></label>
          <label>衿ぐりの幅<input id="sew-neck" type="number" min="60" max="500"></label>
          <label>前衿の深さ<input id="sew-plunge" type="number" min="10" max="350"></label>
          <label>袖ぐりの深さ<input id="sew-armDepth" type="number" min="55" max="450"></label>
          <label>裾の広がり（片脇）<input id="sew-topSweep" type="number" min="0" max="160"></label>
          <p>中心をわ裁ちし、前後各1枚を左右の肩と脇で縫い合わせます。後衿の深さは前の32%です。</p>
        </section>
        <section data-pants>
          <h3>ズボン　M 基準 <small>mm</small></h3>
          <label>ズボンを試着<input id="sew-pants" type="checkbox"></label>
          <label>股上<input id="sew-seatDepth" type="number" min="86" max="650"></label>
          <label>股下<input id="sew-inseam" type="number" min="85" max="1200"></label>
          <label>股ぐりの持ち出し<input id="sew-extension" type="number" min="20" max="205"></label>
          <label>ひざまわり<input id="sew-knee" type="number" min="165" max="980"></label>
          <label>裾まわり<input id="sew-opening" type="number" min="155" max="950"></label>
          <label>裾の折り返し<input id="sew-turnup" type="number" min="0" max="85"></label>
          <p>前後とも左右反転して各 2 枚。脇と股下を閉じてから、左右の股ぐりを縫い合わせます。ウエストの始末は別途必要です。</p>
        </section>
        <section data-lower><h3>M 基準の採寸とゆとり <small>mm</small></h3>
          <label>胴囲<input type="number" id="sew-waist" min="300" max="2000"></label>
          <label>腰囲<input type="number" id="sew-hip" min="350" max="2400"></label>
          <label data-skirt>腰丈<input type="number" id="sew-rise" min="45" max="500"></label>
          <label data-skirt>スカート丈<input type="number" id="sew-length" min="140" max="1500"></label>
          <label>胴のゆとり<input type="number" id="sew-easeW" min="0" max="250"></label>
          <label>腰のゆとり<input type="number" id="sew-easeH" min="0" max="350"></label>
          <label data-skirt>裾の広がり（片脇）<input type="number" id="sew-flare" min="0" max="420"></label>
          <p data-skirt>腰丈は胴から腰の最も太い位置までの高さです。前後共通の試作用原型です。</p>
        </section>
        <section><h3>縫い代 <small>mm</small></h3>
          <label>基本幅<input type="number" id="sew-allow" min="0" max="100" step=".5"></label>
          <label data-upper>上衣裾の折り返し<input id="sew-topHem" type="number" min="0" max="70"></label>
          <label data-skirt>裾の折り返し<input type="number" id="sew-hem" min="0" max="100" step=".5"></label>
          <label data-custom>逆側へ付ける<input type="checkbox" id="sew-flip"></label>
          <p data-custom>直線や曲線を選択して開きます。閉じた輪郭では外側、開いた線では進行方向の右側が基準です。</p>
          </section>
        <section data-sample>
          <h3>印と裁ち方</h3>
          <label data-skirt>中心をわ裁ち<input id="sew-fold" type="checkbox"></label>
          <label>地の目を表示<input id="sew-grain" type="checkbox"></label>
          <div data-skirt><label>合印　脇の上から %<input id="sew-notch" type="number" min="5" max="95"></label>
          <label>ダーツ幅 mm<input id="sew-dart" type="number" min="0" max="50"></label>
          <label>中心からの位置 %<input id="sew-dartAt" type="number" min="10" max="85"></label>
          <label>ダーツ長 mm<input id="sew-depth" type="number" min="20" max="250"></label>
          <p>幅 0 でダーツを省略。わ裁ちを外すと中心に縫い代が付きます。左右を反転して裁ってください。</p></div>
        </section>
        <div data-sample><button id="sew-save">型紙を保存</button><button id="sew-read">開く</button>
        <input type="file" accept=".json" hidden id="sew-file"></div>
        <button id="sew-reset">初期値に戻す</button>
      </div>
      <div class="sew-view">
        <div id="sew-stage" hidden></div>
        <div id="sew-status" hidden aria-live="off"></div>
        <div class="sew-key"><b>━　裁断線</b><b>┄　縫い線</b><b data-sample style="color:#a23e22">印・ダーツ</b><span id="sew-info"></span></div>
        <div id="sew-paper"></div>
        <div id="sew-note" role="status"></div>
      </div>
    </div>
    <div id="sew-fitbar" class="sew-bottom" hidden><span id="sew-mode">上下の布を計算</span>
      <button id="sew-export">着装 OBJ</button><button id="sew-flat">型紙を見る</button></div>
    <div class="sew-bottom" id="sew-actions">
      <button id="sew-print">A4 分割印刷</button>
      <button id="sew-svg">実寸 SVG</button>
      <button id="sew-dxf">DXF</button>
      <button id="sew-apply">製図へ反映</button>
    </div>`;
  document.body.append(dialog);
  let selection=[], result, settings;
  const trousers=()=>['pantFront','pantBack'].includes($('source').value);
  const sleeve=()=>$('source').value==='sleeve';
  const upper=()=>['front','back','sleeve'].includes($('source').value);
  const piece=(m,chain)=>trousers()?SewTrousers.draft(m,$('source').value==='pantBack'):sleeve()?SewShirt.draft(m):upper()?SewTop.draft(SewTop.graded(m),$('source').value==='back'):S.pattern(m,chain);
  const custom=()=>$('source').value==='cad';
  const colors=['#7647af','#166fac','#087566','#bb5824','#b13573'];
  S.sizes.forEach((name,i)=>{
    $('size').add(new Option(name,i-2));
    const b=document.createElement('button');
    b.textContent=name;
    b.style.setProperty('--swatch',colors[i]);
    b.onclick=()=>{$('size').value=i-2;draw();};
    $('choice').append(b);
  });
  function load(values){
    for(const [k,v] of Object.entries(D)){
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
  let fitting=false, viewer, previousPattern, mannequin;
  const models=new Map();
  for(const [name,obj] of Object.entries(window.SewModels||{})){
    models.set(name,obj);
    $('model').add(new Option(name,name));
  }
  const controls=Object.fromEntries(['walk','speed','profile','how','fabric','shirtColor','color','self','contact','mode','wire','pause','wind','zoom','front','replay','settle','status'].map(k=>[k,$(k)]));
  function switchMode(on){
    fitting=on;
    for(const id of ['fittools','fitbar','stage','status']) $(id).hidden=!on;
    for(const id of ['controls','actions','source','paper','note']) $(id).hidden=on;
    dialog.querySelector('.sew-key').hidden=on;
    $('fit').textContent=on?'型紙に戻る':'3D 試着';
    if(!on){
      viewer?.close();viewer=null;
      $('controls').scrollTop=0;
    }
  }
  function showBody(){
    viewer?.close();viewer=null;
    $('export').disabled=true;
    $('stage').replaceChildren();
    $('zoom').textContent='腰を拡大';
    const b=mannequin,m=result.measure;
    $('bottomStyle').value=m.pants?'pants':'skirt';
    const total=m.pants?SewTrousers.block(m,false).total:m.length;
    $('topStyle').value=m.sleeves?'long':'bare';
    $('walk').disabled=$('speed').disabled=!b.motion;
    $('how').textContent=b.motion?'左右の肩と腰が Walk に追従します。':'歩かせるには Game 内の LH 187 頂点版 GLB を開いてください。';
    $('measure').textContent='人形　胴 '+Math.ceil(b.waist.length)+' / 腰 '+Math.ceil(b.hip.length)+' mm';
    const tight=m.waist+m.easeW<b.waist.length||m.hip+m.easeH<b.hip.length;
    $('sizecheck').textContent=S.sizes[m.size+2]+'　仕上がり　胴 '+(m.waist+m.easeW)+' / 腰 '+(m.hip+m.easeH)+' mm　丈 '+total+
      ' mm'+(tight?'　寸法不足。布が伸びます。':'');
    $('sizecheck').textContent+='　上衣丈 '+SewTop.graded(m).topLength+' mm';
    $('sizecheck').classList.toggle('error',tight);
    if(total>=b.belt){
      $('status').textContent='裾が床に届きます。人形に合わせて型紙を引くか、丈を短くしてください。';
      return;
    }
    try{
      viewer=SewView($('stage'),b,m,controls);
      $('export').disabled=false;
    }catch(e){$('status').textContent='3D 表示に必要な WebGL を確認してください。'+e.message;}
  }
  function fit(){
    if(!previousPattern) previousPattern={...settings};
    load({...AltCloth.measurements(mannequin),...SewTop.measure(mannequin),...SewShirt.measure(mannequin),...SewTrousers.measure(mannequin),sleeves:settings.sleeves,pants:settings.pants});
    $('original').hidden=false;
    if(result) showBody();else switchMode(false);
  }
  function restyle(){
    load({...settings,pants:$('bottomStyle').value==='pants',sleeves:$('topStyle').value==='long'});
    if(result)showBody();else switchMode(false);
  }
  $('bottomStyle').onchange=$('topStyle').onchange=restyle;
  $('fit').onclick=()=>{
    if(fitting){switchMode(false);return;}
    switchMode(true);
    if(!mannequin) mannequin=AltCloth.form();
    showBody();
  };
  $('flat').onclick=()=>switchMode(false);
  $('measureFit').onclick=fit;
  $('original').onclick=()=>{
    load(previousPattern);previousPattern=null;
    $('original').hidden=true;
    if(result) showBody();else switchMode(false);
  };
  $('model').onchange=()=>{
    const name=$('model').value;
    const data=models.get(name);
    if(!name)mannequin=AltCloth.form();
    else if(typeof data==='string')mannequin=AltCloth.readLH(data,name);
    else if(data.glb){
      const bytes=Uint8Array.from(atob(data.glb),c=>c.charCodeAt(0));
      mannequin=SewWalk.readGLB(bytes.buffer,name);models.set(name,mannequin);
    }else mannequin=data;
    fit();
  };
  $('import').onclick=()=>$('obj').click();
  $('obj').onchange=async()=>{
    const file=$('obj').files[0];
    $('obj').value='';
    if(!file)return;
    try{
      C.check(file.size<=2000000);
      const name=file.name;
      const b=/\.glb$/i.test(name)?SewWalk.readGLB(await file.arrayBuffer(),name):AltCloth.readLH(await file.text(),name);
      AltCloth.cloth(b,AltCloth.measurements(b));
      if(!models.has(name)) $('model').add(new Option(name,name));
      models.set(name,b);
      $('model').value=name;
      mannequin=b;
      fit();
    }catch(e){$('measure').textContent='読込エラー。LH-187-Kit の Game の GLB か Model の OBJ を選んでください。';}
  };
  $('export').onclick=()=>save('AltSpice-Outfit.obj',viewer.exportOBJ());
  function draw(){
    dialog.querySelectorAll('[data-custom]').forEach(e=>e.hidden=!custom());
    dialog.querySelectorAll('[data-sample]').forEach(e=>e.hidden=custom());
    dialog.querySelectorAll('[data-skirt]').forEach(e=>e.hidden=custom()||upper()||trousers());
    dialog.querySelectorAll('[data-lower]').forEach(e=>e.hidden=custom()||upper());
    dialog.querySelectorAll('[data-pants]').forEach(e=>e.hidden=!trousers());
    dialog.querySelectorAll('[data-sleeve]').forEach(e=>e.hidden=!sleeve());
    dialog.querySelectorAll('[data-upper]').forEach(e=>e.hidden=!upper());
    result=null;
    $('print').disabled=true;
    $('print').textContent='A4 分割印刷';
    $('info').textContent='';
    $('paper').replaceChildren();
    try {
      settings={};
      for(const [k,v] of Object.entries(D)){
        const el=$(k);
        C.check(el.closest('[hidden]') || el.checkValidity() && (el.type!=='number'||el.value!==''||el.closest('[hidden]')),
          '「'+el.parentNode.textContent.trim()+'」の範囲と入力値を確認してください。');
        settings[k]=typeof v==='boolean'?el.checked:Number(el.value);
      }
      const m=custom()?settings:S.grade(settings);
      const r=piece(m,custom()?S.chain(selection):null);
      if(!custom()){SewTop.block(SewTop.graded(m));if(m.pants)SewTrousers.block(m,false);else S.panel(m);if(m.sleeves)SewShirt.block(m);}
      r.measure=m;
      const more=[];
      [...$('choice').children].forEach((b,i)=>{
        b.setAttribute('aria-pressed',String(i-2===settings.size));
        if(custom()||!settings.compare||i-2===settings.size) return;
        const alt=piece(S.grade(settings,i-2));
        more.push({...alt.items[0],color:colors[i],dash:'dash'});
      });
      $('paper').append(render([...more,...r.items]));
      $('info').textContent=custom()?'輪郭長 '+r.length.toFixed(1)+' mm':
        S.sizes[m.size+2]+'　胴 '+(m.waist+m.easeW)+'　腰 '+(m.hip+m.easeH)+'　丈 '+m.length+' mm';
      if(upper()){
        const t=SewTop.graded(m);
        $('info').textContent=S.sizes[m.size+2]+'　胸 '+(t.chest+t.easeC)+'　肩 '+t.shoulder+'　着丈 '+t.topLength+' mm';
      }
      if(trousers())$('info').textContent=S.sizes[m.size+2]+'　股上 '+r.g.d+'　股下 '+r.g.inseam+'　総丈 '+r.g.total+' mm';
      if(sleeve())$('info').textContent=S.sizes[m.size+2]+'　袖丈 '+r.g.h+'　袖山・袖ぐり '+r.g.hole.toFixed(1)+' mm';
      $('note').textContent=custom()?'選択した線を残して裁断線を追加します。':settings.compare?'色別の破線は比較用の裁断線です。選択サイズだけを出力します。':'反映すると製図が切り替わります。「戻す」で元の図面に戻せます。';
      result=r;
      try {
        const tiles=S.tiles(r.items);
        $('print').textContent='A4 分割印刷　'+tiles.length+'枚';
        $('print').disabled=false;
      }catch(e){$('note').textContent=e.message;}
    } catch(e){$('note').textContent=e.message;}
    $('note').classList.toggle('error',!result);
    for(const id of ['apply','svg','dxf','save','fit']) $(id).disabled=!result;
  }
  function save(name,data){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([data]));
    link.download=name;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  }
  function printHTML(r){
    const pages=S.tiles(r.items), drawing=render(r.items);
    const name=custom()?'製図':trousers()?($('source').value==='pantBack'?'ズボン後 ':'ズボン前 ')+S.sizes[r.measure.size+2]+'　股下 '+r.g.inseam+' mm':sleeve()?'長袖 '+S.sizes[r.measure.size+2]+'　袖丈 '+r.g.h+' mm':upper()?($('source').value==='back'?'後身頃 ':'前身頃 ')+S.sizes[r.measure.size+2]+'　着丈 '+SewTop.graded(r.measure).topLength+' mm':S.sizes[r.measure.size+2]+'　丈 '+r.measure.length+' mm';
    const content=pages.map(({x,y,w,h,col,row,cols,rows},i)=>{
      const sheet=C.svg('svg',{xmlns:'http://www.w3.org/2000/svg',viewBox:'0 0 210 297',width:'210mm',height:'297mm'});
      const ink='#163651';
      const text=(x,y,value,size=3.4)=>{
        const t=C.svg('text',{x,y,fill:ink,'font-size':size});
        t.textContent=value;
        sheet.append(t);
      };
      const line=(d,color=ink,width=.25)=>sheet.append(C.svg('path',{d,stroke:color,'stroke-width':width,fill:'none'}));
      text(12,16,'AltSpice   /   '+name+'     '+(row+1)+' 行 '+(col+1)+' 列     '+(i+1)+' / '+pages.length,4);
      text(145,12,'確認線　50 mm');
      line('M145 16h50M145 14v4M195 14v4',ink,.4);
      const part=drawing.cloneNode(true);
      for(const [key,value] of Object.entries({x:12,y:22,width:w,height:h,viewBox:[x,y,w,h].join(' '),overflow:'hidden'}))
        part.setAttribute(key,value);
      sheet.append(part);
      sheet.append(C.svg('rect',{x:12,y:22,width:w,height:h,fill:'none',stroke:'#97a5ac','stroke-width':.15}));
      // Shared crosses are printed in both tiles, in identical model coordinates.
      for(const a of [17,193]) for(const b of [27,269])
        line('M'+(a-3)+' '+b+'h6M'+a+' '+(b-3)+'v6','#645582');
      const guide=d=>sheet.append(C.svg('path',{d,stroke:'#645582','stroke-dasharray':'2 1','stroke-width':.2}));
      if(col>0) guide('M22 22v252');
      if(row>0) guide('M12 32h186');
      text(12,282,rows+' 行 × '+cols+' 列　｜　倍率 100%　｜　枠の外を切り、隣の十字を重ねる（重なり 10 mm）');
      return '<section>'+sheet.outerHTML+'</section>';
    });
    return '<!doctype html><html lang="ja"><meta charset="utf-8"><title>AltSpice 型紙 A4</title><style>'+
      '@page{size:210mm 297mm;margin:0}body{margin:0;font-family:sans-serif}section{width:210mm;height:297mm;break-after:page;overflow:hidden}section:last-child{break-after:auto}svg{display:block}</style><body>'+content.join('')+'</body></html>';
  }
  $('print').onclick=()=>{
    const frame=document.createElement('iframe');
    frame.id='sew-pages';
    frame.title='型紙 A4 印刷';
    frame.style.cssText='position:fixed;left:-300mm;top:0;width:210mm;height:297mm;border:0';
    frame.onload=async()=>{
      const win=frame.contentWindow;
      await win.document.fonts.ready;
      win.focus();
      win.print();
    };
    $('pages')?.remove();
    frame.srcdoc=printHTML(result);
    dialog.append(frame);
    $('note').textContent='A4 縦・倍率 100%・余白なしで印刷し、確認線が 50 mm か測ってください。';
  };
  $('save').onclick=()=>save('Outfit.json',JSON.stringify({format:'AltSpice-Outfit-1',piece:$('source').value,settings},null,2));
  $('read').onclick=()=>$('file').click();
  $('file').onchange=async()=>{
    const file=$('file').files[0];
    $('file').value='';
    if(!file) return;
    try{
      C.check(file.size<65536);
      const data=JSON.parse(await file.text());
      C.check(['AltSpice-Skirt-1','AltSpice-Outfit-1'].includes(data.format));
      const options={...D,sleeves:false,pants:false};
      for(const [key,v] of Object.entries(options)){
        if(!Object.hasOwn(data.settings,key)) continue;
        const x=data.settings[key];
        C.check(typeof x===typeof v);
        if(typeof v==='number'){
          const test=$(key).cloneNode();
          test.value=String(x);
          C.check(test.checkValidity()&&Number.isFinite(x));
        }
        options[key]=x;
      }
      if(options.pants)SewTrousers.draft(S.grade(options),data.piece==='pantBack');else S.pattern(S.grade(options));
      SewTop.draft(SewTop.graded(options));
      if(options.sleeves)SewShirt.draft(S.grade(options));
      $('source').value=['front','back','sleeve','pantFront','pantBack'].includes(data.piece)?data.piece:'sample';
      load(options);
    }catch(e){$('note').textContent='型紙 JSON の形式・数値を確認してください。現在の型紙を保持しました。';}
  };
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
  $('source').onchange=()=>{if(sleeve())$('sleeves').checked=true;if(!custom()&&!upper())$('pants').checked=trousers();$('controls').scrollTop=0;draw();};
  $('controls').oninput=draw;
  $('reset').onclick=()=>load(S.defaults);
  function open(){
    selection=AltDraft.selection();
    $('source').value=selection.length?'cad':settings?.pants===false?'sample':'pantFront';
    if(!dialog.open) dialog.showModal();
    if(!settings) load(S.defaults); else draw();
    $('controls').scrollTop=0;
  }
  $('open').onclick=open;
  function route(){
    if(location.hash==='#sewing'||location.hash==='#fitting'||(!location.hash&&document.body.dataset.start==='fitting')){
      const tryOn=location.hash==='#fitting'||(!location.hash&&document.body.dataset.start==='fitting');
      document.getElementById('cad-mode').click();
      open();
      if(tryOn){
        if(models.size){
          switchMode(true);
          $('model').selectedIndex=1;
          $('model').onchange();
        }else $('fit').click();
      }
    }
  }
  dialog.onclose=()=>{
    switchMode(false);
    if(['#sewing','#fitting'].includes(location.hash)&&location.protocol.startsWith('http')) history.replaceState(null,'','#cad');
  };
  window.addEventListener('hashchange',route);
  route();
});
