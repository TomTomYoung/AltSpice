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
  'net-trunk-integration.js',
  'controlled-source-integration.js',
  'subcircuit-integration.js'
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

// Second pass: exercise canonical linear E/F/G/H parsing, geometry and SVG
// rendering in the real browser runtime. F/H controlSource is metadata and must
// never become a fake electrical node or routed net.
window.document.getElementById('spice-code').value = `* dependent sources
VCTRL ctrl 0 PULSE(0 1 0 1n 1n 5n 10n)
E1 eout 0 ctrl 0 10
G1 gout 0 ctrl 0 2m m=2
F1 fout 0 VCTRL 5
H1 hout 0 VCTRL 1k
R1 eout 0 1k
R2 gout 0 1k
R3 fout 0 1k
R4 hout 0 1k
.END`;
window.document.getElementById('parse-button').click();

const dependentResult = window.lastSpiceParseResult;
const e1 = dependentResult.components.find(component => component.id === 'E1');
const f1 = dependentResult.components.find(component => component.id === 'F1');
const g1 = dependentResult.components.find(component => component.id === 'G1');
const h1 = dependentResult.components.find(component => component.id === 'H1');
assert.equal(e1.kind, 'vcvs');
assert.equal(g1.kind, 'vccs');
assert.equal(f1.kind, 'cccs');
assert.equal(h1.kind, 'ccvs');
assert.deepEqual(Object.keys(e1.pins).sort(), ['CN', 'CP', 'N', 'P']);
assert.deepEqual(Object.keys(g1.pins).sort(), ['CN', 'CP', 'N', 'P']);
assert.equal(f1.controlSource, 'VCTRL');
assert.equal(h1.controlSource, 'VCTRL');
assert.equal(dependentResult.nodes.VCTRL, undefined, 'F/H controlling source name must not become a node');

const dependentSymbols = window.document.querySelectorAll('.dependent-source');
assert.equal(dependentSymbols.length, 4, 'E/F/G/H should each render a dependent-source diamond');
assert.equal(window.document.querySelectorAll('.dependent-voltage-source').length, 2, 'E and H should use voltage-output diamonds');
assert.equal(window.document.querySelectorAll('.dependent-current-source').length, 2, 'F and G should use current-output diamonds');
assert.match(svg.textContent, /ctrl: VCTRL/);

const dependentWires = [...window.document.querySelectorAll('.schematic-wire')];
assert.ok(dependentWires.length > 0);
dependentWires.forEach(line => {
  const x1 = Number(line.getAttribute('x1'));
  const x2 = Number(line.getAttribute('x2'));
  const y1 = Number(line.getAttribute('y1'));
  const y2 = Number(line.getAttribute('y2'));
  assert.ok(
    Math.abs(x1 - x2) < 0.001 || Math.abs(y1 - y2) < 0.001,
    'dependent-source routed wires must remain orthogonal'
  );
});

// Third pass: .SUBCKT definitions are structural scopes, while X is one
// top-level multi-terminal block whose formal ports map to actual circuit nets.
window.document.getElementById('spice-code').value = `* subcircuit structure
.SUBCKT FILTER in mid out rval=10k
R1 in mid {rval}
C1 mid out 10n
.ENDS FILTER
V1 vin 0 DC 5
XU1 vin vmid 0 FILTER rval=20k
RLOAD vmid 0 1k
.END`;
window.document.getElementById('parse-button').click();

const subcktResult = window.lastSpiceParseResult;
const xu1 = subcktResult.components.find(component => component.id === 'XU1');
assert.ok(subcktResult.subcircuits.filter, 'subcircuit definition should be preserved in parse result');
assert.equal(subcktResult.subcircuits.filter.components.length, 2, 'subcircuit internals should stay scoped');
assert.equal(subcktResult.components.length, 3, 'subcircuit body must not leak into top-level components');
assert.equal(xu1.kind, 'subcircuit-instance');
assert.equal(xu1.resolved, true);
assert.deepEqual(
  Object.fromEntries(Object.entries(xu1.pins)),
  { in: 'vin', mid: 'vmid', out: '0' },
  'formal subcircuit ports should map to top-level actual nets'
);
assert.equal(subcktResult.nodes.FILTER, undefined, 'subcircuit name must not become a node');
assert.equal(subcktResult.nodes.in, undefined, 'formal/local subcircuit nodes must not leak to top level');

const subcktSymbols = window.document.querySelectorAll('.subcircuit-instance');
assert.equal(subcktSymbols.length, 1, 'X instance should render as one structural block');
assert.equal(subcktSymbols[0].getAttribute('data-subcircuit'), 'FILTER');
assert.match(svg.textContent, /XU1/);
assert.match(svg.textContent, /FILTER/);
assert.match(svg.textContent, /in/);
assert.match(svg.textContent, /mid/);
assert.match(svg.textContent, /out/);

const subcktWires = [...window.document.querySelectorAll('.schematic-wire')];
assert.ok(subcktWires.length > 0);
subcktWires.forEach(line => {
  const x1 = Number(line.getAttribute('x1'));
  const x2 = Number(line.getAttribute('x2'));
  const y1 = Number(line.getAttribute('y1'));
  const y2 = Number(line.getAttribute('y2'));
  assert.ok(
    Math.abs(x1 - x2) < 0.001 || Math.abs(y1 - y2) < 0.001,
    'subcircuit routed wires must remain orthogonal'
  );
});

console.log('browser smoke test: OK');
