'use strict';

// Parser/model compatibility bridge.
// Legacy 4.0 drawing/layout code still consumes components/nodes globals;
// this bridge replaces only parsing/table/reset behavior while those layers
// are migrated incrementally.

parseSpiceCode = function parseSpiceCodeWithNormalizedParser() {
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

    const parseResult = window.SpiceParser.parseSpiceNetlist(spiceCodeTextarea.value);

    components = parseResult.components;
    nodes = parseResult.nodes;
    window.lastSpiceParseResult = parseResult;

    if (parseResult.warnings.length > 0) {
      console.warn('SPICE parse warnings:', parseResult.warnings);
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
  } catch (err) {
    components = [];
    nodes = {};
    errorDisplay.textContent = 'SPICEコードの解析中にエラーが発生しました: ' + err.message;
    errorDisplay.style.display = 'block';
    console.error(err);
  }
};

updateComponentsTable = function updateComponentsTableFromModel() {
  const componentsTableBody = document.getElementById('components-table-body');
  componentsTableBody.innerHTML = '';

  components.forEach(comp => {
    const row = document.createElement('tr');

    const nameCell = document.createElement('td');
    nameCell.textContent = comp.id;

    const typeCell = document.createElement('td');
    typeCell.textContent = comp.subtype ? `${comp.type} (${comp.subtype})` : comp.type;

    const connectionCell = document.createElement('td');
    if (comp.pins && Object.keys(comp.pins).length > 0) {
      connectionCell.textContent = Object.entries(comp.pins)
        .map(([pin, nodeId]) => `${pin}:${nodeId}`)
        .join(', ');
    } else {
      connectionCell.textContent = `${comp.node1 || '?'} → ${comp.node2 || '?'}`;
    }

    const valueCell = document.createElement('td');
    const parameterText = Array.isArray(comp.parameters) && comp.parameters.length > 0
      ? ` ${comp.parameters.join(' ')}`
      : '';
    valueCell.textContent = `${comp.value || ''}${parameterText}`.trim();

    row.appendChild(nameCell);
    row.appendChild(typeCell);
    row.appendChild(connectionCell);
    row.appendChild(valueCell);
    componentsTableBody.appendChild(row);
  });
};

resetPositions = function resetPositionsForCurrentLayout() {
  if (currentLayoutType === 'manual') {
    nodePositions = {};
    setupManualLayout();
    drawCircuit();
    return;
  }

  generateLayout();
};
