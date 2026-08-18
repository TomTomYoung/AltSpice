'use strict';

let components = [];
let nodes = {};
let nodePositions = {};
let zoom = 1;
let pan = { x: 0, y: 0 };
let isDragging = false;
let dragStart = { x: 0, y: 0 };
let draggedNode = null;
let currentLayoutType = 'force';
let currentLibraryType = 'd3';
let svgElement = null;

const DEFAULT_VIEWPORT = { width: 600, height: 400 };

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

function generateLayout() {
  switch (currentLayoutType) {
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
      setDefaultViewport();
      generateForceLayout();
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

  if (nodes['0']) {
    nodePositions['0'] = { x: centerX, y: height - 45 };
  }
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

function updateZoom(newZoom) {
  zoom = newZoom;
  document.getElementById('zoom-level').textContent = `ズーム: ${zoom.toFixed(1)}x`;
  drawCircuit();
}

function resetView() {
  zoom = 1;
  pan = { x: 0, y: 0 };
  document.getElementById('zoom-level').textContent = 'ズーム: 1.0x';
  drawCircuit();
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
  drawCircuit();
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

function drawTwoTerminalSource(group, component, drawer) {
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

  drawLine(group, pos1.x, pos1.y, midX - ux * 16, midY - uy * 16);
  drawLine(group, midX + ux * 16, midY + uy * 16, pos2.x, pos2.y);
  drawer(group, midX, midY, component.id, component.value);
}

function drawCircuit() {
  if (!svgElement) return;
  svgElement.innerHTML = '';

  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  group.setAttribute('transform', `translate(${pan.x},${pan.y}) scale(${zoom})`);
  svgElement.appendChild(group);

  if (currentLayoutType === 'grid') {
    const gridSize = parseInt(document.getElementById('grid-size').value, 10);
    const width = parseFloat(svgElement.getAttribute('width')) || DEFAULT_VIEWPORT.width;
    const height = parseFloat(svgElement.getAttribute('height')) || DEFAULT_VIEWPORT.height;

    for (let y = 0; y <= height; y += gridSize) {
      const line = drawLine(group, 0, y, width, y);
      line.setAttribute('stroke', '#e5e7eb');
      line.setAttribute('stroke-width', 1);
    }
    for (let x = 0; x <= width; x += gridSize) {
      const line = drawLine(group, x, 0, x, height);
      line.setAttribute('stroke', '#e5e7eb');
      line.setAttribute('stroke-width', 1);
    }
  }

  components.forEach(component => {
    const pos1 = nodePositions[component.node1];
    const pos2 = nodePositions[component.node2];

    switch (component.type) {
      case 'R':
        if (pos1 && pos2) drawResistor(group, pos1, pos2, component.id, component.value);
        break;
      case 'C':
        if (pos1 && pos2) drawCapacitor(group, pos1, pos2, component.id, component.value);
        break;
      case 'L':
        if (pos1 && pos2) drawInductor(group, pos1, pos2, component.id, component.value);
        break;
      case 'D':
        if (pos1 && pos2) drawDiode(group, pos1, pos2, component.id, component.value);
        break;
      case 'V':
        drawTwoTerminalSource(group, component, drawVoltageSource);
        break;
      case 'I':
        drawTwoTerminalSource(group, component, drawCurrentSource);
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
        connectNodeToAnchor(group, pinNodes.B, anchors.B);
        connectNodeToAnchor(group, pinNodes.C, anchors.C);
        connectNodeToAnchor(group, pinNodes.E, anchors.E);
        if (pinNodes.S) connectNodeToAnchor(group, pinNodes.S, anchors.S);
        drawBJTTransistor(group, center.x, center.y, component.id, component.value, component.subtype);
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
        connectNodeToAnchor(group, pinNodes.G, anchors.G);
        connectNodeToAnchor(group, pinNodes.D, anchors.D);
        connectNodeToAnchor(group, pinNodes.S, anchors.S);
        connectNodeToAnchor(group, pinNodes.B, anchors.B);
        drawMOSFETTransistor(group, center.x, center.y, component.id, component.value, component.subtype);
        break;
      }
      default:
        if (pos1 && pos2) {
          drawLine(group, pos1.x, pos1.y, pos2.x, pos2.y);
          drawText(group, (pos1.x + pos2.x) / 2, (pos1.y + pos2.y) / 2 - 10, `${component.id}: ${component.value || ''}`);
        }
    }
  });

  Object.keys(nodes).forEach(nodeId => {
    const pos = nodePositions[nodeId];
    if (!pos) return;

    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', pos.x);
    circle.setAttribute('cy', pos.y);
    circle.setAttribute('r', 5);
    circle.setAttribute('fill', nodeId === '0' ? 'black' : 'white');
    circle.setAttribute('stroke', 'black');
    circle.setAttribute('stroke-width', 1.5);
    if (currentLayoutType === 'manual') {
      circle.setAttribute('class', 'node-handle');
      circle.setAttribute('data-node-id', nodeId);
    }
    group.appendChild(circle);

    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', pos.x);
    text.setAttribute('y', pos.y - 10);
    text.setAttribute('font-size', 12);
    text.setAttribute('text-anchor', 'middle');
    text.textContent = nodeId;
    group.appendChild(text);
  });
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
