'use strict';

// Separate from the netlist reader so an unfinished diagram never overwrites a source.
document.addEventListener('DOMContentLoaded', function setupBuilder() {
  const d = SpiceDraft, router = SpiceObstacleRouter;
  const panel = ui('builder'), canvas = ui('draft-svg'), scene = ui('draft-scene');
  const inspector = ui('draft-inspector'), ghost = ui('draft-ghost');
  const view = { x: 0, y: 0, scale: 1 };
  const past = [], future = [];
  const operation = line => /^\.op(?:\s|$)/i.test(line);
  let board = d.empty(), result, selected, tool, turn = 0, start, bends = [], gesture;
  let points, routes, lastSaved = JSON.stringify(board), lastApplied = null;
  const part = key => board.parts.find(p => p.key === key);
  const wire = key => board.wires.find(w => w.key === key);
  const svg = (el, tag, attrs, value) => {
    const child = createSvgElement(tag, attrs);
    if (value != null) child.textContent = value;
    el.append(child);
    return child;
  };
  function hint(message, warning = false) {
    ui('draft-hint').textContent = message;
    ui('draft-hint').parentElement.classList.toggle('alert',warning);
  }
  function stop() {
    start = tool = gesture = null;
    bends = [];
    turn = 0;
    ghost.replaceChildren();
    ui('more-list').hidden = true;
    ui('more-parts').setAttribute('aria-expanded','false');
  }
  function record(snapshot = JSON.stringify(board)) {
    past.push(snapshot);
    if (past.length > 100) past.shift();
    future.length = 0;
  }
  function change(fn) {
    const before = JSON.stringify(board);
    try {
      selected = fn();
      if (board.parts.length>1000 || board.wires.length>2000) throw Error('図面は接続点を含む1000部品・2000配線までです。');
      record(before);
      stop();
      update();
    } catch (e) {
      board = JSON.parse(before);
      stop();
      update();
      hint(e.message, true);
    }
  }
  function historyStep(from,to) {
    if (!from.length) return;
    const wasEmpty=!board.parts.length;
    to.push(JSON.stringify(board));
    board = JSON.parse(from.pop());
    selected = null;
    stop();
    update();
    if (wasEmpty || !board.parts.length) fit();
  }
  function show(enabled, mechanical=false, solid=false) {
    ui('solid').hidden = ui('solid-actions').hidden = !solid;
    ui('solid-mode').setAttribute('aria-pressed', String(solid));
    ui('solid').dispatchEvent(new Event(solid?'solidshow':'solidhide'));
    ui('cad').hidden = ui('cad-actions').hidden = !mechanical;
    ui('cad-mode').setAttribute('aria-pressed', String(mechanical));
    document.body.classList.toggle('cad-active',mechanical);
    stop();
    panel.hidden = ui('draft-actions').hidden = !enabled;
    ui('reader').hidden = ui('text-actions').hidden = enabled || mechanical || solid;
    ui('draw-mode').setAttribute('aria-pressed', String(enabled));
    if (location.protocol.startsWith('http') && ['','#draw','#cad','#cad-umbrella','#solid','#solid-umbrella'].includes(location.hash)) {
      history.replaceState(history.state,'',location.pathname+location.search+(solid?(location.hash==='#solid-umbrella'?'#solid-umbrella':'#solid'):mechanical?(location.hash==='#cad-umbrella'?'#cad-umbrella':'#cad'):enabled?'#draw':''));
    }
    ui('text-mode').setAttribute('aria-pressed', String(!enabled && !mechanical && !solid));
    if (enabled) { update(); transform(); }
    else if (mechanical) ui('cad').dispatchEvent(new Event('cadshow'));
    else if (!solid) resetView();
    if (window.scrollY) window.scrollTo(0,0);
  }
  ui('solid-mode').onclick = () => show(false,false,true);
  ui('cad-mode').onclick = () => show(false,true);
  ui('draw-mode').onclick = () => show(true);
  ui('text-mode').onclick = () => show(false);
  ui('draft-undo').onclick = () => historyStep(past,future);
  ui('draft-redo').onclick = () => historyStep(future,past);
  ui('draft-cancel').onclick = () => { stop(); update(); };

  function transform() {
    const tr = 'translate(' + view.x + ' ' + view.y + ') scale(' + view.scale + ')';
    ui('draft-world').setAttribute('transform',tr);
    ui('dots').setAttribute('patternTransform',tr);
    ui('draft-scale').textContent = Math.round(100 * view.scale) + '%';
  }
  function fit() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height || !board.parts.length) Object.assign(view, { x:0, y:0, scale:1 });
    else {
      const box = scene.getBBox();
      view.scale = Math.min(1.5,(width-44)/Math.max(1,box.width),(height-98)/Math.max(1,box.height));
      view.x = width/2 - (box.x+box.width/2)*view.scale;
      view.y = (height-50)/2 - (box.y+box.height/2)*view.scale;
    }
    transform();
  }
  function zoomTo(scale, x=canvas.clientWidth/2, y=canvas.clientHeight/2) {
    scale = Math.min(4,Math.max(0.08,scale));
    view.x = x - (x-view.x)*scale/view.scale;
    view.y = y - (y-view.y)*scale/view.scale;
    view.scale = scale;
    transform();
  }
  ui('draft-fit').onclick = fit;
  ui('draft-minus').onclick = () => zoomTo(view.scale/1.25);
  ui('draft-plus').onclick = () => zoomTo(view.scale*1.25);
  ui('draft-scale').onclick = () => zoomTo(1);
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const box = canvas.getBoundingClientRect();
    zoomTo(view.scale*Math.exp(-e.deltaY*.0015),e.clientX-box.x,e.clientY-box.y);
  }, { passive:false });

  // The catalog supplies the two-terminal ink. Connection order is defined by draft.js.
  const shapes = { R:'resistor', C:'capacitor', D:'diode', L:'inductor', I:'current' };
  function glyph(g,type) {
    const pen = '#183955';
    const path = line => svg(g,'path',{ d:line, stroke:pen, fill:'none','stroke-width':2.3,'stroke-linejoin':'round' });
    if (type === 'GND') {
      g.append(kit().drawing('earth',{ size:40, width:3.6, ink:pen }));
    } else if (shapes[type]) {
      g.append(kit().drawing(shapes[type],{ size:100, width:1.5, ink:pen, angle:type==='I'?90:0 }));
    } else if (['NPN','PNP'].includes(type)) {
      drawBJTTransistor(g,0,0,'','',type);
      g.querySelector('text').remove();
      path('M-50 0H-24 M18 -24H20V-50 M18 24H20V50');
    } else if (['NMOS','PMOS'].includes(type)) {
      drawMOSFETTransistor(g,0,0,'','',type);
      g.querySelector('text').remove();
      path('M-50 0H-26 M16 -25H20V-50 M16 25H20V50 M28 0H50');
    } else if (type !== 'DOT') {
      if (type === 'V') {
        svg(g,'circle',{r:23,stroke:pen,'stroke-width':2.3,fill:'#fff'});
        path('M0 -50V-23 M0 23V50');
      } else {
        path('M0 -50V-29L24 0L0 29L-24 0L0 -29 M0 29V50');
        if (type==='E'||type==='G') path('M-50 -20H-35V-12H-14 M-50 20H-35V12H-14');
      }
      if (type==='F'||type==='G') drawSourceCurrentArrow(g,0,0,{x:0,y:1});
      else path('M-5 -9H5 M0 -14V-4 M-5 9H5');
    }
  }
  function vertical(p) {
    return (['V','I','E','G','F','H'].includes(p.type) ? 1 : 0) !== p.turn % 2;
  }
  function size(p) {
    if (p.type==='GND') return [16,15];
    if (p.type==='DOT') return [6,6];
    if (d.types[p.type].pins.length>2) return [42,42];
    return vertical(p) ? [27,42] : [42,27];
  }
  function drawDevice(parent,p,active) {
    const g = svg(parent,'g',{'data-device':p.key,transform:'translate('+p.x+' '+p.y+')'});
    const [w,h] = size(p);
    svg(g,'rect',{x:-w,y:-h,width:2*w,height:2*h,rx:8,fill:active?'#dcf8f2':'transparent',
      stroke:active?'#47b9a5':'none','stroke-dasharray':'4 3'});
    const body = svg(g,'g',{transform:'rotate('+p.turn*90+')'});
    glyph(body,p.type);
    if (p.type==='DOT') return;
    if (p.type==='GND') {
      svg(g,'text',{x:p.turn===1?-49:23,y:5,class:'val-tag'},'GND');
      return;
    }
    const side = vertical(p) && d.types[p.type].pins.length===2;
    const attrs = { x:side?34:0,y:side?-3:-h-14,'text-anchor':side?'start':'middle' };
    svg(g,'text',attrs,p.name);
    svg(g,'text',{...attrs,y:side?14:h+14,class:'val-tag'},p.value.length>18?p.value.slice(0,16)+'…':p.value);
    svg(g,'title',{},p.name+' · '+d.types[p.type].label+' '+p.value);
  }
  function drawTerminal(t) {
    const {part:p,key,x,y,label} = t;
    const dot = p.type==='DOT', hot = key===start, linked = result.counts.has(key);
    const g = svg(scene,'g',{'data-pin':key,transform:'translate('+x+' '+y+')'});
    svg(g,'title',{},(p.name||d.types[p.type].label)+' · '+label+(linked?' → '+result.netOf.get(key).name:' 未接続'));
    svg(g,'circle',{r:Math.max(12,Math.min(22,13/view.scale)),fill:'transparent'});
    svg(g,'circle',{class:'pin-core',r:hot?8:dot?4.5:5.5,fill:hot?'#f9a725':linked?'#00877b':'white',
      stroke:hot?'#b35a11':linked?'#026e69':'#c36418','stroke-width':2});
    if (!dot && p.type!=='GND') {
      const isSide = Math.abs(x-p.x)>Math.abs(y-p.y);
      svg(g,'text',{x:isSide?0:Math.sign(x-p.x||1)*14,y:isSide?-11:4,
        'text-anchor':'middle',class:'pin-tag'},label);
    }
  }
  function wirePath(points) { return points.map(p => p.x+','+p.y).join(' '); }
  function paint() {
    scene.replaceChildren();
    const obstacles = [];
    for (const p of board.parts) {
      if (p.type==='DOT') continue;
      const [w,h]=size(p);
      obstacles.push({x1:p.x-w,x2:p.x+w,y1:p.y-h,y2:p.y+h,id:p.key});
    }
    const previous = [], tags = new Map();
    routes = new Map();
    points = new Map(result.all.map(t=>[t.key,t]));
    const focused = result.netOf.get(start || wire(selected)?.a);
    for (const w of board.wires) {
      const a = points.get(w.a), b = points.get(w.b), net = result.netOf.get(w.a);
      const path = router.route(a,b,obstacles,previous.filter(s=>s.net!==net),
        {clearance:3, wireClearance:12, allowStraightCrossing:true});
      routes.set(w.key,path.segments);
      const g = svg(scene,'g',{'data-wire':w.key});
      const line = {points:wirePath(path.points),fill:'none','stroke-linejoin':'round','stroke-linecap':'round'};
      svg(g,'polyline',{...line,stroke:'transparent','stroke-width':16});

      svg(g,'polyline',{...line,stroke:path.obstacleViolations?'#c05b14':net===focused?'#255be5':net.ground?'#637893':'#008981',
        'stroke-width':w.key===selected?4:2.5});
      svg(g,'title',{},net.name+' · 選択してネット名を変更、配線を削除');
      for (const seg of path.segments) {
        previous.push({...seg,net,netId:net});
        const length = Math.hypot(seg.start.x-seg.end.x,seg.start.y-seg.end.y);
        if (length>42 && length>(tags.get(net)?.length||0)) tags.set(net,{...seg,length,w});
      }
    }
    // Only distinct nets cross with a gap. Same-net T connections get a dot.
    const {dots,bridges,conflicts}=schematicContacts(previous);
    // A pair of bends can share a leg, leaving a T at their common endpoint.
    const ends = new Map();
    for (const {start:a,end:b,net} of previous) {
      for (const [p,q] of [[a,b],[b,a]]) {
        const key = p.x+','+p.y;
        if (!ends.has(key)) ends.set(key,{...p,id:net,dirs:new Set()});
        const joint = ends.get(key);
        if (joint.id===net) joint.dirs.add(Math.sign(q.x-p.x)+','+Math.sign(q.y-p.y));
      }
    }
    for (const joint of ends.values()) if (joint.dirs.size>=3) dots.push(joint);
    const shade = net => net===focused?'#255be5':net.ground?'#637893':'#008981';
    const ink=svg(scene,'g',{'pointer-events':'none'});
    for (const {x,y,id} of dots) svg(ink,'circle',{cx:x,cy:y,r:4,fill:shade(id)});
    for (const {x,y,id} of bridges) {
      svg(ink,'circle',{cx:x,cy:y,r:5,fill:'#fbfdff'});
      svg(ink,'line',{x1:x-5,y1:y,x2:x+5,y2:y,stroke:shade(id),'stroke-width':2.5});
    }
    for (const {x,y} of conflicts) svg(ink,'circle',{cx:x,cy:y,r:6,stroke:'#cc6817',fill:'none','stroke-width':2});
    ui('draft-crossings').hidden=!conflicts.length && !scene.querySelector('[stroke="#c05b14"]');
    for (const [net,s] of tags) {
      if (net.ground) continue;
      const horizontal = s.start.y===s.end.y;
      svg(scene,'text',{x:(s.start.x+s.end.x)/2+(horizontal?0:9),y:(s.start.y+s.end.y)/2+(horizontal?-9:4),
        class:'net-tag','text-anchor':horizontal?'middle':'start','data-wire':s.w.key},net.name);
    }
    for (const p of board.parts) drawDevice(scene,p,p.key===selected);
    for (const t of result.all) drawTerminal(t);
  }
  function output() {
    const out = ui('draft-output'), scroll = out.scrollTop;
    out.replaceChildren();
    for (const [i,line] of result.lines.entries()) {
      const hot = result.row.get(selected)===i;
      const row = element('span',line,hot?'focus-line':i===0?'out-comment':'');
      out.append(row,'\n');
    }
    out.scrollTop=scroll;
    ui('draft-op').checked=board.directives.some(operation);
    const issues=result.issues;
    ui('draft-simulate').dataset.probe=result.netOf.get(wire(selected)?.a)?.name || '';
    ui('draft-jump').textContent=issues.length && board.parts.length?'確認 '+issues.length+' ↓':'.cir ↓';
    const status=ui('draft-status');
    status.classList.toggle('warn',!!issues.length && !!board.parts.length);
    status.textContent = !board.parts.length ? '配線するとここに原文が生成されます。'
      : issues.length ? '下書き　確認が必要な箇所 '+issues.length+' 件' : '接続を確認しました。保存できます。';
    ui('draft-size').textContent = result.parts.length+' 部品　'+board.wires.length+' 配線';
    for (const el of ['draft-download','draft-apply','draft-copy','draft-simulate']) ui(el).disabled=!!issues.length;
    const items = ui('draft-errors');
    items.replaceChildren();
    if (board.parts.length) for (const issue of issues) {
      const button = action(issue.text, () => {
        if (!issue.key) { if (tool!=='GND') choose('GND'); canvas.scrollIntoView({block:'nearest'}); return; }
        stop(); selected=issue.key; update();
        const p = part(selected) || points.get(wire(selected)?.a);
        if (!p) return;
        if (view.scale<.75) view.scale=1;
        view.x=canvas.clientWidth/2-p.x*view.scale;
        view.y=(canvas.clientHeight-50)/2-p.y*view.scale;
        transform();
        canvas.scrollIntoView({block:'nearest'});
      });
      items.append(button);
    }
    ui('draft-undo').disabled=!past.length;
    ui('draft-redo').disabled=!future.length;
    ui('draft-start').hidden=!!(board.parts.length || tool);
  }
  function field(label,id,value,edit,placeholder) {
    const wrap=element('label',label), input=element('input');
    input.id=id; input.value=value; input.placeholder=placeholder||''; input.autocomplete='off';
    input.spellcheck=false;
    let editing=false;
    input.oninput=()=>{
      if (!editing) { record(); editing=true; }
      edit(input.value);
      update(false);
    };
    input.onblur=()=>{ editing=false; };
    input.onkeydown=e=>{ if (e.key==='Enter') input.blur(); };
    wrap.append(input); inspector.append(wrap);
  }
  function rotate() {
    if (tool) { turn=(turn+1)%4; update(); return; }
    const p=part(selected);
    if (!p || p.type==='DOT') return;
    change(()=>{
      p.turn=(p.turn+1)%4;
      if (!space(p)) throw Error('回転後に別の部品と重なります。間隔を広げてください。');
      return p.key;
    });
  }
  function cut() {
    if (selected) change(()=>d.remove(board,selected));
  }
  function inspect() {
    inspector.replaceChildren();
    const p=part(selected), w=wire(selected);
    if (tool) {
      inspector.append(element('strong',d.types[tool].label+'　'+turn*90+'°'),action('90° 回転',rotate),'R キーでも回転できます。');
    } else if (start) {
      inspector.append('空白で経由点を追加。配線を選ぶとそこに分岐します。');
      if (bends.length) inspector.append(action('経由点を戻す',()=>{bends.pop(); update();}));
    } else if (p) {
      const spec=d.types[p.type];
      inspector.append(element('strong',spec.label));
      if (spec.prefix) {
        field('部品名','draft-name',p.name,s=>p.name=s,spec.prefix+'1');
        const title=spec.model?'モデル':('FH'.includes(p.type)?'制御元・利得':'値');
        field(title,'draft-value',p.value,s=>p.value=s,spec.value);
      }
      if (p.type!=='DOT') inspector.append(action('90° 回転',rotate));
      inspector.append(action('削除',cut,'cut'));
      if (spec.model) inspector.append('未定義のモデルには標準の .MODEL を追加します。');
    } else if (w) {
      const net=result.netOf.get(w.a);
      inspector.append(element('strong',net.ground?'GND · 0':'配線'));
      if (!net.ground || net.names.size) field('ネット名','draft-net',[...net.names][0]||'',s=>{
        net.wires.forEach(item=>item.name='');
        for (const t of net.pins) if (t.part.labels) delete t.part.labels[t.label];
        if (!net.ground || s.trim()) w.name=s;
      },net.ground?'空欄で GND':net.name);
      inspector.append(action('この配線を削除',cut,'cut'), '分岐は別の端子からこの線へ。');
    } else {
      inspector.append(icon('pointer'),'部品を選んで値を編集。ドラッグで移動。白抜きの丸は未接続です。');
    }
  }
  function update(refreshFields=true) {
    result = d.compile(board);
    if (result.parts.length && !result.issues.length) {
      try {
        const parsed=SpiceParser.parseSpiceNetlist(result.text);
        if (parsed.components.length!==result.parts.length || parsed.warnings.length) {
          throw Error(parsed.warnings[0]?.message || '部品数が合いません。');
        }
      } catch (e) { result.issues.push({text:e.message,key:selected||result.parts[0].key}); }
    }
    paint(); output();
    if (refreshFields) inspect();
    for (const item of ui('draft-palette').querySelectorAll('[data-type]')) {
      item.setAttribute('aria-pressed',String(tool===item.dataset.type));
    }
    ghost.replaceChildren();
    canvas.toggleAttribute('data-tool',!!(tool||start));
    ui('draft-cancel').hidden=!(tool||start);
    if (!refreshFields) return;
    if (tool) hint(d.types[tool].label+' を置く位置を選んでください。Shift で連続配置。');
    else if (start) {
      const t=points.get(start);
      hint((t.part.name||d.types[t.part.type].label)+' の '+t.label+' から、別の端子か配線を選択。');
      preview(bends.at(-1)||t);
    }
    else if (part(selected)?.type==='GND') hint('GND の丸を選び、基準にする端子か配線を選んでください。');
    else if (wire(selected)) hint('選んだネットを青で表示中。線の途中へ別の端子からつなぐと分岐します。');
    else hint('端子の丸を順に選ぶか、丸から丸へドラッグして配線。');
  }

  function choose(type) {
    const active=tool===type;
    stop(); selected=null;
    tool=active?null:type;
    update();
  }
  for (const [key,spec] of Object.entries(d.types)) {
    if (key==='DOT') continue;
    let gestureStart=null, dragged=false;
    const button = action('',e=>{
      if (dragged && e.detail) { dragged=false; return; }
      choose(key);
    });
    button.onpointerdown=e=>{
      if (!e.isPrimary || e.button!==0) return;
      dragged=false;
      gestureStart={x:e.clientX,y:e.clientY};
      button.setPointerCapture(e.pointerId);
    };
    button.onpointermove=e=>{
      if (!gestureStart) return;
      if (!dragged && Math.hypot(e.clientX-gestureStart.x,e.clientY-gestureStart.y)>6) {
        dragged=true;
        stop(); selected=null; tool=key; update();
      }
      if (dragged) preview(position(e));
    };
    button.onpointerup=e=>{
      gestureStart=null;
      if (!dragged) return;
      const hit=document.elementFromPoint(e.clientX,e.clientY);
      if (hit && canvas.contains(hit)) land(hit,position(e),e.shiftKey);
      else { stop(); update(); }
    };
    button.onpointercancel=()=>{gestureStart=null; stop(); update();};
    button.dataset.type=key;
    button.title=spec.label+'　'+spec.pins.map(t=>t[0]).join(' / ');
    const pic = svg(button,'svg',{viewBox:'-54 -54 108 108','aria-hidden':true});
    const scale=key==='GND'?2:1;
    glyph(svg(pic,'g',{transform:'scale('+scale+')'}),key);
    if (['R','C','L','D'].includes(key)) pic.setAttribute('viewBox','-55 -34 110 68');
    button.append(spec.label);
    ui(['V','R','C','L','I','D','GND'].includes(key)?'basic-parts':'more-list').append(button);
  }
  ui('more-parts').onclick=()=>{
    const open=ui('more-list').hidden;
    ui('more-list').hidden=!open;
    ui('more-parts').setAttribute('aria-expanded',String(open));
  };

  function position(e) {
    const r=canvas.getBoundingClientRect();
    return {x:d.snap((e.clientX-r.x-view.x)/view.scale),y:d.snap((e.clientY-r.y-view.y)/view.scale)};
  }
  function space(candidate) {
    const [w,h]=size(candidate);
    return board.parts.every(other=>{
      if (other.key===candidate.key) return true;
      const [u,v]=size(other);
      return Math.abs(candidate.x-other.x)>=w+u+20 || Math.abs(candidate.y-other.y)>=h+v+20;
    });
  }
  function preview(point) {
    ghost.replaceChildren();
    if (tool) {
      const p={...point,type:tool,turn,key:'preview',name:'',value:''};
      drawDevice(ghost,p,true);
      if (!space(p)) ghost.querySelector('rect').setAttribute('fill','#ffb9a3');
    } else if (start) {
      const pts=[points.get(start),...bends,point], line=[pts[0]];
      pts.slice(1).forEach(t=>line.push({ x:t.x,y:line.at(-1).y },t));
      svg(ghost,'polyline',{points:wirePath(line),stroke:'#176bcb','stroke-width':2.5,fill:'none','stroke-dasharray':'6 4'});
      for (const q of bends) svg(ghost,'circle',{cx:q.x,cy:q.y,r:4,fill:'#176bcb'});
    }
  }
  function branch(w,point) {
    let best;
    for (const {start:a,end:b} of routes.get(w.key)) {
      const clamp=(z,x,y)=>Math.min(Math.max(x,y),Math.max(Math.min(x,y),z));
      const x=clamp(point.x,a.x,b.x),y=clamp(point.y,a.y,b.y);
      const dist=Math.hypot(point.x-x,point.y-y);
      if (!best || dist<best.dist) best={x,y,dist};
    }
    if (!best) throw Error('配線上の位置を選んでください。');
    for (const k of [w.a,w.b]) {
      const p=points.get(k);
      if (Math.hypot(p.x-best.x,p.y-best.y)<9) return k;
    }
    return d.split(board,w,best);
  }
  function land(target,point,repeat) {
    const pin=target.closest('[data-pin]')?.dataset.pin;
    const w=wire(target.closest('[data-wire]')?.dataset.wire);
    const device=target.closest('[data-device]')?.dataset.device;
    if (tool) {
      if (!space({...point,type:tool,turn})) return hint('ここでは部品が重なります。別の位置を選んでください。',true);
      const type=tool,orientation=turn;
      change(()=>d.add(board,type,point.x,point.y,orientation).key);
      if (repeat) { tool=type; turn=orientation; update(); }
    } else if (start) {
      if (pin===start) { stop(); update(); return; }
      if (!pin && !w) {
        if (device) return hint('部品の端にある丸を選んでください。',true);
        if (bends.length>=40) return hint('経由点は40か所までです。',true);
        if (!space({...point,type:'DOT'}) || bends.some(q=>Math.hypot(q.x-point.x,q.y-point.y)<10)) {
          return hint('経由点を端子や部品から離してください。',true);
        }
        bends.push(point); update(); return;
      }
      change(()=>{
        const end=pin || branch(w,point);
        let a=start;
        for (const q of bends) {
          const key=d.add(board,'DOT',q.x,q.y).key+'.0';
          d.connect(board,a,key);
          a=key;
        }
        return d.connect(board,a,end).key;
      });
    } else if (pin) {
      start=pin;
      selected=null;
      update();
    } else {
      selected=w?.key||device; update();
    }
  }
  canvas.addEventListener('pointerdown', e=>{
    if (e.button!==0 || !e.isPrimary) return;
    ui('more-list').hidden=true;
    ui('more-parts').setAttribute('aria-expanded','false');
    const pin=e.target.closest('[data-pin]')?.dataset.pin;
    const id=e.target.closest('[data-device]')?.dataset.device;
    const owner=pin?points.get(pin).part:part(id);
    gesture={x:e.clientX,y:e.clientY,view:{...view},pin,owner,active:false,initial:start,pointer:e.pointerId};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e=>{
    if (!e.isPrimary) return;
    const q=position(e);
    if (!gesture) { if (tool||start) preview(q); return; }
    const g=gesture, dx=e.clientX-g.x,dy=e.clientY-g.y;
    if (!g.active && Math.hypot(dx,dy)<5) return;
    g.active=true;
    if (g.pin && !g.initial && !start && !tool && g.owner.type!=='DOT') {
      start=g.pin; selected=null; update();
    }
    if (tool||start) preview(q);
    else if (g.owner) {
      g.target={...g.owner,x:d.snap(g.owner.x+dx/view.scale),y:d.snap(g.owner.y+dy/view.scale)};
      ghost.replaceChildren();
      drawDevice(ghost,g.target,true);
      if (!space(g.target)) ghost.querySelector('rect').setAttribute('fill','#ffb9a3');
    } else {
      view.x=g.view.x+dx;
      view.y=g.view.y+dy;
      transform();
    }
  });
  canvas.addEventListener('pointerup', e=>{
    if (!gesture || e.pointerId!==gesture.pointer) return;
    const g=gesture;
    gesture=null;
    ghost.replaceChildren();
    if (g.active && !start && !tool) {
      if (!g.target) return;
      if (!space(g.target)) return hint('移動先で重なるため、元の位置に戻しました。',true);
      change(()=>Object.assign(g.owner,g.target).key);
      return;
    }
    const hit=document.elementFromPoint(e.clientX,e.clientY);
    if (hit && canvas.contains(hit)) land(hit,position(e),e.shiftKey);
  });
  canvas.addEventListener('pointercancel',()=>{stop();update();});
  canvas.addEventListener('contextmenu',e=>{e.preventDefault();stop();update();});
  canvas.addEventListener('pointerleave',()=>{ if (!gesture) ghost.replaceChildren(); });
  document.addEventListener('keydown',e=>{
    if (ui('sim').open) return;
    if (panel.hidden) return;
    if (e.key==='Escape') { stop(); selected=null; update(); return; }
    if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='s') {
      e.preventDefault();
      ui('draft-save').click();
      return;
    }
    if (e.target.closest('input,textarea,select')) return;
    if ((e.ctrlKey||e.metaKey) && ['z','y'].includes(e.key.toLowerCase())) {
      e.preventDefault();
      ui(e.shiftKey||e.key.toLowerCase()==='y'?'draft-redo':'draft-undo').click();
    } else if (e.key.toLowerCase()==='r' && !(e.ctrlKey||e.altKey||e.metaKey)) rotate();
    else if (e.key==='Delete' || e.key==='Backspace') {
      e.preventDefault();
      if (start) { bends.pop(); update(); }
      else cut();
    }
  });
  function replace(next) {
    change(()=>{ board=next; });
    fit();
  }
  ui('draft-jump').onclick=()=>ui('draft-output').scrollIntoView({block:'center'});
  ui('draft-op').onchange=e=>change(()=>{
    board.directives=board.directives.filter(line=>!operation(line));
    if (e.target.checked) board.directives.push('.OP');
    return selected;
  });
  ui('draft-new').onclick=()=>{
    replace(d.empty());
    hint('新しい図面です。直前の状態には「元に戻す」で戻れます。');
  };
  ui('draft-sample').onclick=()=>{
    const b=d.empty();
    const v=d.add(b,'V',100,180), r1=d.add(b,'R',280,90), r2=d.add(b,'R',460,180,1);
    r1.value=r2.value='10k';
    const g=d.add(b,'GND',280,310);
    d.connect(b,v.key+'.0',r1.key+'.0','IN');
    d.connect(b,r1.key+'.1',r2.key+'.0','OUT');
    d.connect(b,v.key+'.1',g.key+'.0');
    d.connect(b,r2.key+'.1',g.key+'.0');
    replace(b);
  };
  ui('draft-import').onclick=()=>{
    if (!inputSnapshot || inputSnapshot!==ui('spice-code').value) {
      return hint('「原文から描画」で、まず解析して描画してください。',true);
    }
    try {
      const next=d.fromParsed(window.lastSpiceParseResult,window.lastSchematicGeometry);
      replace(next);
      hint('原文の部品と接続を取り込みました。注記とコメントは原文側に残ります。');
    } catch (e) { hint(e.message,true); }
  };
  ui('draft-open').onclick=()=>ui('draft-file').click();
  ui('draft-file').onchange=async e=>{
    const file=e.target.files[0];
    e.target.value='';
    if (!file) return;
    try {
      if (file.size>2000000) throw Error('図面ファイルが大きすぎます。');
      const next=d.load(await file.text());
      replace(next);
      lastSaved=JSON.stringify(board);
    } catch (error) { hint('図面を開けませんでした。AltSpice の JSON を選んでください。',true); }
  };
  ui('draft-save').onclick=()=>{
    lastSaved=JSON.stringify(board);
    saveBlob(new Blob([lastSaved],{type:'application/json'}),'AltSpice.json');
    hint('配置と配線を保存しました。「図面を開く」で再編集できます。');
  };
  ui('draft-download').onclick=()=>{
    saveBlob(new Blob([result.text],{type:'text/plain;charset=utf-8'}),'AltSpice.cir');
  };
  ui('draft-copy').onclick=async()=>{
    try {
      await navigator.clipboard.writeText(result.text);
      ui('draft-status').textContent='ネットリストをコピーしました。';
    } catch {
      const range=document.createRange();
      range.selectNodeContents(ui('draft-output'));
      window.getSelection().removeAllRanges(); window.getSelection().addRange(range);
      ui('draft-status').textContent='コピーが制限されています。選択した原文をコピーしてください。';
    }
  };
  ui('draft-apply').onclick=()=>{
    if (result.issues.length) return;
    const code=ui('spice-code');
    if (code.value!==examples.rc && code.value!==lastApplied && code.value!==result.text &&
        !confirm('原文を生成したネットリストで置き換えます。元のコメントや未保存の入力は残りません。続けますか？')) return;
    if (!replaceDrawing(result.text)) return;
    lastApplied=code.value=result.text;
    sourceName='AltSpice';
    currentLayoutType=ui('layout-type').value='schematic';
    ui('expand').checked=false;
    document.body.classList.remove('expanded');
    ui('focus').setAttribute('aria-pressed','false');
    show(false);
    updateGutter(); showPanel('parts');
    for (const id of ['force-params','grid-params','library-select']) ui(id).classList.remove('active');
    ui('manual-layout-tools').style.display='none';
    parseSpiceCode();
  };
  // A downloaded .cir does not include editable coordinates.
  window.addEventListener('beforeunload',e=>{
    if (board.parts.length && lastSaved!==JSON.stringify(board)) {
      e.preventDefault(); e.returnValue='';
    }
  });
  const cadHash=()=>!!globalThis.AltLocks?.route('cad')||['#cad','#cad-umbrella'].includes(location.hash)||(!location.hash&&document.body.dataset.start==='umbrella');
  const solidHash=()=>!!globalThis.AltLocks?.route('solid')||['#solid','#solid-umbrella'].includes(location.hash)||/^#solid-clock[345]$/.test(location.hash)||(!location.hash&&document.body.dataset.start==='mechanism');
  window.addEventListener('hashchange',()=>show(location.hash==='#draw',cadHash(),solidHash()));
  if (solidHash()) show(false,false,true);
  if (cadHash()) show(false,true);
  if (location.hash==='#draw') {
    show(true);
    // Populate a new lesson only on initial navigation, never on a mode
    // switch, so returning to the canvas cannot replace an edited drawing.
    const preset=CircuitLessons.resolve(location.search);
    if (preset && inputSnapshot===preset.netlist && inputSnapshot===ui('spice-code').value) {
      const plan=CircuitLessons.placement(preset.item.id);
      board=d.fromParsed(window.lastSpiceParseResult,window.lastSchematicGeometry,plan);
      lastSaved=JSON.stringify(board);
      update();
      fit();
      hint(preset.item.title+' · 部品を選ぶと値を変更できます。');
    }
  }
}, {once:true});
