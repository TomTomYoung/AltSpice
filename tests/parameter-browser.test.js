const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace(/<script\b[^>]*\bsrc=["'][^"']+["'][^>]*><\/script>/gi, '');

const dom = new JSDOM(html, {
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  url: 'http://localhost/'
});
const { window } = dom;

const scriptOrder = [
  'parser.js',
  'parameter-engine.js',
  'parameter-integration.js',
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

window.document.getElementById('spice-code').value = `
.PARAM base=5k load={base * 2}
.SUBCKT CELL in out r={load / 2}
.PARAM local={r * 3}
R1 in n {r}
R2 n out {local}
.ENDS CELL
V1 vin 0 DC 5
X1 vin vout CELL r={base * 4}
RLOAD vout 0 {load}
.END`;
window.document.getElementById('parse-button').click();

const result = window.lastSpiceParseResult;
assert.ok(result);
assert.equal(result.parameters.base, 5000);
assert.equal(result.parameters.load, 10000);

const load = result.components.find(component => component.id === 'RLOAD');
const x1 = result.components.find(component => component.id === 'X1');
assert.equal(load.value, '10000');
assert.equal(load.originalValue, '{load}');
assert.equal(x1.parameterBindings.r, 20000);
assert.equal(x1.parameterBindings.local, 60000);

assert.ok(result.elaboration);
assert.equal(result.elaboration.instances.length, 1);
const internalR1 = result.elaboration.components.find(component => component.id === 'X1/R1');
const internalR2 = result.elaboration.components.find(component => component.id === 'X1/R2');
assert.ok(internalR1);
assert.ok(internalR2);
assert.equal(internalR1.value, '20000');
assert.equal(internalR2.value, '60000');
assert.equal(internalR1.pins['1'], 'vin');
assert.equal(internalR1.pins['2'], 'X1:n');
assert.equal(internalR2.pins['1'], 'X1:n');
assert.equal(internalR2.pins['2'], 'vout');
assert.ok(result.elaboration.nodes['X1:n']);

const tableText = window.document.getElementById('components-table-body').textContent;
assert.match(tableText, /10000/);
assert.ok(window.document.querySelector('.subcircuit-instance[data-subcircuit="CELL"]'));

const wires = [...window.document.querySelectorAll('.schematic-wire')];
assert.ok(wires.length > 0);
wires.forEach(line => {
  const x1 = Number(line.getAttribute('x1'));
  const x2 = Number(line.getAttribute('x2'));
  const y1 = Number(line.getAttribute('y1'));
  const y2 = Number(line.getAttribute('y2'));
  assert.ok(Math.abs(x1 - x2) < 0.001 || Math.abs(y1 - y2) < 0.001);
});

console.log('parameter browser smoke test: OK');
