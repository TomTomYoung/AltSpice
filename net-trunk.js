(function (root) {
  'use strict';

  const EPS = 1e-6;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function median(values) {
    if (!values || values.length === 0) return 0;
    const sorted = values.map(Number).sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1
      ? sorted[middle]
      : (sorted[middle - 1] + sorted[middle]) / 2;
  }

  function segmentLength(start, end) {
    return Math.abs(end.x - start.x) + Math.abs(end.y - start.y);
  }

  function terminalSpread(terminals) {
    const xs = terminals.map(terminal => terminal.anchor.x);
    const ys = terminals.map(terminal => terminal.anchor.y);
    return {
      x: Math.max(...xs) - Math.min(...xs),
      y: Math.max(...ys) - Math.min(...ys)
    };
  }

  function preferredOrientation(terminals) {
    const spread = terminalSpread(terminals);
    if (spread.x < EPS && spread.y < EPS) return 'horizontal';
    return spread.x >= spread.y ? 'horizontal' : 'vertical';
  }

  function laneOffsets(step = 34, count = 5) {
    const offsets = [0];
    for (let index = 1; index <= count; index++) {
      offsets.push(index * step, -index * step);
    }
    return offsets;
  }

  function crossingCount(start, end, segments, router) {
    if (!router || typeof router.segmentCrossingKind !== 'function') return 0;
    let count = 0;
    (segments || []).forEach(segment => {
      const kind = router.segmentCrossingKind(start, end, segment.start, segment.end);
      if (kind === 'cross') count += 1;
      if (kind === 'overlap') count += 2;
    });
    return count;
  }

  function candidateCoordinates(terminals, nodePosition, orientation, options) {
    const axisValues = terminals.map(terminal =>
      orientation === 'horizontal' ? terminal.anchor.y : terminal.anchor.x
    );
    const nodeAxis = orientation === 'horizontal' ? nodePosition.y : nodePosition.x;
    const baseValues = [nodeAxis, median(axisValues)];
    const offsets = laneOffsets(options.laneStep, options.laneCount);
    const values = [];

    baseValues.forEach(base => {
      offsets.forEach(offset => values.push(base + offset));
    });

    return [...new Set(values.map(value => Number(value).toFixed(6)))].map(Number);
  }

  function makeCandidate(terminals, nodePosition, orientation, coordinate, options) {
    if (orientation === 'horizontal') {
      const xs = terminals.map(terminal => terminal.anchor.x).concat(nodePosition.x);
      let x1 = Math.min(...xs);
      let x2 = Math.max(...xs);
      if (Math.abs(x2 - x1) < options.minLength) {
        const center = (x1 + x2) / 2;
        x1 = center - options.minLength / 2;
        x2 = center + options.minLength / 2;
      }
      return {
        orientation,
        coordinate,
        start: { x: x1, y: coordinate },
        end: { x: x2, y: coordinate }
      };
    }

    const ys = terminals.map(terminal => terminal.anchor.y).concat(nodePosition.y);
    let y1 = Math.min(...ys);
    let y2 = Math.max(...ys);
    if (Math.abs(y2 - y1) < options.minLength) {
      const center = (y1 + y2) / 2;
      y1 = center - options.minLength / 2;
      y2 = center + options.minLength / 2;
    }
    return {
      orientation,
      coordinate,
      start: { x: coordinate, y: y1 },
      end: { x: coordinate, y: y2 }
    };
  }

  function projectionPoint(trunk, anchor) {
    if (!trunk || !anchor) return null;
    if (trunk.orientation === 'horizontal') {
      return {
        x: clamp(anchor.x, Math.min(trunk.start.x, trunk.end.x), Math.max(trunk.start.x, trunk.end.x)),
        y: trunk.coordinate
      };
    }
    return {
      x: trunk.coordinate,
      y: clamp(anchor.y, Math.min(trunk.start.y, trunk.end.y), Math.max(trunk.start.y, trunk.end.y))
    };
  }

  function estimatedBranchLength(candidate, terminals) {
    return terminals.reduce((sum, terminal) => {
      const projection = projectionPoint(candidate, terminal.anchor);
      return sum + segmentLength(terminal.anchor, projection);
    }, 0);
  }

  function orientationPenalty(candidate, terminals, options) {
    const preferred = preferredOrientation(terminals);
    if (candidate.orientation === preferred) return 0;
    const spread = terminalSpread(terminals);
    return Math.abs(spread.x - spread.y) * options.orientationPenaltyWeight;
  }

  function scoreCandidate(candidate, terminals, nodePosition, obstacles, existingSegments, router, options) {
    if (!router || typeof router.segmentClear !== 'function') return null;
    const normalizedObstacles = (obstacles || []).map(obstacle =>
      typeof router.normalizeRect === 'function'
        ? router.normalizeRect(obstacle, options.clearance)
        : obstacle
    );
    if (!router.segmentClear(candidate.start, candidate.end, normalizedObstacles)) return null;

    const crossings = crossingCount(candidate.start, candidate.end, existingSegments, router);
    if (options.hardAvoidExisting && crossings > 0) return null;

    const nodeAxis = candidate.orientation === 'horizontal' ? nodePosition.y : nodePosition.x;
    const displacement = Math.abs(candidate.coordinate - nodeAxis);
    const length = segmentLength(candidate.start, candidate.end);
    const branchLength = estimatedBranchLength(candidate, terminals);
    const orientationCost = orientationPenalty(candidate, terminals, options);
    return {
      ...candidate,
      crossings,
      length,
      branchLength,
      orientationCost,
      score: length + branchLength +
        displacement * options.displacementWeight +
        orientationCost +
        crossings * options.crossingPenalty
    };
  }

  function planOrientation(netId, terminals, nodePosition, obstacles, existingSegments, orientation, router, options) {
    const candidates = candidateCoordinates(terminals, nodePosition, orientation, options)
      .map(coordinate => makeCandidate(terminals, nodePosition, orientation, coordinate, options))
      .map(candidate => scoreCandidate(candidate, terminals, nodePosition, obstacles, existingSegments, router, options))
      .filter(Boolean)
      .sort((a, b) => a.score - b.score);

    if (candidates.length === 0) return null;
    const best = candidates[0];
    const branchPoints = terminals.map(terminal => ({
      key: terminal.key,
      ownerId: terminal.ownerId,
      netId: String(netId),
      point: projectionPoint(best, terminal.anchor),
      anchor: { x: terminal.anchor.x, y: terminal.anchor.y }
    }));

    return {
      netId: String(netId),
      orientation: best.orientation,
      coordinate: best.coordinate,
      start: best.start,
      end: best.end,
      length: best.length,
      branchLength: best.branchLength,
      orientationCost: best.orientationCost,
      crossings: best.crossings,
      score: best.score,
      branchPoints,
      terminalCount: terminals.length
    };
  }

  function planTrunk(netId, terminals, nodePosition, obstacles, existingSegments, router, rawOptions = {}) {
    if (!terminals || terminals.length < 3 || !nodePosition || !router) return null;
    const options = {
      clearance: rawOptions.clearance ?? 10,
      laneStep: rawOptions.laneStep ?? 34,
      laneCount: rawOptions.laneCount ?? 5,
      minLength: rawOptions.minLength ?? 60,
      displacementWeight: rawOptions.displacementWeight ?? 0.7,
      orientationPenaltyWeight: rawOptions.orientationPenaltyWeight ?? 0.65,
      crossingPenalty: rawOptions.crossingPenalty ?? 900,
      hardAvoidExisting: rawOptions.hardAvoidExisting ?? true
    };

    const preferred = preferredOrientation(terminals);
    const secondary = preferred === 'horizontal' ? 'vertical' : 'horizontal';
    const plans = [preferred, secondary]
      .map(orientation => planOrientation(
        netId,
        terminals,
        nodePosition,
        obstacles,
        existingSegments,
        orientation,
        router,
        options
      ))
      .filter(Boolean)
      .sort((a, b) => a.score - b.score);

    if (plans.length > 0) return plans[0];

    if (options.hardAvoidExisting && existingSegments && existingSegments.length > 0) {
      return planTrunk(netId, terminals, nodePosition, obstacles, existingSegments, router, {
        ...options,
        hardAvoidExisting: false,
        crossingPenalty: Math.max(options.crossingPenalty, 1400)
      });
    }

    return null;
  }

  root.SpiceNetTrunk = {
    median,
    terminalSpread,
    preferredOrientation,
    projectionPoint,
    planTrunk
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.SpiceNetTrunk;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
