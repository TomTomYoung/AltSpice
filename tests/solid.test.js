'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  vm = require('node:vm');
global.THREE = vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'), 'utf8') + ';THREE');
const C = require('../cad-geometry');
require('../cad-io');
require('../cad-examples');
require('../solid-core');
const S = AltSolid;
const box = (id = 1) => ({ ...S.part('extrude', id), profile: '0,0 10,0 10,10 0,10', height: 10 });
const project = (...parts) => ({ format: 'AltSpice-3D-1', parts });
const near = (a, b, tol = 1e-4) => assert.ok(Math.abs(a - b) < tol, a + ' ≠ ' + b);
for (const k of Object.keys(S.types)) assert(S.volume(S.make(S.part(k, 1))) > 0);
near(S.volume(S.make(box())), 1000);
near(S.volume(S.make({ ...box(), type: 'loft', end: '0,0 10,0 10,10 0,10' })), 1000);
near(S.volume(S.make({ ...box(), type: 'sweep', path: '0,0 0,20' })), 2000, 0.01);
near(S.volume(S.make({ ...box(), type: 'revolve' })), 24000 * Math.sin(Math.PI / 24), 0.01);
assert.throws(() => S.parse('0,0 4,2 2,0 0,1'));
const outline = S.trace([
  {
    k: 'box',
    p: [
      [0, 0],
      [10, 10],
    ],
  },
]);
near(S.volume(S.make({ ...box(), profile: outline })), 1000);
assert.throws(() =>
  S.trace([
    {
      k: 'line',
      p: [
        [1, 1],
        [5, 3],
      ],
    },
  ]),
);
console.log('Solid generation OK');
require('../solid-cut');
const B = box(2);
B.x = 5;
for (const [kind, v] of [
  ['union', 1500],
  ['subtract', 500],
  ['intersect', 500],
]) {
  const rows = S.build(project({ ...box(), ops: [{ kind, id: 2 }] }, B));
  near(S.volume(rows[0].g), v);
  assert(rows[1].hidden);
}
const drilled = { ...box(), holes: [{ axis: 'y', a: 0, b: 0, diameter: 4 }] };
near(S.volume(S.machine(drilled)), 1000 - 960 * Math.sin(Math.PI / 24), 0.01);
for (const kind of ['round', 'chamfer']) {
  const g = S.machine({ ...box(), edge: { kind, size: 1 } });
  assert(S.volume(g) < 1000 && S.volume(g) > 800);
}
console.log('Boolean, bore, chamfer and fillet OK');
for (const [x, z] of [
  [2.5, 3],
  [0, 1],
  [3, 0],
])
  for (const op of ['intersect', 'union', 'subtract']) {
    const common = (10 - x) * (10 - z) * 10;
    const second = { ...box(2), x, z };
    near(
      S.volume(S.boolean(S.make(box()), S.make(second).applyMatrix4(S.placement(second)), op)),
      { intersect: common, union: 2000 - common, subtract: 1000 - common }[op],
    );
  }
assert.throws(() => S.build(project({ ...box(), ops: [{ kind: 'union', id: 1 }] })));
require('../solid-params');
const model = S.example({ width: 30, height: 24, shape: 'round', bore: 10 });
const v1 = S.volume(S.build(model)[0].g);
model.params += '\n肉厚=5';
model.params = model.params.replace('穴径=10', '穴径=幅-2*肉厚');
near(S.volume(S.build(model)[0].g) / v1, 5 / 8);
assert.throws(() => S.parameters('A=B\nB=A'));
assert.throws(() => S.parameters('x=1/0'));
assert.throws(() => S.parameters('x=alert(1)'));
near(S.parameters('a=3\nb=-(a+1)*2').evaluate('b/a'), -8 / 3);
console.log('Dimension dependencies OK');
