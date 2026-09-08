const assert = require('node:assert/strict');
const router = require('../obstacle-router.js');

function isOrthogonal(points) {
  for (let index = 0; index < points.length - 1; index++) {
    const a = points[index];
    const b = points[index + 1];
    if (a.x !== b.x && a.y !== b.y) return false;
  }
  return true;
}

function testRoutesAroundComponentObstacle() {
  const obstacle = { id: 'R1', x1: 40, y1: 30, x2: 60, y2: 70 };
  const result = router.route({ x: 0, y: 50 }, { x: 100, y: 50 }, [obstacle], [], {
    clearance: 5
  });

  assert.equal(result.directBlocked, true);
  assert.equal(result.usedFallback, false);
  assert.equal(isOrthogonal(result.points), true);
  assert.ok(result.points.length >= 4, 'route should bend around the obstacle');

  const expanded = router.normalizeRect(obstacle, 5);
  result.segments.forEach(segment => {
    assert.equal(
      router.segmentIntersectsRectInterior(segment.start, segment.end, expanded),
      false,
      'routed segment must not enter component clearance box'
    );
  });
}

function testPrefersDetourOverWireCrossing() {
  const existing = [{
    start: { x: 50, y: 30 },
    end: { x: 50, y: 70 },
    netId: 'existing'
  }];

  const result = router.route({ x: 0, y: 50 }, { x: 100, y: 50 }, [], existing, {
    crossingPenalty: 1000,
    wireClearance: 12
  });

  assert.equal(result.directCrossings, 1);
  assert.equal(result.crossings, 0, 'router should use an available no-crossing corridor');
  assert.equal(isOrthogonal(result.points), true);
  assert.ok(result.points.some(point => point.y < 30 || point.y > 70));
}

function testSharedEndpointIsNotCrossing() {
  const kind = router.segmentCrossingKind(
    { x: 0, y: 0 }, { x: 50, y: 0 },
    { x: 50, y: 0 }, { x: 50, y: 50 }
  );
  assert.equal(kind, null);
}

function testParallelOverlapIsPenalized() {
  const kind = router.segmentCrossingKind(
    { x: 0, y: 10 }, { x: 100, y: 10 },
    { x: 40, y: 10 }, { x: 80, y: 10 }
  );
  assert.equal(kind, 'overlap');
}

function testCompressesCollinearPath() {
  const points = router.compressPath([
    { x: 0, y: 0 },
    { x: 20, y: 0 },
    { x: 40, y: 0 },
    { x: 40, y: 30 }
  ]);
  assert.deepEqual(points, [
    { x: 0, y: 0 },
    { x: 40, y: 0 },
    { x: 40, y: 30 }
  ]);
}

testRoutesAroundComponentObstacle();
testPrefersDetourOverWireCrossing();
testSharedEndpointIsNotCrossing();
testParallelOverlapIsPenalized();
testCompressesCollinearPath();

// The fallback must disclose an impossible obstacle constraint.
const enclosed = router.route({ x: 50, y: 50 }, { x: 100, y: 50 }, [
  { id: 'enclosure', x1: 40, y1: 40, x2: 60, y2: 60 }
], [], { clearance: 0 });
assert.equal(enclosed.usedFallback, true);
assert.equal(enclosed.obstacleViolations, 1);
assert.deepEqual(enclosed.blockedBy, ['enclosure']);
assert.ok(enclosed.points.every((p, i) => !i || p.x !== enclosed.points[i - 1].x || p.y !== enclosed.points[i - 1].y));

const clear = router.route({ x: 0, y: 0 }, { x: 100, y: 0 }, [], []);
assert.deepEqual(clear.points, [{ x: 0, y: 0 }, { x: 100, y: 0 }]);
assert.equal(clear.obstacleViolations, 0);
assert.equal(clear.usedFallback, false);

// Repeated vertices and a U-turn must not erase part of the path.
assert.deepEqual(router.compressPath([
  { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 0 }
]), [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 0 }]);

console.log('obstacle router tests: OK');
