(function (root) {
  'use strict';

  function unique(values) {
    return [...new Set((values || []).filter(value => value !== null && value !== undefined && value !== '').map(String))];
  }

  function componentNodeIds(component) {
    if (root.SpiceGraph && typeof root.SpiceGraph.getComponentNodeIds === 'function') {
      return root.SpiceGraph.getComponentNodeIds(component);
    }
    return unique(Object.values((component && component.pins) || {}));
  }

  function adjacencyMap(components, nodeIds) {
    const adjacency = {};
    nodeIds.forEach(nodeId => { adjacency[nodeId] = new Set(); });

    (components || []).forEach(component => {
      const ids = componentNodeIds(component);
      if (ids.length < 2) return;
      const hub = component.node1 !== undefined && ids.includes(String(component.node1))
        ? String(component.node1)
        : ids[0];
      ids.forEach(nodeId => {
        if (nodeId === hub) return;
        if (!adjacency[hub]) adjacency[hub] = new Set();
        if (!adjacency[nodeId]) adjacency[nodeId] = new Set();
        adjacency[hub].add(nodeId);
        adjacency[nodeId].add(hub);
      });
    });

    return adjacency;
  }

  function sourcePositiveNode(component) {
    if (!component || (component.type !== 'V' && component.type !== 'I')) return null;
    const pins = component.pins || {};
    return String(pins['+'] !== undefined ? pins['+'] : component.node1 || '');
  }

  function sourceNegativeNode(component) {
    if (!component || (component.type !== 'V' && component.type !== 'I')) return null;
    const pins = component.pins || {};
    return String(pins['-'] !== undefined ? pins['-'] : component.node2 || '');
  }

  function isDcPowerSource(component) {
    if (!component || component.type !== 'V') return false;
    if (sourceNegativeNode(component) !== '0') return false;
    const expression = String(component.sourceExpression || component.value || '').trim();
    if (!expression) return false;
    if (/^(SIN|PULSE|PWL|SFFM|AM|EXP|AC)\b/i.test(expression)) return false;
    return /^DC\b/i.test(expression) || /^[+-]?(?:\d|\.\d)/.test(expression);
  }

  function classifyPowerNodes(components) {
    const result = [];
    (components || []).forEach(component => {
      if (!isDcPowerSource(component)) return;
      const positive = sourcePositiveNode(component);
      if (positive && positive !== '0') result.push(positive);
    });
    return unique(result);
  }

  function chooseRoots(components, nodes, powerNodes, adjacency) {
    const nodeIds = Object.keys(nodes || {}).filter(nodeId => nodeId !== '0');
    const roots = [];

    (components || []).forEach(component => {
      if (component.type !== 'V' && component.type !== 'I') return;
      const positive = sourcePositiveNode(component);
      if (positive && positive !== '0') roots.push(positive);
    });

    powerNodes.forEach(nodeId => roots.push(nodeId));
    const deduped = unique(roots).filter(nodeId => nodeIds.includes(nodeId));
    if (deduped.length > 0) return deduped;

    const candidates = [...nodeIds].sort((a, b) => {
      const degreeB = adjacency[b] ? adjacency[b].size : 0;
      const degreeA = adjacency[a] ? adjacency[a].size : 0;
      return degreeB - degreeA || a.localeCompare(b);
    });
    return candidates.length > 0 ? [candidates[0]] : [];
  }

  function assignLevels(components, nodes, powerNodes) {
    const nodeIds = Object.keys(nodes || {}).filter(nodeId => nodeId !== '0');
    const adjacency = adjacencyMap(components, nodeIds);
    const roots = chooseRoots(components, nodes, powerNodes, adjacency);
    const levels = {};
    const queue = roots.map(nodeId => ({ nodeId, level: 0 }));

    while (queue.length > 0) {
      const current = queue.shift();
      if (current.nodeId === '0') continue;
      if (levels[current.nodeId] !== undefined && levels[current.nodeId] <= current.level) continue;
      levels[current.nodeId] = current.level;

      const neighbors = adjacency[current.nodeId] ? [...adjacency[current.nodeId]] : [];
      neighbors.forEach(neighbor => {
        if (neighbor !== '0') queue.push({ nodeId: neighbor, level: current.level + 1 });
      });
    }

    let islandBase = Object.keys(levels).length > 0
      ? Math.max(...Object.values(levels)) + 1
      : 0;

    nodeIds.forEach(nodeId => {
      if (levels[nodeId] !== undefined) return;
      const islandQueue = [{ nodeId, level: islandBase }];
      let islandMax = islandBase;
      while (islandQueue.length > 0) {
        const current = islandQueue.shift();
        if (current.nodeId === '0' || levels[current.nodeId] !== undefined) continue;
        levels[current.nodeId] = current.level;
        islandMax = Math.max(islandMax, current.level);
        const neighbors = adjacency[current.nodeId] ? [...adjacency[current.nodeId]] : [];
        neighbors.forEach(neighbor => {
          if (neighbor !== '0' && levels[neighbor] === undefined) {
            islandQueue.push({ nodeId: neighbor, level: current.level + 1 });
          }
        });
      }
      islandBase = islandMax + 1;
    });

    return { levels, roots, adjacency };
  }

  function computeLayout(components, nodes, options = {}) {
    const minWidth = options.minWidth || 760;
    const minHeight = options.minHeight || 520;
    const columnGap = options.columnGap || 180;
    const rowGap = options.rowGap || 105;
    const leftMargin = options.leftMargin || 100;
    const topBand = options.topBand || 115;
    const bottomBand = options.bottomBand || 95;

    const powerNodes = classifyPowerNodes(components);
    const { levels, roots, adjacency } = assignLevels(components, nodes, powerNodes);
    const ordinaryIds = Object.keys(nodes || {}).filter(nodeId => nodeId !== '0' && !powerNodes.includes(nodeId));
    const ordinaryLevels = ordinaryIds.map(nodeId => levels[nodeId] || 0);
    const maxLevel = ordinaryLevels.length > 0 ? Math.max(...ordinaryLevels) : 0;

    const byLevel = {};
    ordinaryIds.forEach(nodeId => {
      const level = levels[nodeId] || 0;
      if (!byLevel[level]) byLevel[level] = [];
      byLevel[level].push(nodeId);
    });

    Object.values(byLevel).forEach(ids => {
      ids.sort((a, b) => {
        const degreeA = adjacency[a] ? adjacency[a].size : 0;
        const degreeB = adjacency[b] ? adjacency[b].size : 0;
        return degreeB - degreeA || a.localeCompare(b);
      });
    });

    const maxRows = Math.max(1, ...Object.values(byLevel).map(ids => ids.length));
    const width = Math.max(minWidth, leftMargin * 2 + (maxLevel + 1) * columnGap);
    const availableTop = Math.max(topBand, 55 + powerNodes.length * 42 + 40);
    const height = Math.max(minHeight, availableTop + bottomBand + maxRows * rowGap);
    const positions = {};
    const rails = {};

    powerNodes.forEach((nodeId, index) => {
      const y = 48 + index * 42;
      rails[nodeId] = {
        nodeId,
        kind: 'power',
        orientation: 'horizontal',
        x1: 55,
        x2: width - 55,
        y
      };
      positions[nodeId] = { x: width / 2, y, rail: true };
    });

    if (nodes && nodes['0']) {
      const y = height - 48;
      rails['0'] = {
        nodeId: '0',
        kind: 'ground',
        orientation: 'horizontal',
        x1: 55,
        x2: width - 55,
        y
      };
      positions['0'] = { x: width / 2, y, rail: true, fixed: true };
    }

    Object.entries(byLevel).forEach(([levelText, ids]) => {
      const level = Number(levelText);
      const x = leftMargin + level * columnGap;
      const availableBottom = height - bottomBand;
      const span = Math.max(0, availableBottom - availableTop);

      ids.forEach((nodeId, index) => {
        const y = ids.length === 1
          ? availableTop + span / 2
          : availableTop + (span * index) / (ids.length - 1);
        positions[nodeId] = { x, y, level };
      });
    });

    return {
      width,
      height,
      positions,
      rails,
      powerNodes,
      levels,
      roots
    };
  }

  root.SpiceSchematic = {
    isDcPowerSource,
    classifyPowerNodes,
    assignLevels,
    computeLayout
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.SpiceSchematic;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

