'use strict';

const ui = id => document.getElementById(id);
const examples = {
  charge: `* RC の充放電 · 時定数 1 ms
V1 IN 0 PULSE(0 5 0 1u 1u 4m 8m)
R1 IN OUT 1k
C1 OUT 0 1u
.TRAN 10u 10m
.END`,
  sweep: `* ダイオードの直流掃引
V1 IN 0 0
R1 IN OUT 1k
D1 OUT 0 DTEST
.MODEL DTEST D (IS=1e-14 N=1)
.DC V1 0 2 0.01
.END`,
  divider: `* 分圧回路
V1 VCC 0 DC 5
R1 VCC OUT 10k
R2 OUT 0 10k
.END`,
  cell: `* フィルタの内部を「展開」で確認
.PARAM base=1k
.SUBCKT LP a b r=1k
R1 a n {r}
C1 n 0 100n
R2 n b {r*2}
.ENDS LP
V1 IN 0 AC 1
X1 IN OUT LP r={base*2}
RL OUT 0 10k
.END`,
  bjt: `* 並列トランジスタ
.MODEL QN NPN
V1 vcc 0 5
R1 vcc out 1k
R2 base 0 10k
Q1 out base 0 QN
Q2 out base 0 QN
Q3 out base 0 QN
.END`,
  dependent: `* 電圧制御電圧源
V1 IN 0 AC 1
E1 OUT 0 IN 0 5
RL OUT 0 10k
.END`,
  legacy: `* サンプルSPICEコード
.MODEL QN NPN (BF=100)
.MODEL MP PMOS (LEVEL=1)
V1 1 0 DC 5V
R1 1 2 1k
R2 2 0 2k
C1 2 0 10u
D1 3 2 1N4148
Q1 4 3 0 QN
M1 4 2 0 0 MP L=1u W=2u
.END`
};
const iconPaths = {
  folder: 'M3 7V5h7l2 3h9v11H3z M3 11h18',
  save: 'M4 4h13l3 3v13H4z M8 4v6h8V4 M8 20v-6h8v6',
  download: 'M12 3v12 M7 10l5 5 5-5 M4 16v4h16v-4',
  run: 'M6 4l13 8-13 8z',
  code: 'M7 7l-5 5 5 5 M17 7l5 5-5 5 M14 4l-4 16',
  layers: 'M2 8l10-5 10 5-10 5z M2 12l10 5 10-5 M2 16l10 5 10-5',
  focus: 'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',
  undo: 'M8 5l-5 5 5 5 M3 10h12a5 5 0 0 1 0 10h-4',
  redo: 'M16 5l5 5-5 5 M21 10H9a5 5 0 0 0 0 10h4',
  reset: 'M4 10a8 8 0 1 1 2 8 M4 4v6h6',
  fit: 'M3 9V4h5 M16 4h5v5 M21 15v5h-5 M8 20H3v-5 M8 9h8v6H8z',
  pointer: 'M4 3l6 17 2-7 7-2z M13 14l6 6'
};
function icon(name) {
  const svg = createSvgElement('svg', { viewBox: '0 0 24 24', fill: name === 'run' ? 'currentColor' : 'none',
    stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': true });
  svg.appendChild(createSvgElement('path', { d: iconPaths[name] }));
  return svg;
}
function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function action(label, handler, cls) {
  const button = element('button', label, cls);
  button.addEventListener('click', handler);
  return button;
}
let inputSnapshot = null;
let originalText = '';
let selection = null;
let sourceName = 'circuit';
let moved = false;

function showPanel(id) {
  for (const tab of document.querySelectorAll('[data-panel]')) {
    const active = tab.dataset.panel === id;
    tab.setAttribute('aria-pressed', String(active));
    ui(tab.dataset.panel).hidden = !active;
  }
}

function updateGutter() {
  const code = ui('spice-code');
  ui('gutter').textContent = code.value.split('\n').map((_, i) => i + 1).join('\n');
  ui('gutter').scrollTop = code.scrollTop;
}

function revealLine(line, focus = true) {
  const code = ui('spice-code');
  if (!line || (inputSnapshot !== null && inputSnapshot !== code.value)) return;
  if (focus) {
    document.body.classList.remove('expanded');
    ui('focus').setAttribute('aria-pressed', 'false');
    code.focus();
  }
  const rows = code.value.split('\n');
  const from = rows.slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
  code.setSelectionRange(from, from + (rows[line - 1] || '').length);
  code.scrollTop = Math.max(0, (line - 1) * 24.5 - code.clientHeight / 2);
}

function selectItem(kind, id, jump = false) {
  selection = kind ? { kind, id } : null;
  const part = kind === 'part' && components.find(c => c.id === id);
  const net = kind === 'net' && nodes[id];
  const activeNets = new Set(part ? Object.values(part.pins) : net ? [id] : []);
  const activeParts = new Set(part ? [id] : net ? net.connections : []);
  for (const item of svgElement.querySelectorAll('[data-net], [data-component]')) {
    const hit = item.hasAttribute('data-net') ? activeNets.has(item.dataset.net) : activeParts.has(item.dataset.component);
    item.classList.toggle('hot', hit);
    item.classList.toggle('muted', Boolean(kind && kind !== 'mark' && !hit));
  }
  for (const row of document.querySelectorAll('[data-row]')) {
    row.classList.toggle('selected', activeParts.has(row.dataset.row));
  }
  for (const item of document.querySelectorAll('[data-network]')) {
    item.classList.toggle('selected', activeNets.has(item.dataset.network));
  }
  const info = ui('inspector');
  info.replaceChildren();
  for (const el of svgElement.querySelectorAll('[data-mark]')) {
    el.classList.toggle('hot', kind === 'mark' && el.dataset.mark === id);
  }
  if (kind === 'mark') return inspectMark(info, id);
  if (!part && !net) {
    info.append(icon('pointer'), currentLayoutType === 'schematic'
      ? '部品をドラッグして移動。部品や配線を選ぶと接続先を確認できます。' : 'ドラッグで移動、ホイールで拡大・縮小できます。');
    return;
  }
  const links = element('div', null, 'linkset');
  info.append(element('strong', id), links);
  if (part) {
    const values = part.originalValue && part.originalValue !== part.value
      ? part.originalValue + ' → ' + part.value : part.value;
    links.append(element('span', values));
    for (const [pin, node] of Object.entries(part.pins)) {
      links.append(action(pin + ' → ' + node, () => selectItem('net', node)));
    }
    styleSelector(part, links);
    if (part.parameterBindings) {
      for (const [key, value] of Object.entries(part.parameterBindings)) links.append(element('span', key + '=' + value));
    }
    if (part.controlSource) links.append(element('span', '制御元 ' + part.controlSource));
    if (part.lineNumber && inputSnapshot === ui('spice-code').value) {
      info.append(action(part.lineNumber + ' 行目', () => revealLine(part.lineNumber)));
      if (jump) revealLine(part.lineNumber, false);
    }
  } else {
    for (const pin of net.pins) {
      links.append(action(pin.componentId + ' · ' + pin.pin, () => selectItem('part', pin.componentId, true)));
    }
    if (!net.pins.length) links.append('接続なし');
  }
  const close = action('×', () => selectItem(null), 'close');
  close.setAttribute('aria-label', '選択を解除');
  info.append(close);
}

function updateLists() {
  ui('component-count').textContent = components.length;
  ui('node-count').textContent = Object.keys(nodes).length;
  const body = ui('components-table-body');
  body.replaceChildren();
  for (const c of components) {
    const row = element('tr');
    row.dataset.row = c.id;
    row.title = c.raw;
    const name = element('td');
    name.append(element('button', c.id));
    const value = c.value + (c.parameters?.length && !c.value.endsWith(c.parameters.join(' ')) ? ' ' + c.parameters.join(' ') : '');
    row.append(name, element('td', Object.values(c.pins).join(' · ')), element('td', value));
    row.addEventListener('click', () => selectItem('part', c.id, true));
    body.append(row);
  }
  ui('nets').replaceChildren();
  for (const node of Object.values(nodes)) {
    const item = action('', () => selectItem('net', node.id), 'entry');
    item.dataset.network = node.id;
    item.append(element('strong', node.id + '　' + node.pins.length + ' 端子'),
      element('span', node.pins.map(p => p.componentId + '.' + p.pin).join('  /  ')));
    ui('nets').append(item);
  }
}

function updateState() {
  const valid = !!svgElement.firstElementChild && inputSnapshot !== null && inputSnapshot === ui('spice-code').value;
  const count = Number(ui('issue-count').textContent);
  for (const id of ['export-svg-button', 'export-png-button', 'reset-positions-button']) ui(id).disabled = !valid;
  ui('symbols').disabled = !valid || currentLayoutType !== 'schematic';
  ui('expand').disabled = !valid || !window.lastSpiceParseResult?.components.some(c => c.type === 'X' && c.resolved);
  ui('state').textContent = inputSnapshot === null ? '未描画' : !valid ? '編集中 · 図は前回の解析結果です'
    : count ? '診断 ' + count + ' 件を確認してください' : '描画済み　' + components.length + ' 部品 ・ ' + Object.keys(nodes).length + ' ネット';
  ui('state').classList.toggle('warn', !valid || !!count);
  ui('issue-count').classList.toggle('warn', !!count);
}

function updateDiagnostics(warnings) {
  const pane = ui('issues');
  pane.replaceChildren();
  const issues = [...warnings];
  if (currentLayoutType === 'schematic' && window.lastSchematicRoutingStats) {
    const stats = window.lastSchematicRoutingStats;
    for (const c of stats.obstructedConnections) issues.push({
      code: '配線と部品の重なり', message: c.ownerId + ' · ' + c.netId + ' → ' + c.blockedBy.join(', '), net: c.netId
    });
    for (const c of stats.ambiguousContacts) issues.push({
      code: '別ネットの接触', message: c.nets.join(' / ') + '　橙の輪の位置を確認してください。', net: c.nets[0]
    });
  }
  ui('issue-count').textContent = issues.length;
  for (const item of issues) {
    const entry = item.net != null ? action('', () => selectItem('net', item.net), 'entry')
      : item.lineNumber ? action('', () => revealLine(item.lineNumber), 'entry') : element('div', '', 'entry');
    entry.append(element('strong', (item.lineNumber ? item.lineNumber + ' 行目 · ' : '') + item.code),
      element('span', item.message));
    pane.append(entry);
  }
  if (!issues.length) pane.append(element('div', '解析・描画の警告はありません。', 'entry'));
  updateState();
}

function readSource(text, name) {
  if (ui('spice-code').value !== originalText && !confirm('編集中のネットリストを置き換えますか？')) return;
  if (!replaceDrawing(text)) return;
  ui('spice-code').value = text;
  originalText = ui('spice-code').value;
  sourceName = name;
  ui('expand').checked = false;
  updateGutter();
  showPanel('parts');
  parseSpiceCode();
}

function setupWorkbench() {
  const code = ui('spice-code');
  ui('symbols').addEventListener('click', openMarks);
  ui('undo').addEventListener('click', () => stepMoves(previousMoves, nextMoves));
  ui('redo').addEventListener('click', () => stepMoves(nextMoves, previousMoves));
  for (const el of document.querySelectorAll('[data-icon]')) el.prepend(icon(el.dataset.icon));
  for (const tab of document.querySelectorAll('[data-panel]')) {
    tab.addEventListener('click', () => showPanel(tab.dataset.panel));
  }
  examples.rc = code.value;
  const group = element('optgroup');
  group.label = 'アルちゃんの定番回路';
  for (const lesson of CircuitLessons.list) {
    const key = 'lesson-' + lesson.id;
    examples[key] = lesson.cases[1].netlist;
    group.append(new Option(lesson.title, key));
  }
  ui('examples').append(group);
  const preset = CircuitLessons.resolve(location.search);
  if (preset) {
    code.value = preset.netlist;
    sourceName = preset.item.id;
  }
  originalText = code.value;
  updateGutter();
  code.addEventListener('scroll', () => { ui('gutter').scrollTop = code.scrollTop; });
  code.addEventListener('input', () => {
    updateGutter();
    updateState();
    if (selection) selectItem(null);
  });
  code.addEventListener('keyup', selectFromLine);
  code.addEventListener('click', selectFromLine);
  function selectFromLine() {
    if (code.value !== inputSnapshot) return;
    const line = code.value.slice(0, code.selectionStart).split('\n').length;
    const c = components.find(c => c.lineNumber === line);
    if (c) selectItem('part', c.id);
  }
  document.addEventListener('keydown', e => {
    if (ui('sim').open) return;
    if (!ui('builder').hidden || !ui('cad').hidden) return;
    if ((e.ctrlKey || e.metaKey) && e.target !== code && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      ui(e.shiftKey ? 'redo' : 'undo').click();
    }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); parseSpiceCode(); }
    if (e.key === 'Delete' && selection?.kind === 'mark' && !e.target.closest('input,textarea,select')) {
      changeMark(selection.id, null);
    }
    if (e.key === 'Escape') {
      selectItem(null);
      if (document.body.classList.contains('expanded')) ui('focus').click();
    }
  });
  ui('examples').addEventListener('change', e => {
    const key = e.target.value;
    e.target.value = '';
    if (key) readSource(examples[key], key);
  });
  ui('open').addEventListener('click', () => ui('file').click());
  ui('file').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    try { readSource(await file.text(), file.name.replace(/\.[^.]+$/, '') || 'circuit'); }
    catch { displayError('ファイルを読み込めませんでした。'); }
  });
  ui('save').addEventListener('click', () => {
    saveBlob(new Blob([code.value], { type: 'text/plain;charset=utf-8' }), sourceName + '.cir');
  });
  ui('expand').addEventListener('change', () => {
    clearMoves();
    parseSpiceCode();
  });
  ui('focus').addEventListener('click', () => {
    const expanded = document.body.classList.toggle('expanded');
    ui('focus').setAttribute('aria-pressed', String(expanded));
    resetView();
  });
  svgElement.addEventListener('click', e => {
    if (moved) return;
    const mark = e.target.closest('[data-mark]');
    if (mark) return selectItem('mark', mark.dataset.mark);
    const el = e.target.closest('[data-component],[data-net]');
    if (!el) selectItem(null);
    else if (el.hasAttribute('data-net')) selectItem('net', el.dataset.net);
    else selectItem('part', el.dataset.component, true);
  });
  if (window.ResizeObserver) new ResizeObserver(resetView).observe(svgElement);
  parseSpiceCode();
}

// Manual adjustments never mutate the electrical model. Only the ghost
// moves during the gesture. A successful drop triggers a single full reroute.
let partGesture = null;
let partMoves = new Map();
const previousMoves = [], nextMoves = [];

function updateMoveButtons() {
  ui('undo').disabled = !previousMoves.length || currentLayoutType !== 'schematic';
  ui('redo').disabled = !nextMoves.length || currentLayoutType !== 'schematic';
}

function replaceDrawing(text) {
  if (text === inputSnapshot) return true;
  if ((marks.size || partStyles.size) && !confirm('別の原文を描画すると、図面注記と記号の変更が消えます。続けますか？')) return false;
  marks = new Map();
  partStyles = new Map();
  return true;
}

function clearMoves() {
  partMoves = new Map();
  previousMoves.length = nextMoves.length = 0;
  updateMoveButtons();
}

function applyMoves() {
  const view = { zoom, pan: { ...pan } };
  generateSchematicLayout();
  zoom = view.zoom;
  pan = view.pan;
  updateViewTransform();
  updateMoveButtons();
}

function rememberDrawing() {
  previousMoves.push({ partMoves, marks, partStyles });
  if (previousMoves.length > 80) previousMoves.shift();
  nextMoves.length = 0;
}

function stepMoves(from, to) {
  if (!from.length || currentLayoutType !== 'schematic') return;
  to.push({ partMoves, marks, partStyles });
  ({ partMoves, marks, partStyles } = from.pop());
  applyMoves();
}

function startPartMove(event) {
  if (currentLayoutType !== 'schematic') return false;
  const part = event.target.closest('.part');
  if (!part) return false;
  const id = part.dataset.component;
  const box = window.lastSchematicGeometry.obstacles.find(b => b.id === id);
  partGesture = { id, box };
  return true;
}

function previewPartMove(event) {
  const { box } = partGesture;
  const width = box.x2 - box.x1, height = box.y2 - box.y1;
  const snap = n => 10 * Math.round(n / 10);
  const x = snap((box.x1 + box.x2) / 2 + (event.clientX - dragStart.x) / zoom);
  const y = snap((box.y1 + box.y2) / 2 + (event.clientY - dragStart.y) / zoom);
  const top = Math.max(0, ...Object.values(schematicRails).filter(r => r.kind === 'power').map(r => r.y));
  const invalid = x - width / 2 < 32 || y - height / 2 < top + 24 ||
    window.lastSchematicGeometry.obstacles.some(b => b.id !== box.id &&
      x + width / 2 + 32 > b.x1 && x - width / 2 - 32 < b.x2 &&
      y + height / 2 + 32 > b.y1 && y - height / 2 - 32 < b.y2);
  partGesture.target = invalid ? null : { x, y };
  partGesture.ghost?.remove();
  const color = invalid ? '#c43a22' : '#008976';
  const ghost = createSvgElement('rect', { class: 'move-preview', x: x - width / 2, y: y - height / 2,
    width, height, rx: 5, fill: color, 'fill-opacity': 0.15, stroke: color, 'stroke-dasharray': '5 3', 'pointer-events': 'none' });
  svgElement.firstElementChild.appendChild(ghost);
  partGesture.ghost = ghost;
}

function endPartMove(event) {
  if (!partGesture) return;
  const { target, id, ghost } = partGesture;
  partGesture = null;
  ghost?.remove();
  if (!target || !moved || !['pointerup', 'mouseup'].includes(event.type)) return;
  rememberDrawing();
  partMoves = new Map(partMoves).set(id, target);
  applyMoves();
  selectItem('part', id, true);
}
