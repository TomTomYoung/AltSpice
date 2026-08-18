const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

// External CDN libraries are optional for the default schematic layout and
// should not make the core smoke test depend on network access.
html = html.replace(/<script\b[^>]*\bsrc=["'][^"']+["'][^>]*><\/script>/gi, '');

const dom = new JSDOM(html, {
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  url: 'http://localhost/'
});

const { window } = dom;
const scriptOrder = [
  'parser.js',
  'graph-utils.js',
  'schematic-layout.js',
  'schematic-routing.js',
  'obstacle-router.js',
  'net-trunk.js',
  'components.js',
  'device-symbols.js',
  'manual-layout.js',
  'layout-engine.js',
  'app.js',
  'obstacle-routing-integration.js',
  'net-trunk-integration.js'
];

for (const filename of scriptOrder) {
  const script = window.document.createElement('script');
  script.textContent = fs.readFileSync(path.join(root, filename), 'utf8');
  window.document.body.appendChild(script);
}

window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
assert.equal(window.document.getElementById('layout-type').value, 'schematic');
window.document.getElementById('parse-button').click();

const result = window.lastSpiceParseResult;
const layout = window.lastSchematicLayout;
const geometry = window.lastSchematicGeometry;
const routingStats = window.lastSchematicRoutingStats;
const trunks = window.lastSchematicTrunks;
assert.ok(result, 'parse result should be exposed after clicking parse');
assert.ok(layout, 'schematic layout should be exposed after drawing');
assert.ok(geometry, 'schematic obstacle geometry should be exposed after drawing');
assert.ok(routingStats, 'routing statistics should be exposed after drawing');
assert.ok(Array.isArray(trunks), 'net trunk plans should be exposed after drawing');
assert.equal(result.components.length, 7);
assert.equal(result.nodes.QN, undefined, 'BJT model name must not become a node');
assert.equal(result.nodes.MP, undefined, 'MOS model name must not become a node');
assert.equal(geometry.componentIds.length, result.components.length);
assert.equal(geometry.obstacles.length, result.components.length);
assert.ok(routingStats.routes > 0);
assert.ok(routingStats.routedSegments >= routingStats.routes);
assert.ok(routingStats.netTrunks >= 1, 'multi-terminal signal nets should be trunked');
assert.ok(routingStats.trunkBranches >= 3, 'trunked nets should receive branch connections');

const net2Trunk = trunks.find(trunk => trunk.netId === '2');
assert.ok(net2Trunk, 'sample net 2 should be represented by a shared trunk');
assert.ok(net2Trunk.terminalCount >= 3);
assert.equal(net2Trunk.crossings, 0, 'sample trunk should avoid other reserved trunks');

const q1 = result.components.find(component => component.id === 'Q1');
const m1 = result.components.find(component => component.id === 'M1');
assert.equal(q1.subtype, 'NPN');
assert.equal(m1.subtype, 'PMOS');
assert.deepEqual(Object.keys(m1.pins).sort(), ['B', 'D', 'G', 'S']);

assert.equal(layout.rails['1'].kind, 'power');
assert.equal(layout.rails['0'].kind, 'ground');
assert.ok(layout.rails['1'].y < layout.positions['2'].y);
assert.ok(layout.rails['0'].y > layout.positions['2'].y);

const svg = window.document.getElementById('circuit-svg');
assert.equal(svg.style.display, 'block');
assert.ok(svg.childNodes.length > 0, 'SVG should contain rendered content');
assert.match(svg.textContent, /NPN/);
assert.match(svg.textContent, /PMOS/);
assert.match(svg.textContent, /0 \/ GND/);

const wires = [...window.document.querySelectorAll('.schematic-wire')];
assert.ok(wires.length > 0, 'schematic mode should render routed wires');
wires.forEach(line => {
  const x1 = Number(line.getAttribute('x1'));
  const x2 = Number(line.getAttribute('x2'));
  const y1 = Number(line.getAttribute('y1'));
  const y2 = Number(line.getAttribute('y2'));
  assert.ok(
    Math.abs(x1 - x2) < 0.001 || Math.abs(y1 - y2) < 0.001,
    'routed schematic wire segments must remain orthogonal'
  );
  assert.ok(line.getAttribute('data-net') !== null);
});

const net2TrunkLines = window.document.querySelectorAll('.schematic-trunk[data-net="2"]');
assert.equal(net2TrunkLines.length, 1, 'each trunked net should draw one shared trunk segment');
assert.equal(net2TrunkLines[0].getAttribute('data-kind'), 'trunk');

const rows = window.document.querySelectorAll('#components-table-body tr');
assert.equal(rows.length, result.components.length);
assert.equal(window.document.getElementById('component-count').textContent, String(result.components.length));
assert.equal(window.document.getElementById('node-count').textContent, String(Object.keys(result.nodes).length));

console.log('browser smoke test: OK');
