// Static exports of the evaluated assembly. Lengths are mm internally, m in glTF.
(function (S, T, C) {
  'use strict';
  const presets = {
    樹脂: ['#218e8b', 0.05, 0.34, 1],
    アルミ: ['#bbc6ce', 0.82, 0.29, 1],
    鋼: ['#8493a7', 0.9, 0.24, 1],
    真鍮: ['#d79945', 0.78, 0.23, 1],
    ゴム: ['#354052', 0, 0.86, 1],
    ガラス: ['#9edfed', 0.12, 0.1, 0.38],
    木材: ['#c59563', 0, 0.68, 1],
    豆腐: ['#fff9d8', 0, 0.67, 1],
    スライム: ['#56d799', 0, 0.12, 0.69],
  };
  function appearance(p) {
    const kind = p.finish?.kind || '樹脂';
    C.check(Object.hasOwn(presets, kind), '未対応の材質です。');
    const [color, metal, rough, alpha] = presets[kind];
    const a = { kind, color, metal, gloss: +(1 - rough).toFixed(3), alpha, ...p.finish };
    C.check(
      /^#[a-f0-9]{6}$/i.test(a.color) &&
        [a.metal, a.gloss, a.alpha].every((v) => Number.isFinite(v) && v >= 0 && v <= 1),
      '金属度、光沢、不透明度は0〜1で指定してください。',
    );
    return a;
  }
  function material(p) {
    const a = appearance(p);
    return new T.MeshStandardMaterial({
      color: a.color,
      metalness: a.metal,
      roughness: 1 - a.gloss,
      opacity: a.alpha,
      transparent: a.alpha < 1,
      depthWrite: a.alpha === 1,
      side: T.DoubleSide,
    });
  }
  function clean(g, fn) {
    let k = 0;
    S.each(g, (a, b, c) => {
      const n = b.clone().sub(a).cross(c.clone().sub(a));
      if (n.lengthSq() > 1e-18) fn([a, b, c], n.normalize(), k);
      k += 3;
    });
  }
  function stl(rows) {
    const data = [];
    for (const { g, hidden } of rows)
      if (!hidden) clean(g, (t, n) => data.push(...n.toArray(), ...t.flatMap((v) => v.toArray())));
    const count = data.length / 12;
    const bytes = new Uint8Array(84 + 50 * count),
      v = new DataView(bytes.buffer);
    bytes.set(new TextEncoder().encode('AltSpice 3D | mm | Y up'));
    v.setUint32(80, count, true);
    for (let i = 0; i < count; i++)
      for (let j = 0; j < 12; j++) v.setFloat32(84 + i * 50 + j * 4, data[i * 12 + j], true);
    return bytes;
  }
  function glb(rows) {
    const buffers = [],
      doc = {
        asset: { version: '2.0', generator: 'AltSpice' },
        scene: 0,
        scenes: [{ nodes: [] }],
        nodes: [],
        bufferViews: [],
        accessors: [],
        meshes: [],
        materials: [],
        buffers: [],
      };
    let size = 0;
    function attr(values, bounds) {
      const a = Float32Array.from(values);
      const view =
        doc.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: a.byteLength, target: 34962 }) - 1;
      const info = { bufferView: view, componentType: 5126, count: a.length / 3, type: 'VEC3' };
      if (bounds) {
        const box = new T.Box3().setFromArray(a);
        info.min = box.min.toArray();
        info.max = box.max.toArray();
      }
      buffers.push(new Uint8Array(a.buffer));
      size += a.byteLength;
      return doc.accessors.push(info) - 1;
    }
    for (const { p, g, hidden } of rows) {
      if (hidden) continue;
      // Large anatomical assemblies already share vertices and have smooth normals.
      // Preserve their triangle indices instead of expanding each face to three vertices.
      const indexed=g.index && g.attributes.normal;
      const pos=indexed?g.attributes.position.array.map(x=>x*.001):[];
      const normals=indexed?g.attributes.normal.array:[];
      if(!indexed)clean(g, (tri, n, k) =>
        tri.forEach((v, i) => {
          pos.push(v.x * 0.001, v.y * 0.001, v.z * 0.001);
          const u = new T.Vector3().fromBufferAttribute(g.attributes.normal, k + i);
          normals.push(...(u.lengthSq() > 1e-8 ? u.normalize() : n).toArray());
        }),
      );
      const m = material(p),
        attributes = { POSITION: attr(pos, true), NORMAL: attr(normals, false) };
      if(indexed&&g.attributes.color){
        attributes.COLOR_0=attr(g.attributes.color.array,false);
        m.color.set(0xffffff);
      }
      const index =
        doc.materials.push({
          name: appearance(p).kind,
          pbrMetallicRoughness: {
            baseColorFactor: [...m.color.toArray(), m.opacity],
            metallicFactor: m.metalness,
            roughnessFactor: m.roughness,
          },
          alphaMode: m.transparent ? 'BLEND' : 'OPAQUE',
          doubleSided: true,
        }) - 1;
      m.dispose();
      const primitive={attributes,material:index};
      if(indexed){
        const indices=Uint32Array.from(g.index.array);
        const view=doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:indices.byteLength,target:34963})-1;
        primitive.indices=doc.accessors.push({bufferView:view,componentType:5125,count:indices.length,type:'SCALAR'})-1;
        size+=indices.byteLength;
        buffers.push(new Uint8Array(indices.buffer));
      }
      const mesh = doc.meshes.push({ name: p.name, primitives: [primitive] }) - 1;
      doc.scenes[0].nodes.push(doc.nodes.push({ mesh, name: p.name }) - 1);
    }
    doc.buffers.push({ byteLength: size });
    const json = new TextEncoder().encode(JSON.stringify(doc)),
      pad = (4 - (json.length % 4)) % 4;
    const length = 28 + json.length + pad + size,
      data = new Uint8Array(length),
      v = new DataView(data.buffer);
    let offset = 0;
    function words(...items) {
      for (const item of items) {
        v.setUint32(offset, item, true);
        offset += 4;
      }
    }
    words(0x46546c67, 2, length, json.length + pad, 0x4e4f534a);
    data.set(json, offset);
    offset += json.length;
    data.fill(32, offset, offset + pad);
    offset += pad;
    words(size, 0x004e4942);
    for (const b of buffers) {
      data.set(b, offset);
      offset += b.length;
    }
    return data;
  }
  Object.assign(S, { appearance, material, glb, stl });
  S.extensions.push((ui, tabs) => {
    const { panel, element, input, button, edit, save } = ui;
    tabs.外観 = (p) => {
      const a = appearance(p);
      function change(key, v) {
        edit((_, q) => {
          q.finish = { ...a, [key]: v };
        });
      }
      element('strong', panel, '部品の材質');
      input(
        panel,
        '材質を選ぶ',
        a.kind,
        (kind) =>
          edit((_, q) => {
            q.finish = { kind };
            delete q.physics;
          }),
        'select',
        Object.fromEntries(Object.keys(presets).map((k) => [k, k])),
      );
      input(panel, '色', a.color, (v) => change('color', v), 'color');
      const group = element('div', panel);
      group.className = 's-fields';
      for (const [k, label] of [
        ['metal', '金属度'],
        ['gloss', '光沢'],
        ['alpha', '不透明度'],
      ]) {
        const e = input(group, label, a[k], (v) => change(k, v));
        e.min = 0;
        e.max = 1;
        e.step = 0.05;
        e.dataset.finish = k;
      }
      element('p', panel, '各値は 0〜1。不透明度を下げると透けます。');
      element('strong', panel, '組立全体の書き出し');
      button(panel, 'GLB 保存', () =>
        save(new Blob([glb(ui.rows)], { type: 'model/gltf-binary' }), 'AltSpice.glb'),
      ).className = 's-primary';
      button(panel, 'STL 保存', () => save(new Blob([stl(ui.rows)], { type: 'model/stl' }), 'AltSpice.stl'));
      element(
        'p',
        panel,
        'GLB は材質付きで単位は m。STL は形状のみで座標は mm。編集を続けるには上の「設計を保存」を使います。',
      );
    };
  });
})(AltSolid, THREE, AltCAD);
