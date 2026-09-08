'use strict';

let schematicComponentGeometry = new Map();
let schematicObstacles = [];
let schematicRoutedSegments = [];
let schematicRoutingStats = null;
let schematicHubPositions = {};

function schematicGeometryFor(component) {
  const routing = window.SpiceSchematicRouting;
  if (!routing) return null;

  if (['R', 'C', 'L', 'D'].includes(component.type)) {
    const placement = routing.twoTerminalPlacement(
      component,
      nodePositions,
      schematicRails,
      components,
      { halfLength: 45 }
    );
    if (!placement) return null;
    const horizontal = placement.orientation === 'horizontal';
    return {
      kind: 'two-terminal',
      placement,
      obstacle: {
        id: component.id,
        x1: placement.center.x - (horizontal ? 34 : 24),
        x2: placement.center.x + (horizontal ? 34 : 24),
        y1: placement.center.y - (horizontal ? 24 : 34),
        y2: placement.center.y + (horizontal ? 24 : 34)
      }
    };
  }

  if (component.type === 'V' || component.type === 'I') {
    const placement = routing.twoTerminalPlacement(
      component,
      nodePositions,
      schematicRails,
      components,
      { orientation: 'vertical', halfLength: 16, parallelSpacing: 46 }
    );
    if (!placement) return null;
    return {
      kind: 'source',
      placement,
      obstacle: {
        id: component.id,
        x1: placement.center.x - 25,
        x2: placement.center.x + 25,
        y1: placement.center.y - 25,
        y2: placement.center.y + 25
      }
    };
  }

  if (component.type === 'Q') {
    const center = routing.multiTerminalCenter(component, nodePositions, schematicRails);
    center.y += multiTerminalOffset(component);
    return {
      kind: 'bjt',
      center,
      obstacle: {
        id: component.id,
        x1: center.x - 34,
        x2: center.x + 34,
        y1: center.y - 35,
        y2: center.y + 35
      }
    };
  }

  if (component.type === 'M') {
    const center = routing.multiTerminalCenter(component, nodePositions, schematicRails);
    center.y += multiTerminalOffset(component);
    return {
      kind: 'mosfet',
      center,
      obstacle: {
        id: component.id,
        x1: center.x - 36,
        x2: center.x + 38,
        y1: center.y - 36,
        y2: center.y + 36
      }
    };
  }

  const placement = routing.twoTerminalPlacement(
    component,
    nodePositions,
    schematicRails,
    components,
    { halfLength: 34 }
  );
  if (!placement) return null;
  const horizontal = placement.orientation === 'horizontal';
  return {
    kind: 'generic',
    placement,
    obstacle: {
      id: component.id,
      x1: placement.center.x - (horizontal ? 38 : 25),
      x2: placement.center.x + (horizontal ? 38 : 25),
      y1: placement.center.y - (horizontal ? 25 : 38),
      y2: placement.center.y + (horizontal ? 25 : 38)
    }
  };
}

function prepareObstacleAwareSchematic() {
  schematicComponentGeometry = new Map();
  schematicObstacles = [];
  schematicRoutedSegments = [];
  schematicHubPositions = {};
  schematicRoutingStats = {
    routes: 0,
    obstacleDetours: 0,
    wireCrossingsAvoided: 0,
    remainingCrossings: 0,
    fallbacks: 0,
    obstructedRoutes: 0,
    obstacleViolations: 0,
    obstructedConnections: []
  };

  components.forEach(component => {
    const geometry = schematicGeometryFor(component);
    if (!geometry) return;
    schematicComponentGeometry.set(component.id, geometry);
    schematicObstacles.push(geometry.obstacle);
  });

  Object.entries(nodePositions).forEach(([netId, point]) => {
    if (!schematicRails[netId]) {
      schematicHubPositions[netId] = window.SpiceSchematicRouting.relocateHub(point, schematicObstacles);
    }
  });

  window.lastSchematicGeometry = {
    obstacles: schematicObstacles.map(obstacle => ({ ...obstacle })),
    componentIds: [...schematicComponentGeometry.keys()],
    hubs: Object.fromEntries(Object.entries(schematicHubPositions).map(([id, p]) => [id, { ...p }]))
  };
}

function drawObstacleAwarePolyline(parent, points, ownerId, netId, obstructed = false) {
  if (!points || points.length < 2) return;
  for (let index = 0; index < points.length - 1; index++) {
    const start = points[index];
    const end = points[index + 1];
    if (Math.abs(start.x - end.x) < 0.001 && Math.abs(start.y - end.y) < 0.001) continue;
    const line = drawLine(parent, start.x, start.y, end.x, end.y);
    line.setAttribute('class', 'schematic-wire');
    line.setAttribute('data-owner', ownerId || '');
    line.setAttribute('data-net', String(netId || ''));
    if (obstructed) {
      line.setAttribute('data-route-status', 'obstructed');
      line.setAttribute('stroke', '#b45309');
      line.setAttribute('stroke-dasharray', '6 4');
    }
  }
}

function routeSchematicConnection(parent, start, end, ownerId, netId) {
  const router = window.SpiceObstacleRouter;
  if (!router || !start || !end) return null;

  const clearance = 8;
  const owner = schematicObstacles.find(obstacle => obstacle.id === ownerId);
  let escape = end;
  if (owner) {
    // Geometry boxes already include the owner's symbol/lead margin. Adding
    // another margin here can put the escape point inside a nearby device.
    const box = router.normalizeRect(owner);
    if (router.pointInsideRect(end, box)) {
      // Only the short outward pin lead may enter its owner's keepout.
      // The main path must avoid the owner just like every other component.
      escape = [
        { x: box.x1, y: end.y }, { x: box.x2, y: end.y },
        { x: end.x, y: box.y1 }, { x: end.x, y: box.y2 }
      ].sort((a, b) =>
        Math.abs(a.x - end.x) + Math.abs(a.y - end.y) -
        Math.abs(b.x - end.x) - Math.abs(b.y - end.y))[0];
    }
  }
  const obstacles = schematicObstacles.map(obstacle => obstacle.id === ownerId
    ? router.normalizeRect(obstacle, -clearance) : obstacle);
  const otherNetSegments = schematicRoutedSegments.filter(segment => String(segment.netId) !== String(netId));
  const result = router.route(start, escape, obstacles, otherNetSegments, {
    clearance,
    wireClearance: 16,
    bendPenalty: 30,
    crossingPenalty: 700,
    overlapPenalty: 1100
  });

  if (escape !== end) {
    const blockedLead = obstacles.filter(obstacle => obstacle.id !== ownerId &&
      router.segmentIntersectsRectInterior(escape, end, router.normalizeRect(obstacle, clearance)));
    if (blockedLead.length) {
      result.obstacleViolations++;
      result.blockedBy = [...new Set([...result.blockedBy, ...blockedLead.map(obstacle => obstacle.id)])];
    }
    result.points = router.compressPath([...result.points, end]);
    result.segments = router.pathSegments(result.points);
    result.crossings = result.segments.reduce((count, segment) => count +
      otherNetSegments.filter(existing => router.segmentCrossingKind(
        segment.start, segment.end, existing.start, existing.end)).length, 0);
  }

  schematicRoutingStats.routes++;
  if (result.directBlocked && result.points.length > 2) schematicRoutingStats.obstacleDetours++;
  if (Number.isFinite(result.directCrossings) && result.directCrossings > result.crossings) {
    schematicRoutingStats.wireCrossingsAvoided += result.directCrossings - result.crossings;
  }
  schematicRoutingStats.remainingCrossings += result.crossings;
  if (result.usedFallback) schematicRoutingStats.fallbacks++;

  if (result.obstacleViolations > 0) {
    schematicRoutingStats.obstructedRoutes++;
    schematicRoutingStats.obstacleViolations += result.obstacleViolations;
    schematicRoutingStats.obstructedConnections.push({ ownerId, netId: String(netId), blockedBy: result.blockedBy });
  }
  drawObstacleAwarePolyline(parent, result.points, ownerId, netId, result.obstacleViolations > 0);
  result.segments.forEach(segment => {
    schematicRoutedSegments.push({ ...segment, ownerId, netId: String(netId) });
  });
  return result;
}

function routeNodeToAnchor(parent, nodeId, anchor, ownerId) {
  const routing = window.SpiceSchematicRouting;
  if (!routing || !anchor || nodeId === undefined || nodeId === null) return;
  const start = routing.connectionPoint(nodeId, anchor, nodePositions, schematicRails);
  if (!start) return;
  routeSchematicConnection(parent, start, anchor, ownerId, nodeId);
  if (start.rail) drawJunctionDot(parent, start);
}

drawSchematicWire = function drawObstacleAwareSchematicWire(parent, nodeId, anchor, approach, ownerId) {
  routeNodeToAnchor(parent, nodeId, anchor, ownerId || '');
};

drawSchematicTwoTerminal = function drawObstacleAwareTwoTerminal(parent, component, drawer) {
  const geometry = schematicComponentGeometry.get(component.id) || schematicGeometryFor(component);
  if (!geometry || !geometry.placement) return;
  const placement = geometry.placement;

  routeSchematicConnection(parent, placement.nodePoint1, placement.terminal1, component.id, component.node1);
  routeSchematicConnection(parent, placement.nodePoint2, placement.terminal2, component.id, component.node2);
  if (placement.nodePoint1 && placement.nodePoint1.rail) drawJunctionDot(parent, placement.nodePoint1);
  if (placement.nodePoint2 && placement.nodePoint2.rail) drawJunctionDot(parent, placement.nodePoint2);
  drawer(parent, placement.terminal1, placement.terminal2, component.id, component.value);
};

drawSchematicSource = function drawObstacleAwareSource(parent, component, drawer) {
  const geometry = schematicComponentGeometry.get(component.id) || schematicGeometryFor(component);
  if (!geometry || !geometry.placement) return;
  const placement = geometry.placement;

  routeSchematicConnection(parent, placement.nodePoint1, placement.terminal1, component.id, component.node1);
  routeSchematicConnection(parent, placement.nodePoint2, placement.terminal2, component.id, component.node2);
  if (placement.nodePoint1 && placement.nodePoint1.rail) drawJunctionDot(parent, placement.nodePoint1);
  if (placement.nodePoint2 && placement.nodePoint2.rail) drawJunctionDot(parent, placement.nodePoint2);
  drawer(parent, placement.center.x, placement.center.y, component.id, component.value,
    sourceDirection(placement.terminal1, placement.terminal2));
};

drawSchematicBJT = function drawObstacleAwareBJT(parent, component) {
  const geometry = schematicComponentGeometry.get(component.id) || schematicGeometryFor(component);
  if (!geometry || !geometry.center) return;
  const center = geometry.center;
  const pins = component.pins || {};
  const anchors = getBjtAnchors(center.x, center.y);
  routeNodeToAnchor(parent, pins.B, anchors.B, component.id);
  routeNodeToAnchor(parent, pins.C, anchors.C, component.id);
  routeNodeToAnchor(parent, pins.E, anchors.E, component.id);
  if (pins.S) routeNodeToAnchor(parent, pins.S, anchors.S, component.id);
  drawBJTTransistor(parent, center.x, center.y, component.id, component.value, component.subtype);
};

drawSchematicMOS = function drawObstacleAwareMOS(parent, component) {
  const geometry = schematicComponentGeometry.get(component.id) || schematicGeometryFor(component);
  if (!geometry || !geometry.center) return;
  const center = geometry.center;
  const pins = component.pins || {};
  const anchors = getMosfetAnchors(center.x, center.y);
  routeNodeToAnchor(parent, pins.G, anchors.G, component.id);
  routeNodeToAnchor(parent, pins.D, anchors.D, component.id);
  routeNodeToAnchor(parent, pins.S, anchors.S, component.id);
  routeNodeToAnchor(parent, pins.B, anchors.B, component.id);
  drawMOSFETTransistor(parent, center.x, center.y, component.id, component.value, component.subtype);
};

drawSchematicGeneric = function drawObstacleAwareGeneric(parent, component) {
  const geometry = schematicComponentGeometry.get(component.id) || schematicGeometryFor(component);
  if (!geometry || !geometry.placement) return;
  const placement = geometry.placement;
  routeSchematicConnection(parent, placement.nodePoint1, placement.terminal1, component.id, component.node1);
  routeSchematicConnection(parent, placement.nodePoint2, placement.terminal2, component.id, component.node2);
  drawLine(parent, placement.terminal1.x, placement.terminal1.y, placement.terminal2.x, placement.terminal2.y);
  drawText(parent, placement.center.x, placement.center.y - 10, `${component.id}: ${component.value || ''}`);
};

drawCircuit = function drawObstacleAwareCircuit() {
  if (!svgElement) return;
  svgElement.innerHTML = '';

  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  group.setAttribute('transform', `translate(${pan.x},${pan.y}) scale(${zoom})`);
  svgElement.appendChild(group);

  drawGrid(group);

  if (currentLayoutType === 'schematic') {
    prepareObstacleAwareSchematic();
    drawSchematicRails(group);
    components.forEach(component => drawSchematicComponent(group, component));
    window.lastSchematicRoutingStats = {
      ...schematicRoutingStats,
      routedSegments: schematicRoutedSegments.length
    };
  } else {
    components.forEach(component => drawGraphComponent(group, component));
  }

  const warning = document.getElementById('routing-warning');
  if (warning) {
    const count = currentLayoutType === 'schematic' ? schematicRoutingStats.obstructedRoutes : 0;
    warning.hidden = count === 0;
    warning.textContent = count > 0
      ? `部品を十分に避けられない配線が${count}件あります（橙色の破線）。配置を変更して接続を確認してください。`
      : '';
  }
  drawNodes(group);
};
