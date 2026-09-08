'use strict';

let components = [];
let nodes = {};
let nodePositions = {};
let schematicRails = {};
let zoom = 1;
let pan = { x: 0, y: 0 };
let isDragging = false;
let dragStart = { x: 0, y: 0 };
let draggedNode = null;
let currentLayoutType = 'schematic';
let currentLibraryType = 'd3';
let svgElement = null;

const DEFAULT_VIEWPORT = { width: 760, height: 520 };

function setDefaultViewport() {
  svgElement.setAttribute('width', DEFAULT_VIEWPORT.width);
  svgElement.setAttribute('height', DEFAULT_VIEWPORT.height);
}

function parseSpiceCode() {
  const spiceCodeTextarea = document.getElementById('spice-code');
  const errorDisplay = document.getElementById('error');
  const circuitPlaceholder = document.getElementById('circuit-placeholder');
  const resultsSection = document.getElementById('results');
  const componentCountElement = document.getElementById('component-count');
  const nodeCountElement = document.getElementById('node-count');
  const dragInstruction = document.getElementById('drag-instruction');
  const exportSvgButton = document.getElementById('export-svg-button');
  const exportPngButton = document.getElementById('export-png-button');
  const resetPositionsButton = document.getElementById('reset-positions-button');

  errorDisplay.style.display = 'none';

  try {
    if (!window.SpiceParser || typeof window.SpiceParser.parseSpiceNetlist !== 'function') {
      throw new Error('SPICE parser is not loaded');
    }

    const result = window.SpiceParser.parseSpiceNetlist(spiceCodeTextarea.value);
    components = result.components;
    nodes = result.nodes;
    window.lastSpiceParseResult = result;

    if (result.warnings.length > 0) {
      console.warn('SPICE parse warnings:', result.warnings);
    }

    generateLayout();
    updateComponentsTable();
    componentCountElement.textContent = components.length;
    nodeCountElement.textContent = Object.keys(nodes).length;

    circuitPlaceholder.style.display = 'none';
    svgElement.style.display = 'block';
    dragInstruction.style.display = currentLayoutType === 'manual' ? 'block' : 'none';
    resultsSection.style.display = 'block';
    exportSvgButton.disabled = false;
    exportPngButton.disabled = false;
    resetPositionsButton.disabled = false;
  } catch (error) {
    components = [];
    nodes = {};
    nodePositions = {};
    schematicRails = {};
    errorDisplay.textContent = 'SPICEコードの解析中にエラーが発生しました: ' + error.message;
    errorDisplay.style.display = 'block';
    console.error(error);
  }
}

function updateComponentsTable() {
  const tableBody = document.getElementById('components-table-body');
  tableBody.innerHTML = '';

  components.forEach(component => {
    const row = document.createElement('tr');
    const nameCell = document.createElement('td');
    const typeCell = document.createElement('td');
    const connectionCell = document.createElement('td');
    const valueCell = document.createElement('td');

    nameCell.textContent = component.id;
    typeCell.textContent = component.subtype
      ? `${component.type} (${component.subtype})`
      : component.type;
    connectionCell.textContent = Object.entries(component.pins || {})
      .map(([pin, nodeId]) => `${pin}:${nodeId}`)
      .join(', ');

    const parameters = Array.isArray(component.parameters) && component.parameters.length > 0
      ? ` ${component.parameters.join(' ')}`
      : '';
    valueCell.textContent = `${component.value || ''}${parameters}`.trim();

    row.appendChild(nameCell);
    row.appendChild(typeCell);
    row.appendChild(connectionCell);
    row.appendChild(valueCell);
    tableBody.appendChild(row);
  });
}

function generateSchematicLayout() {
  if (!window.SpiceSchematic || typeof window.SpiceSchematic.computeLayout !== 'function') {
    throw new Error('schematic layout engine is not loaded');
  }

  const layout = window.SpiceSchematic.computeLayout(components, nodes, {
    minWidth: DEFAULT_VIEWPORT.width,
    minHeight: DEFAULT_VIEWPORT.height
  });

  nodePositions = layout.positions;
  schematicRails = layout.rails;
  svgElement.setAttribute('width', layout.width);
  svgElement.setAttribute('height', layout.height);
  window.lastSchematicLayout = layout;
  drawCircuit();
}

function generateLayout() {
  if (currentLayoutType !== 'schematic') schematicRails = {};

  switch (currentLayoutType) {
    case 'schematic':
      generateSchematicLayout();
      break;
    case 'force':
      setDefaultViewport();
      generateForceLayout();
      break;
    case 'grid':
      generateGridLayout();
      break;
    case 'manual':
      setDefaultViewport();
      setupManualLayout();
      drawCircuit();
      break;
    case 'library':
      if (currentLibraryType === 'd3') setDefaultViewport();
      generateLibraryLayout(currentLibraryType);
      break;
    default:
      currentLayoutType = 'schematic';
      generateSchematicLayout();
  }
}

function initializePositions() {
  const width = parseFloat(svgElement.getAttribute('width')) || DEFAULT_VIEWPORT.width;
  const height = parseFloat(svgElement.getAttribute('height')) || DEFAULT_VIEWPORT.height;
  const centerX = width / 2;
  const centerY = height / 2;
  const nonGndIds = Object.keys(nodes).filter(nodeId => nodeId !== '0');
  const radius = Math.min(width, height) * 0.34;

  nodePositions = {};
  nonGndIds.forEach((nodeId, index) => {
    const angle = nonGndIds.length > 0 ? (2 * Math.PI * index) / nonGndIds.length : 0;
    nodePositions[nodeId] = {
      x: centerX + radius * Math.cos(angle),
      y: centerY + radius * Math.sin(angle)
    };
  });

  if (nodes['0']) nodePositions['0'] = { x: centerX, y: height - 45 };
}

function resetPositions() {
  if (currentLayoutType === 'manual') {
    setDefaultViewport();
    initializePositions();
    drawCircuit();
    return;
  }
  generateLayout();
}

function updateViewTransform() {
  const group = svgElement && svgElement.firstElementChild;
  if (group) group.setAttribute('transform', `translate(${pan.x},${pan.y}) scale(${zoom})`);
}

function updateZoom(newZoom) {
  zoom = newZoom;
  document.getElementById('zoom-level').textContent = `ズーム: ${zoom.toFixed(1)}x`;
  updateViewTransform();
}

function resetView() {
  zoom = 1;
  pan = { x: 0, y: 0 };
  document.getElementById('zoom-level').textContent = 'ズーム: 1.0x';
  updateViewTransform();
}

function handleWheel(event) {
  event.preventDefault();
  const newZoom = Math.max(0.5, Math.min(3, zoom - event.deltaY * 0.001));
  updateZoom(newZoom);
}

function eventToCircuitPoint(event) {
  const rect = svgElement.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left - pan.x) / zoom,
    y: (event.clientY - rect.top - pan.y) / zoom
  };
}

function handleSvgMouseDown(event) {
  if (event.button !== 0) return;

  if (currentLayoutType === 'manual') {
    const point = eventToCircuitPoint(event);
    const clickedNode = Object.keys(nodePositions).find(nodeId => {
      const pos = nodePositions[nodeId];
      return Math.hypot(point.x - pos.x, point.y - pos.y) <= 12;
    });

    if (clickedNode) {
      draggedNode = clickedNode;
      event.stopPropagation();
      return;
    }
  }

  isDragging = true;
  dragStart = { x: event.clientX, y: event.clientY };
}

function handleMouseMove(event) {
  if (draggedNode && currentLayoutType === 'manual') {
    const point = eventToCircuitPoint(event);
    nodePositions[draggedNode] = point;
    drawCircuit();
    return;
  }

  if (!isDragging) return;
  pan.x += event.clientX - dragStart.x;
  pan.y += event.clientY - dragStart.y;
  dragStart = { x: event.clientX, y: event.clientY };
  updateViewTransform();
}

function handleMouseUp() {
  draggedNode = null;
  isDragging = false;
}

function exportSVG() {
  if (!svgElement) return;
  const svgData = new XMLSerializer().serializeToString(svgElement);
  const blob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'circuit.svg';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function exportPNG() {
  if (!svgElement) return;

  const svgData = new XMLSerializer().serializeToString(svgElement);
  const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const width = parseFloat(svgElement.getAttribute('width')) || DEFAULT_VIEWPORT.width;
  const height = parseFloat(svgElement.getAttribute('height')) || DEFAULT_VIEWPORT.height;
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const context = canvas.getContext('2d');
  const image = new Image();

  image.onload = () => {
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = 'circuit.png';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  image.onerror = () => URL.revokeObjectURL(url);
  image.src = url;
}

function averagePositions(positions) {
  const valid = positions.filter(Boolean);
  if (valid.length === 0) return null;
  return {
    x: valid.reduce((sum, pos) => sum + pos.x, 0) / valid.length,
    y: valid.reduce((sum, pos) => sum + pos.y, 0) / valid.length
  };
}

function connectNodeToAnchor(group, nodeId, anchor) {
  const pos = nodePositions[nodeId];
  if (!pos || !anchor) return;
  drawLine(group, pos.x, pos.y, anchor.x, anchor.y);
}

function drawTwoTerminalSource(group, component, drawer, halfLength = 16) {
  const pos1 = nodePositions[component.node1];
  const pos2 = nodePositions[component.node2];
  if (!pos1 || !pos2) return;

  const midX = (pos1.x + pos2.x) / 2;
  const midY = (pos1.y + pos2.y) / 2;
  const dx = pos2.x - pos1.x;
  const dy = pos2.y - pos1.y;
  const length = Math.max(0.001, Math.hypot(dx, dy));
  const ux = dx / length;
  const uy = dy / length;

  drawLine(group, pos1.x, pos1.y, midX - ux * halfLength, midY - uy * halfLength);
  drawLine(group, midX + ux * halfLength, midY + uy * halfLength, pos2.x, pos2.y);
  drawer(group, midX, midY, component.id, component.value, { x: ux, y: uy });
}

function drawPolyline(parent, points) {
  if (!points || points.length < 2) return;
  for (let index = 0; index < points.length - 1; index++) {
    const start = points[index];
    const end = points[index + 1];
    drawLine(parent, start.x, start.y, end.x, end.y);
  }
}

function drawJunctionDot(parent, point) {
  if (!point) return;
  const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  dot.setAttribute('cx', point.x);
  dot.setAttribute('cy', point.y);
  dot.setAttribute('r', 3);
  dot.setAttribute('fill', 'black');
  parent.appendChild(dot);
}

function drawSchematicWire(parent, nodeId, anchor, approach = 'auto') {
  const routing = window.SpiceSchematicRouting;
  if (!routing || !anchor) return;
  const start = routing.connectionPoint(nodeId, anchor, nodePositions, schematicRails);
  if (!start) return;
  drawPolyline(parent, routing.orthogonalPoints(start, anchor, approach));
  if (start.rail) drawJunctionDot(parent, start);
}

function drawSchematicRails(parent) {
  Object.values(schematicRails).forEach(rail => {
    const line = drawLine(parent, rail.x1, rail.y, rail.x2, rail.y);
    line.setAttribute('stroke-width', rail.kind === 'ground' ? 2 : 1.8);

    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    label.setAttribute('x', rail.x1 + 4);
    label.setAttribute('y', rail.y - 8);
    label.setAttribute('font-size', 12);
    label.setAttribute('font-weight', '600');
    label.textContent = rail.kind === 'ground' ? '0 / GND' : rail.nodeId;
    parent.appendChild(label);
  });
}

function drawSchematicTwoTerminal(parent, component, drawer) {
  const placement = window.SpiceSchematicRouting.twoTerminalPlacement(
    component,
    nodePositions,
    schematicRails,
    components,
    { halfLength: 45 }
  );
  if (!placement) return;

  const approach = placement.orientation === 'horizontal' ? 'horizontal' : 'vertical';
  drawPolyline(parent, window.SpiceSchematicRouting.orthogonalPoints(placement.nodePoint1, placement.terminal1, approach));
  drawPolyline(parent, window.SpiceSchematicRouting.orthogonalPoints(placement.nodePoint2, placement.terminal2, approach));
  if (placement.nodePoint1 && placement.nodePoint1.rail) drawJunctionDot(parent, placement.nodePoint1);
  if (placement.nodePoint2 && placement.nodePoint2.rail) drawJunctionDot(parent, placement.nodePoint2);
  drawer(parent, placement.terminal1, placement.terminal2, component.id, component.value);
}

function drawSchematicSource(parent, component, drawer) {
  const placement = window.SpiceSchematicRouting.twoTerminalPlacement(
    component,
    nodePositions,
    schematicRails,
    components,
    { orientation: 'vertical', halfLength: 16, parallelSpacing: 46 }
  );
  if (!placement) return;

  drawPolyline(parent, window.SpiceSchematicRouting.orthogonalPoints(placement.nodePoint1, placement.terminal1, 'vertical'));
  drawPolyline(parent, window.SpiceSchematicRouting.orthogonalPoints(placement.nodePoint2, placement.terminal2, 'vertical'));
  if (placement.nodePoint1 && placement.nodePoint1.rail) drawJunctionDot(parent, placement.nodePoint1);
  if (placement.nodePoint2 && placement.nodePoint2.rail) drawJunctionDot(parent, placement.nodePoint2);
  drawer(parent, placement.center.x, placement.center.y, component.id, component.value,
    sourceDirection(placement.terminal1, placement.terminal2));
}

function multiTerminalOffset(component) {
  const candidates = components.filter(candidate => {
    if (candidate.type !== component.type) return false;
    const a = Object.values(candidate.pins || {}).map(String).sort().join('|');
    const b = Object.values(component.pins || {}).map(String).sort().join('|');
    return a === b;
  });
  const index = Math.max(0, candidates.indexOf(component));
  return (index - (candidates.length - 1) / 2) * 62;
}

function drawSchematicBJT(parent, component) {
  const center = window.SpiceSchematicRouting.multiTerminalCenter(component, nodePositions, schematicRails);
  center.y += multiTerminalOffset(component);
  const pins = component.pins || {};
  const anchors = getBjtAnchors(center.x, center.y);
  drawSchematicWire(parent, pins.B, anchors.B, 'horizontal');
  drawSchematicWire(parent, pins.C, anchors.C, 'vertical');
  drawSchematicWire(parent, pins.E, anchors.E, 'vertical');
  if (pins.S) drawSchematicWire(parent, pins.S, anchors.S, 'vertical');
  drawBJTTransistor(parent, center.x, center.y, component.id, component.value, component.subtype);
}

function drawSchematicMOS(parent, component) {
  const center = window.SpiceSchematicRouting.multiTerminalCenter(component, nodePositions, schematicRails);
  center.y += multiTerminalOffset(component);
  const pins = component.pins || {};
  const anchors = getMosfetAnchors(center.x, center.y);
  drawSchematicWire(parent, pins.G, anchors.G, 'horizontal');
  drawSchematicWire(parent, pins.D, anchors.D, 'vertical');
  drawSchematicWire(parent, pins.S, anchors.S, 'vertical');
  drawSchematicWire(parent, pins.B, anchors.B, 'horizontal');
  drawMOSFETTransistor(parent, center.x, center.y, component.id, component.value, component.subtype);
}

function drawSchematicGeneric(parent, component) {
  const placement = window.SpiceSchematicRouting.twoTerminalPlacement(
    component,
    nodePositions,
    schematicRails,
    components,
    { halfLength: 34 }
  );
  if (!placement) return;
  const approach = placement.orientation === 'horizontal' ? 'horizontal' : 'vertical';
  drawPolyline(parent, window.SpiceSchematicRouting.orthogonalPoints(placement.nodePoint1, placement.terminal1, approach));
  drawPolyline(parent, window.SpiceSchematicRouting.orthogonalPoints(placement.nodePoint2, placement.terminal2, approach));
  drawLine(parent, placement.terminal1.x, placement.terminal1.y, placement.terminal2.x, placement.terminal2.y);
  drawText(parent, placement.center.x, placement.center.y - 10, `${component.id}: ${component.value || ''}`);
}

function drawSchematicComponent(parent, component) {
  switch (component.type) {
    case 'R':
      drawSchematicTwoTerminal(parent, component, drawResistor);
      break;
    case 'C':
      drawSchematicTwoTerminal(parent, component, drawCapacitor);
      break;
    case 'L':
      drawSchematicTwoTerminal(parent, component, drawInductor);
      break;
    case 'D':
      drawSchematicTwoTerminal(parent, component, drawDiode);
      break;
    case 'V':
      drawSchematicSource(parent, component, drawVoltageSource);
      break;
    case 'I':
      drawSchematicSource(parent, component, drawCurrentSource);
      break;
    case 'Q':
      drawSchematicBJT(parent, component);
      break;
    case 'M':
      drawSchematicMOS(parent, component);
      break;
    default:
      drawSchematicGeneric(parent, component);
  }
}

function drawGraphComponent(parent, component) {
  const pos1 = nodePositions[component.node1];
  const pos2 = nodePositions[component.node2];

  switch (component.type) {
    case 'R':
      if (pos1 && pos2) drawResistor(parent, pos1, pos2, component.id, component.value);
      break;
    case 'C':
      if (pos1 && pos2) drawCapacitor(parent, pos1, pos2, component.id, component.value);
      break;
    case 'L':
      if (pos1 && pos2) drawInductor(parent, pos1, pos2, component.id, component.value);
      break;
    case 'D':
      if (pos1 && pos2) drawDiode(parent, pos1, pos2, component.id, component.value);
      break;
    case 'V':
      drawTwoTerminalSource(parent, component, drawVoltageSource);
      break;
    case 'I':
      drawTwoTerminalSource(parent, component, drawCurrentSource);
      break;
    case 'Q': {
      const pinNodes = component.pins || {};
      const center = averagePositions([
        nodePositions[pinNodes.B],
        nodePositions[pinNodes.C],
        nodePositions[pinNodes.E]
      ]);
      if (!center) break;
      const anchors = getBjtAnchors(center.x, center.y);
      connectNodeToAnchor(parent, pinNodes.B, anchors.B);
      connectNodeToAnchor(parent, pinNodes.C, anchors.C);
      connectNodeToAnchor(parent, pinNodes.E, anchors.E);
      if (pinNodes.S) connectNodeToAnchor(parent, pinNodes.S, anchors.S);
      drawBJTTransistor(parent, center.x, center.y, component.id, component.value, component.subtype);
      break;
    }
    case 'M': {
      const pinNodes = component.pins || {};
      const center = averagePositions([
        nodePositions[pinNodes.G],
        nodePositions[pinNodes.D],
        nodePositions[pinNodes.S],
        nodePositions[pinNodes.B]
      ]);
      if (!center) break;
      const anchors = getMosfetAnchors(center.x, center.y);
      connectNodeToAnchor(parent, pinNodes.G, anchors.G);
      connectNodeToAnchor(parent, pinNodes.D, anchors.D);
      connectNodeToAnchor(parent, pinNodes.S, anchors.S);
      connectNodeToAnchor(parent, pinNodes.B, anchors.B);
      drawMOSFETTransistor(parent, center.x, center.y, component.id, component.value, component.subtype);
      break;
    }
    default:
      if (pos1 && pos2) {
        drawLine(parent, pos1.x, pos1.y, pos2.x, pos2.y);
        drawText(parent, (pos1.x + pos2.x) / 2, (pos1.y + pos2.y) / 2 - 10, `${component.id}: ${component.value || ''}`);
      }
  }
}

function drawGrid(parent) {
  if (currentLayoutType !== 'grid') return;
  const gridSize = parseInt(document.getElementById('grid-size').value, 10);
  const width = parseFloat(svgElement.getAttribute('width')) || DEFAULT_VIEWPORT.width;
  const height = parseFloat(svgElement.getAttribute('height')) || DEFAULT_VIEWPORT.height;

  for (let y = 0; y <= height; y += gridSize) {
    const line = drawLine(parent, 0, y, width, y);
    line.setAttribute('stroke', '#e5e7eb');
    line.setAttribute('stroke-width', 1);
  }
  for (let x = 0; x <= width; x += gridSize) {
    const line = drawLine(parent, x, 0, x, height);
    line.setAttribute('stroke', '#e5e7eb');
    line.setAttribute('stroke-width', 1);
  }
}

function drawNodes(parent) {
  Object.keys(nodes).forEach(nodeId => {
    const pos = nodePositions[nodeId];
    if (!pos) return;
    if (currentLayoutType === 'schematic' && schematicRails[nodeId]) return;

    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', pos.x);
    circle.setAttribute('cy', pos.y);
    circle.setAttribute('r', currentLayoutType === 'schematic' ? 4 : 5);
    circle.setAttribute('fill', currentLayoutType === 'schematic' || nodeId === '0' ? 'black' : 'white');
    circle.setAttribute('stroke', 'black');
    circle.setAttribute('stroke-width', 1.5);
    if (currentLayoutType === 'manual') {
      circle.setAttribute('class', 'node-handle');
      circle.setAttribute('data-node-id', nodeId);
    }
    parent.appendChild(circle);

    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', pos.x);
    text.setAttribute('y', pos.y - 10);
    text.setAttribute('font-size', 12);
    text.setAttribute('text-anchor', 'middle');
    text.textContent = nodeId;
    parent.appendChild(text);
  });
}

function drawCircuit() {
  if (!svgElement) return;
  svgElement.innerHTML = '';

  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  group.setAttribute('transform', `translate(${pan.x},${pan.y}) scale(${zoom})`);
  svgElement.appendChild(group);

  drawGrid(group);
  if (currentLayoutType === 'schematic') drawSchematicRails(group);

  components.forEach(component => {
    if (currentLayoutType === 'schematic') drawSchematicComponent(group, component);
    else drawGraphComponent(group, component);
  });

  drawNodes(group);
}

document.addEventListener('DOMContentLoaded', () => {
  svgElement = document.getElementById('circuit-svg');

  const parseButton = document.getElementById('parse-button');
  const exportSvgButton = document.getElementById('export-svg-button');
  const exportPngButton = document.getElementById('export-png-button');
  const resetPositionsButton = document.getElementById('reset-positions-button');
  const zoomInButton = document.getElementById('zoom-in');
  const zoomOutButton = document.getElementById('zoom-out');
  const resetViewButton = document.getElementById('reset-view');
  const layoutTypeSelect = document.getElementById('layout-type');
  const librarySelect = document.getElementById('library-select');
  const libraryTypeSelect = document.getElementById('library-type');
  const forceParamsDiv = document.getElementById('force-params');
  const gridParamsDiv = document.getElementById('grid-params');
  const dragInstruction = document.getElementById('drag-instruction');
  const manualLayoutTools = document.getElementById('manual-layout-tools');

  currentLayoutType = layoutTypeSelect.value;
  currentLibraryType = libraryTypeSelect.value;

  parseButton.addEventListener('click', parseSpiceCode);
  exportSvgButton.addEventListener('click', exportSVG);
  exportPngButton.addEventListener('click', exportPNG);
  resetPositionsButton.addEventListener('click', resetPositions);
  zoomInButton.addEventListener('click', () => updateZoom(Math.min(3, zoom + 0.1)));
  zoomOutButton.addEventListener('click', () => updateZoom(Math.max(0.5, zoom - 0.1)));
  resetViewButton.addEventListener('click', resetView);
  svgElement.addEventListener('wheel', handleWheel, { passive: false });
  svgElement.addEventListener('mousedown', handleSvgMouseDown);
  window.addEventListener('mousemove', handleMouseMove);
  window.addEventListener('mouseup', handleMouseUp);

  layoutTypeSelect.addEventListener('change', () => {
    currentLayoutType = layoutTypeSelect.value;
    forceParamsDiv.classList.toggle('active', currentLayoutType === 'force');
    gridParamsDiv.classList.toggle('active', currentLayoutType === 'grid');
    librarySelect.classList.toggle('active', currentLayoutType === 'library');
    manualLayoutTools.style.display = currentLayoutType === 'manual' ? 'block' : 'none';
    dragInstruction.style.display = currentLayoutType === 'manual' && components.length > 0 ? 'block' : 'none';
    if (components.length > 0) generateLayout();
  });

  libraryTypeSelect.addEventListener('change', () => {
    currentLibraryType = libraryTypeSelect.value;
    if (components.length > 0 && currentLayoutType === 'library') generateLayout();
  });

  const reactiveControls = [
    ['k-value', 'k-display', value => value, 'force'],
    ['repulsion-value', 'repulsion-display', value => value, 'force'],
    ['iterations-value', 'iterations-display', value => value, 'force'],
    ['grid-size', 'grid-size-display', value => `${value}px`, 'grid'],
    ['grid-rows', 'grid-rows-display', value => value, 'grid'],
    ['grid-cols', 'grid-cols-display', value => value, 'grid']
  ];

  reactiveControls.forEach(([inputId, outputId, formatter, layoutType]) => {
    const input = document.getElementById(inputId);
    const output = document.getElementById(outputId);
    input.addEventListener('input', () => {
      output.textContent = formatter(input.value);
      if (components.length > 0 && currentLayoutType === layoutType) generateLayout();
    });
  });

  const arrangeCircleButton = document.getElementById('arrange-circle');
  const arrangeHorizontalButton = document.getElementById('arrange-horizontal');
  const arrangeVerticalButton = document.getElementById('arrange-vertical');

  arrangeCircleButton.addEventListener('click', () => {
    if (currentLayoutType === 'manual' && components.length > 0) arrangeNodesInCircle();
  });
  arrangeHorizontalButton.addEventListener('click', () => {
    if (currentLayoutType === 'manual' && components.length > 0) arrangeNodesHorizontally();
  });
  arrangeVerticalButton.addEventListener('click', () => {
    if (currentLayoutType === 'manual' && components.length > 0) arrangeNodesVertically();
  });
});

