const assert = require('node:assert/strict');
const { parseSpiceNetlist } = require('../parser.js');
const graph = require('../graph-utils.js');

function sortedEdgePairs(edges) {
  return edges.map(edge => [edge.source, edge.target].sort().join('-')).sort();
}

function testBjtThreeTerminalEdges() {
  const result = parseSpiceNetlist('.MODEL QN NPN\nQ1 c b e QN');
  const edges = graph.getComponentEdges(result.components[0]);

  assert.equal(edges.length, 2);
  assert.deepEqual(sortedEdgePairs(edges), ['b-c', 'b-e']);
}

function testMosfetFourTerminalEdges() {
  const result = parseSpiceNetlist('.MODEL MN NMOS\nM1 d g s bulk MN');
  const edges = graph.getComponentEdges(result.components[0]);

  assert.equal(edges.length, 3);
  assert.deepEqual(sortedEdgePairs(edges), ['bulk-g', 'd-g', 'g-s']);
}

function testNoFakeModelNodes() {
  const result = parseSpiceNetlist('.MODEL MP PMOS\nM1 d g s b MP');
  assert.equal(result.nodes.MP, undefined);
  assert.deepEqual(graph.getComponentNodeIds(result.components[0]).sort(), ['b', 'd', 'g', 's']);
}

function testAdjacencyIncludesBulk() {
  const result = parseSpiceNetlist('.MODEL MN NMOS\nM1 d g s bulk MN');
  const adjacent = graph.getAdjacentNodeIds('g', result.components).sort();
  assert.deepEqual(adjacent, ['bulk', 'd', 's']);
}

testBjtThreeTerminalEdges();
testMosfetFourTerminalEdges();
testNoFakeModelNodes();
testAdjacencyIncludesBulk();

console.log('graph-utils tests: OK');
