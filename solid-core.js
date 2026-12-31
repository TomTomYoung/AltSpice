// Millimetres, right-handed, Y up. All operations produce triangle geometry.
(function (S, T, C) {
  'use strict';
  const { check, dist } = C,
    { Vector2: V2, Vector3: V, ShapeUtils: U } = T;
  const types = { extrude: '押し出し', revolve: '回転体', sweep: '掃引', loft: 'ロフト' };
  const profiles = {
    extrude: '-32,-18 32,-18 32,9 23,18 -23,18 -32,9',
    revolve: '6,-24 17,-24 19,-22 19,-18 12,-16 10,-12 10,12 12,16 19,18 19,22 17,24 6,24',
    sweep: Array.from({ length: 24 }, (_, i) =>
      [4 * Math.cos((i * Math.PI) / 12), 4 * Math.sin((i * Math.PI) / 12)]
        .map((n) => +n.toFixed(3))
        .join(','),
    ).join(' '),
    loft: '-26,-18 26,-18 26,18 -26,18',
    sections: '0,12,10 0.12,18,16 0.45,9,8 0.83,13,11 0.96,20,14 1,16,10',
  };
  function part(type, id) {
    check(Object.hasOwn(types, type));
    return {
      type,
      id,
      name: types[type] + ' ' + id,
      profile: profiles[type],
      end: '-10,-12 10,-12 10,12 -10,12',
      path: type === 'sections' ? '0,40,0 4,15,0 0,-40,3' : '-30,0,0 -20,18,0 0,22,10 18,15,18 30,0,15',
      height: type === 'loft' ? 42 : 18,
      twist: 0,
      x: 0,
      y: 0,
      z: 0,
      rx: 0,
      ry: 0,
      rz: 0,
    };
  }
  function number(v) {
    check(Number.isFinite(v) && Math.abs(v) <= 1e5, '数値を ±100000 以内で指定してください。');
    return v;
  }
  function parse(s, path = false) {
    check(typeof s === 'string' && s.length < 40000, '座標列が長すぎます。');
    const a = s
      .trim()
      .split(/\s+/)
      .map((t) => {
        const p = t.split(',');
        check(
          (p.length === 2 || (path && p.length === 3)) && p.every((x) => x.length),
          '点は x,y の形式で空白で区切ります。',
        );
        return p.map((v) => number(Number(v)));
      });
    if (!path && a.length > 1 && dist(a.at(-1), a[0]) < 1e-6) a.pop();
    check(a.length >= (path ? 2 : 3) && a.length <= 384, '断面は3点、経路は2点以上、最大384点です。');
    if (path) {
      const q = a.map((p) => new V(...p));
      check(
        q.every((v, i) => !i || v.distanceTo(q[i - 1]) > 1e-6),
        '経路に重複点があります。',
      );
      return q;
    }
    const q = a.map((p) => new V2(...p));
    check(
      q.every((v, i) => v.distanceTo(q[(i + 1) % q.length]) > 1e-6) && Math.abs(U.area(q)) > 1e-6,
      '断面の面積と重複点を確認してください。',
    );
    const side = (a, b, c) => C.cross(C.sub(b, a), C.sub(c, a));
    for (let i = 0; i < a.length; i++)
      for (let j = i + 2; j < a.length; j++) {
        if (i === 0 && j === a.length - 1) continue;
        const p = a[i],
          b = a[i + 1],
          c = a[j],
          d = a[(j + 1) % a.length];
        if (
          p.some(
            (v, k) => Math.max(v, b[k]) < Math.min(c[k], d[k]) || Math.max(c[k], d[k]) < Math.min(v, b[k]),
          )
        )
          continue;
        check(
          side(p, b, c) * side(p, b, d) > 0 || side(c, d, p) * side(c, d, b) > 0,
          '輪郭が交差しています。',
        );
      }
    if (U.area(q) < 0) q.push(...q.splice(1).reverse());
    return q;
  }
  // Stitch an unordered chain of edges, preserving dimensions. CAD Y points down.
  function trace(items, path = false, radial = false) {
    check(
      items.length && items.every((e) => ['line', 'box', 'poly', 'arc', 'bezier', 'circle'].includes(e.k)),
      '製図で輪郭または経路を選択してください。',
    );
    const edges = items.map((e) => C.sample(e, e.k === 'circle' ? 48 : 24).slice());
    let pts = edges.shift();
    const near = (a, b) => dist(a, b) < 1e-5;
    while (edges.length) {
      let i = edges.findIndex((e) => [pts[0], pts.at(-1)].some((v) => near(v, e[0]) || near(v, e.at(-1))));
      check(i >= 0, 'ひと続きの線を選んでください。');
      const [edge] = edges.splice(i, 1);
      if (!near(pts.at(-1), edge[0]) && !near(pts.at(-1), edge.at(-1))) pts.reverse();
      if (!near(pts.at(-1), edge[0])) edge.reverse();
      pts.push(...edge.slice(1));
    }
    if (!path) {
      if (near(pts[0], pts.at(-1))) pts.pop();
      else check(items.length === 1 && (items[0].closed || items[0].k === 'box'), '輪郭を閉じてください。');
    }
    const lo = [0, 1].map((i) => Math.min(...pts.map((p) => p[i]))),
      hi = [0, 1].map((i) => Math.max(...pts.map((p) => p[i])));
    const x = radial ? lo[0] : (lo[0] + hi[0]) / 2,
      y = (lo[1] + hi[1]) / 2;
    return pts.map((p) => [+(p[0] - x).toFixed(5), +(y - p[1]).toFixed(5)].join(',')).join(' ');
  }
  function triangles(flat) {
    check(
      flat.length && flat.length <= 1800000 && flat.every(Number.isFinite),
      '形状が空か、頂点数が上限を超えています。',
    );
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(flat, 3));
    g.computeVertexNormals();
    g.computeBoundingBox();
    return g;
  }
  function loft(a, b, h, twist) {
    // Subdivide both perimeters at their combined breakpoints to retain every corner.
    function perimeter(p) {
      const t = [0];
      p.forEach((v, i) => t.push(t.at(-1) + v.distanceTo(p[(i + 1) % p.length])));
      return t.map((v) => v / t.at(-1));
    }
    const ta = perimeter(a),
      tb = perimeter(b);
    const knots =
      a.length === b.length
        ? null
        : [...new Set(ta.concat(tb).map((t) => +t.toFixed(9)))].sort((x, y) => x - y).slice(0, -1);
    function divide(p, t) {
      return !knots
        ? p
        : knots.map((u) => {
            let i = t.findIndex((x) => x > u + 1e-10) - 1;
            return p[i].clone().lerp(p[(i + 1) % p.length], (u - t[i]) / (t[i + 1] - t[i]));
          });
    }
    a = divide(a, ta);
    b = divide(b, tb);
    const buf = [],
      n = a.length,
      m = Math.max(1, Math.ceil(Math.abs(twist) / 10));
    check(m <= 72, 'ねじれ角は ±720° 以内です。');
    let prev;
    for (let j = 0; j <= m; j++) {
      const t = j / m,
        p = a.map((v, i) =>
          v
            .clone()
            .lerp(b[i], t)
            .rotateAround(new V2(), (t * twist * Math.PI) / 180),
        );
      check(U.area(p) > 1e-6, 'ロフト断面の頂点の対応を確認してください。');
      const next = p.map((v) => [v.x, v.y, h * t]);
      if (j === 0 || j === m)
        for (const face of U.triangulateShape(p, []))
          for (const i of j ? face : face.reverse()) buf.push(...next[i]);
      if (j)
        for (let i = 0; i < n; i++) {
          const k = (i + 1) % n;
          buf.push(...prev[i], ...prev[k], ...next[k], ...prev[i], ...next[k], ...next[i]);
        }
      prev = next;
    }
    return triangles(buf);
  }
  function make(p) {
    if (p.type === 'sections') {
      check(S.sections, '多断面掃引を読み込んでください。');
      const profile = p.profile.trim().split(/\s+/).map(t => t.split(',').map(Number));
      const axis = p.axis || [1, 0, 0];
      check(Array.isArray(axis) && axis.length === 3 && axis.every(Number.isFinite));
      const row = S.sections(parse(p.path, true), profile, new V(...axis), p.sides, p.steps, p.muscle);
      if (p.muscle) S.shapeMuscle(row,p.muscle);
      if (p.tooth || p.sculpt) {
        check(Array.isArray(p.partFrame) && p.partFrame.length === 16 && p.partFrame.every(Number.isFinite));
        const frame=new T.Matrix4().fromArray(p.partFrame);
        if(p.tooth)S.teeth.shape(row,p.tooth,frame);
        else S.shapeSections(row,p.sculpt,frame);
      }
      const g = row.mesh.toNonIndexed();
      row.mesh.dispose();
      g.center();
      g.computeBoundingBox();
      return g;
    }
    const a = parse(p.profile),
      h = number(p.height);
    check(h > 0, '高さは正の値です。');
    let g;
    if (p.type === 'revolve') {
      check(
        a.every((v) => v.x >= 0),
        '回転軸からの半径は0以上です。',
      );
      g = new T.LatheGeometry([...a, a[0]], 48).toNonIndexed();
    } else if (p.type === 'loft') {
      g = loft(a, parse(p.end), h, number(p.twist));
      g.rotateX(-Math.PI / 2);
    } else if (p.type === 'sweep') {
      const curve = new T.CatmullRomCurve3(parse(p.path, true));
      g = new T.ExtrudeGeometry(new T.Shape(a), {
        steps: Math.min(160, Math.max(40, curve.points.length * 4)),
        bevelEnabled: false,
        extrudePath: curve,
      });
    } else {
      check(p.type === 'extrude', '形状の種類が不明です。');
      g = new T.ExtrudeGeometry(new T.Shape(a), { depth: h, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
    }
    g.center();
    g.computeBoundingBox();
    return g;
  }
  function placement(p) {
    return new T.Matrix4()
      .makeRotationFromEuler(new T.Euler(...[p.rx, p.ry, p.rz].map((v) => (number(v) * Math.PI) / 180)))
      .setPosition(number(p.x), number(p.y), number(p.z));
  }
  function each(g, fn) {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i += 3)
      fn(...[0, 1, 2].map((k) => new V().fromBufferAttribute(pos, i + k)));
  }
  function volume(g) {
    let s = 0;
    each(g, (a, b, c) => (s += a.dot(b.cross(c))));
    return s / 6;
  }
  function build(d) {
    check(
      d?.format === 'AltSpice-3D-1' && Array.isArray(d.parts) && d.parts.length <= 64,
      'AltSpiceの3D設計データを選択してください。部品は64点までです。',
    );
    if (S.resolve) d = S.resolve(d);
    const ids = new Set(),
      linkage = d.linkage && S.linkageParts(d),
      transforms = S.assembly?.(d, linkage);
    const rows = d.parts.map((p) => {
      check(
        Number.isSafeInteger(p.id) &&
          p.id > 0 &&
          p.id < 1e6 &&
          !ids.has(p.id) &&
          typeof p.name === 'string' &&
          p.name.length <= 80,
      );
      ids.add(p.id);
      if (S.appearance) S.appearance(p);
      const matrix = transforms?.get(p.id) || placement(p);
      const local = linkage?.parts.get(p.id)?.geometry() || (S.machine ? S.machine(p) : make(p));
      const g = local.applyMatrix4(matrix);
      if (!g.boundingBox) g.computeBoundingBox();
      check(volume(g) > 1e-6, '立体の体積を確認してください。');
      return { p, g, matrix };
    });
    if (S.combine) S.combine(rows);
    if (S.properties) for (const r of rows) S.mass(r.g, S.properties(r.p));
    if (linkage) rows.motion = linkage.state;
    return rows;
  }
  Object.assign(S, { types, part, number, parse, trace, triangles, make, placement, build, each, volume });
})((globalThis.AltSolid = {}), THREE, AltCAD);
