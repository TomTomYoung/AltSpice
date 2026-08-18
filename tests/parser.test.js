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

testLegacySample();
testMosfetAndModelSubtype();
testBjtOptionalSubstrateWithDeclaredModel();
testBjtNoSubstrateWithArea();
testContinuationLine();

console.log('parser tests: OK');
