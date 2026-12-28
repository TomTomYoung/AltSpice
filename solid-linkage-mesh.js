// Manufacture local sections once per pose, then instance them on each radial plane.
(function (S, T, C) {
  'use strict';
  const { add, sub, mul, dist, unit, left, check } = C;
  const V = T.Vector3,
    M = T.Matrix4,
    tau = 2 * Math.PI;
  const shift = (x, y, z = 0) => new M().makeTranslation(x, y, z);
  const rotation = (v) => new M().makeRotationZ(Math.atan2(v[1], v[0]));
  const ring = (r, n = 16, origin = [0, 0]) =>
    Array.from({ length: n }, (_, i) =>
      add(origin, [r * Math.cos((tau * i) / n), r * Math.sin((tau * i) / n)]),
    );
  const vectors = (path) => path.map(([x, y]) => new T.Vector2(x, y));
  function plate(outline, holes, depth) {
    const shape = new T.Shape(vectors(outline));
    for (const hole of holes) shape.holes.push(new T.Path(vectors(hole)));
    return new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
  }
  function strip(points, w, thick, hole, centers) {
    const normals = points.slice(1).map((p, i) => left(unit(sub(p, points[i]))));
    const ends = points;
    const arc = (p, n) =>
      Array.from({ length: 7 }, (_, i) => add(p, mul(C.rotate([0, 0], (-(i + 1) * Math.PI) / 8)(n), w / 2)));
    const side = (k) =>
      ends.map((p, i) => {
        const a = normals[Math.max(0, i - 1)],
          b = normals[Math.min(i, normals.length - 1)];
        return add(p, mul(add(a, b), (k * w) / (2 * (1 + C.dot(a, b)))));
      });
    return plate(
      side(1).concat(
        arc(points.at(-1), normals.at(-1)),
        side(-1).reverse(),
        arc(points[0], mul(normals[0], -1)),
      ),
      centers.map((p) => ring(hole / 2, 16, p)),
      thick,
    );
  }
  function lathe(profile, n = 24) {
    return new T.LatheGeometry(vectors([...profile, profile[0]]), n).toNonIndexed();
  }
  function pin(r, depth) {
    return new T.CylinderGeometry(r, r, depth, 16).toNonIndexed().rotateX(Math.PI / 2);
  }
  function pack(gs) {
    const flat = [];
    for (const g of gs) for (const v of g.attributes.position.array) flat.push(v);
    return S.triangles(flat);
  }
  function hub(s, upper) {
    // Tabs occupy the opposite side of the radial plane from the corresponding blade.
    const outer = upper ? 13.8 : 9.15,
      inner = upper ? s.shaft / 2 + 0.1 : s.bore / 2;
    const x = upper ? 17 : 12,
      sign = upper ? 1 : -1,
      rim = [],
      pieces = [];
    const root = (z) => [Math.sqrt(outer * outer - z * z), -z];
    const z0 = upper ? 0.25 : -2.25,
      z1 = upper ? 2.25 : -0.25;
    for (let i = 0; i < s.n; i++) {
      const a = (tau * i) / s.n,
        r = new M().makeRotationY(a);
      const pts = [root(z1), [x + 1.8, -z1], [x + 1.8, -z0], root(z0)];
      const start = -Math.asin(z0 / outer),
        end = tau / s.n - Math.asin(z1 / outer);
      for (let k = 1; k < 4; k++) pts.push(C.polar(outer, start + ((end - start) * k) / 4));
      for (const p of pts) rim.push(C.rotate([0, 0], a)(p));
      const len = s.thick + 0.5;
      pieces.push(
        pin(s.pin / 2, len)
          .translate(x, 0, sign * (0.25 - len / 2))
          .applyMatrix4(r),
      );
    }
    pieces.push(plate(rim, [ring(inner, 48)], 4).rotateX(-Math.PI / 2));
    if (!upper)
      pieces.push(
        lathe(
          [
            [inner, -38],
            [9.3, -38],
            [9.3, -35],
            [8.9, -34],
            [8.9, -12],
            [9.4, -10],
            [9.4, -2],
            [inner, -2],
          ],
          48,
        ),
      );
    else
      pieces.push(
        lathe(
          [
            [inner, 2],
            [12, 2],
            [10, 6],
            [inner, 6],
          ],
          48,
        ),
      );
    return pack(pieces);
  }
  function handle() {
    // The origin is the lowest outside point of the 24 mm grip.
    const path = [
      [0, 180],
      [0, 52],
    ];
    for (let i = 1; i <= 20; i++)
      path.push([40 - 40 * Math.cos((i * Math.PI) / 20), 52 - 40 * Math.sin((i * Math.PI) / 20)]);
    path.push([80, 88]);
    const sides = 16,
      rings = path.map(([x, y], i) => {
        const [nx, ny] = left(unit(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(0, i - 1)])));
        return ring(12, sides).map(([a, z]) => [x + nx * a, y + ny * a, z]);
      });
    const buf = [];
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      buf.push(
        [...path[0], 0],
        rings[0][k],
        rings[0][j],
        [...path.at(-1), 0],
        rings.at(-1)[j],
        rings.at(-1)[k],
      );
      for (let i = 1; i < rings.length; i++) {
        const p = rings[i - 1],
          q = rings[i];
        buf.push(p[j], p[k], q[k], p[j], q[k], q[j]);
      }
    }
    return S.triangles(buf.flat());
  }

  function layout(s) {
    const slots = new Map(),
      geometries = new Map();
    function set(link, matrix, factory, group = link) {
      slots.set(link, {
        matrix,
        geometry() {
          if (!geometries.has(group)) geometries.set(group, factory());
          return geometries.get(group).clone();
        },
      });
    }
    if (s.kind === 'umbrella') {
      const { A, R, B, E, H, shaft, width, thick, hole, points } = s;
      const d = thick / 2 + 0.25,
        p = points.at(-2),
        r = shaft / 2;
      set('runner', shift(0, R[1]), () => hub(s, false));
      set('crown', shift(0, A[1]), () => hub(s, true));
      set('shaft', new M(), () =>
        lathe(
          [
            [r - 1, 230 - H],
            [r, 230 - H],
            [r, 14],
            [r - 1, 14],
          ],
          48,
        ),
      );
      set('handle', shift(0, 50 - H), handle);
      set('socket', new M(), () =>
        lathe([
          [6.1, 8],
          [9, 8],
          [9, 30],
          [0, 30],
          [0, 14],
          [6.1, 14],
        ]),
      );
      set('lamp', new M(), () =>
        lathe([
          [0, 30],
          [7, 30],
          [7, 46],
          [6, 48],
          [4, 50],
          [0, 50],
        ]),
      );
      for (let i = 0; i < s.n; i++) {
        const plane = new M().makeRotationY((tau * i) / s.n);
        const place = (x, y, z = 0) => plane.clone().multiply(shift(x, y, z));
        set(
          'rib' + i,
          place(...A, -d),
          () =>
            strip(
              points.map((q) => sub(q, A)),
              width,
              thick,
              hole,
              [[0, 0], sub(B, A)],
            ),
          'rib',
        );
        set(
          'brace' + i,
          place(...R, d).multiply(rotation(sub(B, R))),
          () => {
            const line = [
              [0, 0],
              [s.brace, 0],
            ];
            return strip(line, width, thick, hole, line);
          },
          'brace',
        );
        set('pin' + i, place(...B), () => pin(s.pin / 2, 2 * thick + 1), 'pin');
        // The socket covers the last 7 mm of the rib with radial clearance.
        set(
          'tip' + i,
          place(...E, -d)
            .multiply(rotation(sub(E, p)))
            .multiply(new M().makeRotationZ(-Math.PI / 2)),
          () =>
            lathe(
              [
                [3, -7],
                [5, -7],
                [5.8, -4],
                [5.8, 2],
                [4, 5],
                [0, 5],
                [0, 3],
                [3, 3],
              ],
              16,
            ),
          'tip',
        );
      }
    } else {
      const { A, B, P, D, reach, sign } = s,
        four = s.kind === 'four';
      function bar(id, a, b, z) {
        const line = [
          [0, 0],
          [dist(a, b), 0],
        ];
        set(id, shift(...a, z).multiply(rotation(sub(b, a))), () => strip(line, 11, 4, 5.4, line));
      }
      bar('crank', A, B, 5);
      bar('coupler', B, P, 10);
      if (four) {
        bar('out', D, P, 5);
        bar('base', A, D, 0);
      } else {
        set('out', shift(...P, 5), () =>
          plate(
            [
              [-11, -9],
              [11, -9],
              [11, 9],
              [-11, 9],
            ],
            [ring(2.7)],
            4,
          ),
        );
        set('base', new M(), () => {
          const lo = Math.min(-12, D[1] - 11),
            hi = Math.max(12, D[1] + 11);
          const x = sign * reach,
            b = -sign * 16;
          return plate(
            [
              [b, lo],
              [x, lo],
              [x, hi],
              [b, hi],
            ],
            [ring(2.7)],
            4,
          );
        });
      }
      for (const [id, v] of Object.entries({ A, B, C: P, ...(four ? { D } : {}) })) {
        const outer = id === 'A' || id === 'D';
        set('axle' + id, shift(...v, outer ? 2.5 : 7.5), () => pin(2.5, 10));
      }
    }
    return slots;
  }

  function linkageParts(doc) {
    const state = S.solveLinkage(doc),
      slots = layout(state),
      parts = new Map();
    for (const p of doc.parts)
      if (p.link != null) {
        const item = slots.get(p.link);
        check(
          item && !p.joint && !p.ops?.length && !p.holes?.length && !p.edge,
          '機構の部品と接続を確認してください。拘束部品の形状は共通寸法で指定します。',
        );
        slots.delete(p.link);
        parts.set(p.id, item);
      }
    check(!slots.size, '機構に必要な部品が不足しています。');
    for (const p of doc.parts)
      check(!p.ops?.some((op) => parts.has(op.id)), '拘束部品を加工工具には指定できません。');
    return { state, parts };
  }
  Object.assign(S, { linkageParts, linkageLayout: layout });
})(AltSolid, THREE, AltCAD);
