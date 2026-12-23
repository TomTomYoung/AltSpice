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

function displayError(message) {
  ui('error').hidden = false;
  ui('error').textContent = message;
}

function clearSchematic() {
  for (const key of ['lastSchematicLayout', 'lastSchematicGeometry', 'lastSchematicRoutingStats', 'lastSchematicTrunks']) {
    window[key] = null;
  }
  schematicRails = {};
  ui('routing-warning').hidden = true;
}

function parseSpiceCode() {
  const input = ui('spice-code').value;
  if (!replaceDrawing(input)) return;
  if (input !== inputSnapshot) clearMoves();
  ui('error').hidden = true;
  let result;
  try {
    result = SpiceParser.parseSpiceNetlist(input);
    window.lastSpiceParseResult = result;
    if (!result.components.some(c => c.type === 'X' && c.resolved)) ui('expand').checked = false;
    const view = ui('expand').checked ? result.elaboration : result;
    if (!view.components.length) throw new Error('描画できる部品がありません。ネットリストを確認してください。');
    components = view.components;
    nodes = view.nodes;
    inputSnapshot = input;
    nodePositions = {};
    ui('circuit-placeholder').hidden = true;
    svgElement.style.display = 'block';
    updateLists();
    generateLayout();
    if (!result.warnings.length && !ui('issues').hidden) showPanel('parts');
  } catch (error) {
    inputSnapshot = null;
    window.lastSpiceParseResult = null;
    layoutRevision++;
    components = [];
    nodes = {};
    nodePositions = {};
    clearSchematic();
    updateLists();
    selectItem(null);
    svgElement.replaceChildren();
    svgElement.style.display = 'none';
    ui('circuit-placeholder').hidden = false;
    displayError(error.message);
    updateDiagnostics([...(result?.warnings || []), {
      code: '解析エラー', lineNumber: error.lineNumber, message: error.message
    }]);
    showPanel('issues');
  }
}

let layoutRevision = 0;
const libraries = {
  d3: ['d3', 'https://d3js.org/d3.v7.min.js'],
  dagre: ['dagre', 'https://cdnjs.cloudflare.com/ajax/libs/dagre/0.8.5/dagre.min.js'],
  elk: ['ELK', 'https://cdn.jsdelivr.net/npm/elkjs@0.8.2/lib/elk.bundled.js']
};
const libraryLoads = new Map();

function requestLibrary(key, revision) {
  const [globalName, url] = libraries[key];
  if (window[globalName]) return generateLibraryLayout(key);
  const note = ui('library-note');
  note.hidden = false;
  note.textContent = '外部ライブラリを読み込んでいます。';
  if (!libraryLoads.has(key)) {
    libraryLoads.set(key, new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.onload = () => window[globalName] ? resolve() : reject();
      script.onerror = reject;
      document.head.appendChild(script);
    }));
  }
  libraryLoads.get(key).then(() => {
    if (revision !== layoutRevision) return;
    note.hidden = true;
    generateLibraryLayout(key);
  }).catch(() => {
    libraryLoads.delete(key);
    if (revision !== layoutRevision) return;
    note.textContent = '外部ライブラリを利用できないため、内蔵の力指向配置を表示しています。';
    generateForceLayout();
  });
}

function generateSchematicLayout() {
  if (!window.SpiceSchematic || typeof window.SpiceSchematic.computeLayout !== 'function') {
    throw new Error('schematic layout engine is not loaded');
  }

  const layout = window.SpiceSchematic.computeLayout(components, nodes, {
    minWidth: DEFAULT_VIEWPORT.width,
    minHeight: DEFAULT_VIEWPORT.height, columnGap: 272
  });

  nodePositions = layout.positions;
  schematicRails = layout.rails;
  svgElement.setAttribute('width', layout.width);
  svgElement.setAttribute('height', layout.height);
  layout.moves = partMoves;
  window.lastSchematicLayout = layout;
  drawCircuit();
}

function generateLayout() {
  updateMoveButtons();
  layoutRevision++;
  clearSchematic();
  ui('library-note').hidden = true;
  ui('drag-instruction').hidden = currentLayoutType !== 'manual';
  ui('drag-instruction').style.display = '';
  document.querySelector('.legend').hidden = currentLayoutType !== 'schematic';
  svgElement.replaceChildren();
  selectItem(null);
  ui('export-svg-button').disabled = ui('export-png-button').disabled = true;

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
      setDefaultViewport();
      requestLibrary(currentLibraryType, layoutRevision);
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
  clearMoves();
  if (currentLayoutType === 'manual') {
    setDefaultViewport();
    initializePositions();
    drawCircuit();
    return;
  }
  generateLayout();
}

function updateViewTransform() {
  const group = svgElement.firstElementChild;
  if (group) group.setAttribute('transform', `translate(${pan.x},${pan.y}) scale(${zoom})`);
  ui('zoom-level').textContent = Math.round(zoom * 100) + '%';
}

function updateZoom(newZoom, x, y) {
  const rect = svgElement.getBoundingClientRect();
  x ??= rect.width / 2;
  y ??= rect.height / 2;
  const level = Math.min(8, Math.max(0.01, newZoom));
  pan = { x: x - (x - pan.x) * level / zoom, y: y - (y - pan.y) * level / zoom };
  zoom = level;
  updateViewTransform();
}

// Chromium rounds glyph metrics differently at different scales. Cache
// the untransformed bounds for fitting and both export formats.
let contentBounds = null;
function bounds() {
  if (contentBounds) return contentBounds;
  const group = svgElement.firstElementChild;
  if (group?.getBBox) {
    const box = group.getBBox();
    if (box.width && box.height) return box;
  }
  return { x: 0, y: 0, ...getLayoutViewport() };
}

function resetView() {
  if (!svgElement?.firstElementChild) return;
  const rect = svgElement.getBoundingClientRect();
  const box = bounds();
  zoom = 1;
  pan = { x: 0, y: 0 };
  if (rect.width && rect.height) {
    zoom = Math.max(0.01, Math.min(1.9, (rect.width - 54) / box.width, (rect.height - 110) / box.height));
    pan.x = (rect.width - box.width * zoom) / 2 - box.x * zoom;
    pan.y = (rect.height - 48 - box.height * zoom) / 2 - box.y * zoom;
  }
  updateViewTransform();
}

function handleWheel(event) {
  event.preventDefault();
  const rect = svgElement.getBoundingClientRect();
  updateZoom(zoom * Math.exp(-event.deltaY * 0.0015), event.clientX - rect.left, event.clientY - rect.top);
}

function saveBlob(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

// Derive the export from content bounds, independently of CSS size, pan,
// magnification, active highlights or the screen's floating controls.
function exportDrawing() {
  const box = bounds(), pad = 28;
  const width = Math.ceil(box.width + pad * 2), height = Math.ceil(box.height + pad * 2);
  const copy = createSvgElement('svg', { width, height, viewBox: [box.x - pad, box.y - pad, width, height].join(' ') });
  const group = svgElement.firstElementChild.cloneNode(true);
  group.removeAttribute('transform');
  group.querySelectorAll('.hot,.muted').forEach(el => el.classList.remove('hot', 'muted'));
  group.querySelectorAll('.part-target, .move-preview').forEach(el => el.remove());
  group.querySelectorAll('[data-mark]').forEach(el => el.removeAttribute('transform'));
  copy.appendChild(group);
  const blob = new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml;charset=utf-8' });
  return { width, height, blob };
}

function exportSVG() {
  saveBlob(exportDrawing().blob, sourceName + '.svg');
}

async function exportPNG() {
  const { width, height, blob } = exportDrawing();
  const filename = sourceName + '.png';
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    const scale = Math.min(2, 8192 / Math.max(width, height), Math.sqrt(24000000 / (width * height)));
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    const context = canvas.getContext('2d');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!png) throw new Error('PNG');
    saveBlob(png, filename);
  } catch {
    displayError('PNG に変換できませんでした。SVG 保存をお試しください。');
  } finally {
    URL.revokeObjectURL(url);
  }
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
  moved = false;
  dragStart = { x: event.clientX, y: event.clientY };
  if (startMarkMove(event) || startPartMove(event)) return;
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
}

function handleMouseMove(event) {
  if (!isDragging && !draggedNode && !partGesture && !markDrag) return;
  if (!moved && Math.hypot(event.clientX - dragStart.x, event.clientY - dragStart.y) < 3) return;
  moved = true;
  if (markDrag) return previewMarkMove(event);
  if (partGesture) return previewPartMove(event);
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

function handleMouseUp(event) {
  endMarkMove(event);
  endPartMove(event);
  draggedNode = null;
  isDragging = false;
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

function drawGraphComponent(parent, component) {
  if (component.type === 'X') return drawGraphSubcircuit(parent, component);
  if (isDependentSource(component)) return drawControlledGraphSource(parent, component);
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
    circle.setAttribute('data-net', nodeId);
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
  svgElement.appendChild(group);

  if (currentLayoutType === 'schematic') {
    renderSchematic(group, components, window.lastSchematicLayout);
    drawMarks(group);
  } else {
    document.getElementById('routing-warning').hidden = true;
    drawGrid(group);
    components.forEach(c => {
      const part = createSvgElement('g', { 'data-component': c.id });
      group.appendChild(part);
      drawGraphComponent(part, c);
    });
    drawNodes(group);
  }
  contentBounds = null;
  contentBounds = bounds();
  if (draggedNode) updateViewTransform();
  else {
    resetView();
    selectItem(null);
    updateDiagnostics(window.lastSpiceParseResult?.warnings || []);
  }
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
  zoomInButton.addEventListener('click', () => updateZoom(zoom * 1.1));
  zoomOutButton.addEventListener('click', () => updateZoom(zoom / 1.1));
  resetViewButton.addEventListener('click', resetView);
  svgElement.addEventListener('wheel', handleWheel, { passive: false });
  ui('zoom-level').addEventListener('click', () => updateZoom(1));
  const pointer = window.PointerEvent;
  svgElement.addEventListener(pointer ? 'pointerdown' : 'mousedown', handleSvgMouseDown);
  window.addEventListener(pointer ? 'pointermove' : 'mousemove', handleMouseMove);
  window.addEventListener(pointer ? 'pointerup' : 'mouseup', handleMouseUp);
  window.addEventListener('pointercancel', handleMouseUp);
  window.addEventListener('blur', handleMouseUp);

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
  setupWorkbench();
}, { once: true });
