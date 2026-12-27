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
