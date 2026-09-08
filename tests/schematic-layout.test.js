const assert = require('node:assert/strict');
require('../graph-utils.js');
const { parseSpiceNetlist } = require('../parser.js');
const schematic = require('../schematic-layout.js');

function testPowerAndGroundRails() {
  const result = parseSpiceNetlist(`V1 vcc 0 DC 5V\nR1 vcc out 1k\nR2 out 0 2k\nC1 out 0 10u`);
  const layout = schematic.computeLayout(result.components, result.nodes);

  assert.deepEqual(layout.powerNodes, ['vcc']);
  assert.equal(layout.rails.vcc.kind, 'power');
  assert.equal(layout.rails['0'].kind, 'ground');
  assert.ok(layout.rails.vcc.y < layout.positions.out.y);
  assert.ok(layout.rails['0'].y > layout.positions.out.y);
}

function testSignalSourceIsNotPowerRail() {
  const result = parseSpiceNetlist(`V1 in 0 SIN(0 1 1k)\nR1 in n1 1k\nR2 n1 0 2k`);
  const layout = schematic.computeLayout(result.components, result.nodes);

  assert.deepEqual(layout.powerNodes, []);
  assert.equal(layout.rails.in, undefined);
  assert.equal(layout.levels.in, 0);
  assert.ok(layout.positions.in.x < layout.positions.n1.x);
}

function testLeftToRightSignalLevels() {
  const result = parseSpiceNetlist(`V1 in 0 PULSE(0 1 0 1n 1n 5n 10n)\nR1 in n1 1k\nR2 n1 n2 1k\nR3 n2 0 1k`);
  const layout = schematic.computeLayout(result.components, result.nodes);

  assert.ok(layout.positions.in.x < layout.positions.n1.x);
  assert.ok(layout.positions.n1.x < layout.positions.n2.x);
  assert.ok(layout.rails['0'].y > layout.positions.n2.y);
}

function testDcSourceDetection() {
  const dc = parseSpiceNetlist('V1 vdd 0 3.3').components[0];
  const dcKeyword = parseSpiceNetlist('V1 vdd 0 DC 3.3').components[0];
  const pulse = parseSpiceNetlist('V1 in 0 PULSE(0 1 0 1n 1n 1u 2u)').components[0];
  const ac = parseSpiceNetlist('V1 in 0 AC 1').components[0];

  assert.equal(schematic.isDcPowerSource(dc), true);
  assert.equal(schematic.isDcPowerSource(dcKeyword), true);
  assert.equal(schematic.isDcPowerSource(pulse), false);
  assert.equal(schematic.isDcPowerSource(ac), false);
}

testPowerAndGroundRails();
testSignalSourceIsNotPowerRail();
testLeftToRightSignalLevels();
testDcSourceDetection();

const manySupplies = parseSpiceNetlist(Array.from({ length: 12 }, (_, i) =>
  `V${i} p${i} 0 5\nR${i} p${i} out 1k`).join('\n'));
const expandedLayout = schematic.computeLayout(manySupplies.components, manySupplies.nodes);
assert.ok(expandedLayout.positions.out.y > expandedLayout.rails.p11.y,
  'signals must be below every power rail');
assert.ok(expandedLayout.positions.out.y < expandedLayout.rails['0'].y,
  'ground must remain below signals even with many supplies');
assert.ok(Object.values(expandedLayout.positions).every(p => p.y < expandedLayout.height));

console.log('schematic layout tests: OK');
