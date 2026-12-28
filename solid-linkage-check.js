// Sample the actual evaluated solids, including pin holes and any added parts.
// Proper transverse crossings plus an interior probe. Contacts alone are not hits.
(function (S, T) {
  'use strict';
  const V = T.Vector3,
    Box = T.Box3,
    eps = 1e-5;
  function tree(tris) {
    const box = new Box();
    for (const t of tris) box.union(t.box);
    if (tris.length <= 8) return { box, tris };
    const { x, y, z } = box.getSize(new V());
    const k = x > y && x > z ? 'x' : y > z ? 'y' : 'z';
    tris.sort((a, b) => a.center[k] - b.center[k]);
    const split = tris.length >> 1;
    return { box, l: tree(tris.slice(0, split)), r: tree(tris.slice(split)) };
  }
  function surface(g) {
    const tris = [];
    S.each(g, (a, b, c) => {
      const normal = b.clone().sub(a).cross(c.clone().sub(a));
      if (normal.lengthSq() < 1e-14) return;
      const points = [a, b, c],
        center = a
          .clone()
          .add(b)
          .add(c)
          .multiplyScalar(1 / 3);
      tris.push({
        a,
        b,
        c,
        points,
        center,
        normal: normal.normalize(),
        box: new Box().setFromPoints(points),
      });
    });
    return tree(tris);
  }
  function slice(t, plane, axis) {
    const ds = t.points.map((p) => plane.normal.dot(p) - plane.normal.dot(plane.a));
    if (Math.min(...ds) >= -eps || Math.max(...ds) <= eps) return null;
    const ends = [];
    ds.forEach((h, i) => {
      const j = (i + 1) % 3;
      if (h > 0 !== ds[j] > 0) {
        const u = t.points[i].dot(axis),
          v = t.points[j].dot(axis);
        ends.push(u + ((v - u) * h) / (h - ds[j]));
      }
    });
    return ends.sort((a, b) => a - b);
  }
  function crosses(a, b) {
    if (!a.box.intersectsBox(b.box)) return false;
    if (a.l) return crosses(a.l, b) || crosses(a.r, b);
    if (b.l) return crosses(a, b.l) || crosses(a, b.r);
    for (const t of a.tris)
      for (const u of b.tris) {
        if (!t.box.intersectsBox(u.box)) continue;
        const axis = t.normal.clone().cross(u.normal);
        if (axis.lengthSq() < 1e-16) continue;
        axis.normalize();
        const x = slice(t, u, axis),
          y = x && slice(u, t, axis);
        if (y && Math.min(x[1], y[1]) - Math.max(x[0], y[0]) > eps) return true;
      }
    return false;
  }
  const rayDir = new V(1, 0.37191, 0.61973).normalize();
  function contains(root, point) {
    if (!root.box.containsPoint(point)) return false;
    const ray = new T.Ray(point, rayDir),
      pos = new V(),
      hits = [];
    function cast(node) {
      if (!ray.intersectsBox(node.box)) return;
      if (node.l) {
        cast(node.l);
        cast(node.r);
        return;
      }
      for (const { a, b, c, normal } of node.tris) {
        if (ray.intersectTriangle(a, b, c, false, pos))
          hits.push([pos.distanceTo(point), Math.sign(rayDir.dot(normal))]);
      }
    }
    cast(root);
    // Opposite normals at a shared interface cancel; avoid counting a
    // triangulation edge twice if two faces are hit at the same distance.
    hits.sort((a, b) => a[0] - b[0]);
    let winding = 0;
    for (let i = 0; i < hits.length;) {
      const start = hits[i][0];
      if (start <= eps) return false;
      let sum = 0;
      while (i < hits.length && hits[i][0] - start <= eps) sum += hits[i++][1];
      winding += Math.sign(sum);
    }
    return winding !== 0;
  }
  function probe(a, b) {
    if (!a.box.intersectsBox(b.box)) return false;
    if (a.l) return probe(a.l, b) || probe(a.r, b);
    // Also detect perfectly aligned boxes and a shell contained in another.
    for (const t of a.tris)
      if (contains(b, t.center.clone().addScaledVector(t.normal, -5 * eps))) return true;
    return false;
  }
  function checkMeshes(rows) {
    const active = rows.filter((row) => !row.hidden),
      cache = new Map(),
      hits = [];
    function get(row) {
      if (!cache.has(row)) cache.set(row, surface(row.g));
      return cache.get(row);
    }
    let pairs = 0;
    for (let i = 0; i < active.length; i++)
      for (let j = 0; j < i; j++) {
        const a = active[i],
          b = active[j];
        pairs++;
        if (
          a.g.boundingBox
            .clone()
            .intersect(b.g.boundingBox)
            .getSize(new V())
            .toArray()
            .some((x) => x <= eps)
        )
          continue;
        const u = get(a),
          v = get(b);
        if (crosses(u, v) || probe(u, v) || probe(v, u))
          hits.push({ a: a.p.id, b: b.p.id, names: [a.p.name, b.p.name] });
      }
    return { pairs, hits };
  }
  S.checkMeshes = checkMeshes;
})(AltSolid, THREE);
