// Drawing output and ASCII DXF interchange. The native file retains construction history links.
(function (C) {
  'use strict';
  const { add, sub, mul, dist, mix, unit, left, angle, polar, check, corners, round, circle, sample } = C;
  const factor = (d) => ({ mm: 1, cm: 10, in: 25.4 })[d.unit];
  const fmt = (x) => String(+x.toFixed(4));
  function decorate(e, d) {
    if (e.k !== 'dim' && e.k !== 'leader') return [e];
    const [a, b, c] = e.p,
      scale = d.scale,
      out = [];
    function line(a, b) {
      out.push({ k: 'line', p: [a, b] });
    }
    function arrow(x, v) {
      const u = mul(v, scale * 2.6),
        w = mul(left(u), 0.17);
      out.push({
        k: 'poly',
        closed: true,
        p: [x, add(x, add(u, w)), add(x, sub(u, w))],
        fill: e.color || d.layers[e.layer].color,
        width: 0.12,
      });
    }
    if (e.k === 'leader') {
      line(a, b);
      arrow(a, unit(sub(b, a)));
      out.push({ ...e, k: 'text', p: [add(b, [scale, -scale])] });
    } else {
      const u = e.axis === 'x' ? [1, 0] : e.axis === 'y' ? [0, 1] : unit(sub(b, a));
      const v = left(u),
        off = (p) => add(p, mul(v, C.dot(v, sub(c, p)))),
        A = off(a),
        B = off(b);
      const len = dist(A, B),
        dir = unit(sub(B, A)),
        rot = (angle(dir) * 180) / Math.PI;
      line(a, A);
      line(b, B);
      line(A, B);
      const sign = len < scale * 7 ? -1 : 1;
      for (const [x, t] of [
        [A, sign],
        [B, -sign],
      ]) {
        arrow(x, mul(dir, t));
        if (sign < 0) line(x, add(x, mul(dir, t * scale * 4)));
      }
      const degrees = rot > 90 ? rot - 180 : rot < -90 ? rot + 180 : rot;
      out.push({
        k: 'text',
        p: [add(mix(A, B), polar(1.3 * scale, (degrees * Math.PI) / 180 - Math.PI / 2))],
        size: 3.6 * scale,
        weight: 600,
        halo: scale,
        anchor: 'middle',
        rotation: degrees,
        text: (e.prefix || '') + fmt(len / factor(d)) + (d.unit === 'mm' ? '' : ' ' + d.unit),
      });
    }
    return out.map((obj) => ({ layer: e.layer, color: e.color, width: e.width, ...obj }));
  }
  function pathData(e) {
    const p = e.p,
      pt = (q) => q.map(fmt).join(' ');
    if (e.k === 'circle') {
      const {
        o: [x, y],
        r,
      } = circle(e);
      return (
        'M' +
        [x - r, y] +
        'a' +
        r +
        ' ' +
        r +
        ' 0 1 0 ' +
        2 * r +
        ' 0a' +
        r +
        ' ' +
        r +
        ' 0 1 0 ' +
        -2 * r +
        ' 0Z'
      );
    }
    if (e.k === 'arc') {
      const { r, w } = circle(e);
      return (
        'M' +
        pt(p[0]) +
        'A' +
        r +
        ' ' +
        r +
        ' 0 ' +
        Number(Math.abs(w) > Math.PI) +
        ' ' +
        Number(w > 0) +
        ' ' +
        pt(p[2])
      );
    }
    if (e.k === 'bezier') return 'M' + pt(p[0]) + 'C' + p.slice(1).map(pt).join(' ');
    return 'M' + (e.k === 'box' ? corners(p) : p).map(pt).join('L') + (e.closed || e.k === 'box' ? 'Z' : '');
  }
  const svg = (tag, attrs = {}) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  };
  function drawItem(e, d, hit = 0) {
    const layer = d.layers[e.layer],
      g = svg('g', e.id ? { 'data-entity': e.id } : {});
    for (const obj of decorate(e, d)) {
      const color = obj.color || layer.color,
        ds = obj.dash || layer.dash;
      if (obj.k === 'text') {
        const [x, y] = obj.p[0];
        const t = svg('text', {
          x,
          y,
          fill: color,
          'font-family': "'Segoe UI','Yu Gothic','Hiragino Sans','Noto Sans CJK JP',sans-serif",
          'font-size': obj.size || d.scale * 4,
          'text-anchor': obj.anchor || 'start',
          'font-weight': obj.weight || 500,
          transform: 'rotate(' + (obj.rotation || 0) + ' ' + x + ' ' + y + ')',
          stroke: obj.halo ? 'white' : 'none',
          'stroke-width': obj.halo || 0,
          'paint-order': 'stroke fill',
        });
        t.textContent = obj.text;
        g.append(t);
      } else {
        const data = pathData(obj),
          w = (obj.width ?? 0.38) * d.scale;
        const path = svg('path', { d: data, stroke: color, 'stroke-width': w, fill: obj.fill || 'none' });
        if (ds !== 'solid')
          path.setAttribute(
            'stroke-dasharray',
            (ds === 'dash' ? [2, 1.2] : [5, 1.5, 0.7, 1.5]).map((v) => v * d.scale).join(' ')
          );
        if (hit)
          g.append(
            svg('path', {
              d: data,
              fill: 'none',
              stroke: 'transparent',
              'stroke-width': Math.max(hit, w),
              'pointer-events': 'stroke',
              class: 'cad-hit',
            })
          );
        g.append(path);
      }
    }
    return g;
  }
  function sheetSVG(d, all) {
    const [w, h] = C.paper(d);
    const root = svg('svg', {
      width: w / d.scale + 'mm',
      height: h / d.scale + 'mm',
      viewBox: '0 0 ' + w + ' ' + h,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    root.append(svg('rect', { width: w, height: h, fill: 'white' }));
    for (const e of all) if (d.layers[e.layer].visible) root.append(drawItem(e, d));
    return root;
  }
  function writeDXF(d, items) {
    let seq = 32;
    const handle = () => (++seq).toString(16).toUpperCase();
    const lines = [],
      put = (...a) => lines.push(...a.map(String));
    const point = ([x, y], code = 10) => put(code, fmt(x), code + 10, fmt(-y));
    const name = (i) => 'L' + (i + 1) + '_' + d.layers[i].name.replace(/[<>/\\":;?*|=,\r\n]/g, '_');
    put(999, 'ALTSPICE ' + d.paper + ' ' + Number(d.portrait) + ' ' + d.scale);
    put(
      0,
      'SECTION',
      2,
      'HEADER',
      9,
      '$ACADVER',
      1,
      'AC1021',
      9,
      '$INSUNITS',
      70,
      4,
      0,
      'ENDSEC',
      0,
      'SECTION',
      2,
      'TABLES',
      0,
      'TABLE',
      2,
      'LAYER',
      5,
      '10',
      100,
      'AcDbSymbolTable',
      70,
      d.layers.length
    );
    d.layers.forEach((l, i) =>
      put(
        0,
        'LAYER',
        5,
        handle(),
        330,
        '10',
        100,
        'AcDbSymbolTableRecord',
        100,
        'AcDbLayerTableRecord',
        2,
        name(i),
        70,
        0,
        62,
        7,
        420,
        parseInt(l.color.slice(1), 16),
        6,
        'CONTINUOUS'
      )
    );
    put(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
    for (const item of items)
      if (d.layers[item.layer].visible)
        for (const e of decorate(item, d)) {
          const start = (k) => {
            const cls = {
              LINE: 'AcDbLine',
              CIRCLE: 'AcDbCircle',
              ARC: 'AcDbCircle',
              TEXT: 'AcDbText',
              LWPOLYLINE: 'AcDbPolyline',
            };
            put(
              0,
              k,
              5,
              handle(),
              100,
              'AcDbEntity',
              8,
              name(e.layer),
              420,
              parseInt((e.color || d.layers[e.layer].color).slice(1), 16),
              100,
              cls[k]
            );
          };
          if (e.k === 'line') {
            start('LINE');
            point(e.p[0]);
            point(e.p[1], 11);
          } else if (round(e)) {
            const { o, r, s, w } = circle(e);
            start(e.k.toUpperCase());
            point(o);
            put(40, fmt(r));
            if (e.k === 'arc') {
              const from = -s - Math.max(0, w),
                to = -s - Math.min(0, w);
              put(
                100,
                'AcDbArc',
                50,
                fmt((C.mod(from) * 180) / Math.PI),
                51,
                fmt((C.mod(to) * 180) / Math.PI)
              );
            }
          } else if (e.k === 'text') {
            start('TEXT');
            point(e.p[0]);
            put(40, e.size || 4 * d.scale, 1, e.text.replace(/[\r\n]/g, ' '), 50, -(e.rotation || 0));
            if (e.anchor === 'middle' || e.anchor === 'end') {
              put(72, e.anchor === 'middle' ? 1 : 2);
              point(e.p[0], 11);
            }
            put(100, 'AcDbText', 73, 0);
          } else {
            const pts = sample(e, 96);
            start('LWPOLYLINE');
            put(90, pts.length, 70, e.closed || e.k === 'box' ? 1 : 0);
            pts.forEach((p) => point(p));
          }
        }
    put(0, 'ENDSEC', 0, 'EOF');
    return lines.join('\r\n') + '\r\n';
  }
  function readDXF(raw) {
    const d = C.empty(),
      s = raw.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
    const layers = new Map(),
      skipped = Object.create(null);
    let section = '',
      f = 1;
    check(!raw.includes('\0') && s.length <= 500000, 'ASCII DXF を選んでください。');
    d.layers = [];
    function layer(name) {
      if (!layers.has(name)) {
        check(d.layers.length < 128, 'レイヤーは128枚までです。');
        layers.set(name, d.layers.length);
        d.layers.push(C.baseLayer(name.replace(/^L\d+_/, '').slice(0, 60) || '0'));
      }
      return layers.get(name);
    }
    for (let i = 0; i + 1 < s.length; ) {
      const code = Number(s[i]),
        type = s[i + 1].trim();
      i += 2;
      if (code === 9 && type === '$INSUNITS') {
        const u = Number(s[i + 1]);
        f = { 0: 1, 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 13: 0.001, 14: 100 }[u];
        check(f, '未対応の DXF 単位です。mm に変換してから開いてください。');
        continue;
      }
      if (code !== 0) continue;
      if (type === 'SECTION') {
        section = (s[i + 1] || '').trim();
        continue;
      }
      if (type === 'ENDSEC') {
        section = '';
        continue;
      }
      if (section !== 'ENTITIES' && !(section === 'TABLES' && type === 'LAYER')) continue;
      const codes = [];
      while (i + 1 < s.length && Number(s[i]) !== 0) {
        codes.push([Number(s[i]), s[i + 1]]);
        i += 2;
      }
      const get = (n, v = '') => codes.find((q) => q[0] === n)?.[1] ?? v;
      const point = (n) => [Number(get(n, NaN)) * f, -Number(get(n + 10, NaN)) * f];
      const rgb = +get(420, -1);
      const col = rgb >= 0 && rgb <= 16777215 ? '#' + rgb.toString(16).padStart(6, '0') : undefined;
      if (type === 'LAYER') {
        const l = layer(get(2, '0').trim());
        if (col) d.layers[l].color = col;
        continue;
      }
      const e = { layer: layer(get(8, '0').trim()), k: type.toLowerCase() };
      if (col) e.color = col;
      if (type === 'LINE') e.p = [point(10), point(11)];
      else if (type === 'CIRCLE' || type === 'ARC') {
        const o = point(10),
          r = +get(40) * f;
        check(r > 0, 'DXF の半径が不正です。');
        if (type === 'CIRCLE') e.p = [o, add(o, [r, 0])];
        else {
          const a = (+get(50) * Math.PI) / 180,
            b = (+get(51) * Math.PI) / 180;
          e.p = [a, a + C.mod(b - a) / 2, b].map((t) => add(o, polar(r, -t)));
        }
      } else if (type === 'TEXT') {
        e.anchor = { 1: 'middle', 2: 'end' }[+get(72)] || 'start';
        e.p = [point(e.anchor !== 'start' && get(11) !== '' ? 11 : 10)];
        e.rotation = -Number(get(50));
        e.size = +get(40, 4) * f;
        e.text = get(1);
      } else if (type === 'LWPOLYLINE' && !codes.some(([k, v]) => k === 42 && +v !== 0)) {
        const yy = codes.filter((q) => q[0] === 20);
        e.k = 'poly';
        e.closed = !!(+get(70) & 1);
        e.p = codes.filter((q) => q[0] === 10).map((q, j) => [+q[1] * f, -Number(yy[j]?.[1]) * f]);
      } else {
        skipped[type] = (skipped[type] || 0) + 1;
        continue;
      }
      C.insert(d, e);
    }
    check(
      d.items.length,
      '対応する図形がありません。LINE、CIRCLE、ARC、TEXT、直線の LWPOLYLINE に対応しています。'
    );
    const settings = s[0]?.trim() === '999' && /^ALTSPICE (A[1-4]) ([01]) ([0-9.]+)$/.exec(s[1]);
    const box = C.bounds(d.items);
    for (const s of [1, 2, 3, 4, 5, 6, 8, 10, 20, 50, 100, 200, 500, 1000]) {
      d.scale = s;
      const [w, h] = C.paper(d);
      if (box[2] - box[0] < w * 0.94 && box[3] - box[1] < h * 0.94) break;
    }
    if (settings) {
      d.paper = settings[1];
      d.portrait = settings[2] === '1';
      d.scale = Number(settings[3]);
    }
    return { doc: C.valid(d), skipped: Object.entries(skipped) };
  }
  function bounds(items) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const e of items)
      for (const [x, y] of sample(e)) {
        b[0] = Math.min(b[0], x);
        b[1] = Math.min(b[1], y);
        b[2] = Math.max(b[2], x);
        b[3] = Math.max(b[3], y);
      }
    return b;
  }
  Object.assign(C, { factor, fmt, decorate, pathData, svg, drawItem, sheetSVG, writeDXF, readDXF, bounds });
})(globalThis.AltCAD);
