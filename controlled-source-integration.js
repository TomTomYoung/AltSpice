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
