// Split convex faces along planes, then classify both sets of fragments.
(function (S, T, C) {
  'use strict';
  const { check } = C,
    eps = 1e-5;
  function faces(g) {
    const out = [];
    S.each(g, (a, b, c) => {
      const n = b.clone().sub(a).cross(c.clone().sub(a));
      if (n.length() > 1e-8) out.push({ n: n.normalize(), v: [a, b, c] });
    });
    return out;
  }
  // A split plane can introduce a vertex on only one side of an edge.
  // Re-tessellate the affected triangles before extracting drawing edges.
  function stitch(buf) {
    const vertices = new Map(),
      triangles = [];
    function at(i) {
      const a = buf.slice(i, i + 3),
        k = a.map((x) => Math.round(x / eps)).join('/');
      if (!vertices.has(k)) vertices.set(k, new T.Vector3(...a));
      return vertices.get(k);
    }
    for (let i = 0; i < buf.length; i += 9) triangles.push([at(i), at(i + 3), at(i + 6)]);
    const sorted = ['x', 'y', 'z'].map((k) => [...vertices.values()].sort((a, b) => a[k] - b[k]));
    const out = [];
    let budget = 12000000;
    for (const tri of triangles) {
      const ring = [];
      for (let j = 0; j < 3; j++) {
        const a = tri[j],
          b = tri[(j + 1) % 3],
          dir = b.clone().sub(a),
          len = dir.length();
        if (len < eps) continue;
        dir.normalize();
        const i = ['x', 'y', 'z'].reduce(
          (best, k, t) => (Math.abs(dir[k]) > Math.abs(dir[['x', 'y', 'z'][best]]) ? t : best),
          0,
        );
        const k = ['x', 'y', 'z'][i],
          list = sorted[i],
          mid = [];
        const low = Math.min(a[k], b[k]),
          high = Math.max(a[k], b[k]);
        let lo = 0,
          hi = list.length;
        while (lo < hi) {
          const m = (lo + hi) >> 1;
          if (list[m][k] < low) lo = m + 1;
          else hi = m;
        }
        for (let n = lo; n < list.length && list[n][k] <= high; n++) {
          check(--budget > 0, '交点が多すぎます。形状を簡略化してください。');
          const v = list[n];
          if (v === a || v === b) continue;
          const d = v.clone().sub(a),
            t = d.dot(dir);
          if (t > eps && t < len - eps && d.addScaledVector(dir, -t).lengthSq() < eps * eps)
            mid.push({ t, v });
        }
        ring.push(a, ...mid.sort((x, y) => x.t - y.t).map((e) => e.v));
      }
      if (ring.length === 3) for (const v of tri) out.push(v.x, v.y, v.z);
      else if (ring.length > 3) {
        const center = tri.reduce((c, v) => c.add(v), new T.Vector3()).multiplyScalar(1 / 3);
        ring.forEach((v, j) =>
          out.push(...center.toArray(), ...v.toArray(), ...ring[(j + 1) % ring.length].toArray()),
        );
      }
    }
    return S.triangles(out);
  }
  function boolean(left, right, op, allowEmpty = false) {
    check(['union', 'subtract', 'intersect'].includes(op));
    let budget = 4000000;
    function split(faces, plane) {
      check((budget -= faces.length) > 0, '加工量が上限を超えました。輪郭の点を減らしてください。');
      const pos = [],
        neg = [],
        same = [],
        opposite = [],
        {
          n,
          v: [o],
        } = plane;
      const offset = n.dot(o);
      for (const f of faces) {
        const d = f.v.map((p) => n.dot(p) - offset);
        const above = d.some((x) => x > eps),
          below = d.some((x) => x < -eps);
        if (!above && !below) (n.dot(f.n) > 0 ? same : opposite).push(f);
        else if (!below) pos.push(f);
        else if (!above) neg.push(f);
        else {
          const a = [],
            b = [];
          f.v.forEach((v, i) => {
            const j = (i + 1) % d.length;
            if (d[i] >= -eps) a.push(v);
            if (d[i] <= eps) b.push(v);
            if ((d[i] > eps && d[j] < -eps) || (d[i] < -eps && d[j] > eps)) {
              const p = v.clone().lerp(f.v[j], d[i] / (d[i] - d[j]));
              a.push(p);
              b.push(p);
            }
          });
          if (a.length >= 3) pos.push({ v: a, n: f.n });
          if (b.length >= 3) neg.push({ v: b, n: f.n });
        }
      }
      return { pos, neg, same, opposite };
    }
    const A = faces(left),
      B = faces(right),
      buf = [];
    function clip(polys, boundary, inside, first, depth = 0) {
      if (!polys.length) return;
      check(depth < 900, '曲面が複雑です。断面の点数を減らしてください。');
      const plane = boundary[0];
      const tree = split(boundary, plane),
        cut = split(polys, plane);
      // A coincident face is emitted at most once. Route it through all
      // remaining boundaries to remove only the region common to both.
      const outer = first && op !== 'subtract' ? cut.same : [],
        inner = first && op === 'subtract' ? cut.opposite : [];
      const keepSame = outer.length > 0,
        keepOpp = inner.length > 0;
      const fwd = (keepSame !== inside ? cut.same : []).concat(keepOpp !== inside ? cut.opposite : []);
      const rev = (keepSame === inside ? cut.same : []).concat(keepOpp === inside ? cut.opposite : []);
      for (const [set, bound, keep] of [
        [cut.pos.concat(fwd), tree.pos, !inside],
        [cut.neg.concat(rev), tree.neg, inside],
      ]) {
        if (bound.length) clip(set, bound, inside, first, depth + 1);
        else if (keep)
          for (const f of set) {
            const v = !first && op === 'subtract' ? f.v.slice().reverse() : f.v;
            for (let i = 2; i < v.length; i++)
              buf.push(...v[0].toArray(), ...v[i - 1].toArray(), ...v[i].toArray());
          }
      }
    }
    check(A.length && B.length);
    clip(A, B, op === 'intersect', true);
    clip(B, A, op !== 'union', false);
    if (allowEmpty && !buf.length) return null;
    check(buf.length, '加工結果が空です。部品の重なりを確認してください。');
    const g = stitch(buf);
    if (allowEmpty && Math.abs(S.volume(g)) <= eps) return null;
    check(S.volume(g) > eps, '加工後の体積がありません。');
    return g;
  }
  // Offset each corner by the tangent distance. Only convex prisms are eligible.
  function bevel(p) {
    const a = S.parse(p.profile),
      r = S.number(p.edge.size),
      round = p.edge.kind === 'round',
      h = S.number(p.height);
    check(
      p.type === 'extrude' && r > 0 && 2 * r < h,
      '押し出しの高さの半分より小さな正の寸法を指定してください。',
    );
    const path = [],
      n = a.length;
    for (let i = 0; i < n; i++) {
      const v = a[i],
        u = a[(i + n - 1) % n].clone().sub(v),
        w = a[(i + 1) % n].clone().sub(v);
      check(u.cross(w) < -1e-7, '凸形状の押し出しに適用できます。');
      const limit = Math.min(u.length(), w.length()) / 2;
      u.normalize();
      w.normalize();
      const half = u.angleTo(w) / 2,
        t = r / Math.tan(half);
      check(t < limit, '辺に対して加工寸法が大きすぎます。');
      const center = v.clone().addScaledVector(u.clone().add(w).normalize(), r / Math.sin(half));
      const start = v.clone().addScaledVector(u, t),
        m = round ? 6 : 1;
      for (let j = 0; j <= m; j++)
        path.push(start.clone().rotateAround(center, ((Math.PI - 2 * half) * j) / m));
    }
    // Extrude the inset caps and grow back to the original envelope.
    const g = new T.ExtrudeGeometry(new T.Shape(path), {
      depth: h - 2 * r,
      bevelEnabled: true,
      bevelThickness: r,
      bevelSize: r * 0.98,
      bevelOffset: -r * 0.98,
      bevelSegments: round ? 6 : 1,
    });
    return g.rotateX(-Math.PI / 2).center();
  }
  function machine(p) {
    let g = p.edge ? bevel(p) : S.make(p);
    check(!p.holes || (Array.isArray(p.holes) && p.holes.length <= 20));
    for (const h of p.holes || []) {
      const r = S.number(h.diameter) / 2;
      check(r > 0 && ['x', 'y', 'z'].includes(h.axis), '穴径は正の値です。');
      g.computeBoundingBox();
      const length = g.boundingBox.getSize(new T.Vector3()).length() * 3 + 1;
      const bit = new T.CylinderGeometry(r, r, length, 48).toNonIndexed();
      if (h.axis === 'x') bit.rotateZ(Math.PI / 2);
      if (h.axis === 'z') bit.rotateX(Math.PI / 2);
      const a = S.number(h.a),
        b = S.number(h.b);
      bit.translate(...(h.axis === 'x' ? [0, a, b] : h.axis === 'y' ? [a, 0, b] : [a, b, 0]));
      const cut = boolean(g, bit, 'subtract');
      check(S.volume(g) - S.volume(cut) > eps, '穴が材料と交差していません。位置と径を確認してください。');
      g = cut;
    }
    return g;
  }
  function combine(rows) {
    const done = new Set(),
      busy = new Set();
    function resolve(r) {
      check(r, '工具部品が見つかりません。加工を解除してから削除してください。');
      if (done.has(r)) return r.g;
      check(!busy.has(r), '部品の加工が循環しています。');
      busy.add(r);
      const ops = r.p.ops || [];
      check(Array.isArray(ops) && ops.length <= 20);
      for (const op of ops) {
        const tool = rows.find((t) => t.p.id === op.id);
        const geom = resolve(tool);
        r.g = boolean(r.g, geom, op.kind);
        tool.hidden = true;
      }
      done.add(r);
      busy.delete(r);
      return r.g;
    }
    rows.forEach(resolve);
    return rows;
  }
  Object.assign(S, { boolean, machine, combine, extensions: [] });
  S.extensions.push(({ panel, element, input, edit, button }, tabs) => {
    tabs.加工 = (p) => {
      const ui = S.ui;
      const title = (s) => element('strong', panel, s);
      const line = () => {
        const el = element('div', panel);
        el.className = 's-fields';
        return el;
      };
      const act = (fn) =>
        edit((_, q) => {
          fn(q);
        });
      if (p.type === 'extrude') {
        title('外周と上下の縁');
        const size = input(panel, '加工寸法 mm', p.edge?.size || 2, () => {});
        for (const [kind, name] of [
          ['chamfer', '面取り'],
          ['round', '角丸'],
        ])
          button(panel, name, () => act((q) => (q.edge = { kind, size: size.valueAsNumber })));
        if (p.edge) button(panel, '縁の加工を解除', () => act((q) => delete q.edge));
      }
      title('貫通穴');
      const axis = input(panel, '穴の軸と位置', 'y', () => {}, 'select', {
        y: 'Y 軸（X, Z）',
        x: 'X 軸（Y, Z）',
        z: 'Z 軸（X, Y）',
      });
      const group = line(),
        args = ['穴径 mm', '位置 1', '位置 2'].map((s, i) => input(group, s, i ? 0 : 8, () => {}));
      button(panel, '穴をあける', () =>
        act((q) =>
          (q.holes ??= []).push({
            axis: axis.value,
            diameter: args[0].valueAsNumber,
            a: args[1].valueAsNumber,
            b: args[2].valueAsNumber,
          }),
        ),
      ).className = 's-primary';
      p.holes?.forEach((h, i) => {
        element('p', panel, h.axis.toUpperCase() + ' 軸　⌀' + h.diameter + '　(' + h.a + ', ' + h.b + ')');
        button(panel, '穴 ' + (i + 1) + ' を解除', () => act((q) => q.holes.splice(i, 1)));
      });
      title('立体同士の演算');
      const names = { union: '和', subtract: '差', intersect: '積' };
      const parts = ui.d.parts.filter((t) => t.id !== p.id);
      if (parts.length) {
        const tool = input(
          panel,
          '工具に使う部品',
          parts[0].id,
          () => {},
          'select',
          Object.fromEntries(parts.map((t) => [t.id, t.name])),
        );
        for (const [kind, label] of Object.entries(names))
          button(panel, label + { union: '・結合', subtract: '・切削', intersect: '・共通部' }[kind], () =>
            act((q) => (q.ops ??= []).push({ kind, id: +tool.value })),
          );
      } else element('p', panel, '部品を追加し、重ねてから加工する側を選びます。');
      p.ops?.forEach((o, i) =>
        button(panel, names[o.kind] + '　' + parts.find((t) => t.id === o.id).name + ' を解除', () =>
          act((q) => q.ops.splice(i, 1)),
        ),
      );
    };
  });
})(AltSolid, THREE, AltCAD);
