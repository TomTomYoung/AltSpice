'use strict';

// The electrical model and the drawing have independent lifetimes. Marks
// have no pins in the netlist, even when dropped onto an existing wire.
let marks = new Map(), partStyles = new Map(), markSerial = 0;
let markDrag = null, symbolKit = null;
const stylesByType = {
  R: ['resistor', 'resistor-zig', 'rheostat', 'preset-r', 'thermistor-ntc', 'thermistor-ptc', 'varistor', 'photoresistor'],
  C: ['capacitor', 'cap-polar', 'cap-electro', 'cap-variable', 'cap-trimmer'],
  L: ['inductor', 'coil-core', 'coil-ferrite', 'coil-tuned'],
  D: ['diode', 'diode-solid', 'zener', 'schottky', 'led', 'photodiode', 'varicap']
};

function kit() {
  return symbolKit ??= createSymbolKit(diagramCatalog);
}

function styleSelector(part, parent) {
  const choices = stylesByType[part.type];
  if (!choices || currentLayoutType !== 'schematic') return;
  const select = element('select');
  select.id = 'part-style';
  select.setAttribute('aria-label', '部品の表示記号');
  select.title = '外観だけを変更します。SPICEのモデルや接続は変わりません。';
  select.add(new Option('標準の記号', ''));
  for (const id of choices) select.add(new Option(kit().byId.get(id).name, id));
  select.value = partStyles.get(part.id) || '';
  select.onchange = () => {
    rememberDrawing();
    partStyles = new Map(partStyles);
    if (select.value) partStyles.set(part.id, select.value);
    else partStyles.delete(part.id);
    applyMoves();
    selectItem('part', part.id);
  };
  parent.append(select);
}

function styledPart(group, part) {
  const id = partStyles.get(part.component.id);
  if (!id) return false;
  // Always orient the left port (A or +) toward the first netlist pin.
  const { terminal1: a, terminal2: b } = part.pair;
  const half = Math.hypot(b.y - a.y, b.x - a.x) / 2;
  const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
  const symbol = createSvgElement('g', {
    'data-part-style': id,
    transform: 'translate(' + part.center.x + ' ' + part.center.y + ') rotate(' + angle + ')'
  });
  // Keep the ink inside the existing obstacle even for optical arrows.
  const scale = ['photodiode','led','photoresistor'].includes(id) ? 0.78 : 1;
  const edge = 32 * scale;
  symbol.append(createSvgElement('path', { d: 'M' + (-half) + ' 0H' + (-edge) + ' M' + edge + ' 0H' + half,
    stroke: '#192f4e', 'stroke-width': 1.9, fill: 'none' }));
  symbol.append(kit().drawing(id, { size: 2 * edge, ink: '#192f4e', width: 1.9 / scale }));
  group.append(symbol);
  return true;
}

function openMarks() {
  if (currentLayoutType !== 'schematic' || !svgElement.firstElementChild) return;
  kit().open('図面の注記として配置します。配線には接続されず、SVG・PNGに出力されます。', (id, options) => {
    kit().place({ canvas: svgElement, parent: svgElement.firstElementChild, id, options,
      toPoint: eventToCircuitPoint,
      commit(placement) {
        const key = String(++markSerial);
        changeMark(key, { id, ...placement });
        return svgElement.firstElementChild;
      }
    });
  });
}

function changeMark(key, value) {
  rememberDrawing();
  marks = new Map(marks);
  if (value) marks.set(key, value);
  else marks.delete(key);
  applyMoves();
  if (value) selectItem('mark', key);
}

function drawMarks(group) {
  for (const [key, mark] of marks) {
    const node = createSvgElement('g', { 'data-mark': key, 'data-symbol-id': mark.id });
    const title = createSvgElement('title');
    title.textContent = kit().byId.get(mark.id).name + '（注記）';
    const drawing = kit().drawing(mark.id, mark);
    drawing.prepend(createSvgElement('rect', { class: 'part-target', x: -33, y: -33, width: 66, height: 66, fill: 'transparent' }));
    node.append(title, drawing);
    group.append(node);
  }
}

function inspectMark(info, key) {
  const mark = marks.get(key);
  if (!mark) return;
  const links = element('div', null, 'linkset');
  const change = props => changeMark(key, { ...mark, ...props });
  info.append(element('strong', kit().byId.get(mark.id).name), links);
  links.append(element('span', '図面注記・未接続'),
    action('90° 回転', () => change({ angle: (mark.angle + 90) % 360 })),
    action('反転', () => change({ mirror: !mark.mirror })),
    action('縮小', () => change({ size: Math.max(8, mark.size / 1.25) })),
    action('拡大', () => change({ size: Math.min(1024, mark.size * 1.25) })),
    action('複製', () => changeMark(String(++markSerial), { ...mark, x: mark.x + mark.size, y: mark.y + 16 })),
    action('削除', () => changeMark(key, null), 'delete-mark'));
  info.append(action('×', () => selectItem(null), 'close'));
}

function startMarkMove(event) {
  const node = event.target.closest('[data-mark]');
  if (!node) return false;
  markDrag = { node, key: node.dataset.mark, start: eventToCircuitPoint(event) };
  return true;
}
function previewMarkMove(event) {
  const { node, start } = markDrag, p = eventToCircuitPoint(event);
  markDrag.dx = p.x - start.x;
  markDrag.dy = p.y - start.y;
  node.setAttribute('transform', 'translate(' + markDrag.dx + ' ' + markDrag.dy + ')');
}
function endMarkMove(event) {
  if (!markDrag) return;
  const { node, key, dx, dy } = markDrag;
  markDrag = null;
  node.removeAttribute('transform');
  const mark = marks.get(key);
  if (!node.isConnected || !mark || !(dx || dy) || !['pointerup','mouseup'].includes(event.type)) return;
  changeMark(key, { ...mark, x: mark.x + dx, y: mark.y + dy });
}
