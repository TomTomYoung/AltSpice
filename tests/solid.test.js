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
require('../solid-drawing');
const normal = new THREE.Vector3(1, 1, 1);
const sec = S.section(S.make(box()), normal, new THREE.Vector3());
assert(sec.length >= 6);
for (const [a, b] of sec) assert(C.dist(a, b) > 0);
assert.equal(S.section(S.make(box()), normal, new THREE.Vector3(50, 0, 0)).length, 0);
const doc = S.drawing(S.build(project(box(), { ...B, x: 11 })), { nx: 1, ny: 1 });
assert.equal(doc.items.filter((e) => e.k === 'dim').length, 3);
assert(doc.items.some((e) => e.text?.includes('21 × 10 × 10')));
assert(doc.items.some((e) => e.text?.startsWith('分解図')));
console.log('Projection and section OK');
const plate = S.example({ shape: 'box', width: 52, height: 34, depth: 40, bore: 18 });
const drawing = S.drawing(S.build(plate));
const circleEdges = drawing.items.filter(
  (e) =>
    e.k === 'line' &&
    e.p.every((a) => Math.abs(C.dist(a, [74 * drawing.scale, 86 * drawing.scale]) - 9) < 0.025),
);
assert(circleEdges.length >= 48, 'Bore rim in plan: ' + circleEdges.length);
for (let i = 0; i < 48; i++) {
  const p = C.add([74 * drawing.scale, 86 * drawing.scale], C.polar(9, (i * Math.PI) / 24));
  assert(
    circleEdges.some((e) => e.p.some((q) => C.dist(p, q) < 1e-4)),
    'Bore edge absent at ' + i,
  );
}
require('../solid-export');
plate.parts[0].finish = { kind: 'ガラス', alpha: 0.46 };
const models = S.build(plate),
  binary = S.glb(models),
  stl = S.stl(models);
const dv = new DataView(binary.buffer);
assert.equal(dv.getUint32(0, true), 0x46546c67);
assert.equal(dv.getUint32(8, true), binary.length);
const spec = JSON.parse(new TextDecoder().decode(binary.slice(20, 20 + dv.getUint32(12, true))));
near(spec.accessors[0].max[0], 0.026);
near(spec.materials[0].pbrMetallicRoughness.baseColorFactor[3], 0.46);
assert.equal(spec.materials[0].alphaMode, 'BLEND');
assert.equal(stl.length, 84 + new DataView(stl.buffer).getUint32(80, true) * 50);
assert.throws(() => S.appearance({ finish: { alpha: 2 } }));
console.log('GLB and STL OK');
require('../solid-assembly');
const mech = S.mechanism(),
  pose = S.build(mech);
assert.equal(S.collisions(pose).length, 0);
const arm = mech.parts[2],
  knob = mech.parts[3];
arm.joint.value = 17.5;
assert(S.collisions(S.build(mech)).some((hit) => hit.volume > 0 && [hit.a, hit.b].includes(3)));
const origin = new THREE.Vector3().setFromMatrixPosition(S.assembly(mech).get(4));
S.reparent(mech, knob, 0);
near(origin.distanceTo(new THREE.Vector3(knob.x, knob.y, knob.z)), 0);
mech.parts[4].joint.value = 10;
near(S.assembly(mech).get(5).elements[14], -5);
arm.joint.value = 200;
assert.throws(() => S.build(mech));
assert.equal(S.collisions(S.build(project(box(), { ...B, x: 10 }))).length, 0);
const bore = S.example({ shape: 'box', width: 40, depth: 30, height: 20, bore: 18 });
bore.parts.push(box(2));
assert.equal(S.collisions(S.build(bore)).length, 0);
console.log('Joint hierarchy, travel and mesh interference OK');
require('../solid-physics');
const shape = S.build(project({ ...box(), x: 27 }))[0];
near(S.summary([shape]).kg, 0.00116);
near(S.summary([shape]).com.x, 27);
const off = S.mass(S.machine({ ...drilled, holes: [{ ...drilled.holes[0], a: 2 }] }), S.properties({}));
assert(off.com.x < 0);
function drop(kind, physics = {}) {
  const r = S.build(project({ ...S.part('extrude', 1), finish: { kind }, physics }))[0],
    s = S.experiment(r);
  const initial = s.bodies[0].kg;
  let apex = 0;
  for (let i = 0; i < 240; i++) {
    s.step();
    if (s.peak > 0) apex = Math.max(apex, S.center(s.bodies[0]).y);
  }
  near(
    initial,
    s.bodies.reduce((v, b) => v + b.kg, 0),
    1e-8,
  );
  for (const b of s.bodies) assert(S.surface(b).boundingBox.min.y > -0.8);
  return { s, apex, x: S.center(s.bodies[0]).x };
}
assert(drop('スライム').s.strain > drop('鋼').s.strain * 3);
assert(drop('豆腐').s.broken);
assert(!drop('豆腐', { limit: 150 }).s.broken);
assert(drop('樹脂', { mu: 0, speed: 450 }).x > drop('樹脂', { mu: 1, speed: 450 }).x);
assert(drop('樹脂', { bounce: 0.9, tilt: 0 }).apex > drop('樹脂', { bounce: 0, tilt: 0 }).apex);
console.log('Mass, friction, impact, elastic strain and fracture OK');
require('./contact.test.js');
require('./spring.test.js');

require('./spring-drive.test.js');
require('./rotor-contact.test.js');
require('./anatomy.test.js');
