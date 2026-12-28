// Planar closed chains. Radial planes share one runner. Points are in mm, Y up.
(function (S, C) {
  'use strict';
  const { check, add, sub, mul, dist, unit, left } = C;
  const rad = Math.PI / 180,
    length = (a) => Math.hypot(...a);
  const polar = (r, t) => [r * Math.cos(t), r * Math.sin(t)];
  const angle = ([x, y]) => Math.atan2(y, x);
  const eps = 1e-8;

  // sign fixes the assembly branch even when stepping backwards. Never clamp
  // an unreachable target into a fictitious solution.
  function circlePair(a, b, r, s, sign = 1) {
    const d = dist(a, b);
    check(
      [1, -1].includes(sign) && d > eps && r > 0 && s > 0,
      '支点の重複、リンク長、組立方向を確認してください。',
    );
    check(
      Math.abs(r - s) <= d + eps && d <= r + s + eps,
      'リンクが届きません。支点間距離とリンク長を確認してください。',
    );
    const u = unit(sub(b, a)),
      x = (d * d + (r - s) * (r + s)) / (2 * d);
    const h = Math.sqrt(Math.max(0, (r - x) * (r + x)));
    const point = add(add(a, mul(u, x)), mul(left(u), sign * h));
    check(
      Math.max(Math.abs(dist(point, a) - r), Math.abs(dist(point, b) - s)) < 1e-6,
      '交点の精度が不足しています。',
    );
    return { point, tangent: h < eps };
  }
  function circleGuide(a, guide, direction, r, sign = 1) {
    check(length(direction) > eps && r > 0 && [1, -1].includes(sign), '案内軸または連接棒が不正です。');
    const u = unit(direction),
      v = sub(a, guide),
      x = u[0] * v[0] + u[1] * v[1];
    const foot = add(guide, mul(u, x)),
      y = dist(a, foot);
    check(y <= r + eps, '連接棒が案内軸に届きません。');
    const h = Math.sqrt(Math.max(0, (r - y) * (r + y)));
    return { point: add(foot, mul(u, sign * h)), tangent: h < eps };
  }

  const names = { umbrella: '光る傘', four: '四節リンク', crank: 'スライダクランク' };
  function linkageExample(kind, template) {
    const doc = { format: 'AltSpice-3D-1', parts: [], linkage: { kind, t: kind === 'umbrella' ? 1 : 0.16 } };
    const part = (link, name, color, material = '樹脂') => {
      doc.parts.push({
        id: doc.parts.length + 1,
        type: 'linkage',
        link,
        name,
        finish: { kind: material, color },
      });
    };
    const steel = '#46617b',
      brass = '#e79b34',
      green = '#008c83';
    if (kind === 'umbrella') {
      const { D, H, h, n } = template || C.template('umbrella').template;
      check(n === 8 || n === 12, '親骨は8本または12本を選んでください。');
      doc.linkage.n = n;
      doc.params = [
        '開傘幅=' + D,
        '全長=' + H,
        '深さ=' + h,
        '取付比=39/89',
        '受骨補正=0',
        '閉じ角=1.6',
        '中棒径=12',
        '案内内径=12.5',
        'ピン径=2',
        'ピン穴径=2.4',
        '骨幅=4.2',
        '板厚=2.4',
      ].join('\n');
      part('runner', '下ろくろ', brass);
      part('shaft', '中棒', steel, 'アルミ');
      part('crown', '上ろくろ', steel);
      part('handle', '手元', '#183c51', 'ゴム');
      part('socket', '石突き・台座', steel);
      part('lamp', '石突き・赤色 LED カバー', '#ff382d');
      for (let i = 0; i < n; i++) {
        part('rib' + i, '親骨 ' + (i + 1), green);
        part('brace' + i, '受骨 ' + (i + 1), brass);
        part('pin' + i, '連結ピン ' + (i + 1), steel, '鋼');
        part('tip' + i, '露先 ' + (i + 1), '#193f58');
      }
    } else {
      check(kind === 'four' || kind === 'crank');
      doc.params =
        'クランク長=32\n連接棒長=98\n' + (kind === 'four' ? '固定節長=110\n揺動節長=74' : '偏心量=8');
      doc.linkage.sign = 1;
      part('crank', 'クランク', green);
      part('coupler', '連接棒', brass);
      part('out', kind === 'four' ? '揺動節' : 'スライダ', '#2479bb');
      part('base', kind === 'four' ? '固定節' : '案内レール', steel);
      for (const k of kind === 'four' ? 'ABCD' : 'ABC') part('axle' + k, 'ピン ' + k, '#243b56', '鋼');
    }
    return doc;
  }

  function crankChain(kind, t, v, sign) {
    const four = kind === 'four',
      r = v.クランク長,
      s = v.連接棒長,
      g = v.固定節長,
      l = v.揺動節長,
      e = v.偏心量;
    check(
      [r, s, ...(four ? [g, l] : [])].every((x) => x >= 12 && x <= 1000),
      'リンク長は12〜1000 mmです。',
    );
    // The sample offers an entire turn. Test both extrema before accepting edits.
    if (four)
      check(
        Math.abs(g - r) > Math.abs(s - l) + eps && g + r < s + l - eps,
        'この寸法ではクランクが一周できません。死点か到達不能な角度があります。',
      );
    else check(Math.abs(e) + r < s - eps, '偏心量の絶対値とクランク長の和より長い連接棒が必要です。');
    const A = [0, 0],
      B = polar(r, 2 * Math.PI * t),
      D = four ? [g, 0] : [0, e];
    const { point: P } = four ? circlePair(B, D, s, l, sign) : circleGuide(B, D, [1, 0], s, sign);
    const residual = Math.max(
      Math.abs(dist(A, B) - r),
      Math.abs(dist(B, P) - s),
      four ? Math.abs(dist(P, D) - l) : Math.abs(P[1] - e),
    );
    const reach = r + s + 20;
    return {
      kind,
      t,
      A,
      B,
      P,
      D,
      residual,
      sign,
      reach,
      frame: four ? [g / 2, 0, Math.max(g + 2 * r, 2 * l) + 38] : [(sign * s) / 2, e / 2, reach + 38],
      driver: t * 360,
      lower: 0,
      upper: 360,
    };
  }

  function umbrella(t, v, n) {
    const {
      開傘幅: D,
      全長: H,
      深さ: h,
      取付比: f,
      受骨補正: offset,
      閉じ角: stop,
      中棒径: shaft,
      案内内径: bore,
      ピン径: pin,
      ピン穴径: hole,
      骨幅: width,
      板厚: thick,
    } = v;
    const between = (x, a, b) => x >= a && x <= b;
    check(
      (n === 8 || n === 12) && between(D, 960, 1100) && between(H, 820, 940) && between(h, 200, 260),
      '開傘幅960〜1100、全長820〜940、深さ200〜260 mm、親骨8・12本に対応します。',
    );
    check(
      between(f, 0.34, 0.5) && between(offset, -20, 20) && between(stop, 1, 10),
      '取付比は0.34〜0.50、受骨補正は±20 mm、閉じ角は1〜10°です。',
    );
    check(
      between(shaft, 10, 12) &&
        between(bore, 10, 15) &&
        between(pin, 1, 2.6) &&
        between(hole, 1.2, 3) &&
        between(width, hole + 0.6, 4.6) &&
        between(thick, 1.2, 2.5),
      '中棒径10〜12、案内内径10〜15、ピン径1〜2.6、穴径1.2〜3、骨幅は穴径+0.6〜4.6、板厚1.2〜2.5 mmです。',
    );
    check(
      bore - shaft > 0.05 + eps && hole - pin > 0.08 + eps,
      '嵌合不足です。案内の直径差は0.05 mm超、ピンの直径差は0.08 mm超にしてください。',
    );
    const m = C.model(D, H, h, n),
      a = Math.asin(17 / m.rho),
      b = m.sweep * f;
    const A = [17, -m.rho * (1 - Math.cos(a))],
      target = [m.rho * Math.sin(b), -m.rho * (1 - Math.cos(b))];
    const brace = dist(target, [12, -m.runner]) + offset;
    // 7 chords up to the pin, then 10 to the tip. Chord lengths are independent
    // of t. Prescribe turning angles, then solve for the unknown rigid rotation.
    const iCount = 7,
      jCount = 10,
      di = (b - a) / iCount,
      dj = (m.sweep - b) / jCount;
    const li = 2 * m.rho * Math.sin(di / 2),
      lj = 2 * m.rho * Math.sin(dj / 2);
    const fixed = iCount * li,
      rest = add(A, polar(fixed, (stop - 90) * rad));
    const lower = -rest[1] + Math.sqrt(brace ** 2 - (rest[0] - 12) ** 2),
      upper = m.runner;
    check(
      lower > upper && lower + 39 < H - 230,
      '下ろくろが手元に届きます。全長を増やすか取付比を下げてください。',
    );
    const drive = lower + (upper - lower) * t,
      R = [12, -drive];
    const chord = t === 0 ? fixed : (li * Math.sin((iCount * di * t) / 2)) / Math.sin((di * t) / 2);
    const { point: B, tangent } = circlePair(A, R, chord, brace);
    check(!tangent && B[0] > A[0] && B[1] < A[1] && B[1] > R[1], '傘が死点または反転位置に達します。');
    const q = angle(sub(B, A)),
      points = [A];
    let residual = Math.abs(dist(B, R) - brace);
    for (let k = 0; k < iCount + jCount; k++) {
      const len = k < iCount ? li : lj;
      const dir =
        q - t * (k < iCount ? (k + 0.5 - iCount / 2) * di : (di * iCount) / 2 + (k - iCount + 0.5) * dj);
      const p = add(points.at(-1), polar(len, dir));
      residual = Math.max(residual, Math.abs(dist(points.at(-1), p) - len));
      points.push(p);
    }
    residual = Math.max(residual, dist(points[iCount], B));
    const E = points.at(-1);
    check(E[0] > A[0] && residual < 1e-6, '親骨の形状またはピン位置を確認してください。');
    return {
      kind: 'umbrella',
      t,
      n,
      H,
      D,
      h,
      A,
      B,
      R,
      E,
      points,
      li,
      lj,
      brace,
      shaft,
      bore,
      pin,
      hole,
      width,
      thick,
      rib: fixed + jCount * lj,
      driver: drive,
      lower,
      upper,
      residual,
      chord,
      angle: 90 + q / rad,
      span: 2 * E[0],
      depth: -E[1],
      frame: [0, 50 - H / 2, Math.max(D + 40, H + 110)],
    };
  }

  function solveLinkage(doc, t = doc.linkage.t) {
    const { kind, n, sign } = doc.linkage;
    check(Number.isFinite(t) && t >= 0 && t <= 1, '入力は可動範囲内で指定してください。');
    check(typeof kind === 'string' && Object.hasOwn(names, kind), '未対応の機構です。');
    const v = Object.fromEntries(S.parameters(doc.params).values);
    return kind === 'umbrella' ? umbrella(t, v, n) : crankChain(kind, t, v, sign);
  }
  Object.assign(S, { circlePair, circleGuide, linkageExample, linkageNames: names, solveLinkage });
})(AltSolid, AltCAD);
