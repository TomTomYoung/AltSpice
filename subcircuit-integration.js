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
    width: 96,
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

const schematicGeometryForWithoutSubcircuits = schematicGeometryFor;
schematicGeometryFor = function schematicGeometryForWithSubcircuits(component) {
  if (!component || component.type !== 'X') {
    return schematicGeometryForWithoutSubcircuits(component);
  }

  const routing = window.SpiceSchematicRouting;
  if (!routing) return null;
  const center = routing.multiTerminalCenter(component, nodePositions, schematicRails);
  center.y += multiTerminalOffset(component);
  const size = subcircuitBlockSize(component);
  return {
    kind: 'subcircuit-instance',
    center,
    size,
    obstacle: {
      id: component.id,
      x1: center.x - size.width / 2 - 16,
      x2: center.x + size.width / 2 + 16,
      y1: center.y - size.height / 2 - 10,
      y2: center.y + size.height / 2 + 10
    }
  };
};

const schematicTerminalsForWithoutSubcircuits = schematicTerminalsFor;
schematicTerminalsFor = function schematicTerminalsForWithSubcircuits(component, geometry) {
  if (!component || component.type !== 'X' || !geometry || !geometry.center) {
    return schematicTerminalsForWithoutSubcircuits(component, geometry);
  }

  const anchors = getSubcircuitAnchors(geometry.center.x, geometry.center.y, component);
  return subcircuitPortNames(component)
    .map(port => trunkTerminalDescriptor(component.id, component.pins[port], anchors[port], port))
    .filter(Boolean);
};

function drawSchematicSubcircuit(parent, component) {
  const geometry = schematicComponentGeometry.get(component.id) || schematicGeometryFor(component);
  if (!geometry || !geometry.center) return;
  const anchors = getSubcircuitAnchors(geometry.center.x, geometry.center.y, component);

  subcircuitPortNames(component).forEach(port => {
    routeNodeToAnchor(parent, component.pins[port], anchors[port], component.id);
  });
  drawSubcircuitBlock(parent, geometry.center.x, geometry.center.y, component);
}

const drawSchematicComponentWithoutSubcircuits = drawSchematicComponent;
drawSchematicComponent = function drawSchematicComponentWithSubcircuits(parent, component) {
  if (component && component.type === 'X') {
    drawSchematicSubcircuit(parent, component);
    return;
  }
  drawSchematicComponentWithoutSubcircuits(parent, component);
};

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

const drawGraphComponentWithoutSubcircuits = drawGraphComponent;
drawGraphComponent = function drawGraphComponentWithSubcircuits(parent, component) {
  if (component && component.type === 'X') {
    drawGraphSubcircuit(parent, component);
    return;
  }
  drawGraphComponentWithoutSubcircuits(parent, component);
};
