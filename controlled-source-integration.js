'use strict';

function isVoltageControlledLinearSource(component) {
  return Boolean(
    component &&
    (component.type === 'E' || component.type === 'G') &&
    component.supported !== false &&
    component.pins &&
    component.pins.CP !== undefined &&
    component.pins.CN !== undefined
  );
}

function isDependentSource(component) {
  return Boolean(component && ['E', 'F', 'G', 'H'].includes(component.type));
}

function dependentSourceIsVoltageOutput(component) {
  return component && (component.type === 'E' || component.type === 'H');
}

const schematicGeometryForWithoutControlledSources = schematicGeometryFor;
schematicGeometryFor = function schematicGeometryForWithControlledSources(component) {
  if (!isDependentSource(component)) {
    return schematicGeometryForWithoutControlledSources(component);
  }

  const routing = window.SpiceSchematicRouting;
  if (!routing) return null;

  if (isVoltageControlledLinearSource(component)) {
    const center = routing.multiTerminalCenter(component, nodePositions, schematicRails);
    center.y += multiTerminalOffset(component);
    return {
      kind: component.kind,
      center,
      obstacle: {
        id: component.id,
        x1: center.x - 42,
        x2: center.x + 42,
        y1: center.y - 34,
        y2: center.y + 34
      }
    };
  }

  const placement = routing.twoTerminalPlacement(
    component,
    nodePositions,
    schematicRails,
    components,
    { orientation: 'vertical', halfLength: 24, parallelSpacing: 48 }
  );
  if (!placement) return null;
  return {
    kind: component.kind,
    placement,
    obstacle: {
      id: component.id,
      x1: placement.center.x - 30,
      x2: placement.center.x + 44,
      y1: placement.center.y - 30,
      y2: placement.center.y + 30
    }
  };
};

const schematicTerminalsForWithoutControlledSources = schematicTerminalsFor;
schematicTerminalsFor = function schematicTerminalsForWithControlledSources(component, geometry) {
  if (!isVoltageControlledLinearSource(component) || !geometry || !geometry.center) {
    return schematicTerminalsForWithoutControlledSources(component, geometry);
  }

  const pins = component.pins || {};
  const anchors = getDependentSourceAnchors(geometry.center.x, geometry.center.y, true);
  return [
    trunkTerminalDescriptor(component.id, pins.P, anchors.P, 'P'),
    trunkTerminalDescriptor(component.id, pins.N, anchors.N, 'N'),
    trunkTerminalDescriptor(component.id, pins.CP, anchors.CP, 'CP'),
    trunkTerminalDescriptor(component.id, pins.CN, anchors.CN, 'CN')
  ].filter(Boolean);
};

function drawDependentSourceSymbol(parent, component, center, voltageControlled, direction = { x: 0, y: 1 }) {
  if (dependentSourceIsVoltageOutput(component)) {
    return drawDependentVoltageSource(
      parent,
      center.x,
      center.y,
      component.id,
      component.value,
      voltageControlled,
      component.controlSource || null,
    direction
    );
  }

  return drawDependentCurrentSource(
    parent,
    center.x,
    center.y,
    component.id,
    component.value,
    voltageControlled,
    component.controlSource || null,
    direction
  );
}

function drawVoltageControlledDependentSource(parent, component, geometry) {
  const center = geometry.center;
  const pins = component.pins || {};
  const anchors = getDependentSourceAnchors(center.x, center.y, true);

  routeNodeToAnchor(parent, pins.P, anchors.P, component.id);
  routeNodeToAnchor(parent, pins.N, anchors.N, component.id);
  routeNodeToAnchor(parent, pins.CP, anchors.CP, component.id);
  routeNodeToAnchor(parent, pins.CN, anchors.CN, component.id);
  drawDependentSourceSymbol(parent, component, center, true);
}

function drawTwoTerminalDependentSource(parent, component, geometry) {
  const placement = geometry.placement;
  routeTerminalToNetwork(parent, component.node1, placement.terminal1, component.id, placement.nodePoint1);
  routeTerminalToNetwork(parent, component.node2, placement.terminal2, component.id, placement.nodePoint2);
  drawDependentSourceSymbol(parent, component, placement.center, false,
    sourceDirection(placement.terminal1, placement.terminal2));
}

function drawControlledSchematicSource(parent, component) {
  const geometry = schematicComponentGeometry.get(component.id) || schematicGeometryFor(component);
  if (!geometry) return;

  if (isVoltageControlledLinearSource(component) && geometry.center) {
    drawVoltageControlledDependentSource(parent, component, geometry);
    return;
  }

  if (geometry.placement) {
    drawTwoTerminalDependentSource(parent, component, geometry);
  }
}

const drawSchematicComponentWithoutControlledSources = drawSchematicComponent;
drawSchematicComponent = function drawSchematicComponentWithControlledSources(parent, component) {
  if (isDependentSource(component)) {
    drawControlledSchematicSource(parent, component);
    return;
  }
  drawSchematicComponentWithoutControlledSources(parent, component);
};

function drawControlledGraphSource(parent, component) {
  if (isVoltageControlledLinearSource(component)) {
    const pins = component.pins || {};
    const center = averagePositions([
      nodePositions[pins.P],
      nodePositions[pins.N],
      nodePositions[pins.CP],
      nodePositions[pins.CN]
    ]);
    if (!center) return;

    const anchors = getDependentSourceAnchors(center.x, center.y, true);
    connectNodeToAnchor(parent, pins.P, anchors.P);
    connectNodeToAnchor(parent, pins.N, anchors.N);
    connectNodeToAnchor(parent, pins.CP, anchors.CP);
    connectNodeToAnchor(parent, pins.CN, anchors.CN);
    drawDependentSourceSymbol(parent, component, center, true);
    return;
  }

  drawTwoTerminalSource(parent, component, (group, x, y, name, value, direction) => {
    drawDependentSourceSymbol(group, component, { x, y }, false, direction);
  }, 24);
}

const drawGraphComponentWithoutControlledSources = drawGraphComponent;
drawGraphComponent = function drawGraphComponentWithControlledSources(parent, component) {
  if (isDependentSource(component)) {
    drawControlledGraphSource(parent, component);
    return;
  }
  drawGraphComponentWithoutControlledSources(parent, component);
};

