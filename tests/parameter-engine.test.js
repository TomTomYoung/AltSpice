const assert = require('node:assert/strict');
const { parseSpiceNetlist } = require('../parser.js');
const parameters = require('../parameter-engine.js');

function resolve(text) {
  return parameters.resolveParseResult(parseSpiceNetlist(text));
}

function testExpressionEvaluation() {
  assert.equal(parameters.parseSpiceNumber('10k'), 10000);
  assert.equal(parameters.parseSpiceNumber('2.2u'), 2.2e-6);
  assert.equal(parameters.evaluateExpression('{2k + 3 * 4}', {}), 2012);
  assert.equal(parameters.evaluateExpression('base * 2', { base: 5000 }), 10000);
  assert.equal(parameters.evaluateExpression('2^3^2', {}), 512);
}

function testAssignmentSplittingWithSpaces() {
  assert.deepEqual(
    parameters.splitAssignments('base=10k twice={base * 2} ratio=(twice / base)'),
    [
      { name: 'base', expression: '10k' },
      { name: 'twice', expression: '{base * 2}' },
      { name: 'ratio', expression: '(twice / base)' }
    ]
  );
}

function testTopLevelParamSubstitution() {
  const result = resolve(`
.PARAM base=10k twice={base * 2}
R1 in out {twice}
C1 out 0 {1u * 2}
`);
  const r1 = result.components.find(component => component.id === 'R1');
  const c1 = result.components.find(component => component.id === 'C1');

  assert.equal(result.parameters.base, 10000);
  assert.equal(result.parameters.twice, 20000);
  assert.equal(r1.originalValue, '{twice}');
  assert.equal(r1.value, '20000');
  assert.equal(c1.value, '0.000002');
}

function testSubcircuitDefaultsOverridesAndElaboration() {
  const result = resolve(`
.PARAM globalr=5k
.SUBCKT DIV in mid out rval={globalr * 2}
.PARAM tail={rval / 2}
RIN in mid {rval}
ROUT mid out {tail}
.ENDS DIV
V1 vin 0 DC 5
X1 vin vmid 0 DIV rval={globalr * 4}
`);

  const x1 = result.components.find(component => component.id === 'X1');
  assert.equal(x1.parameterBindings.rval, 20000);
  assert.equal(x1.parameterBindings.tail, 10000);

  assert.equal(result.elaboration.instances.length, 1);
  const instance = result.elaboration.instances[0];
  assert.equal(instance.path, 'X1');
  assert.deepEqual(instance.portMap, { in: 'vin', mid: 'vmid', out: '0' });
  assert.equal(instance.parameterBindings.rval, 20000);
  assert.equal(instance.parameterBindings.tail, 10000);

  const rin = result.elaboration.components.find(component => component.id === 'X1/RIN');
  const rout = result.elaboration.components.find(component => component.id === 'X1/ROUT');
  assert.ok(rin);
  assert.ok(rout);
  assert.equal(rin.value, '20000');
  assert.equal(rout.value, '10000');
  assert.deepEqual(rin.pins, { 1: 'vin', 2: 'vmid' });
  assert.deepEqual(rout.pins, { 1: 'vmid', 2: '0' });
  assert.equal(result.elaboration.nodes['X1:mid'], undefined, 'formal mid port should map to actual vmid');
  assert.ok(result.elaboration.nodes.vmid);
}

function testLocalNodeNamesBecomeHierarchical() {
  const result = resolve(`
.SUBCKT RC in out r=1k c=1u
R1 in nlocal {r}
C1 nlocal out {c}
.ENDS RC
XU 1 0 RC r=2k
`);
  const r1 = result.elaboration.components.find(component => component.id === 'XU/R1');
  const c1 = result.elaboration.components.find(component => component.id === 'XU/C1');
  assert.equal(r1.pins['2'], 'XU:nlocal');
  assert.equal(c1.pins['1'], 'XU:nlocal');
  assert.ok(result.elaboration.nodes['XU:nlocal']);
}

function testNestedSubcircuitElaboration() {
  const result = resolve(`
.SUBCKT OUTER a b scale=2
.SUBCKT INNER p q r=1k
R1 p q {r}
.ENDS INNER
XINNER a b INNER r={scale * 1k}
.ENDS OUTER
XTOP vin 0 OUTER scale=3
`);
  const resistor = result.elaboration.components.find(component => component.id === 'XTOP/XINNER/R1');
  assert.ok(resistor);
  assert.equal(resistor.value, '3000');
  assert.deepEqual(resistor.pins, { 1: 'vin', 2: '0' });
  assert.equal(result.elaboration.instances.length, 2);
}

function testUnsupportedExpressionIsPreserved() {
  const result = resolve(`
.PARAM r={sqrt(4) * 1k}
R1 1 0 {r}
`);
  const r1 = result.components[0];
  assert.equal(r1.value, '{r}');
  assert.ok(result.warnings.some(warning => warning.code === 'PARAM_EXPRESSION_UNSUPPORTED'));
  assert.ok(result.warnings.some(warning => warning.code === 'PARAM_SUBSTITUTION_UNRESOLVED'));
}

testExpressionEvaluation();
testAssignmentSplittingWithSpaces();
testTopLevelParamSubstitution();
testSubcircuitDefaultsOverridesAndElaboration();
testLocalNodeNamesBecomeHierarchical();
testNestedSubcircuitElaboration();
testUnsupportedExpressionIsPreserved();


// A broken instance must remain visible, without invented local connections.
{
  const parse = text => require('../parameter-engine').resolveParseResult(
    require('../parser').parseSpiceNetlist(text));
  const cycle = parse('.subckt LOOP a b\nX2 a b LOOP\n.ends\nX1 in 0 LOOP');
  assert.ok(cycle.warnings.some(w => w.code === 'SUBCKT_RECURSIVE' && w.lineNumber === 2));
  assert.equal(cycle.elaboration.components[0].id, 'X1/X2');
  assert.deepEqual(cycle.elaboration.unresolvedInstances, ['X1/X2']);
  const mismatch = parse('.subckt BUF a b\nR1 a b 1k\n.ends\nX1 in BUF');
  assert.equal(mismatch.elaboration.components[0].id, 'X1');
  assert.ok(!mismatch.elaboration.nodes['X1:b']);
  const nested = parse('.subckt AMP 2 1\nQ1 2 1 0 N\n.ends\n.subckt OUT a b\nX2 a b AMP\n.ends\nX1 vin out OUT');
  const q = nested.elaboration.components[0];
  assert.deepEqual([q.id, q.pins.C, q.pins.B, q.node1, q.node2], ['X1/X2/Q1', 'vin', 'out', 'out', 'vin']);
  const bad = parse('* comment\n.PARAM bad={unknown}\nV1 p 0 {bad}');
  assert.ok(bad.warnings.some(w => w.lineNumber === 2));
}

const empty = resolve('.subckt EMPTY a b\n.ends\nX1 p q EMPTY');
assert.equal(empty.elaboration.components[0].id, 'X1');
assert.ok(empty.warnings.some(w => w.code === 'SUBCKT_EMPTY'));
console.log('parameter engine tests: OK');
