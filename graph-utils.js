(function (root) {
  'use strict';

  function unique(values) {
    return [...new Set(values.filter(value => value !== null && value !== undefined && value !== '').map(String))];
  }

  function getComponentNodeIds(component) {
    if (component && component.pins && Object.keys(component.pins).length > 0) {
      return unique(Object.values(component.pins));
    }

    return unique([component.node1, component.node2, component.node3, component.node4]);
  }

  // Layout engines operate on ordinary graph edges while a SPICE component can
  // be a hyperedge with 3+ terminals. Represent a multi-terminal component as a
  // deterministic star centered on its legacy-compatible primary node (B for
  // BJT, G for MOSFET) when available. This preserves every terminal without
  // inventing fake electrical nets.
  function getComponentEdges(component) {
    const nodeIds = getComponentNodeIds(component);
    if (nodeIds.length < 2) return [];

    const preferredHub = component && component.node1 !== undefined
      ? String(component.node1)
      : nodeIds[0];
    const hub = nodeIds.includes(preferredHub) ? preferredHub : nodeIds[0];

    return nodeIds
      .filter(nodeId => nodeId !== hub)
      .map((nodeId, index) => ({
        source: hub,
        target: nodeId,
        component,
        edgeIndex: index
      }));
  }

  function getAllLayoutEdges(components) {
    return (components || []).flatMap(getComponentEdges);
  }

  function getAdjacentNodeIds(nodeId, components) {
    const id = String(nodeId);
    const adjacent = [];

    getAllLayoutEdges(components).forEach(edge => {
      if (edge.source === id) adjacent.push(edge.target);
      if (edge.target === id) adjacent.push(edge.source);
    });

    return unique(adjacent);
  }

  root.SpiceGraph = {
    getComponentNodeIds,
    getComponentEdges,
    getAllLayoutEdges,
    getAdjacentNodeIds
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.SpiceGraph;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
