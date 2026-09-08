const assert = require('node:assert/strict');
const router = require('../obstacle-router.js');
const trunkPlanner = require('../net-trunk.js');

function terminal(key, x, y) {
  return { key, ownerId: key, netId: 'n1', anchor: { x, y } };
}

function testHorizontalTrunk() {
  const terminals = [
    terminal('a', 80, 120),
    terminal('b', 220, 180),
    terminal('c', 380, 130)
  ];
  const plan = trunkPlanner.planTrunk(
    'n1',
    terminals,
    { x: 220, y: 150 },
    [],
    [],
    router
  );

  assert.ok(plan);
  assert.equal(plan.orientation, 'horizontal');
  assert.equal(plan.terminalCount, 3);
  assert.ok(plan.start.x <= 80);
  assert.ok(plan.end.x >= 380);
  assert.equal(plan.start.y, plan.end.y);
  assert.equal(plan.branchPoints.length, 3);
}

function testObstacleMovesTrunkLane() {
  const terminals = [
    terminal('a', 80, 100),
    terminal('b', 220, 150),
    terminal('c', 380, 100)
  ];
  const obstacle = { id: 'block', x1: 150, y1: 130, x2: 290, y2: 170 };
  const plan = trunkPlanner.planTrunk(
    'n1',
    terminals,
    { x: 220, y: 150 },
    [obstacle],
    [],
    router,
    { clearance: 10, laneStep: 35, laneCount: 4 }
  );

  assert.ok(plan);
  assert.equal(plan.orientation, 'horizontal');
  const expanded = router.normalizeRect(obstacle, 10);
  assert.equal(router.segmentClear(plan.start, plan.end, [expanded]), true);
  assert.notEqual(plan.coordinate, 150);
}

function testExistingTrunkCrossingIsAvoided() {
  const terminals = [
    terminal('a', 80, 120),
    terminal('b', 220, 150),
    terminal('c', 380, 120)
  ];
  const existing = [{
    start: { x: 220, y: 60 },
    end: { x: 220, y: 240 },
    netId: 'other'
  }];

  const plan = trunkPlanner.planTrunk(
    'n1',
    terminals,
    { x: 220, y: 150 },
    [],
    existing,
    router,
    { laneStep: 40, laneCount: 5, hardAvoidExisting: true }
  );

  assert.ok(plan);
  assert.equal(plan.crossings, 0);
}

function testProjectionPoint() {
  const horizontal = {
    orientation: 'horizontal',
    coordinate: 100,
    start: { x: 50, y: 100 },
    end: { x: 250, y: 100 }
  };
  assert.deepEqual(trunkPlanner.projectionPoint(horizontal, { x: 180, y: 40 }), { x: 180, y: 100 });
  assert.deepEqual(trunkPlanner.projectionPoint(horizontal, { x: 300, y: 40 }), { x: 250, y: 100 });

  const vertical = {
    orientation: 'vertical',
    coordinate: 90,
    start: { x: 90, y: 40 },
    end: { x: 90, y: 220 }
  };
  assert.deepEqual(trunkPlanner.projectionPoint(vertical, { x: 20, y: 160 }), { x: 90, y: 160 });
}

testHorizontalTrunk();
testObstacleMovesTrunkLane();
testExistingTrunkCrossingIsAvoided();
testProjectionPoint();

console.log('net trunk tests: OK');
