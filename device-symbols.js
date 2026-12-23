'use strict';

function createSvgElement(name, attrs = {}) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name);
  Object.entries(attrs).forEach(([key, value]) => element.setAttribute(key, value));
  return element;
}

function drawComponentLabel(parent, x, y, name, value, subtype) {
  const label = createSvgElement('text', {
    x,
    y,
    'font-size': 12, class: 'part-caption',
    'text-anchor': 'start'
  });
  const typeText = subtype ? ` ${subtype}` : '';
  label.textContent = `${name}${typeText}${value ? `: ${value}` : ''}`;
  parent.appendChild(label);
}

function drawArrowHead(parent, tipX, tipY, dirX, dirY) {
  const length = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / length;
  const uy = dirY / length;
  const px = -uy;
  const py = ux;
  const baseX = tipX - ux * 8;
  const baseY = tipY - uy * 8;

  const polygon = createSvgElement('polygon', {
    points: `${tipX},${tipY} ${baseX + px * 4},${baseY + py * 4} ${baseX - px * 4},${baseY - py * 4}`,
    fill: 'black'
  });
  parent.appendChild(polygon);
  return polygon;
}

// Fixed local anchors used by app.js when it connects nets to the symbol.
function getBjtAnchors(x, y) {
  return {
    B: { x: x - 24, y },
    C: { x: x + 18, y: y - 24 },
    E: { x: x + 18, y: y + 24 },
    S: { x, y: y + 30 }
  };
}

function drawBJTTransistor(parent, x, y, name, value, subtype) {
  const type = String(subtype || 'NPN').toUpperCase();
  const g = createSvgElement('g', { transform: `translate(${x},${y})` });
  parent.appendChild(g);

  // Base and collector/emitter strokes.
  drawLine(g, -24, 0, -6, 0);
  drawLine(g, -6, -16, -6, 16);
  drawLine(g, -6, -9, 18, -24);
  drawLine(g, -6, 9, 18, 24);

  // NPN arrow points out of the emitter; PNP points toward the base.
  if (type === 'PNP') {
    drawArrowHead(g, 1, 13, -12, -8);
  } else {
    drawArrowHead(g, 15, 22, 12, 8);
  }

  drawComponentLabel(g, 30, -2, name, value, type);
  return g;
}

function getMosfetAnchors(x, y) {
  return {
    G: { x: x - 26, y },
    D: { x: x + 16, y: y - 25 },
    S: { x: x + 16, y: y + 25 },
    B: { x: x + 28, y }
  };
}

function drawMOSFETTransistor(parent, x, y, name, value, subtype) {
  const type = String(subtype || 'NMOS').toUpperCase();
  const isPmos = type === 'PMOS';
  const g = createSvgElement('g', { transform: `translate(${x},${y})` });
  parent.appendChild(g);

  // Gate.
  drawLine(g, -26, 0, -16, 0);
  drawLine(g, -12, -17, -12, 17);

  // PMOS gate bubble is the most immediately recognizable subtype cue.
  if (isPmos) {
    const bubble = createSvgElement('circle', {
      cx: -14,
      cy: 0,
      r: 3.5,
      fill: 'white',
      stroke: 'black',
      'stroke-width': 1.5
    });
    g.appendChild(bubble);
  }

  // Channel, drain, source and body.
  drawLine(g, -3, -17, -3, 17);
  drawLine(g, -3, -12, 16, -25);
  drawLine(g, -3, 12, 16, 25);
  drawLine(g, -3, 0, 28, 0);

  // Body/source arrow direction differs by channel polarity.
  if (isPmos) {
    drawArrowHead(g, 2, 0, -12, 0);
  } else {
    drawArrowHead(g, 12, 0, 12, 0);
  }

  drawComponentLabel(g, 34, -2, name, value, type);
  return g;
}

// Direction always runs from the first electrical terminal (P) to N.
function sourceDirection(positive, negative) {
  const dx = negative.x - positive.x;
  const dy = negative.y - positive.y;
  const length = Math.hypot(dx, dy);
  return length > 0 ? { x: dx / length, y: dy / length } : { x: 0, y: 1 };
}

function drawVoltagePolarity(parent, x, y, direction) {
  for (const [sign, text, className] of [[-1, '+', 'source-positive'], [1, '−', 'source-negative']]) {
    const mark = createSvgElement('text', {
      x: x + sign * direction.x * 7,
      y: y + sign * direction.y * 7 + 4,
      'font-size': 12, 'text-anchor': 'middle', class: className
    });
    mark.textContent = text;
    parent.appendChild(mark);
  }
}

function drawSourceCurrentArrow(parent, x, y, direction) {
  drawLine(parent, x - direction.x * 8, y - direction.y * 8,
    x + direction.x * 8, y + direction.y * 8);
  const arrow = drawArrowHead(parent, x + direction.x * 9, y + direction.y * 9, direction.x, direction.y);
  arrow.setAttribute('class', 'source-arrow');
}

function drawCurrentSource(parent, x, y, name, value, direction = { x: 0, y: 1 }) {
  const g = createSvgElement('g', { class: 'current-source', 'data-component': name });
  parent.appendChild(g);

  const circle = createSvgElement('circle', {
    cx: x,
    cy: y,
    r: 15,
    fill: 'white',
    stroke: 'black',
    'stroke-width': 1.5
  });
  g.appendChild(circle);

  drawSourceCurrentArrow(g, x, y, direction);
  drawComponentLabel(g, x + 20, y + 4, name, value, null);
  return g;
}

function getDependentSourceAnchors(x, y, voltageControlled) {
  const anchors = {
    P: { x, y: y - 24 },
    N: { x, y: y + 24 }
  };

  if (voltageControlled) {
    anchors.CP = { x: x - 34, y: y - 10 };
    anchors.CN = { x: x - 34, y: y + 10 };
  }

  return anchors;
}

function drawDependentDiamond(parent, x, y, name, value, subtype, controlSource, direction = { x: 0, y: 1 }) {
  const g = createSvgElement('g', {
    class: `dependent-source ${subtype === 'V' ? 'dependent-voltage-source' : 'dependent-current-source'}`,
    'data-component': name
  });
  parent.appendChild(g);

  const diamond = createSvgElement('polygon', {
    points: `${x},${y - 20} ${x + 20},${y} ${x},${y + 20} ${x - 20},${y}`,
    transform: `rotate(${Math.atan2(direction.y, direction.x) * 180 / Math.PI - 90} ${x} ${y})`,
    fill: 'white',
    stroke: 'black',
    'stroke-width': 1.5
  });
  g.appendChild(diamond);

  // External terminals are intentionally not connected through the control
  // input pair. The CP/CN stubs describe a voltage-control input, not a wire
  // across the dependent source body.
  drawLine(g, x - direction.x * 24, y - direction.y * 24,
    x - direction.x * 20, y - direction.y * 20);
  drawLine(g, x + direction.x * 20, y + direction.y * 20,
    x + direction.x * 24, y + direction.y * 24);

  if (subtype === 'V') drawVoltagePolarity(g, x, y, direction);
  else drawSourceCurrentArrow(g, x, y, direction);

  drawComponentLabel(g, x + 28, y - 2, name, value, null);
  if (controlSource) {
    const control = createSvgElement('text', {
      x: x + 28,
      y: y + 14,
      'font-size': 10, class: 'part-caption',
      'text-anchor': 'start'
    });
    control.textContent = `ctrl: ${controlSource}`;
    g.appendChild(control);
  }

  return g;
}

function drawVoltageControlledInput(parent, x, y) {
  const g = createSvgElement('g');
  parent.appendChild(g);
  drawLine(g, x - 34, y - 10, x - 24, y - 10);
  drawLine(g, x - 34, y + 10, x - 24, y + 10);

  const plus = createSvgElement('text', {
    x: x - 20,
    y: y - 6,
    'font-size': 11,
    'text-anchor': 'middle'
  });
  plus.textContent = '+';
  g.appendChild(plus);

  const minus = createSvgElement('text', {
    x: x - 20,
    y: y + 14,
    'font-size': 12,
    'text-anchor': 'middle'
  });
  minus.textContent = '−';
  g.appendChild(minus);
  return g;
}

function drawDependentVoltageSource(parent, x, y, name, value, voltageControlled, controlSource, direction = { x: 0, y: 1 }) {
  const g = drawDependentDiamond(parent, x, y, name, value, 'V', controlSource, direction);
  if (voltageControlled) drawVoltageControlledInput(g, x, y);
  return g;
}

function drawDependentCurrentSource(parent, x, y, name, value, voltageControlled, controlSource, direction = { x: 0, y: 1 }) {
  const g = drawDependentDiamond(parent, x, y, name, value, 'I', controlSource, direction);
  if (voltageControlled) drawVoltageControlledInput(g, x, y);
  return g;
}

