(function (C) {
  'use strict';
  function model(D = 1060, H = 860, h = 240, n = 8) {
    const R = D / 2,
      rho = (R * R + h * h) / (2 * h),
      sweep = 2 * Math.atan2(h, R),
      arc = rho * sweep,
      step = (2 * Math.PI) / n;
    const lugs = 39 / 89,
      runner = h + 40;
    const rib = (proj, t) => [proj * rho * Math.sin(t * sweep), rho * (1 - Math.cos(t * sweep))];
    const [jx, jy] = rib(1, lugs),
      link = Math.hypot(jx - 12, jy - runner);
    const hemRise = (26 * 8) / n,
      inset = (10 * 8) / n;
    function hem(i) {
      const a = i * step,
        b = (i + 1) * step,
        m = (a + b) / 2;
      const q = R * Math.cos(step / 2) - inset * 2;
      return [
        [R * Math.cos(a), R * Math.sin(a)],
        [q * Math.cos(m), q * Math.sin(m)],
        [R * Math.cos(b), R * Math.sin(b)],
      ];
    }
    return {
      D,
      H,
      h,
      n,
      R,
      rho,
      sweep,
      arc,
      step,
      runner,
      rib,
      jx,
      jy,
      link,
      hemRise,
      hem,
      lugs,
      chord: 2 * R * Math.sin(step / 2),
    };
  }

  function umbrella({ D, H, h, n }) {
    const navy = '#132f46',
      teal = '#007568',
      light = '#547185',
      fine = '#a5bbc5',
      orange = '#aa4c18',
      white = '#ffffff';

    const fmt = (v) => Number(v.toFixed(1)).toString();
    const pt = (x, y) => Number(x.toFixed(3)) + ' ' + Number(y.toFixed(3));
    const pol = (x, y, r, a) => [x + r * Math.cos(a), y + r * Math.sin(a)];
    let tag = '図枠';

    // Only trusted paths authored here are sampled. No drawing file supplies SVG markup.
    const out = [];
    function style(color, width, fill = 'none', ds = '') {
      const layer = tag.includes('図枠')
        ? 4
        : tag.includes('寸法') || tag.includes('部品名') || color === teal
          ? 1
          : ds
            ? 2
            : 0;
      return {
        layer,
        color: color === 'none' ? white : color,
        width: color === 'none' ? 0 : width / 6,
        fill,
        dash: ds ? (ds.includes(' 3 ') || ds.includes(' 4 6') ? 'center' : 'dash') : 'solid',
      };
    }
    function path(d, c = navy, w = 2.5, fill = 'none', ex = {}) {
      const extra = style(c, w, fill, ex['stroke-dasharray']);
      const line = /^M([-0-9.]+) ([-0-9.]+)L([-0-9.]+) ([-0-9.]+)$/.exec(d);
      if (line) {
        out.push({
          k: 'line',
          p: [
            [+line[1], +line[2]],
            [+line[3], +line[4]],
          ],
          ...extra,
        });
        return;
      }
      const curve = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      curve.setAttribute('d', d);
      const len = curve.getTotalLength(),
        closed = d.endsWith('Z'),
        p = [];
      const count = Math.max(5, Math.ceil(len / 3));
      for (let i = 0; i <= count - (closed ? 1 : 0); i++) {
        const { x, y } = curve.getPointAtLength((len * i) / count);
        p.push([x, y]);
      }
      const a = /^M[-0-9.]+ [-0-9.]+A([-0-9.]+) ([-0-9.]+) [01] [01] [01] [-0-9.]+ [-0-9.]+$/.exec(d);
      if (a && a[1] === a[2]) out.push({ k: 'arc', p: [p[0], p[Math.floor(count / 2)], p.at(-1)], ...extra });
      else out.push({ k: 'poly', p, closed, ...extra });
    }
    function seg(x, y, u, v, c = navy, w = 2, ds = '') {
      out.push({
        k: 'line',
        p: [
          [x, y],
          [u, v],
        ],
        ...style(c, w, 'none', ds),
      });
    }
    function rect(x, y, w, h, fill = 'none', stroke = navy, lw = 2) {
      if (stroke !== 'none')
        out.push({
          k: 'box',
          p: [
            [x, y],
            [x + w, y + h],
          ],
          ...style(stroke, lw, fill),
        });
    }
    function circ(x, y, r, c = navy, w = 2, f = 'none', ds = '') {
      out.push({
        k: 'circle',
        p: [
          [x, y],
          [x + r, y],
        ],
        ...style(c, w, f, ds),
      });
    }
    function txt(
      x,
      y,
      text,
      size = 24,
      color = navy,
      weight = 500,
      anchor = 'start',
      rotation = 0,
      halo = 0
    ) {
      out.push({
        k: 'text',
        p: [[x, y]],
        text,
        size,
        color,
        weight,
        anchor,
        rotation,
        halo,
        layer: tag.includes('図枠') ? 4 : 1,
      });
    }
    function arrow(x, y, a, size = 17, c = teal) {
      const xy = (u, v) => pt(x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a));
      out.push({
        k: 'poly',
        closed: true,
        p: [xy(0, 0), xy(size, -size * 0.192), xy(size, size * 0.192)].map((s) => s.split(' ').map(Number)),
        ...style(c, 1, c),
      });
    }
    function dim(x, y, u, v, word, gap = 10, fs = 26) {
      const a = Math.atan2(v - y, u - x);
      seg(x, y, u, v, teal, 1.8);
      arrow(x, y, a);
      arrow(u, v, a + Math.PI);
      txt(
        (x + u) / 2 + gap * Math.sin(a),
        (y + v) / 2 - gap * Math.cos(a),
        word,
        fs,
        teal,
        700,
        'middle',
        (a * 180) / Math.PI,
        5
      );
    }
    function hd(x, u, at, edge, word) {
      const s = Math.sign(edge - at);
      [x, u].forEach((t) => seg(t, at - 10 * s, t, edge - 10 * s, teal, 1.45));
      dim(x, at, u, at, word);
    }
    function vd(x, top, bt, ext1, ext2, word) {
      for (const [v, z] of [
        [top, ext1],
        [bt, ext2],
      ]) {
        const s = Math.sign(z - x);
        seg(x - 10 * s, v, z - s * 10, v, teal, 1.45);
      }
      dim(x, bt, x, top, word, x > 1220 ? -29 : 10);
    }
    function label(x, y, ex, ey, tx, word, fs = 23) {
      const sign = Math.sign(tx - ex);
      path('M' + pt(x, y) + 'L' + pt(ex, ey) + 'H' + tx, light, 1.85);
      circ(x, y, 3.7, navy, 1, navy);
      txt(tx + sign * 8, ey + 8, word, fs, navy, 550, sign > 0 ? 'start' : 'end');
    }
    function subhead(x, y, code, title, more = '') {
      rect(x, y - 31, 39, 39, navy, navy, 1);
      txt(x + 19.5, y - 2, code, 24, white, 700, 'middle');
      txt(x + 56, y, title, 29, navy, 700);
      if (more) txt(x + 74 + title.length * 29, y - 1, more, 21, light, 500);
    }
    function sheet(m) {
      tag = '図枠・表題欄';
      rect(60, 60, 2400, 1662, 'none', navy, 3.5);
      seg(60, 179, 2460, 179, navy, 2.6);
      seg(1280, 179, 1280, 1438, fine, 2);
      seg(60, 1438, 2460, 1438, navy, 2.6);
      rect(87, 88, 11, 64, teal, teal, 0);
      txt(122, 136, '長傘', 54, navy, 750);
      txt(266, 133, '開傘時の外形・骨組図', 37, navy, 650);
      txt(1220, 133, '手開き式　／　親骨 ' + m.n + ' 本', 27, light, 550, 'end');
      for (const [x, w, t, v] of [
        [1280, 280, '図面番号', 'UM–01'],
        [1560, 265, '区分', '構想図'],
        [1825, 240, '単位', 'mm'],
        [2065, 395, '用紙・基本縮尺', 'A3 横　1：6'],
      ]) {
        seg(x, 60, x, 179, fine, 1.6);
        txt(x + 28, 102, t, 20, light, 600);
        txt(x + 28, 150, v, 32, navy, 700);
      }
      subhead(92, 239, 'A', '正面図', '左は傘布付き、右は骨組みのみ');
      subhead(1312, 239, 'B', '平面図', '上から見た親骨と傘布の配置');
      seg(1280, 1438, 1280, 1722, fine, 2);
      seg(1900, 1438, 1900, 1722, fine, 2);
      txt(99, 1491, '寸法の基準', 28, navy, 700);
      txt(
        99,
        1544,
        '開いた幅は、向かい合う露先の中心間で測る。全長は石突の先端から手元の下端まで。',
        23,
        navy,
        500
      );
      txt(99, 1590, '傘の深さは、親骨の円弧の頂点から露先の中心までの高低差を示す。', 23, navy, 500);
      txt(
        99,
        1636,
        '受骨は、頂点から親骨に沿って ' +
          fmt(m.arc * m.lugs) +
          ' mm の位置と、露先より 40 mm 低い下ろくろを結ぶ。',
        23,
        navy,
        500
      );
      txt(99, 1691, '外形検討用', 22, orange, 700);
      txt(246, 1691, '部品の厚み、取付公差、縫い代、開閉時の干渉は未検討。', 22, light);
      txt(1314, 1491, '骨組みの参考寸法', 28, navy, 700);
      for (const [i, t, v] of [
        [0, '親骨の曲率半径', 'R ' + fmt(m.rho)],
        [1, '頂点から露先までの弧長', fmt(m.arc)],
        [2, '受骨のピン中心間', fmt(m.link)],
      ]) {
        const y = 1552 + i * 61;
        txt(1315, y, t, 22);
        txt(1862, y, v, 26, teal, 700, 'end');
        if (i < 2) seg(1315, y + 19, 1862, y + 19, '#d1dee2', 1.6);
      }
      txt(1936, 1491, '印刷確認用スケール', 27, navy, 700);
      txt(1936, 1541, 'A3 原寸印刷で下の全幅が 50 mm', 22, light);
      for (let i = 0; i < 5; i++) rect(1940 + i * 60, 1590, 60, 23, i % 2 ? white : navy, navy, 2);
      for (let i = 0; i <= 5; i++) txt(1940 + i * 60, 1653, '' + 10 * i, 21, navy, 600, 'middle');
      txt(2288, 1653, 'mm', 20, light);
      txt(2425, 1694, 'AltSpice   /   01', 19, light, 600, 'end');
    }
    // Handle dimensions are measured about the center of its bend.
    // x is the shaft axis, y the lowest point of the grip.
    function grip(x, y, k = 1) {
      const q = (u, v) => pt(x + u * k, y + v * k);
      tag = '手元・曲げ半径40';
      const d =
        'M' +
        q(-12, -180) +
        ' L' +
        q(12, -180) +
        ' L' +
        q(12, -52) +
        ' a' +
        52 * k +
        ' ' +
        52 * k +
        ' 0 0 1 ' +
        -104 * k +
        ' 0 L' +
        q(-92, -100) +
        ' Q' +
        q(-92, -104) +
        ' ' +
        q(-88, -104) +
        ' L' +
        q(-72, -104) +
        ' Q' +
        q(-68, -104) +
        ' ' +
        q(-68, -100) +
        ' L' +
        q(-68, -52) +
        ' a' +
        28 * k +
        ' ' +
        28 * k +
        ' 0 0 0 ' +
        56 * k +
        ' 0 Z';
      path(d, navy, 3.2, '#e5edf0');
      path(
        'M' +
          q(5, -160) +
          ' L' +
          q(5, -52) +
          ' a' +
          45 * k +
          ' ' +
          45 * k +
          ' 0 0 1 ' +
          -90 * k +
          ' 0 L' +
          q(-85, -96),
        fine,
        1.7
      );
      rect(x - 12 * k, y - 180 * k, 24 * k, 12 * k, '#bbdfd8', navy, 2.5);
      seg(x - 12 * k, y - 164 * k, x + 12 * k, y - 164 * k, navy, 1.4);
      seg(x - 92 * k, y - 98 * k, x - 68 * k, y - 98 * k, navy, 1.8);
    }
    function handleDetail() {
      const x = 1091,
        y = 1290,
        k = 2;
      tag = '手元拡大';
      rect(839, 816, 409, 584, white, fine, 1.75);
      subhead(861, 867, 'C', '手元', '拡大　1：3');
      rect(x - 12, y - 400, 24, 50, '#f0f5f5', navy, 2.5);
      grip(x, y, k);
      path('M' + pt(x, y - 412) + 'v308a80 80 0 0 1 -160 0v-124', light, 1.6, 'none', {
        'stroke-dasharray': '19 6 3 6',
      });
      tag = '手元の寸法';
      const ox = x - 80,
        oy = y - 104;
      seg(ox - 14, oy, ox + 14, oy, light, 1.6);
      seg(ox, oy - 14, ox, oy + 14, light, 1.6);
      const [tx, ty] = pol(ox, oy, 80, Math.PI * 0.75);
      seg(ox, oy, tx, ty, teal, 1.7);
      arrow(tx, ty, -Math.PI * 0.25, 15);
      txt(ox - 3, oy - 23, 'R40', 23, teal, 700, 'middle');
      vd(1193, y - 360, y, x + 24, ox, '180');
      hd(x - 184, x + 24, y + 62, y - 104, '104');
      const xx = x - 160;
      seg(xx - 24, y - 216, xx - 24, y - 304, teal, 1.5);
      seg(xx + 24, y - 216, xx + 24, y - 304, teal, 1.5);
      seg(xx - 50, y - 280, xx + 50, y - 280, teal, 1.5);
      arrow(xx - 24, y - 280, Math.PI, 16);
      arrow(xx + 24, y - 280, 0, 16);
      txt(xx, y - 293, '⌀24', 25, teal, 700, 'middle', 0, 5);
    }
    function front(m) {
      const { D, H, R, h, n, step, hem, hemRise, rho, rib, jx, jy, runner } = m;
      const X = 682,
        T = 380,
        Y = T + 50,
        E = Y + h,
        B = T + H,
        U = Y + runner;
      const q = (x, y) => pt(X + x, Y + y);
      tag = '中棒';
      rect(X - 6, Y - 14, 12, B - 150 - Y, '#eff4f7', navy, 2.8);
      seg(X + 2, Y + 20, X + 2, B - 180, fine, 1.35);
      grip(X, B);
      tag = '中心線';
      seg(X, T - 30, X, B - 22, '#668795', 1.25, '21 7 3 7');
      tag = '受骨';
      const a = q(12, runner),
        b = q(jx, jy),
        brace = 'M' + a + 'L' + b;
      path(brace, navy, 9);
      path(brace, '#d8e8ed', 4.3);
      const ribD = 'M' + q(0, 0) + 'A' + pt(rho, rho) + ' 0 0 1 ' + q(R, h);
      tag = '親骨・右断面';
      path(ribD, navy, 8.6);
      path(ribD, '#dcebf1', 3.2);
      tag = '親骨と受骨の連結ピン';
      circ(X + jx, Y + jy, 9, navy, 2.8, '#cee2e4');
      circ(X + jx, Y + jy, 3, navy, 1, navy);
      tag = '傘布';
      for (let i = 0; i < n / 4; i++) {
        const [[x], [c], [z]] = hem(i);
        const f = Math.cos(i * step),
          g = Math.cos((i + 1) * step);
        const start = 'M' + q(0, 0) + 'A' + pt(rho * f, rho) + ' 0 0 0 ' + q(-x, h);
        const end = Math.abs(g) < 0.001 ? 'L' + q(0, 0) : 'A' + pt(rho * g, rho) + ' 0 0 1 ' + q(0, 0);
        const edge = 'Q' + q(-c, h - 2 * hemRise) + ' ' + q(-z, h);
        path(start + edge + end + 'Z', navy, 3.4, i % 2 ? '#daf1eb' : '#b4ded6');
        path(
          'M' + q(-x + 4, h - 7) + 'Q' + q(-c, h - 2 * hemRise - 7) + ' ' + q(-z, h - 7),
          teal,
          1.45,
          'none',
          { 'stroke-dasharray': '6 4' }
        );
        if (i > 0)
          path(
            'M' + q(0, 0) + 'A' + pt(rho * f * 0.982, rho) + ' 0 0 0 ' + q(-x * 0.982, h - 0.01),
            teal,
            1.35,
            'none',
            { 'stroke-dasharray': '8 5' }
          );
        circ(X - x, E, 5.7, navy, 2, navy);
      }
      tag = '露先';
      circ(X, E, 5, navy, 1, navy);
      circ(X + R, E, 6.5, navy, 2, navy);
      tag = '石突';
      path('M' + q(-4, -50) + 'h8 l3 36h-14Z', navy, 2.9, '#c7d9df');
      rect(X - 9, Y - 14, 18, 9, navy, navy, 1);
      path('M' + q(-21, 0) + 'Q' + q(0, -15) + ' ' + q(21, 0) + 'v4h-42Z', navy, 2.5, '#f1f6f8');
      tag = '上ろくろ';
      rect(X - 14, Y + 4, 28, 12, '#c6d9e0', navy, 2.7);
      seg(X - 12, Y + 10, X + 12, Y + 10, navy, 1.5);
      tag = '下ろくろ';
      path('M' + q(-17, runner - 7) + 'h34v16l-6 8v22h-22v-22l-6 -8Z', navy, 2.6, '#c1e5dc');
      for (let i = 0; i < 3; i++) seg(X - 11, U + 23 + i * 5, X + 11, U + 23 + i * 5, teal, 1.4);
      circ(X + 12, U, 4.8, navy, 2.2, white);
      circ(X - 12, U, 4.8, navy, 2.2, white);
      rect(X - 5, U + 49, 10, 22, '#a9c3cb', navy, 1.8);
      tag = '正面の寸法';
      hd(X - R, X + R, 312, E, '開いた幅  ' + D);
      vd(110, T, B, X - 5, X - 40, '全長  ' + H);
      vd(1238, Y, E, X + 20, X + R, '深さ  ' + h);
      tag = '部品名';
      label(X - 3, T + 17, X - 45, T + 29, X - 112, '石突');
      label(X + 12, Y + 11, X + 59, Y + 59, X + 77, '上ろくろ', 22);
      const [rx, ry] = rib(1, 0.66);
      label(X + rx, Y + ry, 1050, 470, 1076, '親骨');
      label(X + (jx + 12) * 0.5, Y + (jy + runner) * 0.5, 925, 692, 966, '受骨');
      label(X + R, E, 1134, 765, 1097, '露先（つゆさき）', 21);
      label(X - 0.43 * R, Y + h * 0.6, 373, 750, 333, '傘布');
      label(X - 15, U, 540, 812, 485, '下ろくろ');
      label(X - 6, 943, 508, 989, 446, '中棒  ⌀12');
      label(X - 80, B - 61, 495, B - 80, 440, '手元');
      tag = '手元参照';
      path('M' + pt(X - 124, B + 24) + 'v-227h166v227Z', light, 1.65, 'none', { 'stroke-dasharray': '12 7' });
      seg(X + 42, B - 109, 773, B - 109, light, 1.75);
      circ(793, B - 109, 20, navy, 2, white);
      txt(793, B - 100, 'C', 24, navy, 700, 'middle');
      handleDetail();
    }
    function plan(m) {
      const { n, step, R, hem, chord } = m;
      const x = 1870,
        y = 826,
        p = (r, a) => pol(x, y, r, a),
        q = (r, a) => pt(...p(r, a));
      tag = '露先の外接円';
      circ(x, y, R, '#7c9aa6', 1.65, 'none', '22 6 4 6');
      for (let i = 0; i < n; i++) {
        tag = '傘布 ' + (i + 1);
        const [[ax, ay], [cx, cy], [bx, by]] = hem(i),
          a = i * step;
        const P0 = pt(x + ax, y + ay),
          P1 = pt(x + cx, y + cy),
          P2 = pt(x + bx, y + by);
        path(
          'M' + pt(x, y) + 'L' + P0 + 'Q' + P1 + ' ' + P2 + 'Z',
          navy,
          2.7,
          ['#e8f6f2', '#cfece5', '#e8f6f2', '#bbdfd8'][i % 4]
        );
        path(
          'M' + q(R - 9, a) + 'Q' + pt(x + cx * 0.984, y + cy * 0.984) + ' ' + q(R - 9, a + step),
          teal,
          1.45,
          'none',
          { 'stroke-dasharray': '7 5' }
        );
      }
      for (let i = 0; i < n; i++) {
        tag = '親骨 ' + (i + 1);
        const a = i * step;
        seg(...p(18, a), ...p(R, a), navy, 3.8);
        const off = pol(0, 0, 6, a + Math.PI / 2);
        const shifted = (r) => p(r, a).map((c, j) => c + off[j]);
        seg(...shifted(28), ...shifted(R - 11), teal, 1.35, '6 5');
      }
      for (let i = 0; i < n; i++) {
        tag = '露先 ' + (i + 1);
        const a = i * step;
        seg(...p(R - 19, a), ...p(R, a), navy, 7.5);
        circ(...p(R, a), 6, navy, 1, navy);
      }
      tag = '天頂';
      circ(x, y, 27, navy, 3, white);
      circ(x, y, 17, navy, 2.5, '#a9c9ce');
      circ(x, y, 7, navy, 2.8, navy);
      tag = '親骨の等配角';
      const a = -Math.PI / 2,
        b = a + step,
        A = 192;
      path('M' + q(A, a) + 'A' + A + ' ' + A + ' 0 0 1 ' + q(A, b), teal, 2.4);
      arrow(...p(A, a), a + Math.PI / 2 + 0.04);
      arrow(...p(A, b), b - Math.PI / 2 - 0.04);
      txt(...p(A + 22, (a + b) / 2), 360 / n + '°', 29, teal, 700, 'middle', 0, 7);
      tag = '半径と露先の間隔';
      const y0 = y + 64;
      seg(x - R, y + 10, x - R, y0 + 9, teal, 1.6);
      seg(x, y + 28, x, y0 + 9, teal, 1.6);
      dim(x - R, y0, x, y0, '半径  ' + R, 10, 25);
      const v = Math.PI / 2,
        u = v - step;
      const dxy = pol(0, 0, 42, (u + v) / 2);
      const tips = [p(R, v), p(R, u)],
        ends = tips.map(([ax, ay]) => [ax + dxy[0], ay + dxy[1]]);
      for (let i = 0; i < 2; i++) {
        const [ax, ay] = tips[i];
        seg(ax + dxy[0] * 0.23, ay + dxy[1] * 0.23, ax + dxy[0] * 1.2, ay + dxy[1] * 1.2, teal, 1.4);
      }
      dim(...ends[0], ...ends[1], fmt(chord), 9, 24);
      tag = '傘布の枚数';
      txt(1320, 1343, '親骨  ' + n + ' 本', 25, navy, 700);
      txt(1320, 1389, 360 / n + '° 等配　／　傘布 ' + n + ' 枚', 23, light, 550);
      const stitch = pol(...p(R * 0.7, Math.PI + step), 6, 1.5 * Math.PI + step);
      label(...stitch, 1570, 340, 1420, '縫い目', 22);
    }

    const m = model(D, H, h, n);
    sheet(m);
    front(m);
    plan(m);
    return out;
  }
  // Z extrusion of a rectangular plate or cylindrical boss, with an axial through hole.
  // The section is cut through the axis. The three views share one parameter set.
  function solid({ width: w, depth, height: h, bore: b, shape }) {
    const cyl = shape === 'round',
      l = cyl ? w : depth;
    const out = [],
      x = 78,
      y = 68,
      z = 152,
      s = 222;
    const line = (a, b, layer = 0, width = 0.4) => out.push({ k: 'line', p: [a, b], layer, width });
    const box = (cx, cy, a, b) =>
      out.push({
        k: 'box',
        layer: 0,
        p: [
          [cx - a / 2, cy - b / 2],
          [cx + a / 2, cy + b / 2],
        ],
      });
    const circle = (r) =>
      out.push({
        k: 'circle',
        layer: 0,
        p: [
          [x, y],
          [x + r, y],
        ],
      });
    const label = (x, y, text, size = 4) =>
      out.push({ k: 'text', layer: 1, p: [[x, y]], size, text, anchor: 'middle', weight: 650 });
    const dim = (a, b, c) => out.push({ k: 'dim', layer: 1, p: [a, b, c], axis: 'free' });
    const axis = (cx, cy, a, b) => {
      line([cx - a / 2 - 6, cy], [cx + a / 2 + 6, cy], 2, 0.2);
      line([cx, cy - b / 2 - 6], [cx, cy + b / 2 + 6], 2, 0.2);
    };
    out.push({
      k: 'box',
      layer: 4,
      p: [
        [5, 5],
        [292, 205],
      ],
      width: 0.4,
    });
    label(78, 16, '平面図');
    label(78, 198, '正面図');
    label(222, 198, 'A–A 断面図');
    label(s, 37, cyl ? '円筒部品' : '角形プレート', 6);
    label(s, 50, '中心の貫通穴　⌀' + b + ' mm');
    label(s, 63, '幅 ' + w + '　奥行 ' + l + '　高さ ' + h + ' mm', 3.7);
    label(s, 78, '第三角法　／　A4　1：1', 3.5);
    if (cyl) circle(w / 2);
    else box(x, y, w, l);
    circle(b / 2);
    axis(x, y, w, l);
    box(x, z, w, h);
    box(s, z, w, h);
    for (const side of [-1, 1]) {
      const xx = x + side * (w / 2 + 12);
      line([xx, y - 6], [xx, y + 6], 1, 0.6);
      line([xx, y - 6], [xx - 1.5, y - 2], 1);
      line([xx, y - 6], [xx + 1.5, y - 2], 1);
      label(xx, y + 12, 'A');
      line([x + (side * b) / 2, z - h / 2], [x + (side * b) / 2, z + h / 2], 3);
      line([s + (side * b) / 2, z - h / 2], [s + (side * b) / 2, z + h / 2]);
      const a = s + (side === 1 ? b : -w) / 2,
        L = (w - b) / 2;
      for (let t = 3; t < L + h; t += 3) {
        const lo = Math.max(0, t - h),
          hi = Math.min(t, L);
        line([a + lo, z - h / 2 + t - lo], [a + hi, z - h / 2 + t - hi], 0, 0.15);
      }
    }
    line([x, z - h / 2 - 6], [x, z + h / 2 + 6], 2, 0.2);
    line([s, z - h / 2 - 6], [s, z + h / 2 + 6], 2, 0.2);
    dim([x - w / 2, z + h / 2], [x + w / 2, z + h / 2], [x, z + h / 2 + 11]);
    dim([x + w / 2, z + h / 2], [x + w / 2, z - h / 2], [x + w / 2 + 12, z]);
    dim([x - w / 2, y + l / 2], [x - w / 2, y - l / 2], [x - w / 2 - 17, y]);
    dim([s - b / 2, z + h / 2], [s + b / 2, z + h / 2], [s, z + h / 2 + 11]);
    return out;
  }
  function template(kind) {
    const d = C.empty();
    d.layers.push(C.baseLayer('図枠', '#19344c'));
    if (kind === 'umbrella') {
      d.paper = 'A3';
      d.grid = 10;
      d.scale = 6;
      d.template = { kind, D: 1060, H: 860, h: 240, n: 8 };
    } else {
      d.layers[3].name = '隠れ線';
      d.layers[3].color = '#4a6882';
      d.template = { kind: 'solid', width: 84, depth: 64, height: 36, bore: 24, shape: 'box' };
    }
    return d;
  }
  function generate(d) {
    const t = d.template;
    if (!t) return [];
    C.check(d.layers.length >= 5);
    const within = (x, a, b) => Number.isFinite(x) && x >= a && x <= b;
    if (t.kind === 'umbrella') {
      C.check(
        d.paper === 'A3' &&
          d.scale === 6 &&
          !d.portrait &&
          d.unit === 'mm' &&
          within(t.D, 960, 1100) &&
          within(t.H, 820, 940) &&
          within(t.h, 200, 260) &&
          [8, 12].includes(t.n),
        '幅 960〜1100、全長 820〜940、深さ 200〜260 mm、親骨 8 または 12 本に対応します。'
      );
      return umbrella(t);
    }
    C.check(
      t.kind === 'solid' &&
        d.paper === 'A4' &&
        d.scale === 1 &&
        !d.portrait &&
        d.unit === 'mm' &&
        ['box', 'round'].includes(t.shape) &&
        within(t.width, 20, t.shape === 'round' ? 84 : 100) &&
        within(t.depth, 15, 84) &&
        within(t.height, 8, 52) &&
        within(t.bore, 2, Math.min(t.width, t.shape === 'box' ? t.depth : t.width) - 2),
      '幅 20〜100（円筒は外径 84 まで）、奥行 15〜84、高さ 8〜52 mm。穴径は 2 mm 以上で外形より 2 mm 以上小さくしてください。'
    );
    return solid(t);
  }
  Object.assign(C, { template, generate, model });
})(globalThis.AltCAD);
