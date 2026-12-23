(function (root) {
  'use strict';

  const EPS = 1e-6;

  function clonePoint(point) {
    return { x: Number(point.x), y: Number(point.y) };
  }

  function normalizeRect(rect, clearance = 0) {
    const x1 = Math.min(rect.x1, rect.x2) - clearance;
    const x2 = Math.max(rect.x1, rect.x2) + clearance;
    const y1 = Math.min(rect.y1, rect.y2) - clearance;
    const y2 = Math.max(rect.y1, rect.y2) + clearance;
    return { x1, y1, x2, y2, id: rect.id || null };
  }

  function pointInsideRect(point, rect) {
    return point.x > rect.x1 + EPS && point.x < rect.x2 - EPS &&
      point.y > rect.y1 + EPS && point.y < rect.y2 - EPS;
  }

  function isAxisAligned(start, end) {
    return Math.abs(start.x - end.x) < EPS || Math.abs(start.y - end.y) < EPS;
  }

  function segmentIntersectsRectInterior(start, end, rect) {
    if (!isAxisAligned(start, end)) return true;

    if (Math.abs(start.x - end.x) < EPS) {
      const x = start.x;
      if (x <= rect.x1 + EPS || x >= rect.x2 - EPS) return false;
      const low = Math.min(start.y, end.y);
      const high = Math.max(start.y, end.y);
      return high > rect.y1 + EPS && low < rect.y2 - EPS;
    }

    const y = start.y;
    if (y <= rect.y1 + EPS || y >= rect.y2 - EPS) return false;
    const low = Math.min(start.x, end.x);
    const high = Math.max(start.x, end.x);
    return high > rect.x1 + EPS && low < rect.x2 - EPS;
  }

  function segmentClear(start, end, obstacles) {
    return (obstacles || []).every(rect => !segmentIntersectsRectInterior(start, end, rect));
  }

  function samePoint(a, b) {
    return Math.abs(a.x - b.x) < EPS && Math.abs(a.y - b.y) < EPS;
  }

  function segmentDirection(start, end) {
    if (Math.abs(start.x - end.x) < EPS) return 'V';
    if (Math.abs(start.y - end.y) < EPS) return 'H';
    return '?';
  }

  function pointOnSegment(point, start, end) {
    if (!isAxisAligned(start, end)) return false;
    if (Math.abs(start.x - end.x) < EPS) {
      return Math.abs(point.x - start.x) < EPS &&
        point.y >= Math.min(start.y, end.y) - EPS &&
        point.y <= Math.max(start.y, end.y) + EPS;
    }
    return Math.abs(point.y - start.y) < EPS &&
      point.x >= Math.min(start.x, end.x) - EPS &&
      point.x <= Math.max(start.x, end.x) + EPS;
  }

  function segmentCrossingKind(a1, a2, b1, b2) {
    const ad = segmentDirection(a1, a2);
    const bd = segmentDirection(b1, b2);
    if (ad === '?' || bd === '?') return null;

    if (ad !== bd) {
      const horizontal = ad === 'H' ? [a1, a2] : [b1, b2];
      const vertical = ad === 'V' ? [a1, a2] : [b1, b2];
      const intersection = { x: vertical[0].x, y: horizontal[0].y };
      if (!pointOnSegment(intersection, horizontal[0], horizontal[1]) ||
          !pointOnSegment(intersection, vertical[0], vertical[1])) return null;

      const sharedEndpoint = [a1, a2].some(p => samePoint(p, intersection)) &&
        [b1, b2].some(p => samePoint(p, intersection));
      return sharedEndpoint ? null : 'cross';
    }

    if (ad === 'H') {
      if (Math.abs(a1.y - b1.y) >= EPS) return null;
      const overlap = Math.min(Math.max(a1.x, a2.x), Math.max(b1.x, b2.x)) -
        Math.max(Math.min(a1.x, a2.x), Math.min(b1.x, b2.x));
      return overlap > EPS ? 'overlap' : null;
    }

    if (Math.abs(a1.x - b1.x) >= EPS) return null;
    const overlap = Math.min(Math.max(a1.y, a2.y), Math.max(b1.y, b2.y)) -
      Math.max(Math.min(a1.y, a2.y), Math.min(b1.y, b2.y));
    return overlap > EPS ? 'overlap' : null;
  }

  function edgeWirePenalty(start, end, existingSegments, crossingPenalty, overlapPenalty) {
    let penalty = 0;
    (existingSegments || []).forEach(segment => {
      const kind = segmentCrossingKind(start, end, segment.start, segment.end);
      if (kind === 'cross') penalty += crossingPenalty;
      if (kind === 'overlap') penalty += overlapPenalty;
    });
    return penalty;
  }

  function wireSegmentKeepout(segment, halfWidth) {
    const direction = segmentDirection(segment.start, segment.end);
    if (direction === 'V') {
      return {
        id: `wire:${segment.ownerId || ''}:${segment.netId || ''}`,
        x1: segment.start.x - halfWidth,
        x2: segment.start.x + halfWidth,
        y1: Math.min(segment.start.y, segment.end.y) - halfWidth,
        y2: Math.max(segment.start.y, segment.end.y) + halfWidth
      };
    }
    return {
      id: `wire:${segment.ownerId || ''}:${segment.netId || ''}`,
      x1: Math.min(segment.start.x, segment.end.x) - halfWidth,
      x2: Math.max(segment.start.x, segment.end.x) + halfWidth,
      y1: segment.start.y - halfWidth,
      y2: segment.start.y + halfWidth
    };
  }

  function uniqueSorted(values) {
    return [...new Set(values.map(value => Number(value).toFixed(6)))].map(Number).sort((a, b) => a - b);
  }

  function candidateCoordinates(start, end, obstacles, existingSegments, wireClearance) {
    const xs = [start.x, end.x];
    const ys = [start.y, end.y];

    (obstacles || []).forEach(rect => {
      xs.push(rect.x1, rect.x2);
      ys.push(rect.y1, rect.y2);
    });

    (existingSegments || []).forEach(segment => {
      xs.push(segment.start.x, segment.end.x);
      ys.push(segment.start.y, segment.end.y);
      if (segmentDirection(segment.start, segment.end) === 'V') {
        xs.push(segment.start.x - wireClearance, segment.start.x + wireClearance);
        ys.push(Math.min(segment.start.y, segment.end.y) - wireClearance,
          Math.max(segment.start.y, segment.end.y) + wireClearance);
      } else {
        ys.push(segment.start.y - wireClearance, segment.start.y + wireClearance);
        xs.push(Math.min(segment.start.x, segment.end.x) - wireClearance,
          Math.max(segment.start.x, segment.end.x) + wireClearance);
      }
    });

    return { xs: uniqueSorted(xs), ys: uniqueSorted(ys) };
  }

  function pointKey(point) {
    return `${Number(point.x).toFixed(6)},${Number(point.y).toFixed(6)}`;
  }

  function buildVisibilityGraph(start, end, obstacles, existingSegments, options) {
    const wireClearance = options.wireClearance ?? 14;
    const { xs, ys } = candidateCoordinates(start, end, obstacles, existingSegments, wireClearance);
    const points = new Map();

    xs.forEach(x => {
      ys.forEach(y => {
        const point = { x, y };
        if ((obstacles || []).some(rect => pointInsideRect(point, rect))) return;
        points.set(pointKey(point), point);
      });
    });

    points.set(pointKey(start), clonePoint(start));
    points.set(pointKey(end), clonePoint(end));

    const adjacency = new Map();
    points.forEach((point, key) => adjacency.set(key, []));

    function connectLine(group, axis) {
      group.sort((a, b) => axis === 'x' ? a.x - b.x : a.y - b.y);
      for (let index = 0; index < group.length - 1; index++) {
        const a = group[index];
        const b = group[index + 1];
        if (!segmentClear(a, b, obstacles)) continue;
        const length = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
        const direction = segmentDirection(a, b);
        const wirePenalty = edgeWirePenalty(
          a,
          b,
          existingSegments,
          options.crossingPenalty,
          options.overlapPenalty
        );
        const edge = { to: pointKey(b), length, direction, wirePenalty };
        const reverse = { to: pointKey(a), length, direction, wirePenalty };
        adjacency.get(pointKey(a)).push(edge);
        adjacency.get(pointKey(b)).push(reverse);
      }
    }

    // Index once instead of scanning every vertex for every row and column.
    const rows = new Map();
    const columns = new Map();
    points.forEach(point => {
      const x = point.x.toFixed(6);
      const y = point.y.toFixed(6);
      if (!rows.has(y)) rows.set(y, []);
      if (!columns.has(x)) columns.set(x, []);
      rows.get(y).push(point);
      columns.get(x).push(point);
    });
    [...rows.entries()].sort((a, b) => Number(a[0]) - Number(b[0]))
      .forEach(([, group]) => connectLine(group, 'x'));
    [...columns.entries()].sort((a, b) => Number(a[0]) - Number(b[0]))
      .forEach(([, group]) => connectLine(group, 'y'));

    return { points, adjacency };
  }

  function stateKey(nodeKey, direction) {
    return `${nodeKey}|${direction || '-'}`;
  }

  // Stable min-heap: equal-cost routes retain insertion order.
  class RouteQueue {
    constructor() { this.items = []; this.sequence = 0; }
    get length() { return this.items.length; }
    less(a, b) { return a.cost < b.cost || (a.cost === b.cost && a.order < b.order); }
    push(item) {
      item.order = this.sequence++;
      const items = this.items;
      let index = items.length;
      items.push(item);
      while (index > 0) {
        const parent = Math.floor((index - 1) / 2);
        if (!this.less(item, items[parent])) break;
        items[index] = items[parent];
        index = parent;
      }
      items[index] = item;
    }
    pop() {
      const items = this.items;
      const first = items[0];
      const last = items.pop();
      if (items.length) {
        let index = 0;
        while (index * 2 + 1 < items.length) {
          let child = index * 2 + 1;
          if (child + 1 < items.length && this.less(items[child + 1], items[child])) child++;
          if (!this.less(items[child], last)) break;
          items[index] = items[child];
          index = child;
        }
        items[index] = last;
      }
      return first;
    }
  }

  function routeSearch(start, end, obstacles, existingSegments, options) {
    const graph = buildVisibilityGraph(start, end, obstacles, existingSegments, options);
    const startNode = pointKey(start);
    const endNode = pointKey(end);
    const startState = stateKey(startNode, null);
    const distances = new Map([[startState, 0]]);
    const previous = new Map();
    const queue = new RouteQueue();
    queue.push({ nodeKey: startNode, direction: null, cost: 0 });
    let finalState = null;

    while (queue.length > 0) {
      const current = queue.pop();
      const currentState = stateKey(current.nodeKey, current.direction);
      if (current.cost > (distances.get(currentState) ?? Infinity) + EPS) continue;
      if (current.nodeKey === endNode) {
        finalState = currentState;
        break;
      }

      const edges = graph.adjacency.get(current.nodeKey) || [];
      edges.forEach(edge => {
        const bend = current.direction && current.direction !== edge.direction ? options.bendPenalty : 0;
        const nextCost = current.cost + edge.length + edge.wirePenalty + bend;
        const nextState = stateKey(edge.to, edge.direction);
        if (nextCost + EPS >= (distances.get(nextState) ?? Infinity)) return;
        distances.set(nextState, nextCost);
        previous.set(nextState, { previousState: currentState, nodeKey: current.nodeKey });
        queue.push({ nodeKey: edge.to, direction: edge.direction, cost: nextCost });
      });
    }

    if (!finalState) return null;

    const nodeKeys = [endNode];
    let cursor = finalState;
    while (cursor !== startState) {
      const entry = previous.get(cursor);
      if (!entry) break;
      nodeKeys.push(entry.nodeKey);
      cursor = entry.previousState;
    }
    nodeKeys.reverse();
    return nodeKeys.map(key => graph.points.get(key)).filter(Boolean);
  }

  function compressPath(points) {
    points = (points || []).filter((point, index, all) => index === 0 || !samePoint(point, all[index - 1]));
    if (points.length <= 2) return points.map(clonePoint);
    const result = [clonePoint(points[0])];
    for (let index = 1; index < points.length - 1; index++) {
      const previous = result[result.length - 1];
      const current = points[index];
      const next = points[index + 1];
      const d1 = segmentDirection(previous, current);
      const d2 = segmentDirection(current, next);
      const forward = (current.x - previous.x) * (next.x - current.x) +
        (current.y - previous.y) * (next.y - current.y) > 0;
      if (d1 === d2 && forward) continue;
      result.push(clonePoint(current));
    }
    result.push(clonePoint(points[points.length - 1]));
    return result;
  }

  function fallbackOrthogonal(start, end, obstacles) {
    const candidates = [
      [start, { x: start.x, y: end.y }, end],
      [start, { x: end.x, y: start.y }, end]
    ];
    return candidates.find(points => {
      for (let i = 0; i < points.length - 1; i++) {
        if (!segmentClear(points[i], points[i + 1], obstacles)) return false;
      }
      return true;
    }) || candidates[0];
  }

  function pathSegments(points, metadata = {}) {
    const segments = [];
    for (let index = 0; index < (points || []).length - 1; index++) {
      const start = points[index];
      const end = points[index + 1];
      if (samePoint(start, end)) continue;
      segments.push({ start: clonePoint(start), end: clonePoint(end), ...metadata });
    }
    return segments;
  }

  function countWireCrossings(points, existingSegments) {
    let count = 0;
    pathSegments(points).forEach(segment => {
      (existingSegments || []).forEach(existing => {
        const kind = segmentCrossingKind(segment.start, segment.end, existing.start, existing.end);
        if (kind === 'cross' || kind === 'overlap') count++;
      });
    });
    return count;
  }

  function pathClearOfObstacles(points, obstacles) {
    return pathSegments(points).every(segment => segmentClear(segment.start, segment.end, obstacles));
  }

  function route(start, end, rawObstacles = [], existingSegments = [], rawOptions = {}) {
    const options = {
      clearance: rawOptions.clearance ?? 10,
      wireClearance: rawOptions.wireClearance ?? 16,
      bendPenalty: rawOptions.bendPenalty ?? 28,
      crossingPenalty: rawOptions.crossingPenalty ?? 600,
      overlapPenalty: rawOptions.overlapPenalty ?? 900
    };

    const obstacles = rawObstacles.map(rect => normalizeRect(rect, options.clearance));
    const startPoint = clonePoint(start);
    const endPoint = clonePoint(end);

    const directBlocked = !isAxisAligned(startPoint, endPoint) || !segmentClear(startPoint, endPoint, obstacles);
    const directCrossings = isAxisAligned(startPoint, endPoint)
      ? countWireCrossings([startPoint, endPoint], existingSegments)
      : Infinity;

    // A clear straight edge is already optimal; do not build a visibility grid.
    let points = !directBlocked && directCrossings === 0 && existingSegments.length === 0
      ? [startPoint, endPoint] : null;
    let usedHardWireAvoidance = false;
    let usedFallback = false;

    // A straight, unambiguous crossing with room for a gap is preferable
    // to tracking another net, touching its endpoint or circling a rail.
    if (rawOptions.allowStraightCrossing && !directBlocked && directCrossings &&
        existingSegments.every(s => {
          if (segmentClear(start, end, [wireSegmentKeepout(s, 6)])) return true;
          if (segmentDirection(start, end) === segmentDirection(s.start, s.end)) return false;
          const [h, v] = start.y === end.y ? [{ start, end }, s] : [s, { start, end }];
          const interior = (a, b, c) => c > Math.min(a, b) + 6 && c < Math.max(a, b) - 6;
          return interior(h.start.x, h.end.x, v.start.x) && interior(v.start.y, v.end.y, h.start.y);
        })) {
      points = [startPoint, endPoint];
    }
    if (!points && existingSegments.length > 0) {
      const keepoutWidth = Math.max(3, options.wireClearance / 2);
      const wireKeepouts = existingSegments.map(segment => wireSegmentKeepout(segment, keepoutWidth));
      const hardObstacles = [...obstacles, ...wireKeepouts];
      const hardRoute = isAxisAligned(startPoint, endPoint) && segmentClear(startPoint, endPoint, hardObstacles)
        ? [startPoint, endPoint]
        : routeSearch(startPoint, endPoint, hardObstacles, [], options);
      if (hardRoute && pathClearOfObstacles(hardRoute, hardObstacles)) {
        points = hardRoute;
        usedHardWireAvoidance = true;
      }
    }

    if (!points) {
      points = routeSearch(startPoint, endPoint, obstacles, existingSegments, options);
    }

    if (!points) {
      points = fallbackOrthogonal(startPoint, endPoint, obstacles);
      usedFallback = true;
    }

    points = compressPath(points);
    const segments = pathSegments(points);
    const blockedBy = [...new Set(obstacles.filter(obstacle =>
      segments.some(segment => segmentIntersectsRectInterior(segment.start, segment.end, obstacle))
    ).map(obstacle => obstacle.id))];
    const obstacleViolations = segments.filter(segment =>
      !segmentClear(segment.start, segment.end, obstacles)).length;

    return {
      points,
      segments,
      obstacleViolations,
      blockedBy,
      crossings: countWireCrossings(points, existingSegments),
      directBlocked,
      directCrossings,
      usedHardWireAvoidance,
      usedFallback
    };
  }

  root.SpiceObstacleRouter = {
    normalizeRect,
    pointInsideRect,
    segmentIntersectsRectInterior,
    segmentCrossingKind,
    segmentClear,
    compressPath,
    pathSegments,
    route
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.SpiceObstacleRouter;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

