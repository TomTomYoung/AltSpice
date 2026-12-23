const assert = require('node:assert/strict');
const { parseSpiceNetlist } = require('../parser.js');

function testLegacySample() {
  const result = parseSpiceNetlist(`* sample\nV1 1 0 DC 5V\nR1 1 2 1k\nR2 2 0 2k\nC1 2 0 10u\nD1 3 2 1N4148\nQ1 4 3 0 2N3904\n.END`);

  const v1 = result.components.find(c => c.id === 'V1');
  const q1 = result.components.find(c => c.id === 'Q1');

  assert.equal(v1.value, 'DC 5V');
  assert.equal(q1.model, '2N3904');
  assert.equal(q1.pins.C, '4');
  assert.equal(q1.pins.B, '3');
  assert.equal(q1.pins.E, '0');
  assert.equal(q1.node4, null);
  assert.equal(result.nodes['2N3904'], undefined);
}

function testMosfetAndModelSubtype() {
  const result = parseSpiceNetlist(`.MODEL NMOD NMOS (LEVEL=1)\nM1 d g s b NMOD L=1u W=2u`);
  const m1 = result.components[0];

  assert.equal(m1.kind, 'mosfet');
  assert.equal(m1.subtype, 'NMOS');
  assert.deepEqual(m1.pins, { D: 'd', G: 'g', S: 's', B: 'b' });
  assert.deepEqual(m1.parameters, ['L=1u', 'W=2u']);
}

function testBjtOptionalSubstrateWithDeclaredModel() {
  const result = parseSpiceNetlist(`.MODEL QMOD NPN (BF=100)\nQ1 c b e sub QMOD AREA=2`);
  const q1 = result.components[0];

  assert.equal(q1.model, 'QMOD');
  assert.equal(q1.subtype, 'NPN');
  assert.equal(q1.pins.S, 'sub');
  assert.equal(q1.node4, 'sub');
  assert.deepEqual(q1.parameters, ['AREA=2']);
}

function testBjtNoSubstrateWithArea() {
  const result = parseSpiceNetlist(`.MODEL QMOD PNP\nQ1 c b e QMOD 2`);
  const q1 = result.components[0];

  assert.equal(q1.model, 'QMOD');
  assert.equal(q1.subtype, 'PNP');
  assert.equal(q1.node4, null);
  assert.deepEqual(q1.parameters, ['2']);
}

function testContinuationLine() {
  const result = parseSpiceNetlist(`V1 in 0 PULSE(0 1 0\n+ 1n 1n 5n 10n)`);
  assert.equal(result.components[0].value, 'PULSE(0 1 0 1n 1n 5n 10n)');
}

function testLinearVoltageControlledSources() {
  const result = parseSpiceNetlist(`E1 out 0 ctrlp ctrln 10\nG1 iout 0 ctrlp ctrln 2m m=3`);
  const e1 = result.components.find(component => component.id === 'E1');
  const g1 = result.components.find(component => component.id === 'G1');

  assert.equal(e1.kind, 'vcvs');
  assert.deepEqual(e1.pins, { P: 'out', N: '0', CP: 'ctrlp', CN: 'ctrln' });
  assert.equal(e1.gain, '10');
  assert.equal(e1.control.type, 'voltage');
  assert.equal(e1.node3, 'ctrlp');
  assert.equal(e1.node4, 'ctrln');

  assert.equal(g1.kind, 'vccs');
  assert.deepEqual(g1.pins, { P: 'iout', N: '0', CP: 'ctrlp', CN: 'ctrln' });
  assert.equal(g1.gain, '2m');
  assert.deepEqual(g1.parameters, ['m=3']);
}

function testLinearCurrentControlledSources() {
  const result = parseSpiceNetlist(`VSENS sense 0 0\nF1 out 0 VSENS 5 m=2\nH1 hout 0 VSENS 1k`);
  const f1 = result.components.find(component => component.id === 'F1');
  const h1 = result.components.find(component => component.id === 'H1');

  assert.equal(f1.kind, 'cccs');
  assert.deepEqual(f1.pins, { P: 'out', N: '0' });
  assert.equal(f1.controlSource, 'VSENS');
  assert.equal(f1.gain, '5');
  assert.deepEqual(f1.parameters, ['m=2']);

  assert.equal(h1.kind, 'ccvs');
  assert.deepEqual(h1.pins, { P: 'hout', N: '0' });
  assert.equal(h1.controlSource, 'VSENS');
  assert.equal(h1.gain, '1k');
  assert.equal(result.nodes.VSENS, undefined, 'controlling voltage source name must not become a node');
}

function testAdvancedDependentSourceDoesNotInventControlNodes() {
  const result = parseSpiceNetlist(`Ebeh out 0 VALUE = {V(in) * 2}`);
  const source = result.components[0];

  assert.equal(source.kind, 'vcvs-behavioral');
  assert.deepEqual(source.pins, { P: 'out', N: '0' });
  assert.equal(source.supported, false);
  assert.equal(result.nodes.VALUE, undefined);
  assert.ok(result.warnings.some(warning => warning.code === 'DEPENDENT_SOURCE_ADVANCED_UNSUPPORTED'));
}

function testSubcircuitDefinitionAndInstance() {
  const result = parseSpiceNetlist(`
.SUBCKT DIV in mid out rval=10k
RIN in mid {rval}
ROUT mid out 5k
.ENDS DIV
V1 vin 0 DC 5
X1 vin vmid 0 DIV rval=20k
`);

  assert.equal(result.components.length, 2, 'subcircuit body components must not leak into top level');
  const x1 = result.components.find(component => component.id === 'X1');
  assert.equal(x1.kind, 'subcircuit-instance');
  assert.equal(x1.subcircuit, 'DIV');
  assert.equal(x1.resolved, true);
  assert.deepEqual(x1.pins, { in: 'vin', mid: 'vmid', out: '0' });
  assert.deepEqual(x1.portOrder, ['in', 'mid', 'out']);
  assert.deepEqual(x1.parameters, ['rval=20k']);
  assert.equal(result.nodes.DIV, undefined, 'subcircuit name must not become a node');

  const div = result.subcircuits.div;
  assert.ok(div);
  assert.deepEqual(div.ports, ['in', 'mid', 'out']);
  assert.deepEqual(div.parameterTokens, ['rval=10k']);
  assert.equal(div.components.length, 2);
  assert.equal(div.components[0].id, 'RIN');
  assert.ok(div.nodes.in);
  assert.ok(div.nodes.mid);
  assert.ok(div.nodes.out);
  assert.equal(result.nodes.in, undefined, 'subcircuit-local/formal nodes must not leak into top-level node registry');
}

function testNestedSubcircuitAndLocalModelScope() {
  const result = parseSpiceNetlist(`
.SUBCKT OUTER a b
.MODEL LOCALNPN NPN (BF=80)
.SUBCKT INNER p q
Q1 p p q LOCALNPN
.ENDS INNER
XINNER a b INNER
.ENDS OUTER
XTOP 1 0 OUTER
`);

  const outer = result.subcircuits.outer;
  const inner = outer.subcircuits.inner;
  assert.ok(inner);
  assert.equal(result.models.localnpn, undefined, 'local model must not leak into top-level model scope');
  assert.equal(outer.models.localnpn.modelType, 'NPN');
  assert.equal(inner.components[0].subtype, 'NPN', 'nested subcircuit should inherit enclosing model scope');
  assert.equal(outer.components[0].subcircuit, 'INNER');
  assert.equal(outer.components[0].resolved, true);
  assert.equal(result.components[0].subcircuit, 'OUTER');
  assert.equal(result.components[0].resolved, true);
}

function testSubcircuitPortMismatchWarning() {
  const result = parseSpiceNetlist(`
.SUBCKT PAIR a b
R1 a b 1k
.ENDS
X1 1 2 3 PAIR
`);
  assert.ok(result.warnings.some(warning => warning.code === 'SUBCKT_PORT_COUNT_MISMATCH'));
}

testLegacySample();
testMosfetAndModelSubtype();
testBjtOptionalSubstrateWithDeclaredModel();
testBjtNoSubstrateWithArea();
testContinuationLine();
testLinearVoltageControlledSources();
testLinearCurrentControlledSources();
testAdvancedDependentSourceDoesNotInventControlNodes();
testSubcircuitDefinitionAndInstance();
testNestedSubcircuitAndLocalModelScope();
testSubcircuitPortMismatchWarning();


{
  const parse = require('../parser').parseSpiceNetlist;
  assert.throws(() => parse('R1 a b 10\nr1 b 0 5'), /line 2/);
  const partial = parse('L1 p 0 1u\nL2 q 0 1u\nK1 L1 L2 0.8\n.end\nR2 fake 0 1k');
  assert.equal(partial.components.length, 2);
  assert.ok(!partial.nodes.L1 && !partial.nodes.fake);
  assert.ok(partial.warnings.some(w => w.code === 'UNSUPPORTED_ELEMENT' && w.lineNumber === 3));
}

{
  const partial = parseSpiceNetlist('.include local.mod\n.subckt BUF 2 1 params: r=1k\nR1 2 1 {r}\n.ends\nX1 a b BUF params: r=2k ; override\nX2 p q r BUF');
  assert.equal(partial.warnings[0].code, 'UNSUPPORTED_DIRECTIVE');
  assert.equal(partial.components[0].subcircuit, 'BUF');
  assert.deepEqual(partial.components[0].pins, { 2: 'a', 1: 'b' });
  assert.deepEqual(partial.components[1].pins, { 1: 'p', 2: 'q', 3: 'r' });
}
console.log('parser tests: OK');
