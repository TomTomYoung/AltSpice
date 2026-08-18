'use strict';

let schematicComponentGeometry = new Map();
let schematicObstacles = [];
let schematicRoutedSegments = [];
let schematicRoutingStats = null;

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
  schematicRoutingStats = {
    routes: 0,
    obstacleDetours: 0,
    wireCrossingsAvoided: 0,
    remainingCrossings: 0,
    fallbacks: 0
  };

  components.forEach(component => {
    const geometry = schematicGeometryFor(component);
    if (!geometry) return;
    schematicComponentGeometry.set(component.id, geometry);
    schematicObstacles.push(geometry.obstacle);
  });

  window.lastSchematicGeometry = {
    obstacles: schematicObstacles.map(obstacle => ({ ...obstacle })),
    componentIds: [...schematicComponentGeometry.keys()]
  };
}

function drawObstacleAwarePolyline(parent, points, ownerId, netId) {
  if (!points || points.length < 2) return;
  for (let index = 0; index < points.length - 1; index++) {
    const start = points[index];
    const end = points[index + 1];
    if (Math.abs(start.x - end.x) < 0.001 && Math.abs(start.y - end.y) < 0.001) continue;
    const line = drawLine(parent, start.x, start.y, end.x, end.y);
    line.setAttribute('class', 'schematic-wire');
    line.setAttribute('data-owner', ownerId || '');
    line.setAttribute('data-net', String(netId || ''));
  }
}

function routeSchematicConnection(parent, start, end, ownerId, netId) {
  const router = window.SpiceObstacleRouter;
  if (!router || !start || !end) return null;

  const obstacles = schematicObstacles.filter(obstacle => obstacle.id !== ownerId);
  const otherNetSegments = schematicRoutedSegments.filter(segment => String(segment.netId) !== String(netId));
  const result = router.route(start, end, obstacles, otherNetSegments, {
    clearance: 8,
    wireClearance: 16,
    bendPenalty: 30,
    crossingPenalty: 700,
    overlapPenalty: 1100
  });

  schematicRoutingStats.routes++;
  if (result.directBlocked && result.points.length > 2) schematicRoutingStats.obstacleDetours++;
  if (Number.isFinite(result.directCrossings) && result.directCrossings > result.crossings) {
    schematicRoutingStats.wireCrossingsAvoided += result.directCrossings - result.crossings;
  }
  schematicRoutingStats.remainingCrossings += result.crossings;
  if (result.usedFallback) schematicRoutingStats.fallbacks++;

  drawObstacleAwarePolyline(parent, result.points, ownerId, netId);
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
  drawer(parent, placement.center.x, placement.center.y, component.id, component.value);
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

  drawNodes(group);
};
