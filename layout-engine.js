'use strict';

function getLayoutViewport() {
  const width = parseFloat(svgElement.getAttribute('width')) || 600;
  const height = parseFloat(svgElement.getAttribute('height')) || 400;
  return { width, height };
}

function clampNodePositions(width, height, margin = 40) {
  Object.values(nodePositions).forEach(pos => {
    pos.x = Math.max(margin, Math.min(width - margin, pos.x));
    pos.y = Math.max(margin, Math.min(height - margin, pos.y));
  });
}

function generateForceLayout() {
  nodePositions = {};
  const nodeIds = Object.keys(nodes);
  const nodeCount = nodeIds.length;
  const { width, height } = getLayoutViewport();
  const centerX = width / 2;
  const centerY = height / 2;

  const k = parseFloat(document.getElementById('k-value').value);
  const repulsion = parseFloat(document.getElementById('repulsion-value').value);
  const iterations = parseInt(document.getElementById('iterations-value').value, 10);
  const edges = SpiceGraph.getAllLayoutEdges(components);

  const nonGndIds = nodeIds.filter(id => id !== '0');
  const radius = Math.min(width, height) * 0.32;

  nonGndIds.forEach((nodeId, index) => {
    const angle = nonGndIds.length > 0 ? (2 * Math.PI * index) / nonGndIds.length : 0;
    nodePositions[nodeId] = {
      x: centerX + radius * Math.cos(angle),
      y: centerY + radius * Math.sin(angle),
      fixed: false
    };
  });

  if (nodes['0']) {
    nodePositions['0'] = { x: centerX, y: height - 45, fixed: true };
  }

  for (let iter = 0; iter < iterations; iter++) {
    const forces = {};
    nodeIds.forEach(nodeId => {
      forces[nodeId] = { fx: 0, fy: 0 };
    });

    for (let i = 0; i < nodeIds.length; i++) {
      for (let j = i + 1; j < nodeIds.length; j++) {
        const id1 = nodeIds[i];
        const id2 = nodeIds[j];
        const pos1 = nodePositions[id1];
        const pos2 = nodePositions[id2];
        if (!pos1 || !pos2) continue;

        let dx = pos1.x - pos2.x;
        let dy = pos1.y - pos2.y;
        let distance = Math.hypot(dx, dy);
        if (distance < 0.1) {
          dx = 0.1;
          dy = 0.1;
          distance = Math.hypot(dx, dy);
        }

        const force = repulsion / (distance * distance);
        const fx = force * dx / distance;
        const fy = force * dy / distance;
        forces[id1].fx += fx;
        forces[id1].fy += fy;
        forces[id2].fx -= fx;
        forces[id2].fy -= fy;
      }
    }

    edges.forEach(edge => {
      const pos1 = nodePositions[edge.source];
      const pos2 = nodePositions[edge.target];
      if (!pos1 || !pos2) return;

      const dx = pos1.x - pos2.x;
      const dy = pos1.y - pos2.y;
      const distance = Math.max(0.1, Math.hypot(dx, dy));
      const force = k * Math.log(distance / 100 + 1);
      const fx = force * dx / distance;
      const fy = force * dy / distance;

      forces[edge.source].fx -= fx;
      forces[edge.source].fy -= fy;
      forces[edge.target].fx += fx;
      forces[edge.target].fy += fy;
    });

    const margin = 45;
    nodeIds.forEach(nodeId => {
      const pos = nodePositions[nodeId];
      if (!pos || pos.fixed) return;

      if (pos.x < margin) forces[nodeId].fx += (margin - pos.x) * 0.2;
      if (pos.x > width - margin) forces[nodeId].fx -= (pos.x - width + margin) * 0.2;
      if (pos.y < margin) forces[nodeId].fy += (margin - pos.y) * 0.2;
      if (pos.y > height - margin) forces[nodeId].fy -= (pos.y - height + margin) * 0.2;

      const damping = 0.75 / Math.sqrt(iter + 1);
      pos.x += forces[nodeId].fx * damping;
      pos.y += forces[nodeId].fy * damping;
    });
  }

  clampNodePositions(width, height);
  drawCircuit();
}

function generateGridLayout() {
  nodePositions = {};

  const gridSize = parseInt(document.getElementById('grid-size').value, 10);
  const rows = parseInt(document.getElementById('grid-rows').value, 10);
  const cols = parseInt(document.getElementById('grid-cols').value, 10);
  const width = Math.max(600, cols * gridSize);
  const height = Math.max(400, rows * gridSize);

  svgElement.setAttribute('width', width);
  svgElement.setAttribute('height', height);

  const nodeIds = Object.keys(nodes);
  const startNodes = [];
  components.forEach(component => {
    if (component.type === 'V' && component.node1 && !startNodes.includes(component.node1)) {
      startNodes.push(component.node1);
    }
  });

  if (startNodes.length === 0) {
    const candidates = nodeIds.filter(id => id !== '0');
    candidates.sort((a, b) => (nodes[b].connections.length || 0) - (nodes[a].connections.length || 0));
    if (candidates[0]) startNodes.push(candidates[0]);
  }

  const levelByNode = {};
  const queue = startNodes.map(nodeId => ({ nodeId, level: 0 }));
  const visited = new Set();

  function traverseQueue() {
    while (queue.length > 0) {
      const { nodeId, level } = queue.shift();
      if (visited.has(nodeId)) continue;
      visited.add(nodeId);
      levelByNode[nodeId] = Math.min(level, Math.max(0, rows - 2));

      SpiceGraph.getAdjacentNodeIds(nodeId, components).forEach(adjacentId => {
        if (!visited.has(adjacentId) && adjacentId !== '0') {
          queue.push({ nodeId: adjacentId, level: level + 1 });
        }
      });
    }
  }

  traverseQueue();

  nodeIds.forEach(nodeId => {
    if (nodeId === '0' || visited.has(nodeId)) return;
    queue.push({ nodeId, level: 0 });
    traverseQueue();
  });

  if (nodes['0']) levelByNode['0'] = rows - 1;

  const nodesByLevel = {};
  Object.entries(levelByNode).forEach(([nodeId, level]) => {
    if (!nodesByLevel[level]) nodesByLevel[level] = [];
    nodesByLevel[level].push(nodeId);
  });

  Object.entries(nodesByLevel).forEach(([levelText, ids]) => {
    const level = Number(levelText);
    const spacing = width / (ids.length + 1);
    ids.forEach((nodeId, index) => {
      nodePositions[nodeId] = {
        x: spacing * (index + 1),
        y: Math.min(height - gridSize / 2, gridSize * (level + 0.5))
      };
    });
  });

  if (nodePositions['0']) {
    nodePositions['0'].x = width / 2;
    nodePositions['0'].y = height - gridSize / 2;
  }

  drawCircuit();
}

function generateLibraryLayout(libraryType) {
  switch (libraryType) {
    case 'd3':
      generateD3Layout();
      break;
    case 'dagre':
      generateDagreLayout();
      break;
    case 'elk':
      generateElkLayout();
      break;
    default:
      generateForceLayout();
  }
}

function generateD3Layout() {
  if (typeof d3 === 'undefined') {
    generateForceLayout();
    return;
  }

  const d3Nodes = Object.keys(nodes).map(id => ({ id }));
  const d3Links = SpiceGraph.getAllLayoutEdges(components).map(edge => ({
    source: edge.source,
    target: edge.target,
    component: edge.component
  }));
  const { width, height } = getLayoutViewport();

  const simulation = d3.forceSimulation(d3Nodes)
    .force('link', d3.forceLink(d3Links).id(d => d.id).distance(95))
    .force('charge', d3.forceManyBody().strength(-450))
    .force('center', d3.forceCenter(width / 2, height / 2))
    .force('collide', d3.forceCollide().radius(35))
    .stop();

  const gnd = d3Nodes.find(node => node.id === '0');
  if (gnd) {
    gnd.fx = width / 2;
    gnd.fy = height - 45;
  }

  for (let i = 0; i < 120; i++) simulation.tick();

  nodePositions = {};
  d3Nodes.forEach(node => {
    nodePositions[node.id] = { x: node.x, y: node.y };
  });

  clampNodePositions(width, height);
  drawCircuit();
}

function generateDagreLayout() {
  if (typeof dagre === 'undefined') {
    generateForceLayout();
    return;
  }

  const graph = new dagre.graphlib.Graph({ multigraph: true });
  graph.setGraph({ rankdir: 'TB', nodesep: 60, ranksep: 70, marginx: 40, marginy: 40 });
  graph.setDefaultEdgeLabel(() => ({}));

  Object.keys(nodes).forEach(nodeId => {
    graph.setNode(nodeId, { width: 36, height: 36, label: nodeId });
  });

  SpiceGraph.getAllLayoutEdges(components).forEach((edge, index) => {
    graph.setEdge(edge.source, edge.target, { label: edge.component.id }, `${edge.component.id}:${index}`);
  });

  dagre.layout(graph);
  nodePositions = {};
  graph.nodes().forEach(nodeId => {
    const node = graph.node(nodeId);
    nodePositions[nodeId] = { x: node.x, y: node.y };
  });

  const graphInfo = graph.graph();
  const width = Math.max(600, Math.ceil(graphInfo.width || 600));
  const height = Math.max(400, Math.ceil(graphInfo.height || 400));
  svgElement.setAttribute('width', width);
  svgElement.setAttribute('height', height);

  if (nodePositions['0']) {
    nodePositions['0'].x = width / 2;
    nodePositions['0'].y = height - 45;
  }

  drawCircuit();
}

function generateElkLayout() {
  const revision = layoutRevision;
  if (typeof ELK === 'undefined') {
    generateForceLayout();
    return;
  }

  const graph = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.spacing.nodeNode': '55',
      'elk.layered.spacing.nodeNodeBetweenLayers': '70'
    },
    children: Object.keys(nodes).map(nodeId => ({ id: nodeId, width: 36, height: 36 })),
    edges: SpiceGraph.getAllLayoutEdges(components).map((edge, index) => ({
      id: `${edge.component.id}:${index}`,
      sources: [edge.source],
      targets: [edge.target]
    }))
  };

  const elk = new ELK();
  elk.layout(graph)
    .then(layout => {
      if (revision !== layoutRevision) return;
      nodePositions = {};
      (layout.children || []).forEach(node => {
        nodePositions[node.id] = {
          x: node.x + node.width / 2,
          y: node.y + node.height / 2
        };
      });

      const width = Math.max(600, Math.ceil(layout.width || 600));
      const height = Math.max(400, Math.ceil(layout.height || 400));
      svgElement.setAttribute('width', width);
      svgElement.setAttribute('height', height);

      if (nodePositions['0']) {
        nodePositions['0'].x = width / 2;
        nodePositions['0'].y = height - 45;
      }

      drawCircuit();
    })
    .catch(error => {
      if (revision !== layoutRevision) return;
      ui('library-note').hidden = false;
      ui('library-note').textContent = 'ELK 配置に失敗したため、内蔵の力指向配置を表示しています。';
      generateForceLayout();
    });
}
