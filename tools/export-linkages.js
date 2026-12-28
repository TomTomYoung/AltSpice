// Usage: node tools/export-linkages.js <new output directory>
'use strict';
const fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path');
global.THREE = vm.runInThisContext(fs.readFileSync(require.resolve('../three.r160.js'), 'utf8') + ';THREE');
for (const name of [
  'cad-geometry',
  'cad-io',
  'cad-examples',
  'solid-core',
  'solid-cut',
  'solid-params',
  'solid-assembly',
  'solid-drawing',
  'solid-export',
  'solid-physics',
  'solid-linkage',
  'solid-linkage-mesh',
]) {
  require('../' + name);
}
const S = AltSolid,
  out = process.argv[2];
if (!out) throw Error('出力先の新しいフォルダー名を指定してください。');
fs.mkdirSync(out);
const save = (name, data) => fs.writeFileSync(path.join(out, name), data, { flag: 'wx' });
for (const [kind, name] of [
  ['umbrella', 'Umbrella'],
  ['four', 'FourBar'],
  ['crank', 'SliderCrank'],
]) {
  const doc = S.linkageExample(kind);
  save(name + '.3d.json', JSON.stringify(doc, null, 2) + '\n');
  if (kind !== 'umbrella') continue;
  const data = [
    'travel_percent,runner_below_apex_mm,span_mm,depth_mm,rib_mm,brace_mm,angle_deg,pin_radius_mm,pin_depth_mm,residual_mm',
  ];
  for (let i = 0; i <= 1000; i++) {
    const s = S.solveLinkage(doc, i / 1000);
    data.push(
      [i / 10, s.driver, s.span, s.depth, s.rib, s.brace, s.angle, s.B[0], -s.B[1], s.residual].join(','),
    );
  }
  save('Travel.csv', data.join('\n') + '\n');
  for (const [label, t] of [
    ['Open', 1],
    ['Mid', 0.5],
    ['Closed', 0],
  ]) {
    doc.linkage.t = t;
    const rows = S.build(doc),
      sheet = S.drawing(rows);
    save(label + '.glb', S.glb(rows));
    save(label + '.stl', S.stl(rows));
    save(label + '.cad.json', JSON.stringify(sheet));
    save(label + '.dxf', AltCAD.writeDXF(sheet, sheet.items));
  }
}
