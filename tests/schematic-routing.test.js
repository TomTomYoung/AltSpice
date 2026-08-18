const assert = require('node:assert/strict');
const { parseSpiceNetlist } = require('../parser.js');
const routing = require('../schematic-routing.js');

function assertOrthogonal(points) {
  for (let index = 0; index < points.length - 1; index++) {
    const a = points[index];
    const b = points[index + 1];
    assert.ok(a.x === b.x || a.y === b.y, `segment ${index} must be orthogonal`);
  }
}

function testOrthogonalRouting() {
  const horizontalApproach = routing.orthogonalPoints({ x: 10, y: 20 }, { x: 80, y: 70 }, 'horizontal');
  const verticalApproach = routing.orthogonalPoints({ x: 10, y: 20 }, { x: 80, y: 70 }, 'vertical');

  assertOrthogonal(horizontalApproach);
  assertOrthogonal(verticalApproach);
  assert.equal(horizontalApproach.at(-2).y, 70);
  assert.equal(verticalApproach.at(-2).x, 80);
}

function testRailProjection() {
  const positions = { vcc: { x: 300, y: 50 } };
  const rails = { vcc: { nodeId: 'vcc', orientation: 'horizontal', x1: 50, x2: 550, y: 50 } };
  const point = routing.connectionPoint('vcc', { x: 420, y: 200 }, positions, rails);

  assert.deepEqual(point, { x: 420, y: 50, rail: true, nodeId: 'vcc' });
}

function testParallelComponentsUseDifferentLanes() {
  const result = parseSpiceNetlist('R1 n1 0 1k\nC1 n1 0 10u');
  const positions = { n1: { x: 250, y: 200 }, '0': { x: 300, y: 470 } };
  const rails = { '0': { nodeId: '0', orientation: 'horizontal', x1: 50, x2: 550, y: 470 } };
  const r = routing.twoTerminalPlacement(result.components[0], positions, rails, result.components);
  const c = routing.twoTerminalPlacement(result.components[1], positions, rails, result.components);

  assert.equal(r.orientation, 'vertical');
  assert.equal(c.orientation, 'vertical');
  assert.notEqual(r.center.x, c.center.x);
}

function testHorizontalSignalComponent() {
  const result = parseSpiceNetlist('R1 in out 1k');
  const positions = { in: { x: 100, y: 220 }, out: { x: 460, y: 240 } };
  const placement = routing.twoTerminalPlacement(result.components[0], positions, {}, result.components);

  assert.equal(placement.orientation, 'horizontal');
  assert.equal(placement.terminal1.y, placement.terminal2.y);
  assert.ok(placement.terminal1.x < placement.terminal2.x);
}

testOrthogonalRouting();
testRailProjection();
testParallelComponentsUseDifferentLanes();
testHorizontalSignalComponent();

console.log('schematic routing tests: OK');
