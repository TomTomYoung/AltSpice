(function (root) {
  'use strict';

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function railFor(nodeId, rails) {
    return rails && rails[String(nodeId)] ? rails[String(nodeId)] : null;
  }

  function connectionPoint(nodeId, target, positions, rails) {
    const id = String(nodeId);
    const rail = railFor(id, rails);
    if (rail && rail.orientation === 'horizontal') {
      return {
        x: clamp(target.x, rail.x1, rail.x2),
        y: rail.y,
        rail: true,
        nodeId: id
      };
    }

    const position = positions && positions[id];
    return position ? { x: position.x, y: position.y, rail: false, nodeId: id } : null;
  }

  function orthogonalPoints(start, end, approach = 'auto') {
    if (!start || !end) return [];
    if (Math.abs(start.x - end.x) < 0.001 || Math.abs(start.y - end.y) < 0.001) {
      return [start, end];
    }

    if (approach === 'horizontal') {
      return [start, { x: start.x, y: end.y }, end];
    }
    if (approach === 'vertical') {
      return [start, { x: end.x, y: start.y }, end];
    }

    if (Math.abs(start.x - end.x) >= Math.abs(start.y - end.y)) {
      return [start, { x: start.x, y: end.y }, end];
    }
    return [start, { x: end.x, y: start.y }, end];
  }

  function pairKey(component) {
    const ids = [component.node1, component.node2].map(String).sort();
    return ids.join('\u0000');
  }

  function parallelInfo(component, components) {
    const key = pairKey(component);
    const group = (components || []).filter(candidate => {
      if (!candidate || candidate.node1 === undefined || candidate.node2 === undefined) return false;
      if (candidate.type === 'Q' || candidate.type === 'M') return false;
      return pairKey(candidate) === key;
    });
    const index = Math.max(0, group.indexOf(component));
    return { index, count: Math.max(1, group.length) };
  }

  function effectivePair(component, positions, rails) {
    const id1 = String(component.node1);
    const id2 = String(component.node2);
    let p1 = positions[id1] ? { x: positions[id1].x, y: positions[id1].y } : null;
    let p2 = positions[id2] ? { x: positions[id2].x, y: positions[id2].y } : null;
    const rail1 = railFor(id1, rails);
    const rail2 = railFor(id2, rails);

    if (!p1 || !p2) return null;

    if (rail1 && !rail2) p1 = { x: p2.x, y: rail1.y };
    if (rail2 && !rail1) p2 = { x: p1.x, y: rail2.y };

    if (rail1 && rail2) {
      const midX = ((rail1.x1 + rail1.x2) / 2 + (rail2.x1 + rail2.x2) / 2) / 2;
      p1 = { x: midX, y: rail1.y };
      p2 = { x: midX, y: rail2.y };
    }

    return { p1, p2, rail1, rail2 };
  }

  function twoTerminalPlacement(component, positions, rails, components, options = {}) {
    const pair = effectivePair(component, positions, rails);
    if (!pair) return null;

    const { p1, p2, rail1, rail2 } = pair;
    const parallel = parallelInfo(component, components);
    const spacing = options.parallelSpacing || 54;
    const offset = (parallel.index - (parallel.count - 1) / 2) * spacing;
    let orientation = options.orientation || null;

    if (!orientation) {
      orientation = rail1 || rail2
        ? 'vertical'
        : Math.abs(p2.x - p1.x) >= Math.abs(p2.y - p1.y) ? 'horizontal' : 'vertical';
    }

    const center = {
      x: (p1.x + p2.x) / 2,
      y: (p1.y + p2.y) / 2
    };

    if (orientation === 'horizontal') center.y += offset;
    else center.x += offset;

    const halfLength = options.halfLength || 45;
    let terminal1;
    let terminal2;

    if (orientation === 'horizontal') {
      const left = { x: center.x - halfLength, y: center.y };
      const right = { x: center.x + halfLength, y: center.y };
      if (p1.x <= p2.x) {
        terminal1 = left;
        terminal2 = right;
      } else {
        terminal1 = right;
        terminal2 = left;
      }
    } else {
      const top = { x: center.x, y: center.y - halfLength };
      const bottom = { x: center.x, y: center.y + halfLength };
      if (p1.y <= p2.y) {
        terminal1 = top;
        terminal2 = bottom;
      } else {
        terminal1 = bottom;
        terminal2 = top;
      }
    }

    return {
      center,
      orientation,
      terminal1,
      terminal2,
      nodePoint1: connectionPoint(component.node1, terminal1, positions, rails),
      nodePoint2: connectionPoint(component.node2, terminal2, positions, rails),
      parallel
    };
  }

  function multiTerminalCenter(component, positions, rails, fallback = { x: 300, y: 220 }) {
    const ids = Object.values((component && component.pins) || {}).map(String);
    const ordinary = ids
      .filter(nodeId => !railFor(nodeId, rails))
      .map(nodeId => positions[nodeId])
      .filter(Boolean);

    const candidates = ordinary.length > 0
      ? ordinary
      : ids.map(nodeId => positions[nodeId]).filter(Boolean);

    if (candidates.length === 0) return { x: fallback.x, y: fallback.y };

    return {
      x: candidates.reduce((sum, point) => sum + point.x, 0) / candidates.length,
      y: candidates.reduce((sum, point) => sum + point.y, 0) / candidates.length
    };
  }

  // Electrical hubs are separate from the positions used to place symbols.
  // Move a hub out of symbol keepouts without changing component geometry.
  function relocateHub(point, obstacles, clearance = 8) {
    const boxes = (obstacles || []).map(box => ({
      x1: Math.min(box.x1, box.x2) - clearance,
      x2: Math.max(box.x1, box.x2) + clearance,
      y1: Math.min(box.y1, box.y2) - clearance,
      y2: Math.max(box.y1, box.y2) + clearance
    }));
    const clear = p => boxes.every(b =>
      p.x <= b.x1 || p.x >= b.x2 || p.y <= b.y1 || p.y >= b.y2);
    if (clear(point)) return { x: point.x, y: point.y };
    const candidates = boxes.flatMap(b => [
      { x: b.x1, y: point.y }, { x: b.x2, y: point.y },
      { x: point.x, y: b.y1 }, { x: point.x, y: b.y2 }
    ]).filter(clear);
    candidates.sort((a, b) =>
      (Math.abs(a.x - point.x) + Math.abs(a.y - point.y)) -
      (Math.abs(b.x - point.x) + Math.abs(b.y - point.y)));
    return candidates[0] || { x: point.x, y: point.y };
  }

  root.SpiceSchematicRouting = {
    connectionPoint,
    orthogonalPoints,
    parallelInfo,
    twoTerminalPlacement,
    multiTerminalCenter,
    relocateHub
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.SpiceSchematicRouting;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
