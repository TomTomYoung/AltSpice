'use strict';
// No package dependencies. Set FULL_SCAN=1 for the 65-pose mesh sweep.
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
global.THREE = vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'), 'utf8') + ';THREE');
for (const name of [
  'cad-geometry',
  'cad-io',
  'cad-examples',
  'solid-core',
  'solid-cut',
  'solid-params',
  'solid-assembly',
  'solid-drawing',
  'solid-export',
  'solid-physics',
  'solid-linkage',
  'solid-linkage-mesh',
  'solid-linkage-check',
])
  require('../' + name);
const S = AltSolid,
  C = AltCAD,
  V = THREE.Vector3;
function near(x, y, tol = 1e-8) {
  assert.ok(Math.abs(x - y) <= tol, x + ' vs ' + y);
}
const U = () => S.linkageExample('umbrella');
const bad = (key, val, kind = 'umbrella') => {
  const d = S.linkageExample(kind);
  d.params += '\n';
  d.params = d.params.replace(new RegExp(key + '=.*\\n'), key + '=' + val + '\n');
  assert.throws(() => S.build(d));
};
for (const sign of [1, -1]) {
  const p = S.circlePair([0, 0], [6, 0], 5, 5, sign);
  near(p.point[0], 3);
  near(p.point[1], 4 * sign);
  const q = S.circleGuide([0, 3], [0, 0], [2, 0], 5, sign);
  near(q.point[0], 4 * sign);
  near(q.point[1], 0);
}
assert.ok(S.circlePair([0, 0], [2, 0], 1, 1).tangent);
assert.throws(() => S.circlePair([0, 0], [0, 0], 2, 2));
assert.throws(() => S.circlePair([0, 0], [1, 0], 5, 1));
assert.throws(() => S.circlePair([0, 0], [10, 0], 1, 1));
assert.throws(() => S.circleGuide([0, 3], [0, 0], [1, 0], 2));
assert.throws(() => S.solveLinkage(U(), -0.1));
assert.throws(() => S.solveLinkage(U(), 1.01));
bad('案内内径', 12);
bad('ピン穴径', 2);
bad('閉じ角', 0);
bad('全長', 820);
bad('連接棒長', 44, 'four');
bad('連接棒長', 30, 'crank');
{
  const d = U();
  d.parts.pop();
  assert.throws(() => S.build(d));
  const dup = U();
  dup.parts[1].link = 'runner';
  assert.throws(() => S.build(dup));
}
// Verify positive cases, through intersections, complete containment and face contact.
function boxes(x, y, z, w = 10) {
  const box = (id, x, y, z, w) => ({
    ...S.part('extrude', id),
    profile: '0,0 ' + w + ',0 ' + w + ',' + w + ' 0,' + w,
    height: w,
    x,
    y,
    z,
  });
  return S.checkMeshes(S.build({ format: 'AltSpice-3D-1', parts: [box(1, 0, 0, 0, 10), box(2, x, y, z, w)] }))
    .hits.length;
}
assert.equal(boxes(2, 3, 4), 1);
assert.equal(boxes(0, 0, 0, 2), 1);
assert.equal(boxes(0, 0, 0), 1);
assert.equal(boxes(10, 0, 0), 0);
assert.equal(boxes(11, 0, 0), 0);
{
  const d = U(),
    obstacle = S.part('extrude', 61);
  obstacle.y = -280;
  obstacle.name = '検出確認用';
  d.parts.push(obstacle);
  assert(
    S.checkMeshes(S.build(d)).hits.some(
      (x) => x.names.includes('下ろくろ') && x.names.includes(obstacle.name),
    ),
  );
}
let residual = 0,
  drift = 0,
  ringError = 0;
const model = C.model(),
  u = U(),
  open = S.solveLinkage(u, 1),
  closed = S.solveLinkage(u, 0);
near(open.span, 1060);
near(open.depth, 240);
near(open.B[0], model.jx);
near(-open.B[1], model.jy);
near(open.brace, model.link);
near(open.driver, 280);
near(closed.angle, 1.6);
near((open.bore - open.shaft) / 2, 0.25);
near((open.hole - open.pin) / 2, 0.2);
let previous = 0;
for (let i = 0; i <= 1000; i++) {
  const s = S.solveLinkage(u, i / 1000);
  assert(s.span > previous);
  previous = s.span;
  residual = Math.max(residual, s.residual);
  let sum = 0;
  for (let j = 1; j < s.points.length; j++) {
    const len = C.dist(s.points[j - 1], s.points[j]);
    near(len, j <= 7 ? open.li : open.lj);
    sum += len;
  }
  drift = Math.max(drift, Math.abs(open.rib - sum), Math.abs(C.dist(s.R, s.points[7]) - open.brace));
  near(s.driver, closed.driver + ((open.driver - closed.driver) * i) / 1000);
  near(s.points[7][0], s.B[0]);
  near(s.points[7][1], s.B[1]);
  assert.ok(s.driver + 38 < s.H - 230); // bottom of sleeve above handle
}
assert(drift < 1e-8 && residual < 1e-8);
console.log('1001 positions', {
  span: [closed.span, open.span],
  runner: [closed.driver, open.driver],
  rib: open.rib,
  brace: open.brace,
  drift,
  residual,
});
function checkHoles(rows) {
  // Look for the actual two polygonal bore rings around the analytical axis.
  const s = rows.motion;
  const get = (k) => rows.find((r) => r.p.link === k);
  near(get('lamp').g.boundingBox.max.y - get('handle').g.boundingBox.min.y, s.H, 0.001);
  near(get('runner').g.boundingBox.max.y, 2 - s.driver, 0.001);
  for (let k = 0; k < s.n; k++) {
    const plane = new THREE.Matrix4().makeRotationY((-k * 2 * Math.PI) / s.n);
    const pivot = new V().setFromMatrixPosition(get('pin' + k).matrix).applyMatrix4(plane);
    near(pivot.x, s.B[0]);
    near(pivot.y, s.B[1]);
    near(pivot.z, 0);
    for (const [role, points] of [
      ['rib', [s.A, s.B]],
      ['brace', [s.R, s.B]],
    ]) {
      const corners = get(role + k).g.attributes.position;
      for (const [x, y] of points) {
        const seen = new Set();
        for (let j = 0; j < corners.count; j++) {
          const q = new V().fromBufferAttribute(corners, j).applyMatrix4(plane);
          const r = Math.hypot(q.x - x, q.y - y);
          if (Math.abs(r - s.hole / 2) > 0.01) continue;
          ringError = Math.max(ringError, Math.abs(r - s.hole / 2));
          near(Math.abs(q.z - (role === 'rib' ? -1 : 1) * (0.25 + s.thick / 2)), s.thick / 2, 0.00015);
          seen.add(
            q
              .toArray()
              .map((n) => n.toFixed(4))
              .join(','),
          );
        }
        assert.equal(seen.size, 32);
      }
    }
  }
}
for (const n of [8, 12]) {
  const d = S.linkageExample('umbrella', { ...C.template('umbrella').template, n });
  const steps = process.env.FULL_SCAN ? 64 : 2;
  let count = 0;
  for (let i = 0; i <= steps; i++) {
    d.linkage.t = i / steps;
    const rows = S.build(C.clone(d)),
      checks = S.checkMeshes(rows);
    checkHoles(rows);
    assert.equal(rows.length, 6 + 4 * n);
    assert.deepEqual(checks.hits, []);
    count += checks.pairs;
    if (i === steps / 2) {
      const drawing = S.drawing(rows);
      assert(drawing.items.length < 10000 && drawing.items.some((p) => p.k === 'dim'));
      assert(C.writeDXF(drawing, drawing.items).length > 10000);
      const glb = S.glb(rows),
        stl = S.stl(rows);
      assert.equal(Buffer.from(glb).toString('ascii', 0, 4), 'glTF');
      assert.equal(Buffer.from(stl).readUInt32LE(80) * 50 + 84, stl.length);
      assert.deepEqual(C.clone(d), d);
    }
  }
  console.log(n + ' ribs', steps + 1, 'poses', count, 'pairs; maximum mesh bore error', ringError);
}
assert(ringError < 0.00015);
for (const kind of ['four', 'crank'])
  for (const sign of [-1, 1]) {
    const d = S.linkageExample(kind);
    d.linkage.sign = sign;
    for (let i = 0; i <= 720; i++) {
      const s = S.solveLinkage(d, i / 720);
      near(C.dist(s.B, s.A), 32);
      near(C.dist(s.B, s.P), 98);
      if (kind === 'four') {
        near(C.dist(s.P, s.D), 74);
        assert.equal(Math.sign(C.cross(C.sub(s.D, s.B), C.sub(s.P, s.B))), sign);
      } else {
        near(s.P[1], 8);
        assert.equal(Math.sign(s.P[0] - s.B[0]), sign);
      }
    }
    for (let i = 0; i <= (process.env.FULL_SCAN ? 64 : 2); i++) {
      d.linkage.t = i / (process.env.FULL_SCAN ? 64 : 2);
      assert.deepEqual(S.checkMeshes(S.build(d)).hits, []);
    }
  }
console.log('Four-bar and slider-crank, both branches, 721 positions each OK');
