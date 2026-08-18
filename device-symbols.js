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
    'font-size': 12,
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

function drawCurrentSource(parent, x, y, name, value) {
  const g = createSvgElement('g');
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

  drawLine(g, x, y + 8, x, y - 8);
  drawArrowHead(g, x, y - 9, 0, -10);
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

function drawDependentDiamond(parent, x, y, name, value, subtype, controlSource) {
  const g = createSvgElement('g', {
    class: `dependent-source ${subtype === 'V' ? 'dependent-voltage-source' : 'dependent-current-source'}`,
    'data-component': name
  });
  parent.appendChild(g);

  const diamond = createSvgElement('polygon', {
    points: `${x},${y - 20} ${x + 20},${y} ${x},${y + 20} ${x - 20},${y}`,
    fill: 'white',
    stroke: 'black',
    'stroke-width': 1.5
  });
  g.appendChild(diamond);

  // External terminals are intentionally not connected through the control
  // input pair. The CP/CN stubs describe a voltage-control input, not a wire
  // across the dependent source body.
  drawLine(g, x, y - 24, x, y - 20);
  drawLine(g, x, y + 20, x, y + 24);

  if (subtype === 'V') {
    const plus = createSvgElement('text', {
      x,
      y: y - 5,
      'font-size': 13,
      'font-weight': '600',
      'text-anchor': 'middle'
    });
    plus.textContent = '+';
    g.appendChild(plus);

    const minus = createSvgElement('text', {
      x,
      y: y + 11,
      'font-size': 15,
      'font-weight': '600',
      'text-anchor': 'middle'
    });
    minus.textContent = '−';
    g.appendChild(minus);
  } else {
    drawLine(g, x, y + 8, x, y - 8);
    drawArrowHead(g, x, y - 9, 0, -10);
  }

  drawComponentLabel(g, x + 28, y - 2, name, value, null);
  if (controlSource) {
    const control = createSvgElement('text', {
      x: x + 28,
      y: y + 14,
      'font-size': 10,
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

function drawDependentVoltageSource(parent, x, y, name, value, voltageControlled, controlSource) {
  const g = drawDependentDiamond(parent, x, y, name, value, 'V', controlSource);
  if (voltageControlled) drawVoltageControlledInput(g, x, y);
  return g;
}

function drawDependentCurrentSource(parent, x, y, name, value, voltageControlled, controlSource) {
  const g = drawDependentDiamond(parent, x, y, name, value, 'I', controlSource);
  if (voltageControlled) drawVoltageControlledInput(g, x, y);
  return g;
}
