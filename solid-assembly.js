// Each part is expressed in its parent's coordinates. Joint travel is relative to the rest pose.
(function (S, T, C) {
  'use strict';
  const V = T.Vector3,
    M = T.Matrix4,
    { check, fmt } = C;
  const kinds = { fixed: '固定', hinge: '回転', slider: '直動' };
  const joint = (parent) => ({
    parent,
    kind: 'hinge',
    axis: 'y',
    px: 0,
    py: 0,
    pz: 0,
    min: -90,
    max: 90,
    value: 0,
  });
  function assembly(d, linkage = d.linkage && S.linkageParts(d)) {
    const parts = new Map(d.parts.map((p) => [p.id, p])),
      out = new Map(),
      busy = new Set();
    function solve(p) {
      check(p, '親部品がありません。子部品の接続を解除してください。');
      if (out.has(p.id)) return out.get(p.id);
      check(!busy.has(p.id), '部品を循環させて接続できません。');
      busy.add(p.id);
      const m = linkage?.parts.get(p.id)?.matrix || S.placement(p),
        j = p.joint;
      if (j) {
        const parent = solve(parts.get(j.parent));
        check(Object.hasOwn(kinds, j.kind) && ['x', 'y', 'z'].includes(j.axis));
        const v = S.number(j.value);
        check(S.number(j.min) <= v && v <= S.number(j.max), '現在値を可動範囲に収めてください。');
        const a = new V();
        a[j.axis] = 1;
        const c = [j.px, j.py, j.pz].map(S.number);
        if (j.kind === 'hinge') {
          const move = new M().makeTranslation(...c);
          m.premultiply(move.clone().invert())
            .premultiply(new M().makeRotationAxis(a, (v * Math.PI) / 180))
            .premultiply(move);
        } else if (j.kind === 'slider')
          m.premultiply(new M().makeTranslation(...a.multiplyScalar(v).toArray()));
        m.premultiply(parent);
      }
      busy.delete(p.id);
      out.set(p.id, m);
      return m;
    }
    d.parts.forEach(solve);
    return out;
  }
  function reparent(d, p, parent) {
    const world = assembly(S.resolve(d)),
      m = world.get(p.id).clone();
    if (parent) {
      m.premultiply(world.get(parent).clone().invert());
      p.joint = joint(parent);
    } else delete p.joint;
    const e = new T.Euler().setFromRotationMatrix(m);
    [p.rx, p.ry, p.rz] = [e.x, e.y, e.z].map((v) => +((v * 180) / Math.PI).toFixed(8));
    [p.x, p.y, p.z] = new V()
      .setFromMatrixPosition(m)
      .toArray()
      .map((v) => +v.toFixed(8));
  }
  function collisions(rows) {
    const parts = rows.filter((r) => !r.hidden),
      results = [];
    let budget = 50000;
    for (let i = 0; i < parts.length; i++)
      for (let j = 0; j < i; j++) {
        const a = parts[i],
          b = parts[j],
          overlap = a.g.boundingBox.clone().intersect(b.g.boundingBox);
        if (
          overlap
            .getSize(new V())
            .toArray()
            .some((v) => v <= 1e-5)
        )
          continue;
        const pair = { a: a.p.id, b: b.p.id, names: [a.p.name, b.p.name] };
        try {
          budget -= a.g.attributes.position.count + b.g.attributes.position.count;
          check(budget >= 0, '計算量の上限');
          const common = S.boolean(a.g, b.g, 'intersect', true);
          if (common) results.push({ ...pair, volume: S.volume(common) });
        } catch (err) {
          results.push({ ...pair, error: err.message });
        }
      }
    return results;
  }
  function mechanism() {
    function block(id, name, w, h, d, x, y, z, kind, parent) {
      return {
        ...S.part('extrude', id),
        name,
        profile: '0,0 ' + w + ',0 ' + w + ',' + d + ' 0,' + d,
        height: h,
        x,
        y,
        z,
        finish: { kind },
        joint: parent ? { ...joint(parent), kind: 'fixed' } : undefined,
      };
    }
    const base = block(1, 'ベース', 100, 6, 64, 0, 0, 0, 'アルミ');
    const post = block(2, '軸受', 14, 16, 14, -30, 11, 0, '鋼', 1);
    const lever = block(3, '回転アーム', 73, 7, 11, 30, 11.5, 0, '樹脂', 2);
    lever.joint = { ...joint(2), min: -70, max: 70, value: -24 };
    const pin = block(4, 'つまみ', 9, 14, 9, 28, 10.5, 0, '真鍮', 3);
    const stop = block(5, '可動ストッパー', 10, 24, 11, 19, 15, -15, 'ゴム', 1);
    stop.joint = { ...joint(1), kind: 'slider', axis: 'z', min: -10, max: 40 };
    return { format: 'AltSpice-3D-1', parts: [base, post, lever, pin, stop] };
  }
  Object.assign(S, { assembly, collisions, mechanism, reparent });
  S.extensions.push((ui, tabs) => {
    const { element, input, button, panel, edit } = ui;
    S.loadAssembly = () => {
      ui.tab = '機構';
      edit(
        (d) => {
          delete d.params;
          delete d.sheet;
          delete d.linkage;
          Object.assign(d, mechanism());
          return 3;
        },
        '回転アームを動かして、ストッパーとの干渉を調べられます。',
        true,
      );
    };
    S.registerExample('アーム機構', S.loadAssembly);
    tabs.機構 = (p, r) => {
      if (ui.d.parts.length < 2) {
        element('p', panel, '部品を2つ以上用意し、動かす側の部品を選んでください。');
        button(panel, 'アーム機構の作例', S.loadAssembly);
        return;
      }
      const j = p.joint;
      element('strong', panel, p.name + ' の接続');
      input(
        panel,
        '親を選択（現在の姿勢で接続）',
        j?.parent || 0,
        (v) => edit((d, q) => reparent(d, q, +v)),
        'select',
        Object.fromEntries([
          [0, '接続なし'],
          ...ui.d.parts.filter((t) => t.id !== p.id).map((t) => [t.id, t.name]),
        ]),
      );
      const change = (k, v) =>
        edit((_, q) => {
          q.joint[k] = v;
        });
      if (j) {
        input(panel, '関節', j.kind, (v) => change('kind', v), 'select', kinds);
        if (j.kind !== 'fixed') {
          const unit = j.kind === 'hinge' ? '°' : 'mm';
          input(panel, '親の座標系での軸', j.axis, (v) => change('axis', v), 'select', {
            x: 'X',
            y: 'Y',
            z: 'Z',
          });
          function group(fields) {
            const g = element('div', panel);
            g.className = 's-fields';
            for (const [k, label] of Object.entries(fields))
              input(g, label, j[k], (v) => change(k, v)).dataset.joint = k;
          }
          if (j.kind === 'hinge') group({ px: '支点 X', py: '支点 Y', pz: '支点 Z' });
          group({ min: '最小 ' + unit, value: '現在 ' + unit, max: '最大 ' + unit });
          const slider = input(panel, '可動範囲', j.value, (v) => change('value', +v), 'range');
          Object.assign(slider, { min: j.min, max: j.max, step: 'any', value: j.value });
          slider.oninput = () =>
            ui.guard(() => {
              const copy = C.clone(ui.d);
              const val = +slider.value;
              copy.parts.find((t) => t.id === p.id).joint.value = val;
              ui.view.update(S.build(copy), p.id);
              panel.querySelector('[data-joint=value]').value = +val.toFixed(3);
              ui.note('試動中　' + fmt(val) + unit + '　離すと姿勢を確定します。');
            });
        }
      }
      const report = element('div', panel);
      function display(rows) {
        report.replaceChildren();
        const hits = collisions(rows),
          ids = new Set(hits.filter((h) => !h.error).flatMap((h) => [h.a, h.b]));
        for (const mesh of ui.view.group.children)
          if (mesh.material?.emissive)
            mesh.material.emissive.setHex(ids.has(mesh.userData.id) ? 0xb62913 : 0);
        ui.view.draw();
        element('strong', report, hits.length ? '検査結果' : '現在の姿勢で干渉なし');
        for (const hit of hits)
          element(
            'p',
            report,
            hit.names.join(' × ') + '　' + (hit.error ? '未判定　' + hit.error : fmt(hit.volume) + ' mm³'),
          );
      }
      button(panel, '現在の干渉を検査', () => display(ui.rows)).className = 's-primary';
      if (j && j.kind !== 'fixed')
        button(panel, '可動範囲を17点検査', () => {
          check(
            ui.d.parts.length <= 20 && ui.rows.reduce((n, r) => n + r.g.attributes.position.count, 0) < 30000,
            '部品数か面数を減らしてください。',
          );
          report.replaceChildren();
          const copy = C.clone(ui.d),
            q = copy.parts.find((t) => t.id === p.id);
          let count = 0;
          for (let i = 0; i <= 16; i++) {
            const v = j.min + ((j.max - j.min) * i) / 16;
            q.joint.value = v;
            const hits = collisions(S.build(copy));
            if (hits.length) {
              count++;
              button(
                report,
                fmt(v) +
                  (j.kind === 'hinge' ? '°' : ' mm') +
                  '　' +
                  hits.map((h) => (h.error ? '未判定 ' : '') + h.names.join(' × ')).join('、'),
                () => change('value', v),
              );
            }
          }
          if (!count) element('p', report, '検査した17姿勢では干渉なし。点と点の間は未検査です。');
        });
      element(
        'p',
        panel,
        '親を変更すると配置は現在の位置と角度から数値で設定し直します。干渉は共通部分の体積で判定します。',
      );
      display(ui.rows);
    };
  });
})(AltSolid, THREE, AltCAD);
