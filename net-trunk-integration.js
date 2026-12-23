'use strict';

function wireColor(id, layout) {
  const kind = layout.rails[id]?.kind;
  return kind === 'power' ? '#c35331' : kind === 'ground' ? '#63748a' : '#007f83';
}

// Classify the *final* segments (including rails and pin leads). A point
// shared by different nets is never a junction, even at two endpoints.
function schematicContacts(segments) {
  const dots = new Map(), bridges = new Map(), conflicts = new Map();
  const horizontal = s => s.start.y === s.end.y;
  const within = (p, a, b) => p >= Math.min(a, b) && p <= Math.max(a, b);
  const endAt = (s, x, y) => [s.start, s.end].some(p => p.x === x && p.y === y);
  for (const [i, a] of segments.entries()) {
    for (let j = 0; j < i; j++) {
      const b = segments[j];
      if (horizontal(a) === horizontal(b)) {
        if (a.netId === b.netId) continue;
        const overlap = SpiceObstacleRouter.segmentCrossingKind(a.start, a.end, b.start, b.end);
        const shared = [a.start, a.end].find(p => endAt(b, p.x, p.y));
        if (overlap || shared) {
          const mid = axis => (Math.max(Math.min(a.start[axis], a.end[axis]), Math.min(b.start[axis], b.end[axis])) +
            Math.min(Math.max(a.start[axis], a.end[axis]), Math.max(b.start[axis], b.end[axis]))) / 2;
          const p = overlap ? { x: mid('x'), y: mid('y') } : shared;
          conflicts.set(p.x + ',' + p.y, { ...p, nets: [a.netId, b.netId] });
        }
        continue;
      }
      const [h, v] = horizontal(a) ? [a, b] : [b, a];
      const x = v.start.x, y = h.start.y;
      if (!within(x, h.start.x, h.end.x) || !within(y, v.start.y, v.end.y)) continue;
      const key = x + ',' + y;
      if (h.netId === v.netId) {
        if (!endAt(h, x, y) || !endAt(v, x, y)) dots.set(key, { x, y, id: h.netId });
      } else if (endAt(h, x, y) || endAt(v, x, y)) {
        conflicts.set(key, { x, y, nets: [h.netId, v.netId] });
      } else {
        bridges.set(key, { x, y, id: h.netId });
      }
    }
  }
  for (const key of conflicts.keys()) { dots.delete(key); bridges.delete(key); }
  return { dots: [...dots.values()], bridges: [...bridges.values()], conflicts: [...conflicts.values()] };
}

function drawSchematicSymbol(parent, part) {
  const { component: c, center: { x, y }, pair } = part;
  const g = createSvgElement('g', { 'data-component': c.id, class: 'part' });
  parent.appendChild(g);
  const title = createSvgElement('title');
  title.textContent = c.id + '  ·  ' + c.raw;
  g.appendChild(title);
  g.appendChild(createSvgElement('rect', { x: part.box.x1, y: part.box.y1, width: 2 * part.rx,
    height: 2 * part.ry, rx: 5, fill: 'transparent', class: 'part-target' }));
  const passive = { R: drawResistor, C: drawCapacitor, D: drawDiode, L: drawInductor }[c.type];
  if (passive) {
    if (!styledPart(g, part)) passive(g, pair.terminal1, pair.terminal2, c.id, c.value);
  }
  else if (c.type === 'Q') {
    drawBJTTransistor(g, x, y, c.id, c.value, c.subtype);
    if (c.pins.S != null) {
      g.appendChild(createSvgElement('circle', { cx: x, cy: y + 30, r: 2.5, fill: 'white', stroke: '#20314b' }));
      drawText(g, x - 9, y + 33, 'S');
    }
  } else if (c.type === 'M') drawMOSFETTransistor(g, x, y, c.id, c.value, c.subtype);
  else if (c.type === 'X') drawSubcircuitBlock(g, x, y, c);
  else if (isDependentSource(c)) {
    drawDependentSourceSymbol(g, c, part.center, !pair, pair ? sourceDirection(pair.terminal1, pair.terminal2) : undefined);
  } else {
    const drawer = c.type === 'V' ? drawVoltageSource : drawCurrentSource;
    drawer(g, x, y, c.id, c.value, sourceDirection(pair.terminal1, pair.terminal2));
  }
  g.querySelectorAll('.part-caption').forEach(el => el.remove());
  g.querySelectorAll('[stroke="black"]').forEach(el => {
    el.setAttribute('stroke', '#192f4e');
    el.setAttribute('stroke-width', '1.9');
  });
  g.querySelectorAll('[fill="black"]').forEach(el => el.setAttribute('fill', '#192f4e'));
}

// Keep captions horizontal and prefer short offsets clear of all wires,
// other bodies and previously placed text. The same positions are exported.
function drawCaptions(parent, scene) {
  const { layout, obstacles, list, trunks, hubs, segments } = scene;
  const taken = [...obstacles];
  const ink = '#192f4e';
  function label(lines, candidates, attrs, color) {
    const width = Math.max(...lines.map(line => [...line].reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 14 : 8.3), 0)));
    let best = Infinity, choice;
    for (const [x, y, anchor] of candidates) {
      const left = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
      const box = { x1: left - 3, x2: left + width + 3, y1: y - 14, y2: y + 5 + 17 * (lines.length - 1) };
      const cost = taken.filter(b => b.x1 < box.x2 && b.x2 > box.x1 && b.y1 < box.y2 && b.y2 > box.y1).length * 10 +
        segments.filter(s => SpiceObstacleRouter.segmentIntersectsRectInterior(s.start, s.end, box)).length;
      if (cost < best) { choice = { x, y, anchor, box }; best = cost; }
      if (!cost) break;
    }
    taken.push(choice.box);
    const g = createSvgElement('g', { ...attrs, class: 'caption', 'text-anchor': choice.anchor });
    lines.forEach((line, i) => {
      const text = createSvgElement('text', { x: choice.x, y: choice.y + 17 * i, fill: i ? '#445675' : color,
        'font-size': i ? 12 : 14, 'font-weight': i ? 500 : 700, 'paint-order': 'stroke', stroke: '#fff', 'stroke-width': 3 });
      text.textContent = line;
      g.appendChild(text);
    });
    parent.appendChild(g);
  }
  for (const rail of Object.values(layout.rails)) {
    label([rail.kind === 'ground' ? '0 / GND' : rail.nodeId], [
      [rail.x1, rail.y - 10, 'start'], [rail.x1, rail.y + 23, 'start'], [rail.x2, rail.y - 10, 'end']
    ], { 'data-net': rail.nodeId }, wireColor(rail.nodeId, layout));
  }
  for (const part of list) {
    const { component: c, center: { x, y }, box } = part;
    if (c.type === 'X') continue;
    const lines = [c.id + (c.subtype ? ' ' + c.subtype : ''), c.value || ''];
    if (c.controlSource) lines.push('ctrl: ' + c.controlSource);
    const side = [0, -22, 22, -42, 42].flatMap(offset =>
      [[box.x2 + 7, y - 2 + offset, 'start'], [box.x1 - 7, y - 2 + offset, 'end']]);
    const above = [[x, box.y1 - 22, 'middle'], [x, box.y2 + 18, 'middle']];
    for (const offset of [26, 46]) {
      side.push([box.x2 + offset, y - 2, 'start'], [box.x1 - offset, y - 2, 'end']);
    }
    label(lines, part.horizontal ? above.concat(side) : side.concat(above), { 'data-component': c.id }, ink);
  }
  for (const [id, hub] of Object.entries(hubs)) {
    const trunk = trunks.get(id);
    const { x, y } = trunk ? { x: (trunk.start.x + trunk.end.x) / 2, y: (trunk.start.y + trunk.end.y) / 2 } : hub;
    label([id], [[x, y - 12, 'middle'], [x + 10, y - 10, 'start'], [x - 10, y - 10, 'end'],
      [x + 10, y + 20, 'start'], [x - 10, y + 20, 'end'], [x, y + 23, 'middle']], { 'data-net': id }, wireColor(id, layout));
  }
}

function renderSchematic(parent, parts, layout) {
  const scene = planSchematic(parts, layout);
  const { obstacles, terminals, hubs, trunks, segments, stats } = scene;
  const { dots, bridges, conflicts } = schematicContacts(segments);
  stats.remainingCrossings = bridges.length;
  stats.ambiguousContacts = conflicts;
  window.lastSchematicGeometry = { obstacles, componentIds: parts.map(c => c.id), hubs, terminals, segments };
  window.lastSchematicTrunks = [...trunks.values()];
  window.lastSchematicGeometry.trunks = window.lastSchematicTrunks;
  window.lastSchematicRoutingStats = stats;
  svgElement.setAttribute('width', layout.width);
  svgElement.setAttribute('height', layout.height);
  parent.setAttribute('font-family', 'Consolas, "Liberation Mono", monospace');
  for (const s of segments) {
    const line = drawLine(parent, s.start.x, s.start.y, s.end.x, s.end.y);
    line.setAttribute('class', 'schematic-wire' + (s.kind === 'trunk' ? ' schematic-trunk' : ''));
    line.setAttribute('data-owner', s.ownerId);
    line.setAttribute('data-net', s.netId);
    line.setAttribute('data-kind', s.kind || 'branch');
    line.setAttribute('stroke', wireColor(s.netId, layout));
    line.setAttribute('stroke-width', s.kind ? 2.2 : 1.9);
    line.setAttribute('stroke-linecap', 'round');
    if (s.obstructed) {
      line.setAttribute('data-route-status', 'obstructed');
      line.setAttribute('stroke', '#b45309');
      line.setAttribute('stroke-dasharray', '6 4');
    }
  }
  for (const { x, y, id } of bridges) {
    parent.appendChild(createSvgElement('circle', { cx: x, cy: y, r: 4, fill: '#fff' }));
    parent.appendChild(createSvgElement('line', { x1: x - 4, x2: x + 4, y1: y, y2: y,
      'data-net': id, stroke: wireColor(id, layout), 'stroke-width': 2 }));
  }
  for (const { x, y, id } of dots) {
    parent.appendChild(createSvgElement('circle', { cx: x, cy: y, r: 3.6, 'data-net': id, fill: wireColor(id, layout) }));
  }
  for (const { x, y } of conflicts) {
    parent.appendChild(createSvgElement('circle', { cx: x, cy: y, r: 6, fill: 'none', stroke: '#d97706', 'stroke-width': 2 }));
  }
  scene.list.forEach(part => drawSchematicSymbol(parent, part));
  drawCaptions(parent, scene);
  const warning = document.getElementById('routing-warning');
  warning.hidden = !stats.obstructedRoutes && !conflicts.length;
  warning.textContent = [
    stats.obstructedRoutes ? '部品と重なる配線 ' + stats.obstructedRoutes + ' 件（橙の破線）' : '',
    conflicts.length ? '異なるネットの接触 ' + conflicts.length + ' 件（橙の輪）' : ''
  ].filter(Boolean).join(' ・ ');
}
