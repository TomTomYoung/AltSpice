const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

// External CDN libraries are optional for the default force layout and should
// not make the core smoke test depend on network access.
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
  'components.js',
  'device-symbols.js',
  'manual-layout.js',
  'layout-engine.js',
  'app.js'
];

for (const filename of scriptOrder) {
  const script = window.document.createElement('script');
  script.textContent = fs.readFileSync(path.join(root, filename), 'utf8');
  window.document.body.appendChild(script);
}

window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
window.document.getElementById('parse-button').click();

const result = window.lastSpiceParseResult;
assert.ok(result, 'parse result should be exposed after clicking parse');
assert.equal(result.components.length, 8);
assert.equal(result.nodes.QN, undefined, 'BJT model name must not become a node');
assert.equal(result.nodes.MP, undefined, 'MOS model name must not become a node');

const q1 = result.components.find(component => component.id === 'Q1');
const m1 = result.components.find(component => component.id === 'M1');
assert.equal(q1.subtype, 'NPN');
assert.equal(m1.subtype, 'PMOS');
assert.deepEqual(Object.keys(m1.pins).sort(), ['B', 'D', 'G', 'S']);

const svg = window.document.getElementById('circuit-svg');
assert.equal(svg.style.display, 'block');
assert.ok(svg.childNodes.length > 0, 'SVG should contain rendered content');
assert.match(svg.textContent, /NPN/);
assert.match(svg.textContent, /PMOS/);

const rows = window.document.querySelectorAll('#components-table-body tr');
assert.equal(rows.length, result.components.length);
assert.equal(window.document.getElementById('component-count').textContent, String(result.components.length));
assert.equal(window.document.getElementById('node-count').textContent, String(Object.keys(result.nodes).length));

console.log('browser smoke test: OK');
