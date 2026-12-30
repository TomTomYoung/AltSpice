// AltSpice 2D editor. The board and its history never pass through SpiceDraft or the netlist.
document.addEventListener(
  'DOMContentLoaded',
  function setupCAD() {
    'use strict';
    const C = AltCAD,
      $ = (s) => document.getElementById('cad-' + s),
      { add, sub, mul, norm, dist, unit, clone, check, fmt, svg } = C;
    const panel = document.getElementById('cad'),
      canvas = $('svg'),
      world = $('world'),
      ghost = $('ghost'),
      ctx = $('context');
    let d = C.empty(),
      sel = [],
      active = 0,
      tool = 'select',
      points = [],
      targets = [],
      multi = false,
      gesture = null;
    let base = [],
      cache = '',
      view = { x: 0, y: 0, k: 1 },
      initialized = false,
      saved = '',
      past = [],
      future = [];
    let savedLayer = null;
    let textValue = '注記',
      axis = 'free',
      radius = 5,
      offset = 5,
      turn = 45,
      count = 8,
      actionIDs = [];
    const inputs = {
      line: ['始点', '終点'],
      box: ['1つ目の角', '対角'],
      circle: ['中心', '円周上の点'],
      arc: ['始点', '円弧の通過点', '終点'],
      bezier: ['始点', '始点側の制御点', '終点側の制御点', '終点'],
      text: ['文字の位置'],
      leader: ['指す位置', '文字の位置'],
      dim: ['寸法の始点', '寸法の終点', '寸法線の位置'],
      mirror: ['鏡軸の始点', '鏡軸の終点'],
      rotate: ['回転の中心'],
      array: ['配列の中心'],
    };
    const labels = {
      ...C.names,
      select: '選択',
      trim: 'トリム',
      extend: '延長',
      fillet: '角丸',
      pan: '移動',
      mirror: '鏡像複製',
      rotate: '回転複製',
      array: '円形配列',
    };
    const icons = {
      select: 'M5 3L20 13L13 14L10 21Z',
      line: 'M4 19L20 5M2 17h4v4H2zM18 3h4v4h-4z',
      box: 'M3 5h18v14H3z',
      circle: 'M21 12a9 9 0 1 1 -18 0a9 9 0 1 1 18 0M11 12h2',
      arc: 'M3 18Q9 -4 21 12M2 19h3M20 11h2',
      bezier: 'M3 19C4 -8 20 32 21 5M3 19V5h3M21 5v14h-3',
      text: 'M4 7V4H20V7M12 4V20M8 20H16',
      leader: 'M3 19L12 8H21M3 13V19H9',
      dim: 'M3 4V20M21 4V20M4 12H20M8 8L4 12L8 16M16 8L20 12L16 16',
      trim: 'M4 4L18 18M20 4L6 18M4 3a3 3 0 1 1 0 6a3 3 0 1 1 0 -6M20 3a3 3 0 1 1 0 6a3 3 0 1 1 0 -6',
      extend: 'M20 3V21M3 12H18M13 7L18 12L13 17',
      fillet: 'M4 20V12Q4 4 12 4H20',
      pan: 'M2 12H22M12 2V22M8 6L12 2L16 6M8 18L12 22L16 18M6 8L2 12L6 16M18 8L22 12L18 16',
    };
    const el = (tag, txt, cls) => {
      const v = document.createElement(tag);
      if (txt != null) v.textContent = txt;
      if (cls) v.className = cls;
      return v;
    };
    const serial = () => JSON.stringify(d),
      factor = () => C.factor(d),
      showVal = (v) => fmt(v / factor());
    const get = (id) => d.items.find((e) => e.id === id),
      selected = () => sel.map(get).filter(Boolean);
    const shown = (e) => d.layers[e.layer].visible,
      open = (e) => shown(e) && !d.layers[e.layer].locked;
    const all = () => base.concat(d.items),
      visible = () => all().filter(shown);
    function note(message, warn = false) {
      $('hint').textContent = message;
      $('status').classList.toggle('warn', warn);
    }
    function instruct() {
      let msg;
      if (tool === 'select')
        msg = sel.length
          ? sel.length + ' 個を選択中。ドラッグで移動、丸い点で形を変更。'
          : d.template
            ? '設定欄の寸法を変更できます。個別に編集するには「個別図形に分解」を押してください。'
            : 'ツールを選び、用紙上に点を指定してください。';
      else if (tool === 'pan') msg = '用紙をドラッグして表示を移動します。';
      else if (inputs[tool])
        msg =
          labels[tool] +
          '　' +
          (points.length + 1) +
          ' / ' +
          inputs[tool].length +
          '　' +
          inputs[tool][points.length] +
          'を指定してください。';
      else
        msg =
          labels[tool] +
          '　' +
          (tool === 'fillet'
            ? (targets.length ? '2本目' : '1本目') + 'の残す側を選択。'
            : targets.length
              ? tool === 'trim'
                ? '切り取る側の直線を選択。'
                : '延ばす直線を選択。'
              : '境界になる直線を選択。');
      note(msg);
    }
    function generate() {
      const key = JSON.stringify(d.template) || '';
      if (cache !== key) {
        const next = C.generate(d);
        base = next;
        cache = key;
      }
    }
    function clearTool() {
      if (savedLayer != null) {
        active = savedLayer;
        savedLayer = null;
      }
      points = [];
      targets = [];
      actionIDs = [];
      gesture = null;
      tool = 'select';
      ghost.replaceChildren();
    }
    function commit(fn, msg, reset = false) {
      const old = serial(),
        prev = sel.slice(),
        layer = active;
      try {
        fn();
        C.valid(d);
        generate();
        if (old !== serial()) {
          past.push(old);
          if (past.length > 80) past.shift();
          future = [];
        }
        if (reset) clearTool();
        refresh();
        if (msg) note(msg);
        return true;
      } catch (err) {
        d = JSON.parse(old);
        active = layer;
        sel = prev;
        generate();
        refresh();
        note(err.message, true);
        return false;
      }
    }
    function history(from, to) {
      if (!from.length) return;
      if (gesture) cancelDrag();
      to.push(serial());
      const prev = JSON.stringify([d.paper, d.scale, d.portrait]);
      d = JSON.parse(from.pop());
      clearTool();
      sel = [];
      active = 0;
      generate();
      refresh();
      if (prev !== JSON.stringify([d.paper, d.scale, d.portrait])) fit();
    }
    function replace(next, msg, loaded = false) {
      const ok = commit(
        () => {
          d = next;
          savedLayer = null;
          active = 0;
          sel = [];
          multi = false;
        },
        msg,
        true
      );
      if (ok) {
        if (loaded) saved = serial();
        fit();
        summary();
        $('side').scrollTop = 0;
      }
      return ok;
    }
    function summary() {
      $('summary').textContent =
        d.paper +
        '　1 / ' +
        d.scale +
        '　' +
        d.unit +
        '　' +
        all().length +
        ' 図形' +
        (serial() !== saved ? ' ・未保存' : '');
      $('undo').disabled = !past.length;
      $('redo').disabled = !future.length;
    }
    function transform() {
      const { x, y, k } = view;
      world.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + k + ')');
      const grid = d.grid || 1,
        step = grid * Math.max(1, Math.ceil(7 / (grid * k)));
      const dots = $('grid-dot');
      for (const a of ['width', 'height']) dots.setAttribute(a, step);
      dots.firstElementChild.setAttribute('r', 0.82 / k);
      $('net').style.display = $('grid').checked && d.grid > 0 ? '' : 'none';
    }
    function zoom(scale, at) {
      const r = canvas.getBoundingClientRect();
      at = at || [r.width / 2, r.height / 2];
      const k = Math.max(0.00002, Math.min(10000, scale)),
        v = sub(at, mul(sub(at, [view.x, view.y]), k / view.k));
      view = { x: v[0], y: v[1], k };
      transform();
      paint();
    }
    function fit(content = false, box = null) {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const extent = box || (content && visible().length ? C.bounds(visible()) : [0, 0, ...C.paper(d)]);
      const [x, y, u, v] = extent,
        k = Math.min((r.width - 30) / Math.max(1, u - x), (r.height - 65) / Math.max(1, v - y), 500);
      view = { x: r.width / 2 - ((x + u) * k) / 2, y: (r.height - 36) / 2 - ((y + v) * k) / 2, k };
      transform();
      paint();
    }
    function renderHandles() {
      const g = $('handles');
      g.replaceChildren();
      const e = selected()[0];
      if (tool !== 'select' || sel.length !== 1 || !e || e.group) return;
      if (e.k === 'bezier')
        g.append(
          svg('polyline', {
            points: e.p.join(' '),
            stroke: '#4677a0',
            'stroke-width': 1 / view.k,
            'stroke-dasharray': 4 / view.k,
            fill: 'none',
            'pointer-events': 'none',
          })
        );
      if (e.p.length > 128) return;
      e.p.forEach(([cx, cy], i) => {
        if (e.k === 'dim' && e.refs?.[i]) return;
        g.append(
          svg('circle', {
            'data-handle': i,
            cx,
            cy,
            r: 5.3 / view.k,
            fill: 'white',
            stroke: '#006cce',
            'stroke-width': 2 / view.k,
          })
        );
      });
    }
    function paint() {
      const [w, h] = C.paper(d);
      for (const r of [$('paper'), $('net')]) {
        r.setAttribute('width', w);
        r.setAttribute('height', h);
      }
      const g = $('entities');
      g.replaceChildren();
      for (const e of visible()) {
        const edit = e.id && open(e),
          node = C.drawItem(e, d, edit ? 11 / view.k : 0);
        if (!edit) node.setAttribute('pointer-events', 'none');
        if (sel.includes(e.id) || targets.some((t) => t.id === e.id)) node.classList.add('cad-selected');
        g.append(node);
      }
      ghost.replaceChildren();
      renderHandles();
    }
    function refresh() {
      active = d.layers[active] ? active : 0;
      sel = sel.filter((id) => get(id) && open(get(id)));
      canvas.classList.toggle('drawing', tool !== 'select');
      $('xy').hidden = !inputs[tool];
      $('cancel').hidden = tool === 'select' && !sel.length;
      for (const b of $('tools').querySelectorAll('button'))
        b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
      transform();
      paint();
      side();
      layerPanel();
      pagePanel();
      summary();
      instruct();
    }
    function choose(k) {
      const ids = sel.slice();
      clearTool();
      tool = k;
      sel = [];
      if (['mirror', 'rotate', 'array'].includes(k)) {
        actionIDs = ids;
        sel = ids;
      }
      if (k === 'dim' && active === 0 && d.layers[1]?.name === '寸法' && open({ layer: 1 })) {
        savedLayer = active;
        active = 1;
      }
      refresh();
      $('side').scrollTop = 0;
    }
    function row(...nodes) {
      const v = el('div', null, 'cad-row');
      v.append(...nodes);
      return v;
    }
    function btn(title, fn, cls) {
      const b = el('button', title, cls);
      b.type = 'button';
      b.onclick = fn;
      return b;
    }
    function input(label, val, fn, opts = {}) {
      const t = el(opts.choices ? 'select' : 'input');
      if (opts.choices) for (const [k, v] of Object.entries(opts.choices)) t.add(new Option(v, k));
      else {
        t.type = opts.type || 'number';
        t.step = 'any';
        if (opts.min != null) t.min = opts.min;
        if (opts.max != null) t.max = opts.max;
      }
      t.value = val;
      t.setAttribute('aria-label', label);
      t.onchange = () => {
        if (t.type === 'number' && (!t.value || !t.checkValidity())) {
          t.value = val;
          note('入力範囲を確認してください。', true);
          return;
        }
        fn(t.type === 'number' ? Number(t.value) : t.value);
      };
      return t;
    }
    function field(parent, label, val, fn, opts) {
      const l = el('label', label, 'cad-field'),
        t = input(label, val, fn, opts);
      l.append(t);
      parent.append(l);
      return t;
    }
    function designField(label, key, min, max) {
      const u = field(ctx, label, d.template[key], (v) =>
        commit(() => {
          d.template[key] = v;
        }, '寸法を全ての図に反映しました。')
      );
      u.title = min + '〜' + max + ' mm';
    }
    function side() {
      ctx.replaceChildren();
      const head = (t) => ctx.append(el('h3', t)),
        tip = (t) => ctx.append(el('p', t));
      if (tool !== 'select') {
        head(labels[tool]);
        if (tool === 'text' || tool === 'leader') {
          const t = field(ctx, '記入内容', textValue, (v) => (textValue = v), { type: 'text' });
          t.oninput = () => (textValue = t.value);
        }
        if (tool === 'dim')
          field(ctx, '測定方向', axis, (v) => (axis = v), {
            choices: { free: '平行寸法', x: '水平', y: '垂直' },
          });
        if (tool === 'fillet')
          field(ctx, '半径 (' + d.unit + ')', showVal(radius), (v) => (radius = v * factor()), {
            min: 0.0001,
          });
        if (tool === 'array')
          field(ctx, '総数（元を含む）', count, (v) => (count = Math.round(v)), { min: 2, max: 100 });
        if (tool === 'rotate') field(ctx, '回転角 (°)', turn, (v) => (turn = v));
        if (inputs[tool]) tip('用紙左上が原点です。下の X・Y から ' + d.unit + ' 単位で指定できます。');
        tip('右クリックか Esc で選択に戻ります。');
        return;
      }
      const group = selected();
      if (group.length) {
        const e = group[0];
        head(group.length === 1 ? C.names[e.k] + '　#' + e.id : group.length + ' 図形を選択中');
        const m = btn('複数選択', () => {
          multi = !multi;
          side();
        });
        m.setAttribute('aria-pressed', String(multi));
        ctx.append(row(m, btn('複製', duplicate), btn('削除', erase, 'cad-danger')));
        if (group.length === 1) {
          if (e.k === 'text' || e.k === 'leader')
            field(
              ctx,
              '文字',
              e.text,
              (v) =>
                commit(() => {
                  check(v.trim(), '文字を入力してください。');
                  e.text = v;
                }),
              { type: 'text' }
            );
          if (e.k === 'text' || e.k === 'leader')
            field(
              ctx,
              '文字高',
              showVal(e.size || 4 * d.scale),
              (v) => commit(() => (e.size = v * factor())),
              { min: 0.001 }
            );
          if (e.k === 'text' || e.k === 'leader')
            field(ctx, '文字角度 (°)', e.rotation || 0, (n) => commit(() => (e.rotation = n)));
          if (e.k === 'line') {
            const v = sub(e.p[1], e.p[0]);
            field(
              ctx,
              '長さ (' + d.unit + ')',
              showVal(norm(v)),
              (n) => commit(() => (e.p[1] = add(e.p[0], mul(unit(v), n * factor())))),
              { min: 0.0001 }
            );
            field(ctx, '角度 (°)', fmt((C.angle(v) * 180) / Math.PI), (n) =>
              commit(() => (e.p[1] = add(e.p[0], C.polar(norm(v), (n * Math.PI) / 180))))
            );
          }
          if (C.round(e))
            field(
              ctx,
              '半径 (' + d.unit + ')',
              showVal(C.circle(e).r),
              (v) => commit(() => (e.p = C.offset(e, v * factor() - C.circle(e).r).p)),
              { min: 0.0001 }
            );
          if (C.round(e)) {
            const { o, r } = C.circle(e);
            const measure = (diameter) =>
              commit(() => {
                const i = e.k === 'arc' ? 2 : 0,
                  j = e.k === 'arc' ? 3 : 1;
                const start = diameter ? 4 : i,
                  end = diameter ? 2 : j,
                  anchors = C.anchors(e);
                const ref = diameter ? [o[0], o[1] + r + 8 * d.scale] : anchors[end].slice();
                sel = [
                  C.insert(d, {
                    k: 'dim',
                    layer: e.layer,
                    axis: 'free',
                    prefix: diameter ? '⌀' : 'R',
                    color: '#007469',
                    p: [anchors[start], anchors[end], ref],
                    refs: [
                      [e.id, start],
                      [e.id, end],
                    ],
                  }).id,
                ];
              });
            const options = [btn('半径寸法', () => measure(false))];
            if (e.k === 'circle') options.push(btn('直径寸法', () => measure(true)));
            ctx.append(row(...options));
          }
          if (e.k === 'dim' && !e.prefix)
            field(ctx, '測定方向', e.axis || 'free', (v) => commit(() => (e.axis = v)), {
              choices: { free: '平行寸法', x: '水平', y: '垂直' },
            });
          if (e.p.length <= 12) {
            tip('座標　X ・ Y （' + d.unit + '）');
            e.p.forEach((p, i) => {
              const r = row(el('span', 'P' + (i + 1)));
              r.classList.add('cad-point');
              p.forEach((v, j) => {
                const field = input('P' + (i + 1) + ' ' + 'XY'[j], showVal(v), (val) =>
                  commit(() => (p[j] = val * factor()))
                );
                field.disabled = !!e.refs?.[i];
                r.append(field);
              });
              ctx.append(r);
            });
          }
          if (e.refs?.some(Boolean)) ctx.append(btn('寸法の追従を解除', () => commit(() => delete e.refs)));
        }
        if (group.length === 2) {
          const [a, b] = group;
          const options = Object.keys(C.rules).filter((k) => C.canLink(k, a, b));
          if (options.length) {
            tip('#' + a.id + ' を基準に #' + b.id + ' を拘束');
            ctx.append(
              row(
                ...options.map((k) =>
                  btn(C.rules[k], () =>
                    commit(() => d.links.push({ a: a.id, b: b.id, k }), '拘束を設定しました。')
                  )
                )
              )
            );
          }
        }
        for (const l of d.links.filter((l) => sel.includes(l.b) || sel.includes(l.a)))
          ctx.append(
            row(
              btn('#' + l.a + ' → #' + l.b + ' ' + C.rules[l.k] + ' を解除', () =>
                commit(() => d.links.splice(d.links.indexOf(l), 1))
              )
            )
          );
        ctx.append(el('h4', '複製・加工'));
        ctx.append(row(...['mirror', 'rotate', 'array'].map((k) => btn(labels[k], () => choose(k)))));
        if (group.length === 1 && ['line', 'box', 'circle', 'arc'].includes(e.k)) {
          field(ctx, '距離 (' + d.unit + ')', showVal(offset), (v) => (offset = v * factor()));
          ctx.append(
            row(
              btn('オフセット複製', () =>
                commit(() => {
                  check(offset !== 0, '距離は 0 以外を指定してください。');
                  sel = [C.insert(d, C.offset(e, offset)).id];
                })
              )
            )
          );
        }
        if (group.length > 1)
          ctx.append(
            row(
              btn('グループ化', () =>
                commit(() => {
                  const g = ++d.serial;
                  group.forEach((v) => (v.group = g));
                })
              )
            )
          );
        if (group.some((v) => v.group))
          ctx.append(row(btn('グループ解除', () => commit(() => group.forEach((v) => delete v.group)))));
        field(
          ctx,
          'レイヤー',
          e.layer,
          (v) =>
            commit(() => {
              check(open({ layer: +v }), '移動先の表示とロックを確認してください。');
              group.forEach((z) => (z.layer = +v));
            }),
          { choices: Object.fromEntries(d.layers.map((l, i) => [i, l.name])) }
        );
        field(
          ctx,
          '線幅 (紙面mm)',
          e.width ?? 0.38,
          (v) => commit(() => group.forEach((z) => (z.width = v))),
          { min: 0.01, max: 20 }
        );
        field(
          ctx,
          '線色',
          e.color || d.layers[e.layer].color,
          (v) => commit(() => group.forEach((z) => (z.color = v))),
          { type: 'color' }
        );
        field(
          ctx,
          '線種',
          e.dash || 'inherit',
          (v) =>
            commit(() =>
              group.forEach((z) => {
                if (v === 'inherit') delete z.dash;
                else z.dash = v;
              })
            ),
          { choices: { inherit: 'レイヤー指定', solid: '実線', dash: '破線', center: '一点鎖線' } }
        );
        return;
      }
      if (d.template) {
        const t = d.template;
        if (t.kind === 'umbrella') {
          head('長傘の寸法　mm');
          designField('開いた幅', 'D', 960, 1100);
          designField('全長', 'H', 820, 940);
          designField('傘の深さ', 'h', 200, 260);
          field(ctx, '親骨', t.n, (v) => commit(() => (t.n = +v)), { choices: { 8: '8 本', 12: '12 本' } });
          const a = C.model(t.D, t.H, t.h, t.n);
          tip('頂点から露先まで ' + a.arc.toFixed(1) + ' mm　受骨のピン間 ' + a.link.toFixed(1) + ' mm');
        } else {
          head('三面図の寸法　mm');
          field(
            ctx,
            '形状',
            t.shape,
            (v) =>
              commit(() => {
                t.shape = v;
                if (v === 'round' && t.width > 84) {
                  t.width = 84;
                  t.bore = Math.min(82, t.bore);
                }
              }),
            { choices: { box: '角形プレート', round: '円筒' } }
          );
          designField(t.shape === 'box' ? '幅' : '外径', 'width', 20, t.shape === 'round' ? 84 : 100);
          if (t.shape === 'box') designField('奥行', 'depth', 15, 84);
          designField('高さ', 'height', 8, 52);
          designField('穴径', 'bore', 2, t.width - 2);
          tip('中心を通る断面と正面・平面が同時に変わります。');
        }
        const sections =
          t.kind === 'umbrella'
            ? { 正面: [65, 180, 1275, 1438], 平面: [1280, 180, 2460, 1438], 手元: [830, 808, 1257, 1410] }
            : { 正面: [8, 110, 145, 205], 平面: [6, 5, 150, 120], 断面: [152, 109, 291, 205] };
        ctx.append(row(...Object.entries(sections).map(([label, box]) => btn(label, () => fit(false, box)))));
        ctx.append(row(btn('個別図形に分解', explode)));
        tip('分解後は一つずつ選択できます。作例の寸法連動は解除されます。');
      } else {
        head('自由製図');
        tip('直線や円を選び、用紙上で点を指定します。寸法は端点や中心に吸着すると図形に追従します。');
        tip('複数選択は Shift＋クリック。2 本選ぶと平行・垂直・等長などを設定できます。');
      }
      const m = btn('複数選択', () => {
        multi = !multi;
        side();
      });
      m.setAttribute('aria-pressed', String(multi));
      ctx.append(row(m, btn('全選択', selectAll)));
    }
    function layerPanel() {
      const block = $('layer-list');
      block.replaceChildren();
      d.layers.forEach((l, i) => {
        const r = el('div', null, 'cad-layer');
        const a = btn(
          l.name,
          () => {
            active = i;
            savedLayer = null;
            layerPanel();
            note('作図先　' + l.name);
          },
          'cad-activate'
        );
        a.setAttribute('aria-pressed', String(i === active));
        a.title = '作図先に指定　' + l.name;
        const v = btn(l.visible ? '表示' : '非表示', () => commit(() => (l.visible = !l.visible))),
          lock = btn(l.locked ? '固定' : '編集', () => commit(() => (l.locked = !l.locked)));
        lock.title = '編集をロック／解除';
        v.title = '表示／非表示';
        r.append(
          input(l.name + 'の色', l.color, (c) => commit(() => (l.color = c)), { type: 'color' }),
          a,
          v,
          lock
        );
        block.append(r);
      });
      const l = d.layers[active];
      field(block, '作図先の名前', l.name, (v) => commit(() => (l.name = v.trim())), { type: 'text' });
      field(block, '既定の線種', l.dash, (v) => commit(() => (l.dash = v)), {
        choices: { solid: '実線', dash: '破線', center: '一点鎖線' },
      });
      block.append(
        row(
          btn('＋ レイヤー', () =>
            commit(() => {
              active = d.layers.length;
              d.layers.push(C.baseLayer('新規 ' + (active + 1)));
            })
          ),
          btn('削除', () =>
            commit(() => {
              check(
                !d.template && d.layers.length > 1 && !d.items.some((e) => e.layer === active),
                '使用中のレイヤーと最後の1枚は残してください。'
              );
              d.layers.splice(active, 1);
              d.items.forEach((e) => {
                if (e.layer > active) e.layer--;
              });
              active = 0;
            })
          )
        )
      );
    }
    function pagePanel() {
      const block = $('page-options');
      block.replaceChildren();
      if (!d.template) {
        block.append(
          row(
            btn('図形を用紙中央へ', () => {
              if (!d.items.length) return;
              commit(
                () => {
                  check(d.items.every(open), '先に全レイヤーを表示し、固定を解除してください。');
                  const [x, y, u, v] = C.bounds(d.items),
                    [w, h] = C.paper(d);
                  const delta = [(w - x - u) / 2, (h - y - v) / 2];
                  for (const e of d.items) e.p = e.p.map((q) => add(q, delta));
                },
                '図形を用紙の中央へ移動しました。',
                true
              );
              fit();
            })
          )
        );
        field(
          block,
          '用紙',
          d.paper,
          (v) => {
            commit(() => (d.paper = v));
            fit();
          },
          { choices: { A4: 'A4', A3: 'A3', A2: 'A2', A1: 'A1' } }
        );
        field(
          block,
          '向き',
          d.portrait ? 'v' : 'h',
          (v) => {
            commit(() => (d.portrait = v === 'v'));
            fit();
          },
          { choices: { h: '横', v: '縦' } }
        );
        field(
          block,
          '縮尺 1 /',
          d.scale,
          (v) => {
            commit(() => (d.scale = v));
            fit();
          },
          { min: 0.01, max: 1000 }
        );
        field(block, '表示単位', d.unit, (v) => commit(() => (d.unit = v)), {
          choices: { mm: 'mm', cm: 'cm', in: 'inch' },
        });
      } else block.append(el('p', d.paper + ' 横　1 / ' + d.scale + '　mm　分解後に変更できます。'));
      field(block, '格子間隔', showVal(d.grid), (v) => commit(() => (d.grid = v * factor())), {
        min: 0.0001,
      });
    }
    function explode() {
      commit(
        () => {
          const added = base.map((e) => C.insert(d, clone(e)));
          delete d.template;
          d.items = [...added, ...d.items.slice(0, d.items.length - added.length)];
        },
        '分解しました。各図形を選択して編集できます。',
        true
      );
    }
    function selectAll() {
      clearTool();
      sel = d.items.filter(open).map((e) => e.id);
      refresh();
    }
    function erase() {
      if (sel.length)
        commit(
          () => {
            C.remove(d, sel);
            sel = [];
          },
          '選択した図形と、それを参照する寸法を削除しました。',
          true
        );
    }
    function duplicate() {
      if (sel.length)
        commit(
          () => {
            sel = C.copy(d, sel, (p) => add(p, [5 * d.scale, 5 * d.scale]));
          },
          '複製を選択中です。',
          true
        );
    }
    function resolve(p, evt = {}, exclude = [], start = points.at(-1)?.p) {
      const allow = !evt.altKey;
      const layerItems = $('snap').checked && allow ? visible().filter((e) => !exclude.includes(e.id)) : [];
      const result = C.snap(layerItems, p, 10 / view.k, start, allow && $('grid').checked ? d.grid : 0);
      if (start && (evt.shiftKey || $('ortho').checked)) {
        const [dx, dy] = sub(result.p, start);
        if (dx && dy) {
          result.p = Math.abs(dx) > Math.abs(dy) ? [result.p[0], start[1]] : [start[0], result.p[1]];
          result.kind = '直交';
          result.ref = null;
        }
      }
      return result;
    }
    function draft(arr) {
      const e = { k: tool, p: arr.map((v) => v.p), layer: active };
      if (tool === 'text' || tool === 'leader') {
        e.text = textValue;
        e.size = d.scale * 4;
      }
      if (tool === 'dim') {
        e.axis = axis;
        e.refs = arr.slice(0, 2).map((v) => v.ref || null);
      }
      return e;
    }
    function place(point) {
      if (!inputs[tool]) return;
      const batch = points.concat(point);
      if (batch.length < inputs[tool].length) {
        points = batch;
        instruct();
        return;
      }
      const label = labels[tool];
      const ok = commit(
        () => {
          if (actionIDs.length) {
            const ids = [],
              fns = [];
            check(
              actionIDs.every((id) => get(id) && open(get(id))),
              '表示とロックを確認して、再度選択してください。'
            );
            if (tool === 'mirror') fns.push(C.reflect(...batch.map((v) => v.p)));
            if (tool === 'rotate') fns.push(C.rotate(point.p, (turn * Math.PI) / 180));
            if (tool === 'array')
              for (let i = 1; i < count; i++) fns.push(C.rotate(point.p, (C.tau * i) / count));
            check(
              d.items.length + actionIDs.length * fns.length <= 10000,
              '複製後の図形数が上限を超えます。'
            );
            for (const f of fns) ids.push(...C.copy(d, actionIDs, f));
            sel = ids;
          } else {
            check(open({ layer: active }), '作図先レイヤーを表示し、固定を解除してください。');
            const e = draft(batch);
            if (e.text !== undefined) check(e.text.trim(), '記入内容が空欄です。');
            if (e.k === 'dim') check(dist(e.p[0], e.p[1]) > C.eps, '寸法は異なる2点を指定してください。');
            sel = [C.insert(d, e).id];
          }
        },
        label + 'を作成しました。選択中の図形は設定欄で編集できます。',
        true
      );
      if (ok) $('side').scrollTop = 0;
    }
    function boundary(id, p) {
      const e = get(id);
      if (!e || e.k !== 'line' || !open(e)) return note('編集できる直線を選んでください。', true);
      if (!targets.length) {
        targets = [{ id, p }];
        paint();
        instruct();
        return;
      }
      const first = targets[0];
      if (first.id === id) return note('別の直線を選んでください。', true);
      commit(
        () => {
          const a = get(first.id);
          check(a && open(a), '基準線を選び直してください。');
          check(
            !d.links.some((l) => l.b === id || (tool === 'fillet' && l.b === a.id)),
            '加工する直線の拘束を先に解除してください。'
          );
          if (tool === 'fillet') C.insert(d, C.fillet(a, e, radius, first.p, p));
          else C.cut(a, e, p, tool === 'extend');
          sel = [id];
        },
        labels[tool] + 'を適用しました。',
        true
      );
    }
    function pointer(e) {
      const r = canvas.getBoundingClientRect();
      return [(e.clientX - r.x - view.x) / view.k, (e.clientY - r.y - view.y) / view.k];
    }
    function preview(hit) {
      const p = hit.p;
      ghost.replaceChildren();
      if (inputs[tool] && points.length) {
        const arr = points.concat(hit);
        if (arr.length === inputs[tool].length && !actionIDs.length) {
          try {
            const v = C.drawItem(draft(arr), d);
            v.setAttribute('opacity', '.65');
            ghost.append(v);
          } catch {}
        } else
          ghost.append(
            svg('polyline', {
              points: arr.map((q) => q.p).join(' '),
              fill: 'none',
              stroke: '#1264dd',
              'stroke-width': 1.5 / view.k,
              'stroke-dasharray': 4 / view.k,
            })
          );
        for (const q of points)
          ghost.append(svg('circle', { cx: q.p[0], cy: q.p[1], r: 3 / view.k, fill: '#1264dd' }));
      }
      ghost.append(
        svg('circle', {
          cx: p[0],
          cy: p[1],
          r: 5 / view.k,
          stroke: hit.kind && hit.kind !== '格子' ? '#de681d' : '#08766f',
          'stroke-width': 2 / view.k,
          fill: 'white',
        })
      );
    }
    function pick(id, evt) {
      const e = get(id);
      if (!e || !open(e)) {
        sel = [];
        refresh();
        return;
      }
      const ids = e.group ? d.items.filter((f) => f.group === e.group && open(f)).map((v) => v.id) : [id];
      if (evt.shiftKey || multi)
        sel = sel.includes(id) ? sel.filter((x) => !ids.includes(x)) : Array.from(new Set([...sel, ...ids]));
      else sel = ids;
      refresh();
      $('side').scrollTop = 0;
    }
    function drag(e, p) {
      const g = gesture;
      if (g.kind === 'pan') {
        view.x = g.view.x + e.clientX - g.x;
        view.y = g.view.y + e.clientY - g.y;
        transform();
        return;
      }
      if (!g.before) return;
      d = JSON.parse(g.before);
      if (g.kind === 'handle') {
        const item = get(g.id),
          i = g.handle;
        const hit = resolve(p, e, [g.id], item.k === 'line' ? item.p[1 - i] : null);
        item.p[i] = hit.p;
      } else {
        let delta = sub(p, g.p);
        const origin = get(g.id).p[0];
        if (!e.altKey && $('grid').checked && d.grid > 0)
          delta = sub(
            add(origin, delta).map((v) => Math.round(v / d.grid) * d.grid),
            origin
          );
        for (const f of selected()) f.p = f.p.map((q) => add(q, delta));
      }
      try {
        C.valid(d);
        g.after = serial();
        g.error = '';
        paint();
      } catch (err) {
        g.after = null;
        g.error = err.message;
        d = JSON.parse(g.before);
        note(err.message, true);
      }
    }
    const touches = new Map();
    let pinching = false;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.button !== 1) return;
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(e.pointerId);
      if (e.pointerType === 'touch') {
        touches.set(e.pointerId, [e.clientX, e.clientY]);
        if (touches.size > 1) {
          pinching = true;
          cancelDrag();
          return;
        }
      }
      const p = pointer(e),
        id = Number(e.target.closest('[data-entity]')?.dataset.entity),
        handle = e.target.dataset.handle;
      const g = (gesture = {
        x: e.clientX,
        y: e.clientY,
        id,
        p,
        view: { ...view },
        key: e.pointerId,
        kind: 'draw',
      });
      if (tool === 'pan' || e.button === 1 || (tool === 'select' && !id && handle == null)) {
        g.kind = 'pan';
        return;
      }
      if (tool !== 'select') return;
      if (handle != null) {
        g.kind = 'handle';
        g.id = sel[0];
        g.handle = +handle;
      } else {
        g.kind = 'move';
      }
      g.before = serial();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (touches.has(e.pointerId)) {
        const old = touches.get(e.pointerId),
          q = [e.clientX, e.clientY];
        touches.set(e.pointerId, q);
        if (pinching) {
          const other = [...touches.keys()].find((k) => k !== e.pointerId);
          if (other != null) {
            const a = touches.get(other),
              r = canvas.getBoundingClientRect();
            zoom((view.k * dist(a, q)) / Math.max(1, dist(a, old)), sub(a, [r.x, r.y]));
          }
          return;
        }
      }
      const p = pointer(e),
        g = gesture;
      if (g && g.key === e.pointerId && g.kind !== 'draw') {
        if (!g.dragging && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 4) return;
        if (!g.dragging && g.kind === 'move' && !sel.includes(g.id)) sel = [g.id];
        if (!g.dragging && g.kind === 'move' && get(g.id)?.group)
          sel = Array.from(
            new Set([
              ...sel,
              ...d.items.filter((f) => f.group === get(g.id).group && open(f)).map((f) => f.id),
            ])
          );
        g.dragging = true;
        drag(e, p);
      }
      const hit = inputs[tool] ? resolve(p, e) : { p, kind: '' };
      $('pos').textContent =
        hit.p.map((v) => (v / factor()).toFixed(2)).join(', ') + ' ' + d.unit + '　' + hit.kind;
      if (inputs[tool] && (!g || g.kind === 'draw')) preview(hit);
    });
    function cancelDrag() {
      if (gesture?.before) {
        d = JSON.parse(gesture.before);
        side();
        layerPanel();
        pagePanel();
      }
      gesture = null;
      paint();
    }
    canvas.addEventListener('pointerup', (e) => {
      touches.delete(e.pointerId);
      if (pinching) {
        if (!touches.size) pinching = false;
        return;
      }
      const g = gesture;
      if (!g || g.key !== e.pointerId) return;
      gesture = null;
      const p = pointer(e);
      if (g.dragging) {
        if (g.kind === 'pan') return;
        d = JSON.parse(g.before);
        if (g.after)
          commit(() => {
            d = JSON.parse(g.after);
          }, '位置を変更しました。');
        else {
          refresh();
          note(g.error || '位置を変更できませんでした。', true);
        }
      } else if (g.kind === 'pan') {
        if (tool === 'select') pick(null, e);
      } else if (tool === 'select') {
        if (g.kind !== 'handle') pick(g.id, e);
      } else if (inputs[tool]) place(resolve(p, e));
      else boundary(g.id, p);
    });
    canvas.addEventListener('pointercancel', (e) => {
      touches.delete(e.pointerId);
      pinching = touches.size > 0;
      cancelDrag();
    });
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      choose('select');
    });
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const r = canvas.getBoundingClientRect();
        zoom(view.k * Math.exp(-0.0015 * e.deltaY), [e.clientX - r.x, e.clientY - r.y]);
      },
      { passive: false }
    );
    function fileName() {
      return d.template?.kind === 'umbrella'
        ? 'AltSpice-Umbrella'
        : d.template
          ? 'AltSpice-Views'
          : 'AltSpice-CAD';
    }
    function save() {
      saved = serial();
      saveBlob(new Blob([saved], { type: 'application/json' }), fileName() + '.cad.json');
      summary();
      note('編集用 JSON を保存しました。「製図」の「開く」で再開できます。');
    }
    $('file').onchange = async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        check(file.size <= 16000000, '16 MB 以内の図面を選んでください。');
        const raw = await file.text();
        if (file.name.toLowerCase().endsWith('.dxf')) {
          const { doc, skipped } = C.readDXF(raw);
          const msg = skipped.length ? '　未対応 ' + skipped.map((a) => a.join('×')).join('、') : '';
          if (replace(doc, 'DXF を開きました。' + msg)) {
            const [x, y, u, v] = C.bounds(d.items),
              [w, h] = C.paper(d);
            if (x < 0 || y < 0 || u > w || v > h) {
              fit(true);
              note(
                '用紙外にも図形があります。「用紙・単位・縮尺」から「図形を用紙中央へ」を使えます。' + msg,
                true
              );
            }
          }
        } else {
          const next = JSON.parse(raw.replace(/^\uFEFF/, ''));
          check(
            next.format !== 'AltSpice-1',
            '回路用の図面です。「回路を作る」→「図面を開く」を使ってください。'
          );
          replace(C.valid(next), '製図 JSON を読み込みました。', true);
        }
      } catch (err) {
        note('開けませんでした。' + err.message, true);
      }
    };
    function printPage() {
      if (panel.hidden) return;
      const container = el('div');
      container.id = 'cad-print-sheet';
      const [w, h] = C.paper(d);
      const style = el('style', '@page{size:' + w / d.scale + 'mm ' + h / d.scale + 'mm;margin:0}');
      container.append(style, C.sheetSVG(d, all()));
      $('print-sheet')?.remove();
      document.body.append(container);
    }
    window.addEventListener('beforeprint', printPage);
    window.addEventListener('afterprint', () => $('print-sheet')?.remove());
    $('print').onclick = () => {
      printPage();
      window.print();
    };
    $('svg-out').onclick = () => {
      const xml = new XMLSerializer().serializeToString(C.sheetSVG(d, all()));
      saveBlob(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }), fileName() + '.svg');
    };
    $('dxf-out').onclick = () =>
      saveBlob(new Blob([C.writeDXF(d, all())], { type: 'application/dxf' }), fileName() + '.dxf');
    $('open').onclick = () => $('file').click();
    $('save').onclick = save;
    $('new').onclick = () => replace(C.empty(), '新しい製図用紙です。元に戻すと直前の図面に戻れます。');
    $('umbrella').onclick = () => replace(C.template('umbrella'), '長傘の寸法は設定欄で変更できます。');
    $('solid').onclick = () =>
      replace(C.template('solid'), '形状と寸法を変えると正面・平面・断面が連動します。');
    $('help').onclick = () => $('manual').showModal();
    $('undo').onclick = () => history(past, future);
    $('redo').onclick = () => history(future, past);
    $('cancel').onclick = () => choose('select');
    $('out').onclick = () => zoom(view.k / 1.25);
    $('in').onclick = () => zoom(view.k * 1.25);
    $('fit').onclick = () => fit();
    $('all').onclick = () => fit(true);
    $('grid').onchange = transform;
    $('xy').onsubmit = (e) => {
      e.preventDefault();
      if (!inputs[tool]) return;
      const p = [$('x'), $('y')].map((t) => Number(t.value) * factor());
      place({ p });
      $('xy').reset();
      if (inputs[tool]) $('x').focus();
    };
    for (const [k, path] of Object.entries(icons)) {
      const b = btn(labels[k], () => choose(k));
      b.dataset.tool = k;
      const pic = svg('svg', {
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 1.7,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'aria-hidden': 'true',
      });
      pic.append(svg('path', { d: path }));
      b.prepend(pic);
      if (['trim', 'pan'].includes(k)) $('tools').append(el('hr'));
      $('tools').append(b);
    }
    window.addEventListener('beforeunload', (e) => {
      if (initialized && saved !== serial()) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    document.addEventListener('keydown', (e) => {
      if (panel.hidden || $('manual').open) return;
      const k = e.key.toLowerCase(),
        ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && k === 's') {
        e.preventDefault();
        save();
        return;
      }
      if (e.target.closest('input,textarea,select')) return;
      if (k === 'escape') {
        cancelDrag();
        choose('select');
      } else if (ctrl && ['z', 'y'].includes(k)) {
        e.preventDefault();
        $(k === 'y' || e.shiftKey ? 'redo' : 'undo').click();
      } else if (ctrl && k === 'a') {
        e.preventDefault();
        selectAll();
      } else if (ctrl && k === 'd') {
        e.preventDefault();
        duplicate();
      } else if (k === 'delete' || k === 'backspace') {
        e.preventDefault();
        erase();
      } else if (!ctrl && ['l', 'c', 'r', 'd', 'v'].includes(k))
        choose({ l: 'line', c: 'circle', r: 'box', d: 'dim', v: 'select' }[k]);
    });
    function activate() {
      if (!initialized) {
        if (
          location.hash === '#cad-umbrella' ||
          (!location.hash && document.body.dataset.start === 'umbrella')
        )
          d = C.template('umbrella');
        const lock = globalThis.AltLocks?.route('cad');
        if (lock) d = AltLocks.cad(lock);
        saved = serial();
        initialized = true;
        generate();
        refresh();
      }
      fit();
    }
    window.AltDraft = {
      selection: () => clone(selected()),
      document: () => clone(d),
      open(doc, message = '3D設計から転送しました。戻すと前の製図に戻ります。') {
        $('mode').click();
        return replace(C.valid(clone(doc)), message);
      },
    };
    panel.addEventListener('cadshow', activate);
    if (!panel.hidden) activate();
    if (window.ResizeObserver)
      new ResizeObserver(() => {
        if (!panel.hidden) fit();
      }).observe(canvas);
  },
  { once: true }
);
