'use strict';

let schematicNetTrunks = new Map();
let schematicReservedTrunkSegments = [];

function trunkTerminalDescriptor(ownerId, netId, anchor, pinName) {
  if (netId === undefined || netId === null || !anchor) return null;
  return {
    key: `${ownerId}:${pinName || ''}`,
    ownerId,
    pinName: pinName || '',
    netId: String(netId),
    anchor: { x: anchor.x, y: anchor.y }
  };
}

function schematicTerminalsFor(component, geometry) {
  if (!geometry) return [];
  const terminals = [];

  if (geometry.placement) {
    const placement = geometry.placement;
    terminals.push(trunkTerminalDescriptor(component.id, component.node1, placement.terminal1, '1'));
    terminals.push(trunkTerminalDescriptor(component.id, component.node2, placement.terminal2, '2'));
    return terminals.filter(Boolean);
  }

  if (component.type === 'Q' && geometry.center) {
    const pins = component.pins || {};
    const anchors = getBjtAnchors(geometry.center.x, geometry.center.y);
    terminals.push(trunkTerminalDescriptor(component.id, pins.B, anchors.B, 'B'));
    terminals.push(trunkTerminalDescriptor(component.id, pins.C, anchors.C, 'C'));
    terminals.push(trunkTerminalDescriptor(component.id, pins.E, anchors.E, 'E'));
    if (pins.S !== undefined && pins.S !== null) {
      terminals.push(trunkTerminalDescriptor(component.id, pins.S, anchors.S, 'S'));
    }
    return terminals.filter(Boolean);
  }

  if (component.type === 'M' && geometry.center) {
    const pins = component.pins || {};
    const anchors = getMosfetAnchors(geometry.center.x, geometry.center.y);
    terminals.push(trunkTerminalDescriptor(component.id, pins.G, anchors.G, 'G'));
    terminals.push(trunkTerminalDescriptor(component.id, pins.D, anchors.D, 'D'));
    terminals.push(trunkTerminalDescriptor(component.id, pins.S, anchors.S, 'S'));
    terminals.push(trunkTerminalDescriptor(component.id, pins.B, anchors.B, 'B'));
    return terminals.filter(Boolean);
  }

  return terminals;
}

function collectSchematicNetTerminals() {
  const groups = new Map();
  components.forEach(component => {
    const geometry = schematicComponentGeometry.get(component.id) || schematicGeometryFor(component);
    schematicTerminalsFor(component, geometry).forEach(terminal => {
      if (!groups.has(terminal.netId)) groups.set(terminal.netId, []);
      groups.get(terminal.netId).push(terminal);
    });
  });
  return groups;
}

function planSchematicNetTrunks() {
  schematicNetTrunks = new Map();
  schematicReservedTrunkSegments = [];

  const planner = window.SpiceNetTrunk;
  const router = window.SpiceObstacleRouter;
  if (!planner || !router) return;

  const groups = collectSchematicNetTerminals();
  const candidates = [...groups.entries()]
    .filter(([netId, terminals]) => !schematicRails[netId] && terminals.length >= 3 && nodePositions[netId])
    .sort((a, b) => b[1].length - a[1].length || String(a[0]).localeCompare(String(b[0])));

  candidates.forEach(([netId, terminals]) => {
    const otherNetTrunks = schematicReservedTrunkSegments.filter(segment => String(segment.netId) !== String(netId));
    const plan = planner.planTrunk(
      netId,
      terminals,
      nodePositions[netId],
      schematicObstacles,
      otherNetTrunks,
      router,
      {
        clearance: 11,
        laneStep: 34,
        laneCount: 6,
        minLength: 70,
        crossingPenalty: 1200,
        hardAvoidExisting: true
      }
    );
    if (!plan) return;

    schematicNetTrunks.set(String(netId), plan);
    schematicReservedTrunkSegments.push({
      start: { ...plan.start },
      end: { ...plan.end },
      netId: String(netId),
      ownerId: `net-trunk:${netId}`
    });
  });

  schematicRoutingStats.netTrunks = schematicNetTrunks.size;
  schematicRoutingStats.trunkBranches = 0;
  schematicRoutingStats.trunkLength = [...schematicNetTrunks.values()]
    .reduce((sum, trunk) => sum + trunk.length, 0);
  schematicRoutingStats.trunkCrossings = [...schematicNetTrunks.values()]
    .reduce((sum, trunk) => sum + trunk.crossings, 0);

  window.lastSchematicTrunks = [...schematicNetTrunks.values()].map(trunk => ({
    netId: trunk.netId,
    orientation: trunk.orientation,
    start: { ...trunk.start },
    end: { ...trunk.end },
    terminalCount: trunk.terminalCount,
    length: trunk.length,
    crossings: trunk.crossings
  }));

  if (window.lastSchematicGeometry) {
    window.lastSchematicGeometry.trunks = window.lastSchematicTrunks.map(trunk => ({ ...trunk }));
  }
}

const prepareObstacleAwareSchematicWithoutTrunks = prepareObstacleAwareSchematic;
prepareObstacleAwareSchematic = function prepareObstacleAwareSchematicWithTrunks() {
  prepareObstacleAwareSchematicWithoutTrunks();
  planSchematicNetTrunks();
};

function drawNetTrunk(parent, trunk) {
  const line = drawLine(parent, trunk.start.x, trunk.start.y, trunk.end.x, trunk.end.y);
  line.setAttribute('class', 'schematic-wire schematic-trunk');
  line.setAttribute('data-owner', `net-trunk:${trunk.netId}`);
  line.setAttribute('data-net', String(trunk.netId));
  line.setAttribute('data-kind', 'trunk');

  schematicRoutedSegments.push({
    start: { ...trunk.start },
    end: { ...trunk.end },
    ownerId: `net-trunk:${trunk.netId}`,
    netId: String(trunk.netId),
    trunk: true
  });
}

function drawPlannedNetTrunks(parent) {
  schematicNetTrunks.forEach(trunk => drawNetTrunk(parent, trunk));
}

const drawSchematicRailsWithoutTrunks = drawSchematicRails;
drawSchematicRails = function drawSchematicRailsAndNetTrunks(parent) {
  drawSchematicRailsWithoutTrunks(parent);
  drawPlannedNetTrunks(parent);
};

function trunkPointFor(netId, anchor) {
  const trunk = schematicNetTrunks.get(String(netId));
  if (!trunk || !window.SpiceNetTrunk) return null;
  return window.SpiceNetTrunk.projectionPoint(trunk, anchor);
}

function routeTerminalToNetwork(parent, netId, anchor, ownerId, fallbackPoint) {
  if (netId === undefined || netId === null || !anchor) return null;
  const id = String(netId);
  const trunkPoint = trunkPointFor(id, anchor);
  const start = trunkPoint || schematicHubPositions[id] || fallbackPoint;
  if (!start) return null;

  const result = routeSchematicConnection(parent, start, anchor, ownerId, id);
  if (trunkPoint) {
    drawJunctionDot(parent, trunkPoint);
    schematicRoutingStats.trunkBranches = (schematicRoutingStats.trunkBranches || 0) + 1;
  } else if (start.rail) {
    drawJunctionDot(parent, start);
  }
  return result;
}

routeNodeToAnchor = function routeNodeToTrunkOrAnchor(parent, nodeId, anchor, ownerId) {
  const routing = window.SpiceSchematicRouting;
  if (!routing || !anchor || nodeId === undefined || nodeId === null) return;
  const fallbackPoint = routing.connectionPoint(nodeId, anchor, nodePositions, schematicRails);
  routeTerminalToNetwork(parent, nodeId, anchor, ownerId, fallbackPoint);
};

drawSchematicWire = function drawTrunkAwareSchematicWire(parent, nodeId, anchor, approach, ownerId) {
  routeNodeToAnchor(parent, nodeId, anchor, ownerId || '');
};

drawSchematicTwoTerminal = function drawTrunkAwareTwoTerminal(parent, component, drawer) {
  const geometry = schematicComponentGeometry.get(component.id) || schematicGeometryFor(component);
  if (!geometry || !geometry.placement) return;
  const placement = geometry.placement;

  routeTerminalToNetwork(parent, component.node1, placement.terminal1, component.id, placement.nodePoint1);
  routeTerminalToNetwork(parent, component.node2, placement.terminal2, component.id, placement.nodePoint2);
  drawer(parent, placement.terminal1, placement.terminal2, component.id, component.value);
};

drawSchematicSource = function drawTrunkAwareSource(parent, component, drawer) {
  const geometry = schematicComponentGeometry.get(component.id) || schematicGeometryFor(component);
  if (!geometry || !geometry.placement) return;
  const placement = geometry.placement;

  routeTerminalToNetwork(parent, component.node1, placement.terminal1, component.id, placement.nodePoint1);
  routeTerminalToNetwork(parent, component.node2, placement.terminal2, component.id, placement.nodePoint2);
  drawer(parent, placement.center.x, placement.center.y, component.id, component.value,
    sourceDirection(placement.terminal1, placement.terminal2));
};

drawSchematicBJT = function drawTrunkAwareBJT(parent, component) {
  const geometry = schematicComponentGeometry.get(component.id) || schematicGeometryFor(component);
  if (!geometry || !geometry.center) return;
  const center = geometry.center;
  const pins = component.pins || {};
  const anchors = getBjtAnchors(center.x, center.y);
  routeNodeToAnchor(parent, pins.B, anchors.B, component.id);
  routeNodeToAnchor(parent, pins.C, anchors.C, component.id);
  routeNodeToAnchor(parent, pins.E, anchors.E, component.id);
  if (pins.S !== undefined && pins.S !== null) routeNodeToAnchor(parent, pins.S, anchors.S, component.id);
  drawBJTTransistor(parent, center.x, center.y, component.id, component.value, component.subtype);
};

drawSchematicMOS = function drawTrunkAwareMOS(parent, component) {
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

drawSchematicGeneric = function drawTrunkAwareGeneric(parent, component) {
  const geometry = schematicComponentGeometry.get(component.id) || schematicGeometryFor(component);
  if (!geometry || !geometry.placement) return;
  const placement = geometry.placement;
  routeTerminalToNetwork(parent, component.node1, placement.terminal1, component.id, placement.nodePoint1);
  routeTerminalToNetwork(parent, component.node2, placement.terminal2, component.id, placement.nodePoint2);
  drawLine(parent, placement.terminal1.x, placement.terminal1.y, placement.terminal2.x, placement.terminal2.y);
  drawText(parent, placement.center.x, placement.center.y - 10, `${component.id}: ${component.value || ''}`);
};

const drawNodesWithoutTrunks = drawNodes;
drawNodes = function drawTrunkAwareNodes(parent) {
  if (currentLayoutType !== 'schematic') {
    drawNodesWithoutTrunks(parent);
    return;
  }

  Object.keys(nodes).forEach(nodeId => {
    if (schematicRails[nodeId]) return;
    const trunk = schematicNetTrunks.get(String(nodeId));
    if (trunk) {
      const midpoint = {
        x: (trunk.start.x + trunk.end.x) / 2,
        y: (trunk.start.y + trunk.end.y) / 2
      };
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', midpoint.x + (trunk.orientation === 'vertical' ? 8 : 0));
      text.setAttribute('y', midpoint.y - (trunk.orientation === 'horizontal' ? 8 : 0));
      text.setAttribute('font-size', 12);
      text.setAttribute('font-weight', '600');
      text.setAttribute('text-anchor', trunk.orientation === 'horizontal' ? 'middle' : 'start');
      text.textContent = nodeId;
      parent.appendChild(text);
      return;
    }

    const pos = schematicHubPositions[nodeId] || nodePositions[nodeId];
    if (!pos) return;
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', pos.x);
    circle.setAttribute('cy', pos.y);
    circle.setAttribute('r', 4);
    circle.setAttribute('fill', 'black');
    circle.setAttribute('stroke', 'black');
    circle.setAttribute('stroke-width', 1.5);
    parent.appendChild(circle);

    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', pos.x);
    text.setAttribute('y', pos.y - 10);
    text.setAttribute('font-size', 12);
    text.setAttribute('text-anchor', 'middle');
    text.textContent = nodeId;
    parent.appendChild(text);
  });
};
