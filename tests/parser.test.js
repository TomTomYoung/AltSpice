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

testLegacySample();
testMosfetAndModelSubtype();
testBjtOptionalSubstrateWithDeclaredModel();
testBjtNoSubstrateWithArea();
testContinuationLine();
testLinearVoltageControlledSources();
testLinearCurrentControlledSources();
testAdvancedDependentSourceDoesNotInventControlNodes();

console.log('parser tests: OK');
