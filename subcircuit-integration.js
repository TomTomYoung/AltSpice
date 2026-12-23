'use strict';

function subcircuitPortNames(component) {
  const pins = component && component.pins ? component.pins : {};
  const declared = Array.isArray(component && component.portOrder) ? component.portOrder : [];
  const ordered = declared.filter(port => Object.prototype.hasOwnProperty.call(pins, port));
  Object.keys(pins).forEach(port => {
    if (!ordered.includes(port)) ordered.push(port);
  });
  return ordered;
}

function subcircuitBlockSize(component) {
  const count = Math.max(1, subcircuitPortNames(component).length);
  const sideCount = Math.ceil(count / 2);
  return {
    width: Math.max(116, 28 + 8 * Math.max(component.id.length, (component.subcircuit || '').length) +
      14 * Math.max(1, ...subcircuitPortNames(component).map(name => name.length))),
    height: Math.max(56, sideCount * 22 + 22)
  };
}

function getSubcircuitAnchors(x, y, component) {
  const ports = subcircuitPortNames(component);
  const size = subcircuitBlockSize(component);
  const leftCount = Math.ceil(ports.length / 2);
  const rightCount = ports.length - leftCount;
  const anchors = {};

  const distribute = (count, index) => {
    if (count <= 1) return y;
    const span = Math.min(size.height - 28, (count - 1) * 22);
    return y - span / 2 + (span * index) / (count - 1);
  };

  ports.forEach((port, index) => {
    if (index < leftCount) {
      anchors[port] = { x: x - size.width / 2 - 12, y: distribute(leftCount, index), side: 'left' };
    } else {
      const rightIndex = index - leftCount;
      anchors[port] = { x: x + size.width / 2 + 12, y: distribute(rightCount, rightIndex), side: 'right' };
    }
  });

  return anchors;
}

function drawSubcircuitBlock(parent, x, y, component) {
  const size = subcircuitBlockSize(component);
  const anchors = getSubcircuitAnchors(x, y, component);
  const g = createSvgElement('g', {
    class: 'subcircuit-instance',
    'data-component': component.id,
    'data-subcircuit': component.subcircuit || ''
  });
  parent.appendChild(g);

  const rect = createSvgElement('rect', {
    x: x - size.width / 2,
    y: y - size.height / 2,
    width: size.width,
    height: size.height,
    rx: 4,
    fill: 'white',
    stroke: 'black',
    'stroke-width': 1.5
  });
  g.appendChild(rect);

  Object.entries(anchors).forEach(([port, anchor]) => {
    const edgeX = anchor.side === 'left' ? x - size.width / 2 : x + size.width / 2;
    drawLine(g, anchor.x, anchor.y, edgeX, anchor.y);

    const label = createSvgElement('text', {
      x: anchor.side === 'left' ? edgeX + 5 : edgeX - 5,
      y: anchor.y + 4,
      'font-size': 9,
      'text-anchor': anchor.side === 'left' ? 'start' : 'end'
    });
    label.textContent = port;
    g.appendChild(label);
  });

  const title = createSvgElement('text', {
    x,
    y: y - 3,
    'font-size': 12,
    'font-weight': '600',
    'text-anchor': 'middle'
  });
  title.textContent = component.id;
  g.appendChild(title);

  const subtitle = createSvgElement('text', {
    x,
    y: y + 13,
    'font-size': 10,
    'text-anchor': 'middle'
  });
  subtitle.textContent = component.subcircuit || 'SUBCKT';
  g.appendChild(subtitle);

  return g;
}

function drawGraphSubcircuit(parent, component) {
  const center = averagePositions(
    Object.values(component.pins || {}).map(nodeId => nodePositions[nodeId])
  );
  if (!center) return;
  const anchors = getSubcircuitAnchors(center.x, center.y, component);
  subcircuitPortNames(component).forEach(port => {
    connectNodeToAnchor(parent, component.pins[port], anchors[port]);
  });
  drawSubcircuitBlock(parent, center.x, center.y, component);
}
