// Model coordinates are millimetres. Y increases down the sheet, including for DXF imports.
(function (root) {
  'use strict';
  const tau = 2 * Math.PI,
    eps = 1e-7,
    add = (a, b) => [a[0] + b[0], a[1] + b[1]],
    sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const mul = (a, s) => [a[0] * s, a[1] * s],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1],
    cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const norm = (a) => Math.hypot(...a),
    dist = (a, b) => norm(sub(a, b)),
    unit = (a) => mul(a, 1 / (norm(a) || 1)),
    left = (a) => [-a[1], a[0]];
  const mix = (a, b, t = 0.5) => add(a, mul(sub(b, a), t)),
    angle = (a) => Math.atan2(a[1], a[0]),
    polar = (r, t) => [r * Math.cos(t), r * Math.sin(t)];
  const mod = (t) => ((t % tau) + tau) % tau,
    clone = (a) => JSON.parse(JSON.stringify(a));
  function check(ok, msg = '図面の形式または数値を確認してください。') {
    if (!ok) throw Error(msg);
  }
  const kinds = { line: 2, box: 2, circle: 2, arc: 3, bezier: 4, dim: 3, text: 1, leader: 2, poly: 0 };
  const names = {
    line: '直線',
    box: '長方形',
    circle: '円',
    arc: '円弧',
    bezier: 'ベジェ',
    dim: '寸法',
    text: '文字',
    leader: '引出線',
    poly: '折れ線',
  };
  const rules = { parallel: '平行', normal: '垂直', equal: '等長', center: '同心' };
  const baseLayer = (name, color = '#163651', dash = 'solid') => ({
    name,
    color,
    dash,
    visible: true,
    locked: false,
  });
  function empty() {
    return {
      format: 'AltSpice-CAD-1',
      paper: 'A4',
      portrait: false,
      scale: 1,
      unit: 'mm',
      grid: 5,
      layers: [
        baseLayer('外形'),
        baseLayer('寸法', '#007469'),
        baseLayer('中心線', '#637e93', 'center'),
        baseLayer('補助線', '#8b5e35', 'dash'),
      ],
      items: [],
      links: [],
      serial: 0,
    };
  }
  function paper(d) {
    const p = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594] }[d.paper];
    return (d.portrait ? p.slice().reverse() : p).map((v) => v * d.scale);
  }
  function arc(p) {
    const [a, b, c] = p,
      u = sub(b, a),
      v = sub(c, a),
      det = 2 * cross(u, v);
    check(Math.abs(det) > eps, '一直線上にない3点を指定してください。');
    const o = add(a, mul(sub(mul(left(u), dot(v, v)), mul(left(v), dot(u, u))), 1 / det));
    const s = angle(sub(a, o)),
      mid = mod(angle(sub(b, o)) - s),
      end = mod(angle(sub(c, o)) - s);
    return { o, r: dist(a, o), s, w: mid <= end ? end : end - tau };
  }
  function circle(e) {
    return e.k === 'arc' ? arc(e.p) : { o: e.p[0], r: dist(...e.p), s: 0, w: tau };
  }
  function onArc(e, p) {
    if (e.k !== 'arc') return true;
    const { o, s, w } = arc(e.p),
      t = mod((angle(sub(p, o)) - s) * Math.sign(w));
    return t < Math.abs(w) + eps || t > tau - eps;
  }
  function corners([a, b]) {
    return [a, [b[0], a[1]], b, [a[0], b[1]]];
  }
  function sample(e, res = 64) {
    const p = e.p;
    if (e.k === 'box') return corners(p);
    if (e.k === 'arc' || e.k === 'circle') {
      const { o, r, s, w } = circle(e);
      return Array.from({ length: res + 1 }, (_, i) => add(o, polar(r, s + (w * i) / res)));
    }
    if (e.k === 'bezier')
      return Array.from({ length: res + 1 }, (_, i) => {
        let q = p,
          t = i / res;
        while (q.length > 1) q = q.slice(1).map((v, j) => mix(q[j], v, t));
        return q[0];
      });
    return p;
  }
  function anchors(e) {
    const p = e.p;
    if (e.k === 'circle') {
      const { o, r } = circle(e);
      return [o, p[1], ...[0, 1, 2, 3].map((i) => add(o, polar(r, (i * Math.PI) / 2)))];
    }
    if (e.k === 'arc') {
      const { o, r, s, w } = arc(p);
      return [p[0], p[2], o, add(o, polar(r, s + w / 2))];
    }
    if (e.k === 'line') return [...p, mix(...p)];
    if (e.k === 'box') {
      const c = corners(p);
      return [...c, ...c.map((v, i) => mix(v, c[(i + 1) % 4])), mix(...p)];
    }
    if (e.k === 'poly' && e.closed && p.length === 4)
      return [...p, ...p.map((v, i) => mix(v, p[(i + 1) % 4])), mix(p[0], p[2])];
    if (e.k === 'bezier') return [p[0], p[3], sample(e, 2)[1]];
    return p;
  }
  const round = (e) => e.k === 'circle' || e.k === 'arc';
  function segments(e) {
    if (round(e) || ['text', 'dim'].includes(e.k)) return [];
    const p = sample(e, 24).slice();
    if (e.closed || e.k === 'box') p.push(p[0]);
    return p
      .slice(1)
      .map((v, i) => [p[i], v])
      .filter((z) => dist(...z) > eps);
  }
  function intersectLines([a, b], [c, d], extend = false) {
    const r = sub(b, a),
      s = sub(d, c),
      z = cross(r, s);
    if (Math.abs(z) < eps) return [];
    const t = cross(sub(c, a), s) / z,
      u = cross(sub(c, a), r) / z;
    if (!extend && (Math.min(t, u) < -eps || Math.max(t, u) > 1 + eps)) return [];
    return [add(a, mul(r, t))];
  }
  function intersections(a, b) {
    if (!round(a) && round(b)) return intersections(b, a);
    if (!round(a)) {
      const bs = segments(b);
      return segments(a).flatMap((l) => bs.flatMap((v) => intersectLines(l, v)));
    }
    const { o, r } = circle(a);
    if (round(b)) {
      const { o: q, r: t } = circle(b),
        d = dist(o, q);
      if (d < eps || d > r + t + eps || d < Math.abs(r - t) - eps) return [];
      const u = unit(sub(q, o)),
        h = (r * r - t * t + d * d) / (2 * d),
        m = add(o, mul(u, h));
      return [-1, 1]
        .map((s) => add(m, mul(left(u), s * Math.sqrt(Math.max(0, r * r - h * h)))))
        .filter((p) => onArc(a, p) && onArc(b, p));
    }
    return segments(b).flatMap(([p, q]) => {
      const u = unit(sub(q, p)),
        t = dot(sub(o, p), u),
        h2 = r * r - dist(o, add(p, mul(u, t))) ** 2;
      if (h2 < -eps) return [];
      return [-1, 1]
        .map((s) => t + s * Math.sqrt(Math.max(0, h2)))
        .filter((v) => v >= -eps && v <= dist(p, q) + eps)
        .map((v) => add(p, mul(u, v)))
        .filter((v) => onArc(a, v));
    });
  }
  function tangents(e, from) {
    const { o, r } = circle(e),
      d = dist(o, from);
    if (d <= r) return [];
    const a = angle(sub(from, o)),
      b = Math.acos(r / d);
    return [a + b, a - b].map((t) => add(o, polar(r, t))).filter((p) => onArc(e, p));
  }
  function snap(items, p, tol, start, grid = 0) {
    let hit = null;
    function test(q, kind, ref) {
      const gap = dist(p, q);
      if (gap <= tol && (!hit || gap < hit.gap - eps)) hit = { p: q, gap, kind, ref };
    }
    const near = [];
    for (const e of items) {
      if (e.k === 'dim') continue;
      const pts = anchors(e);
      pts.forEach((q, i) => {
        const mid =
          (e.k === 'line' && i === 2) ||
          (e.k === 'box' && i >= 4 && i < 8) ||
          (e.k === 'arc' && i === 3) ||
          (e.k === 'bezier' && i === 2);
        const center = (e.k === 'circle' && !i) || (e.k === 'arc' && i === 2) || (e.k === 'box' && i === 8);
        test(q, center ? '中心' : mid ? '中点' : '端点', e.id ? [e.id, i] : null);
      });
      if (round(e)) {
        const { o, r } = circle(e);
        if (start) tangents(e, start).forEach((q) => test(q, '接点'));
        if (Math.abs(dist(o, p) - r) <= tol) near.push(e);
      } else {
        for (const [a, b] of segments(e)) {
          const v = sub(b, a),
            u = dot(sub(p, a), v) / dot(v, v);
          if (dist(p, mix(a, b, Math.min(1, Math.max(0, u)))) <= tol) near.push({ k: 'line', p: [a, b] });
        }
      }
    }
    for (let i = 0; i < Math.min(near.length, 48); i++)
      for (let j = 0; j < i; j++) intersections(near[i], near[j]).forEach((q) => test(q, '交点'));
    return hit || { p: grid ? p.map((v) => Math.round(v / grid) * grid) : p, kind: grid ? '格子' : '' };
  }
  function insert(d, e) {
    const obj = { layer: 0, ...e, id: ++d.serial };
    d.items.push(obj);
    return obj;
  }
  function canLink(k, a, b) {
    return k === 'center'
      ? round(a) && round(b)
      : a.k === 'line' && b.k === 'line' && Object.hasOwn(rules, k);
  }
  function solve(d) {
    const map = new Map(d.items.map((e) => [e.id, e])),
      deps = new Map(),
      done = new Set(),
      active = new Set();
    for (const { a, b, k } of d.links) {
      check(
        map.has(a) && map.has(b) && canLink(k, map.get(a), map.get(b)),
        'この組み合わせには拘束を適用できません。'
      );
      const list = deps.get(b) || [];
      check(
        !list.some((x) => (x.k === 'equal') === (k === 'equal')),
        '同じ種類の拘束があります。解除してから設定してください。'
      );
      list.push({ a, k });
      deps.set(b, list);
    }
    function visit(id) {
      if (done.has(id)) return;
      check(!active.has(id), '拘束が循環しています。基準側を確認してください。');
      active.add(id);
      const e = map.get(id);
      for (const { a, k } of deps.get(id) || []) {
        visit(a);
        const f = map.get(a);
        if (k === 'center') {
          const delta = sub(circle(f).o, circle(e).o);
          e.p = e.p.map((p) => add(p, delta));
        } else {
          let v = sub(f.p[1], f.p[0]),
            u = sub(e.p[1], e.p[0]);
          if (k === 'normal') v = left(v);
          const dir = dot(u, v) < 0 ? -1 : 1;
          e.p[1] = add(e.p[0], k === 'equal' ? mul(unit(u), norm(v)) : mul(unit(v), dir * norm(u)));
        }
      }
      done.add(id);
      active.delete(id);
    }
    for (const id of deps.keys()) visit(id);
    for (const e of d.items)
      if (e.k === 'dim' && e.refs) {
        e.refs.forEach((r, i) => {
          if (!r) return;
          const f = map.get(r[0]);
          check(f && f.k !== 'dim' && anchors(f)[r[1]], '寸法の参照先がありません。');
          e.p[i] = anchors(f)[r[1]].slice();
        });
      }
    return d;
  }
  function valid(d) {
    const num = (v) => Number.isFinite(v) && Math.abs(v) <= 1e8;
    check(
      d?.format === 'AltSpice-CAD-1' &&
        ['A4', 'A3', 'A2', 'A1'].includes(d.paper) &&
        ['mm', 'cm', 'in'].includes(d.unit) &&
        num(d.scale) &&
        d.scale >= 0.01 &&
        d.scale <= 1000 &&
        num(d.grid) &&
        d.grid >= 0 &&
        Number.isSafeInteger(d.serial) &&
        d.serial < 1e9 &&
        d.serial >= 0 &&
        typeof d.portrait === 'boolean' &&
        Array.isArray(d.items) &&
        d.items.length <= 10000 &&
        Array.isArray(d.layers) &&
        d.layers.length &&
        d.layers.length <= 128 &&
        Array.isArray(d.links) &&
        d.links.length <= 4000
    );
    const color = (c) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c);
    for (const l of d.layers)
      check(
        typeof l.name === 'string' &&
          l.name.trim() &&
          l.name.length <= 60 &&
          color(l.color) &&
          ['solid', 'dash', 'center'].includes(l.dash) &&
          typeof l.visible === 'boolean' &&
          typeof l.locked === 'boolean'
      );
    const ids = new Set();
    let count = 0;
    for (const e of d.items) {
      check(
        e &&
          typeof e.k === 'string' &&
          Object.hasOwn(kinds, e.k) &&
          Number.isSafeInteger(e.id) &&
          e.id > 0 &&
          e.id <= d.serial &&
          !ids.has(e.id) &&
          Number.isInteger(e.layer) &&
          d.layers[e.layer]
      );
      ids.add(e.id);
      check(
        Array.isArray(e.p) &&
          (kinds[e.k] ? e.p.length === kinds[e.k] : e.p.length >= 2) &&
          e.p.every((p) => Array.isArray(p) && p.length === 2 && p.every(num))
      );
      count += e.p.length;
      check(count <= 150000, '図形の頂点が多すぎます。');
      if (e.k === 'line' || e.k === 'circle') check(dist(...e.p) > eps, '長さを 0 より大きくしてください。');
      if (e.k === 'box')
        check(
          e.p[0].every((v, i) => Math.abs(e.p[1][i] - v) > eps),
          '長方形の幅と高さが必要です。'
        );
      if (e.k === 'arc') arc(e.p);
      if (e.anchor != null) check(['middle', 'start', 'end'].includes(e.anchor));
      if (e.weight != null) check(num(e.weight) && e.weight >= 1 && e.weight <= 1000);
      if (e.halo != null) check(num(e.halo) && e.halo >= 0);
      if (e.closed != null) check(typeof e.closed === 'boolean');
      if (e.k === 'text' || e.k === 'leader') check(typeof e.text === 'string' && e.text.length <= 2000);
      if (e.refs != null)
        check(
          e.k === 'dim' &&
            Array.isArray(e.refs) &&
            e.refs.length === 2 &&
            e.refs.every(
              (r) => r === null || (Array.isArray(r) && r.length === 2 && r.every(Number.isSafeInteger))
            )
        );
      if (e.group != null) check(Number.isSafeInteger(e.group) && e.group > 0 && e.group <= d.serial);
      if (e.prefix != null) check(['R', '⌀'].includes(e.prefix));
      if (e.axis != null) check(['x', 'y', 'free'].includes(e.axis));
      if (e.color != null) check(color(e.color));
      if (e.fill != null) check(color(e.fill) || e.fill === 'none');
      if (e.dash != null) check(['solid', 'dash', 'center'].includes(e.dash));
      if (e.width != null) check(num(e.width) && e.width >= 0);
      if (e.size != null) check(num(e.size) && e.size > 0);
      if (e.rotation != null) check(num(e.rotation));
    }
    return solve(d);
  }
  function remove(d, ids) {
    const drop = new Set(ids);
    d.items = d.items.filter((e) => !drop.has(e.id) && !e.refs?.some((r) => r && drop.has(r[0])));
    d.links = d.links.filter((l) => !drop.has(l.a) && !drop.has(l.b));
  }
  function transformed(e, fn) {
    const f = clone(e);
    if (f.k === 'box') {
      f.p = corners(f.p);
      f.k = 'poly';
      f.closed = true;
    }
    f.p = f.p.map(fn);
    if (f.k === 'text' || f.k === 'leader') {
      const x = e.p.at(-1),
        v = polar(1, ((e.rotation || 0) * Math.PI) / 180);
      f.rotation = (angle(sub(fn(add(x, v)), fn(x))) * 180) / Math.PI;
    }
    if (f.k === 'dim' && f.axis && f.axis !== 'free') {
      const v = f.axis === 'x' ? [1, 0] : [0, 1],
        q = sub(fn(v), fn([0, 0]));
      f.axis = Math.abs(q[0]) < eps ? 'y' : Math.abs(q[1]) < eps ? 'x' : 'free';
    }
    return f;
  }
  function copy(d, ids, fn) {
    const sel = new Set(ids),
      map = new Map(),
      gs = new Map(),
      news = [];
    for (const e of d.items.filter((e) => sel.has(e.id))) {
      const f = transformed(e, fn);
      if (f.group) {
        if (!gs.has(f.group)) gs.set(f.group, ++d.serial);
        f.group = gs.get(f.group);
      }
      const obj = insert(d, f);
      map.set(e.id, obj.id);
      news.push(obj);
    }
    for (const e of news)
      if (e.refs) e.refs = e.refs.map((r) => (r && map.has(r[0]) ? [map.get(r[0]), r[1]] : null));
    for (const l of d.links.slice())
      if (sel.has(l.a) && sel.has(l.b)) d.links.push({ a: map.get(l.a), b: map.get(l.b), k: l.k });
    return news.map((e) => e.id);
  }
  const rotate = (o, a) => (p) => {
    const v = sub(p, o);
    return add(o, add(mul(v, Math.cos(a)), mul(left(v), Math.sin(a))));
  };
  function reflect(a, b) {
    const u = unit(sub(b, a));
    check(dist(a, b) > eps, '鏡軸の2点は離してください。');
    return (p) => sub(add(a, mul(u, 2 * dot(sub(p, a), u))), sub(p, a));
  }
  function offset(e, r) {
    const f = clone(e);
    delete f.group;
    if (e.k === 'line') {
      const v = mul(unit(left(sub(e.p[1], e.p[0]))), r);
      f.p = e.p.map((p) => add(p, v));
    } else if (round(e)) {
      const c = circle(e);
      check(c.r + r > eps, '半径が残る距離を指定してください。');
      f.p = e.p.map((p) => add(c.o, mul(sub(p, c.o), 1 + r / c.r)));
    } else if (e.k === 'box') {
      const [a, b] = e.p,
        u = sub(b, a).map(Math.sign);
      check(
        sub(b, a).every((v) => Math.abs(v) + 2 * r > eps),
        '長方形が消える距離です。'
      );
      f.p = [sub(a, mul(u, r)), add(b, mul(u, r))];
    } else throw Error('直線・長方形・円・円弧を選択してください。');
    return f;
  }
  // The first line is the boundary. The second click identifies the end to trim or extend.
  function cut(a, b, hit, extend) {
    check(a.k === 'line' && b.k === 'line', '直線を順に2本選択してください。');
    const [q] = intersectLines(a.p, b.p, true);
    check(q, '平行な直線は交わりません。');
    const [x, y] = b.p,
      u = sub(y, x),
      t = dot(sub(q, x), u) / dot(u, u);
    check(
      extend ? t < -eps || t > 1 + eps : t > eps && t < 1 - eps,
      extend ? 'すでに交差しています。' : '交点が切り取る線の外にあります。'
    );
    b.p[extend ? (t < 0 ? 0 : 1) : dot(sub(hit, q), u) < 0 ? 0 : 1] = q;
  }
  function fillet(a, b, r, ha, hb) {
    check(a.k === 'line' && b.k === 'line' && r > eps, '直線を2本選び、正の半径を指定してください。');
    const [q] = intersectLines(a.p, b.p, true);
    check(q, '平行な直線には角丸を作れません。');
    function end(e, h) {
      const t = unit(sub(e.p[1], e.p[0])),
        v = h || mix(...e.p);
      let i = dot(t, sub(v, q)) > 0 ? 1 : 0;
      if (dist(q, e.p[i]) < eps) i = 1 - i;
      return [i, sub(e.p[i], q)];
    }
    const [i, u] = end(a, ha),
      [j, v] = end(b, hb);
    const half = Math.acos(Math.min(1, Math.max(-1, dot(unit(u), unit(v))))) / 2;
    const len = r / Math.tan(half);
    check(len < Math.min(norm(u), norm(v)) - eps, '半径が大きすぎます。');
    const A = add(q, mul(unit(u), len)),
      B = add(q, mul(unit(v), len));
    const mid = add(q, mul(unit(add(unit(u), unit(v))), r / Math.sin(half) - r));
    a.p[1 - i] = A;
    b.p[1 - j] = B;
    return { k: 'arc', p: [A, mid, B], layer: a.layer };
  }
  const api = {
    tau,
    eps,
    add,
    sub,
    mul,
    dot,
    cross,
    norm,
    dist,
    unit,
    left,
    mix,
    angle,
    polar,
    mod,
    clone,
    check,
    kinds,
    names,
    rules,
    canLink,
    baseLayer,
    empty,
    paper,
    arc,
    circle,
    corners,
    sample,
    anchors,
    round,
    segments,
    intersections,
    tangents,
    snap,
    insert,
    solve,
    valid,
    remove,
    copy,
    rotate,
    reflect,
    offset,
    cut,
    fillet,
  };
  root.AltCAD = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
