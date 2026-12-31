// Arithmetic only. Never execute user expressions as JavaScript.
(function (S, C) {
  'use strict';
  const { check } = C;
  function parameters(source = '') {
    check(typeof source === 'string' && source.length < 4096, '共通寸法が長すぎます。');
    const defs = new Map(),
      values = new Map(),
      stack = new Set();
    for (const line of source.split('\n')) {
      if (!line.trim()) continue;
      const match = /^\s*([\p{L}_][\p{L}\d_]*)\s*=\s*(.+)$/u.exec(line);
      check(match && !defs.has(match[1]), '共通寸法は1行に1つ、重複しない 名前=式 で入力します。');
      defs.set(match[1], match[2]);
    }
    function lookup(name) {
      if (values.has(name)) return values.get(name);
      check(defs.has(name), '未定義の寸法　' + name);
      check(!stack.has(name) && stack.size < 40, '寸法が循環しているか、参照が深すぎます。');
      stack.add(name);
      const n = evaluate(defs.get(name));
      stack.delete(name);
      values.set(name, n);
      return n;
    }
    function evaluate(s) {
      if (typeof s !== 'string') return S.number(s);
      check(s.trim() && s.length <= 240, '寸法式は1〜240文字です。');
      const tokens = s.match(/(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[\p{L}_][\p{L}\d_]*|\S/gu);
      let i = 0;
      function atom() {
        const t = tokens[i++];
        if (t === '(') {
          const n = sum();
          check(tokens[i++] === ')', '括弧を閉じてください。');
          return n;
        }
        if (t === '-' || t === '+') return (t === '-' ? -1 : 1) * atom();
        check(t, '寸法式が途中で終わっています。');
        return /^\d|^\./.test(t) ? Number(t) : lookup(t);
      }
      function product() {
        let n = atom();
        while (['*', '/'].includes(tokens[i])) n = tokens[i++] === '*' ? n * atom() : n / atom();
        return n;
      }
      function sum() {
        let n = product();
        while (['+', '-'].includes(tokens[i])) n = tokens[i++] === '+' ? n + product() : n - product();
        return n;
      }
      const v = sum();
      check(i === tokens.length && Number.isFinite(v), '寸法式とゼロ除算を確認してください。');
      return S.number(v);
    }
    for (const name of defs.keys()) lookup(name);
    return { evaluate, values, defs };
  }
  function resolve(doc) {
    const { evaluate } = parameters(doc.params),
      d = C.clone(doc);
    for (const p of d.parts) {
      if (p.link != null || p.type === 'linkage') {
        check(d.linkage && p.type === 'linkage' && typeof p.link === 'string', '機構定義が必要です。');
        continue;
      }
      for (const k of ['height', 'twist', 'x', 'y', 'z', 'rx', 'ry', 'rz']) p[k] = evaluate(p[k]);
      for (const k of ['profile', 'end', 'path']) {
        check(typeof p[k] === 'string' && p[k].length < 40000);
        p[k] = p[k]
          .trim()
          .split(/\s+/)
          .map((pair) => pair.split(',').map(evaluate).join(','))
          .join(' ');
      }
      for (const h of p.holes || []) for (const k of ['a', 'b', 'diameter']) h[k] = evaluate(h[k]);
      if (p.edge) p.edge.size = evaluate(p.edge.size);
      if (p.sizing && p.type !== 'sections') {
        const a = S.parse(p.profile),
          points = a.map((v) => v.toArray());
        const mins = [0, 1].map((i) => Math.min(...points.map((q) => q[i]))),
          spans = mins.map((v, i) => Math.max(...points.map((q) => q[i])) - v);
        const ratios = [p.sizing.width, p.sizing.depth].map((s, i) => (s ? evaluate(s) / spans[i] : 1));
        check(
          ratios.every((k) => k > 0),
          '断面の寸法は正の値です。',
        );
        p.profile = points
          .map((q) => q.map((v, i) => mins[i] + (v - mins[i]) * ratios[i]).join(','))
          .join(' ');
      }
    }
    return d;
  }
  function example(t) {
    const tube = t.shape === 'round',
      q = S.part(tube ? 'revolve' : 'extrude', 1);
    q.name = tube ? '中空円筒' : '穴付きプレート';
    q.height = '高さ';
    q.profile = tube ? '穴径/2,0 幅/2,0 幅/2,高さ 穴径/2,高さ' : '0,0 幅,0 幅,奥行 0,奥行';
    if (!tube) q.holes = [{ axis: 'y', diameter: '穴径', a: 0, b: 0 }];
    return {
      format: 'AltSpice-3D-1',
      params: '幅=' + t.width + '\n高さ=' + t.height + (tube ? '' : '\n奥行=' + t.depth) + '\n穴径=' + t.bore,
      parts: [q],
    };
  }
  Object.assign(S, { parameters, resolve, example });
  S.extensions.push((ui, tabs) => {
    const { element, input, button, panel, edit } = ui;
    function load(t) {
      check(t?.kind === 'solid' || t?.shape, '製図で「部品の三面図」を開いてください。');
      ui.tab = '寸法';
      edit(
        (d) => {
          Object.assign(d, example(t));
          delete d.sheet;
          delete d.linkage;
          return 1;
        },
        '作例を開きました。前の設計は「戻す」で復元できます。',
        true,
      );
    }
    const samples = element('select', ui.$('bar'));
    samples.setAttribute('aria-label', '寸法付き作例');
    for (const t of ['寸法付き作例', '中空円筒', '穴付きプレート', '製図の部品を読込'])
      samples.add(new Option(t, t));
    S.examples = new Map();
    S.registerExample = (name, load) => {
      samples.add(new Option(name, name));
      S.examples.set(name, load);
    };
    samples.onchange = () =>
      ui.guard(() => {
        const i = samples.selectedIndex,
          selected = samples.value;
        samples.selectedIndex = 0;
        if (S.examples.has(selected)) return S.examples.get(selected)();
        if (i)
          load(
            i === 3
              ? AltDraft.document().template
              : { shape: i === 1 ? 'round' : 'box', height: 34, width: 52, depth: 40, bore: 18 },
          );
      });
    tabs.寸法 = (p, r) => {
      const { values, defs } = parameters(ui.d.params);
      element('strong', panel, '共通寸法　mm / °');
      const grid = element('div', panel);
      grid.className = 's-fields';
      for (const [k, v] of values)
        if (Number.isFinite(+defs.get(k))) {
          const field = input(grid, k, v, (x) => {
            const next = new Map(defs);
            next.set(k, String(x));
            if (
              !edit((d) => {
                d.params = Array.from(next, (e) => e.join('=')).join('\n');
              })
            )
              field.value = v;
          });
          field.dataset.param = k;
        }
      let text = input(panel, '名前と式　1行に1件', ui.d.params || '', () => {}, 'textarea');
      text.placeholder = '幅=52\n肉厚=4\n穴径=幅-2*肉厚';
      button(panel, '式を反映', () =>
        edit((d) => {
          d.params = text.value;
        }),
      ).className = 's-primary';
      for (const [k, v] of values)
        if (!Number.isFinite(+defs.get(k))) element('p', panel, k + ' = ' + C.fmt(v));
      element(
        'p',
        panel,
        '形状の座標や配置、下の入力欄でも寸法名と四則演算を使えます。座標列の式には空白を入れません。',
      );
      if (p.link) return;
      if (p.type === 'sections') {
        element('p', panel, '「形状」の各断面の幅・厚さや経路の座標に、共通寸法名と式を使えます。');
        return;
      }
      const bind = (label, old, fn) =>
        input(
          panel,
          label,
          old ?? '',
          (v) =>
            edit((_, q) => {
              fn(q, v.trim());
            }),
          'text',
        );
      element('strong', panel, p.name + ' の寸法');
      for (const [i, label] of [
        ['width', p.type === 'revolve' ? '半径方向の厚さ' : '断面幅'],
        ['depth', p.type === 'revolve' ? '軸方向長さ' : '断面縦'],
      ]) {
        bind(label + '（空欄で元の輪郭）', p.sizing?.[i], (q, v) => ((q.sizing ??= {})[i] = v));
      }
      if (['loft', 'extrude'].includes(p.type)) bind('高さ', p.height, (q, v) => (q.height = v));
      if (p.edge) bind('縁の加工量', p.edge.size, (q, v) => (q.edge.size = v));
      p.holes?.forEach((h, i) => {
        for (const [k, name] of [
          ['diameter', '径'],
          ['a', '位置1'],
          ['b', '位置2'],
        ])
          bind('穴 ' + (i + 1) + '　' + name, h[k], (q, v) => (q.holes[i][k] = v));
      });
    };
  });
})(AltSolid, AltCAD);
