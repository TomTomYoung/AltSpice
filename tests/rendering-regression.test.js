const assert = require('node:assert/strict');
const runtime = require('./runtime-harness');
const dom = runtime();
const w = dom.window;
const doc = w.document;
const svg = doc.getElementById('circuit-svg');
const point = (element, x, y) => ({ x: Number(element.getAttribute(x)), y: Number(element.getAttribute(y)) });


// Verify continuity independently of the router diagnostics. Every anchor
// must touch a segment of its own net, and that net must form one island.
function checkConnectivity(geometry) {
  const touches = (p, s) => p.x >= Math.min(s.start.x, s.end.x) && p.x <= Math.max(s.start.x, s.end.x) &&
    p.y >= Math.min(s.start.y, s.end.y) && p.y <= Math.max(s.start.y, s.end.y);
  const intersects = (a, b) => touches(a.start, b) || touches(a.end, b) || touches(b.start, a) || touches(b.end, a) ||
    w.SpiceObstacleRouter.segmentCrossingKind(a.start, a.end, b.start, b.end);
  for (const netId of new Set(geometry.terminals.map(t => t.netId))) {
    const segments = geometry.segments.filter(s => s.netId === netId);
    const connected = new Set([segments[0]]);
    for (const a of connected) {
      for (const b of segments) if (intersects(a, b)) connected.add(b);
    }
    assert.equal(connected.size, segments.length, 'disconnected segments on ' + netId);
    for (const t of geometry.terminals.filter(t => t.netId === netId)) {
      assert.ok(segments.some(s => touches(t.anchor, s)), 'unwired pin ' + t.key);
    }
  }
}
for (const key of ['rc', 'divider', 'bjt', 'dependent', 'legacy', 'cell']) {
  doc.getElementById('examples').value = key;
  doc.getElementById('examples').dispatchEvent(new w.Event('change'));
  assert.equal(w.lastSchematicRoutingStats.obstructedRoutes, 0, key);
  assert.equal(w.lastSchematicRoutingStats.ambiguousContacts.length, 0, key);
  checkConnectivity(w.lastSchematicGeometry);
}
doc.getElementById('expand').click();
checkConnectivity(w.lastSchematicGeometry);
doc.getElementById('expand').click();

// Reversed P/N order must move the '+' to the actual positive terminal.
doc.getElementById('spice-code').value = 'V1 0 out 5\nR1 out 0 1k';
doc.getElementById('parse-button').click();
const positive = svg.querySelector('[data-component="V1"] .source-positive');
assert.ok(positive, 'voltage source must expose its positive marking');
const negative = svg.querySelector('[data-component="V1"] .source-negative');
assert.ok(Number(positive.getAttribute('y')) > Number(negative.getAttribute('y')));

// View-only changes must preserve SVG nodes and routing results, including pan.
const firstWire = svg.querySelector('.schematic-wire');
const stats = w.lastSchematicRoutingStats;
doc.getElementById('zoom-in').click();
assert.equal(svg.querySelector('.schematic-wire'), firstWire);
assert.equal(w.lastSchematicRoutingStats, stats);
assert.match(svg.firstElementChild.getAttribute('transform'), /scale\(1\.1\)/);
svg.dispatchEvent(new w.MouseEvent('mousedown', { button: 0, clientX: 10, clientY: 20 }));
w.dispatchEvent(new w.MouseEvent('mousemove', { clientX: 40, clientY: 60 }));
w.dispatchEvent(new w.MouseEvent('mouseup'));
assert.equal(svg.querySelector('.schematic-wire'), firstWire);
assert.match(svg.firstElementChild.getAttribute('transform'), /translate\(30,40\)/);
doc.getElementById('reset-view').click();
assert.equal(svg.querySelector('.schematic-wire'), firstWire);
assert.equal(svg.firstElementChild.getAttribute('transform'), 'translate(0,0) scale(1)');

// Test horizontal/reversed directions too: graph layouts use the same symbols.
const group = w.createSvgElement('g');
for (const direction of [{ x: 0, y: 1 }, { x: 0, y: -1 }, { x: 1, y: 0 }]) {
  const current = w.drawCurrentSource(group, 100, 100, 'I1', '1m', direction);
  const arrow = current.querySelector('polygon').getAttribute('points').split(/\s+/)
    .map(p => p.split(',').map(Number));
  const base = { x: (arrow[1][0] + arrow[2][0]) / 2, y: (arrow[1][1] + arrow[2][1]) / 2 };
  assert.ok((arrow[0][0] - base.x) * direction.x + (arrow[0][1] - base.y) * direction.y > 0,
    'positive current must point from P to N');
  const voltage = w.drawVoltageSource(group, 100, 100, 'Vtest', '5', direction);
  const plus = point(voltage.querySelector('.source-positive'), 'x', 'y');
  const minus = point(voltage.querySelector('.source-negative'), 'x', 'y');
  assert.ok((minus.x - plus.x) * direction.x + (minus.y - plus.y) * direction.y > 0);
  for (const drawer of [w.drawDependentVoltageSource, w.drawDependentCurrentSource]) {
    const source = drawer(group, 100, 100, 'dependent', '2', false, null, direction);
    if (drawer === w.drawDependentCurrentSource) {
      const points = source.querySelector('polygon.source-arrow').getAttribute('points').split(/\s+/)
        .map(p => p.split(',').map(Number));
      const baseX = (points[1][0] + points[2][0]) / 2;
      const baseY = (points[1][1] + points[2][1]) / 2;
      assert.ok((points[0][0] - baseX) * direction.x + (points[0][1] - baseY) * direction.y > 0);
    } else {
      const p = point(source.querySelector('.source-positive'), 'x', 'y');
      const n = point(source.querySelector('.source-negative'), 'x', 'y');
      assert.ok((n.x - p.x) * direction.x + (n.y - p.y) * direction.y > 0);
    }
  }
}

// Rotation must leave labels above the midpoint, not above the first terminal.
for (const drawer of [w.drawResistor, w.drawCapacitor, w.drawDiode, w.drawInductor]) {
  const symbol = drawer(group, { x: 100, y: 100 }, { x: 100, y: 190 }, 'part', '1');
  const text = symbol.querySelector('text');
  assert.equal(text.getAttribute('transform'), 'rotate(-90 45 0)');
  assert.equal(text.getAttribute('x'), '65');
  assert.equal(text.getAttribute('text-anchor'), 'start');
}
const diode = w.drawDiode(group, { x: 0, y: 0 }, { x: 90, y: 0 }, 'D1', 'model');
const leads = diode.querySelectorAll('line');
assert.equal(Number(leads[0].getAttribute('x2')), 40, 'anode lead must reach the diode body');
assert.equal(Number(leads[1].getAttribute('x1')), 50, 'cathode lead must reach the bar');

// A fresh parse is a real redraw, unlike a view change.
doc.getElementById('parse-button').click();
assert.notEqual(svg.querySelector('.schematic-wire'), firstWire);

// A two-port X places its original output hub inside the collapsed block.
// Route and draw the hub outside it, retaining the original layout geometry.
doc.getElementById('spice-code').value = '.SUBCKT CELL in out\nR1 in out 1k\n.ENDS CELL\nV1 in 0 5\nX1 in out CELL\nR1 out 0 1k';
doc.getElementById('parse-button').click();
assert.equal(w.lastSchematicRoutingStats.obstructedRoutes, 0);
const outputHub = w.lastSchematicGeometry.hubs.out;
assert.ok(w.lastSchematicGeometry.obstacles.every(box => !w.SpiceObstacleRouter.pointInsideRect(outputHub, box)));
assert.notEqual(outputHub.y, w.lastSchematicLayout.positions.out.y);
assert.equal(doc.getElementById('routing-warning').hidden, true);
const block = svg.querySelector('.subcircuit-instance rect');
const body = {
  x1: +block.getAttribute('x'), y1: +block.getAttribute('y'),
  x2: +block.getAttribute('x') + +block.getAttribute('width'),
  y2: +block.getAttribute('y') + +block.getAttribute('height')
};
for (const wire of svg.querySelectorAll('.schematic-wire[data-owner="X1"]')) {
  assert.equal(w.SpiceObstacleRouter.segmentIntersectsRectInterior(
    point(wire, 'x1', 'y1'), point(wire, 'x2', 'y2'), body), false,
  'a port route must remain visible outside its own block');
}

// Dense devices used to overlap. Test the positions and every routed segment.
doc.getElementById('spice-code').value = '.MODEL QN NPN\nV1 vcc 0 5\nR1 vcc out 1k\nR2 base 0 10k\nQ1 out base 0 QN\nQ2 out base 0 QN\nQ3 out base 0 QN';
doc.getElementById('parse-button').click();
const dense = w.lastSchematicGeometry;
assert.equal(w.lastSchematicRoutingStats.obstructedRoutes, 0);
assert.equal(w.lastSchematicRoutingStats.ambiguousContacts.length, 0);
assert.equal(dense.terminals.length, 15);
assert.ok(dense.segments.some(s => s.kind === 'rail' && s.netId === 'vcc'));
for (const a of dense.obstacles) {
  for (const b of dense.obstacles) {
    if (a.id !== b.id) assert.ok(a.x2 <= b.x1 || b.x2 <= a.x1 || a.y2 <= b.y1 || b.y2 <= a.y1);
  }
  for (const s of dense.segments) {
    if (s.ownerId !== a.id) assert.equal(w.SpiceObstacleRouter.segmentIntersectsRectInterior(s.start, s.end, a), false);
  }
}
const horizontal = { start: { x: 0, y: 0 }, end: { x: 20, y: 0 }, netId: 'A' };
const branch = { start: { x: 10, y: 0 }, end: { x: 10, y: 20 }, netId: 'A' };
assert.equal(w.schematicContacts([horizontal, branch]).dots.length, 1);
const touching = { ...branch, netId: 'B' };
assert.equal(w.schematicContacts([horizontal, touching]).conflicts.length, 1);
const cross = { ...touching, start: { x: 10, y: -10 } };
assert.equal(w.schematicContacts([horizontal, cross]).bridges.length, 1);
assert.equal(w.schematicContacts([horizontal, cross]).dots.length, 0);
assert.equal(w.schematicContacts([horizontal, { ...horizontal, netId: 'B' }]).conflicts.length, 1);

// Inject a constraint failure to keep the disclosure path covered even
// when the dense example no longer needs a fallback.
const route = w.SpiceObstacleRouter.route;
w.SpiceObstacleRouter.route = (...args) => ({ ...route(...args), blockedBy: ['test-box'], obstacleViolations: 1 });
doc.getElementById('parse-button').click();
w.SpiceObstacleRouter.route = route;
assert.ok(w.lastSchematicRoutingStats.obstructedRoutes > 0);
assert.equal(doc.getElementById('routing-warning').hidden, false);
assert.ok(svg.querySelector('.schematic-wire[data-route-status="obstructed"][stroke-dasharray]'));
assert.ok(w.lastSchematicRoutingStats.obstructedConnections.every(c => c.blockedBy.length > 0));

doc.getElementById('layout-type').value = 'manual';
doc.getElementById('layout-type').dispatchEvent(new w.Event('change'));
assert.equal(doc.getElementById('routing-warning').hidden, true);
assert.equal(w.lastSchematicRoutingStats, null);
doc.getElementById('layout-type').value = 'schematic';
doc.getElementById('layout-type').dispatchEvent(new w.Event('change'));

const input = doc.getElementById('spice-code');
input.value = '.subckt F a b r=1k\nR1 a n {r}\nC1 n b 10n\n.ends\nX1 p 0 F r=2k\nX2 q 0 F';
doc.getElementById('parse-button').click();
assert.equal(svg.querySelectorAll('.subcircuit-instance').length, 2);
doc.getElementById('expand').click();
assert.equal(svg.querySelectorAll('.subcircuit-instance').length, 0);
assert.equal(w.lastSpiceParseResult.components.length, 2);
assert.equal(doc.getElementById('component-count').textContent, '4');
assert.ok(svg.querySelector('[data-net="X1:n"]'));
assert.ok(svg.querySelector('[data-net="X2:n"]'));
doc.querySelector('[data-row="X1/R1"]').click();
assert.match(doc.getElementById('inspector').textContent, /2000/);
assert.ok(svg.querySelector('.hot[data-net="X1:n"]'));
assert.equal(svg.querySelector('.hot[data-net="X2:n"]'), null);
doc.getElementById('expand').click();
assert.equal(svg.querySelectorAll('.subcircuit-instance').length, 2);
input.value = 'R1 p 0 10k\nK1 L1 L2 .2';
input.dispatchEvent(new w.Event('input'));
assert.equal(doc.getElementById('export-svg-button').disabled, true);
doc.getElementById('parse-button').click();
assert.equal(doc.getElementById('issue-count').textContent, '1');
doc.querySelector('#issues .entry').click();
assert.equal(input.value.slice(input.selectionStart, input.selectionEnd), 'K1 L1 L2 .2');
input.value = 'R1 p';
doc.getElementById('parse-button').click();
assert.equal(svg.childElementCount, 0);
assert.equal(doc.getElementById('export-png-button').disabled, true);
assert.equal(doc.getElementById('components-table-body').children.length, 0);
assert.equal(w.lastSpiceParseResult, null);
assert.equal(w.lastSchematicGeometry, null);
dom.window.close();
console.log('rendering regression tests: OK');
