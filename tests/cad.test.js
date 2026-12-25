'use strict';
const assert = require('node:assert/strict');
const C = require('../cad-geometry');
require('../cad-io');
require('../cad-examples');
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' not near ' + b);
const point = (a, b) => near(C.dist(a, b), 0);
const line = (a, b) => ({ k: 'line', p: [a, b], layer: 0 });
const circle = {
  k: 'circle',
  p: [
    [0, 0],
    [5, 0],
  ],
  layer: 0,
};
const x = line([-10, 0], [10, 0]),
  y = line([2, -10], [2, 12]);
point(C.intersections(x, y)[0], [2, 0]);
assert.equal(C.intersections(x, circle).length, 2);
const cap = {
  k: 'arc',
  p: [
    [-5, 0],
    [0, -5],
    [5, 0],
  ],
  layer: 0,
};
point(C.arc(cap.p).o, [0, 0]);
near(C.arc(cap.p).w, Math.PI);
assert.equal(C.intersections(y, cap).length, 1);
for (const v of C.tangents(circle, [12, 0])) {
  near(C.dot(v, C.sub(v, [12, 0])), 0);
  assert.equal(C.snap([circle], v, 0.1, [12, 0]).kind, '接点');
}
for (const [p, name] of [
  [[2, 0], '交点'],
  [[0, 0], '中点'],
  [[-10, 0], '端点'],
])
  assert.equal(C.snap([x, y], p, 0.01).kind, name);
assert.throws(() =>
  C.arc([
    [0, 0],
    [1, 0],
    [2, 0],
  ])
);
const d = C.empty();
const a = C.insert(d, C.clone(x)),
  b = C.insert(d, C.clone(y));
const dim = C.insert(d, {
  k: 'dim',
  p: [
    [0, 0],
    [1, 0],
    [0, 8],
  ],
  refs: [
    [b.id, 0],
    [b.id, 1],
  ],
});
d.links = [
  { a: a.id, b: b.id, k: 'normal' },
  { a: a.id, b: b.id, k: 'equal' },
];
a.p[1] = [20, 0];
C.valid(d);
near(C.dist(...b.p), 30);
near(C.dot(C.sub(...a.p), C.sub(...b.p)), 0);
assert.equal(C.decorate(dim, d).at(-1).text, '30');
d.links[0].k = 'parallel';
C.solve(d);
near(C.cross(C.sub(...a.p), C.sub(...b.p)), 0);
const copy = C.copy(d, [a.id, b.id, dim.id], C.rotate([0, 0], Math.PI / 4));
C.valid(d);
assert.equal(d.items.at(-1).refs[0][0], copy[1]);
assert.equal(d.links.length, 4);
const loop = C.clone(d);
loop.links.push({ a: b.id, b: a.id, k: 'equal' });
assert.throws(() => C.valid(loop), /循環/);
const bad = C.clone(d);
bad.items[0].p[0][1] = NaN;
assert.throws(() => C.valid(bad));
C.remove(d, [b.id]);
assert(!d.items.includes(dim));
C.valid(d);
const first = C.insert(d, C.clone(cap)),
  second = C.insert(d, {
    k: 'circle',
    p: [
      [14, 20],
      [21, 20],
    ],
  });
d.links.push({ a: first.id, b: second.id, k: 'center' });
C.valid(d);
point(second.p[0], [0, 0]);
near(C.circle(second).r, 7);
point(C.reflect([0, 0], [0, 9])([4, 1]), [-4, 1]);
near(C.circle(C.offset(cap, 2)).r, 7);
assert.throws(() => C.offset(cap, -6));
const m = C.clone(x);
C.cut(y, m, [6, 0], false);
point(m.p[1], [2, 0]);
C.cut(line([12, 0], [12, 4]), m, null, true);
point(m.p[1], [12, 0]);
const A = line([0, 0], [25, 0]),
  B = line([0, 0], [0, 25]);
const bend = C.fillet(A, B, 5);
near(C.arc(bend.p).r, 5);
point(A.p[0], [5, 0]);
point(B.p[0], [0, 5]);
assert.throws(() => C.fillet(A, B, 35));
for (const n of [8, 12])
  for (const D of [960, 1060, 1100])
    for (const h of [200, 240, 260]) {
      const M = C.model(D, 860, h, n);
      point(M.rib(1, 1), [D / 2, h]);
      near(M.step * n, 2 * Math.PI);
    }
for (const shape of ['round', 'box']) {
  const plate = C.template('solid');
  plate.template.shape = shape;
  const items = C.generate(plate);
  const before = C.decorate(items.at(-1), plate).at(-1).text;
  plate.template.bore = 32;
  const next = C.generate(plate);
  assert.equal(before, '24');
  assert.equal(C.decorate(next.at(-1), plate).at(-1).text, '32');
  for (const e of next) C.insert(plate, e);
  delete plate.template;
  C.valid(plate);
}
const doc = C.empty();
doc.paper = 'A3';
doc.scale = 6;
const items = [
  x,
  circle,
  cap,
  { k: 'text', p: [[0, 30]], layer: 0, text: '傘の寸法', size: 2 },
  {
    k: 'box',
    layer: 0,
    p: [
      [5, 5],
      [32, 32],
    ],
  },
];
const dx = C.readDXF(C.writeDXF(doc, items));
assert.equal(dx.doc.paper, 'A3');
assert.equal(dx.doc.scale, 6);
assert.deepEqual(
  dx.doc.items.map((e) => e.k),
  ['line', 'circle', 'arc', 'text', 'poly']
);
point(C.anchors(dx.doc.items[2])[3], [0, -5]);
assert.equal(dx.doc.items[3].text, '傘の寸法');
assert.throws(() => C.readDXF('0\nEOF\n'));
console.log('CAD geometry, snaps, constraints, linked dimensions, modifications, sections and DXF: OK');
