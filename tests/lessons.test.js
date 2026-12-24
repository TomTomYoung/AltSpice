'use strict';
const assert = require('node:assert/strict');
const {list, resolve, placement} = require('../circuit-lessons');
const {parseSpiceNetlist} = require('../parser');
const draft = require('../draft');
require('../parameter-engine');
const sim = require('../simulation');

assert.equal(list.length, 16);
assert.equal(new Set(list.map(item => item.id)).size, list.length);
for (const item of list) {
  assert.equal(resolve('?lesson='+item.id).variant, 1);
  assert.equal(item.cases.length, 3);
  assert.equal(new Set(item.cases.map(c => c.netlist)).size, 3);
  for (const [i, {netlist}] of item.cases.entries()) {
    const preset = resolve('?lesson='+item.id+'&v='+i);
    assert.equal(preset.netlist, netlist);
    const parsed = parseSpiceNetlist(netlist);
    assert.deepEqual(parsed.warnings, []);
    const layout = placement(item.id);
    for (const c of parsed.components) assert.ok(Array.isArray(layout[c.id]), item.id+' '+c.id);
    const out = draft.compile(draft.fromParsed(parsed, null, layout));
    assert.deepEqual(out.issues, []);
    // The drawing has its own title. Every component, pin and directive must survive.
    assert.deepEqual(out.text.trim().split('\n').slice(1), netlist.split('\n').slice(1));
    const info = sim.inspect(netlist);
    assert.ok(['op','ac','tran'].includes(info.mode));
    sim.settings(info, info.mode, sim.defaults(info, info.mode));
  }
}
for (const invalid of ['', '?lesson=unknown', '?lesson=__proto__', '?lesson=full&v=-1',
    '?lesson=full&v=3', '?lesson=full&v=', '?lesson=full&v=01', '?lesson=full&v=0%0A.END']) {
  assert.equal(resolve(invalid), null);
}
console.log('16 lessons × 3 settings verified in reader, editor and analysis setup.');
