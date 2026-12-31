document.addEventListener(
  'DOMContentLoaded',
  () => {
    'use strict';
    const S = AltSolid,
      $ = (id) => document.getElementById('s-' + id),
      panel = $('panel'),
      root = document.getElementById('solid');
    const clone = AltCAD.clone,
      initial = S.part('revolve', 1);
    initial.name = '糸巻き';
    let d = { format: 'AltSpice-3D-1', parts: [initial] },
      id = 1,
      tab = '形状',
      rows = [],
      view,
      back = [],
      forward = [],
      saved = JSON.stringify(d);
    const current = (doc = d) => doc.parts.find((p) => p.id === id),
      active = () => rows.find((r) => r.p.id === id);
    function note(s = '', bad = false) {
      $('status').textContent = s || 'ドラッグで回転、ホイールで拡大縮小。部品をクリックすると選択できます。';
      $('status').classList.toggle('error', bad);
    }
    function guard(fn) {
      try {
        return fn();
      } catch (e) {
        note(e.message, true);
        return false;
      }
    }
    function element(tag, parent, text) {
      const e = document.createElement(tag);
      if (text != null) e.textContent = text;
      parent.append(e);
      return e;
    }
    function button(parent, name, fn) {
      const b = element('button', parent, name);
      b.onclick = () => guard(fn);
      return b;
    }
    function input(parent, name, value, fn, type = 'number', options) {
      const l = element('label', parent, name),
        e = element(type === 'select' || type === 'textarea' ? type : 'input', l);
      if (e.tagName === 'INPUT') e.type = type;
      if (type === 'number') e.step = 'any';
      if (type === 'select') for (const [key, text] of Object.entries(options)) e.add(new Option(text, key));
      if (type === 'checkbox') e.checked = value;
      else e.value = value;
      e.onchange = () =>
        guard(() => {
          if (type === 'number') AltCAD.check(e.value.trim(), '値を入力してください。');
          fn(type === 'number' ? e.valueAsNumber : type === 'checkbox' ? e.checked : e.value);
        });
      return e;
    }
    function save(blob, name) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
    function pick(key) {
      S.finishMotion?.();
      panel.scrollTop = 0;
      id = key;
      refresh();
    }
    function refresh(fit = false, msg) {
      S.stopTrial?.();
      S.cancelMotion?.();
      if (!current()) id = d.parts.at(-1)?.id;
      $('parts').replaceChildren(
        ...d.parts.map(
          (p) => new Option(p.name + (rows.find((r) => r.p.id === p.id)?.hidden ? '（工具）' : ''), p.id),
        ),
      );
      $('parts').value = id;
      $('copy').disabled = $('delete').disabled = !current() || !!current()?.link;
      $('undo').disabled = !back.length;
      $('redo').disabled = !forward.length;
      if (d.linkage && current()?.link && ['形状', '加工'].includes(tab)) tab = '機構';
      view.update(rows, id, fit);
      const r = active(),
        info = $('info');
      info.textContent = r
        ? r.p.name +
          '　' +
          r.g.boundingBox
            .getSize(new THREE.Vector3())
            .toArray()
            .map((v) => +v.toFixed(2))
            .join(' × ') +
          ' mm　' +
          +S.volume(r.g).toFixed(2) +
          ' mm³'
        : '上のボタンから部品を追加してください';
      $('tabs').replaceChildren();
      for (const name of Object.keys(tabs)) {
        if (current()?.link && ['形状', '加工'].includes(name)) continue;
        button($('tabs'), name, () => {
          S.finishMotion?.();
          panel.scrollTop = 0;
          tab = name;
          refresh();
        }).setAttribute('aria-pressed', name === tab);
      }
      panel.replaceChildren();
      document.getElementById('s-stage').classList.toggle('drawing', tab === '図面' && !!r);
      note(msg);
      if (r) tabs[tab](current(), r);
      else
        element('p', panel, '製図で輪郭を選んでから「製図の選択から作成」を押すと、同じ寸法で押し出せます。');
    }
    function edit(fn, msg, fit = false) {
      return guard(() => {
        S.finishMotion?.();
        const next = clone(d),
          select = fn(next, current(next)),
          result = S.build(next);
        back.push([d, id]);
        if (back.length > 50) back.shift();
        forward = [];
        d = next;
        rows = result;
        if (typeof select === 'number') id = select;
        refresh(fit, msg);
        return true;
      });
    }
    function history(from, to) {
      S.finishMotion?.();
      if (!from.length) return;
      to.push([d, id]);
      [d, id] = from.pop();
      rows = S.build(d);
      refresh();
    }
    function nextId(doc) {
      return Math.max(0, ...doc.parts.map((p) => p.id)) + 1;
    }
    function add(type, profile, source) {
      tab = '形状';
      edit(
        (doc) => {
          const p = source ? clone(source) : S.part(type, nextId(doc));
          p.id = nextId(doc);
          if (source) {
            p.name = source.name + ' 複製';
            p.x = typeof p.x === 'string' ? '(' + p.x + ')+12' : p.x + 12;
          }
          if (type === 'sections' && rows.length) {
            p.x = 32 + Math.max(...rows.map(r => r.g.boundingBox.max.x));
          }
          if (profile) p.profile = profile;
          doc.parts.push(p);
          return p.id;
        },
        '部品を追加しました。配置の X・Y・Z で位置を調整できます。',
        true,
      );
    }
    function fields(parent, p, list) {
      for (const [key, name] of Object.entries(list))
        input(
          parent,
          name,
          p[key],
          (v) =>
            edit((_, q) => {
              q[key] = v;
            }),
          'text',
        ).dataset.field = key;
    }
    const tabs = (S.tabs = {
      形状(p) {
        input(
          panel,
          '部品名',
          p.name,
          (v) =>
            edit((_, q) => {
              q.name = v.trim() || p.name;
            }),
          'text',
        );
        const group = element('div', panel);
        group.className = 's-fields';
        if (['extrude', 'loft'].includes(p.type)) fields(group, p, { height: '高さ mm' });
        if (p.type === 'loft') fields(group, p, { twist: 'ねじれ °' });
        function profile(k, label) {
          const e = input(
            panel,
            label,
            p[k],
            (v) =>
              edit((_, q) => {
                q[k] = v;
              }),
            'textarea',
          );
          e.dataset.field = k;
          if (p.type === 'sections' && k === 'profile') return;
          button(
            panel,
            '製図の選択を' + (k === 'path' ? '経路' : k === 'end' ? '終端' : '断面') + 'に使用',
            () =>
              edit((_, q) => {
                q[k] = S.trace(AltDraft.selection(), k === 'path', q.type === 'revolve');
              }),
          );
        }
        if (p.type === 'sections') {
          profile('profile', '多断面掃引 / 位置,幅,厚さ');
          profile('path', '経路 x,y,z　mm');
          element('p', panel, '位置は中心線長に対する割合で、0 から 1 まで昇順です。各断面の幅と厚さは直径 mm。各組を空白で区切ります。経路の始点から終点に沿って楕円をつなぎます。');
        } else {
          profile(
            'profile',
            S.types[p.type] + '  /  ' + (p.type === 'revolve' ? '半径,高さ' : '断面 x,y') + '  mm',
          );
          if (p.type === 'loft') profile('end', '終端断面 x,y');
          if (p.type === 'sweep') profile('path', '経路 x,y,z');
          element(
            'p',
            panel,
            '各点は空白で区切ります。断面は自動で閉じます。' +
              (p.type === 'revolve' ? '製図から読む場合、左端が回転軸です。' : ''),
          );
        }
        element('strong', panel, '配置　mm / °');
        const pos = element('div', panel);
        pos.className = 's-fields';
        fields(pos, p, { x: 'X', y: 'Y', z: 'Z', rx: 'X回転', ry: 'Y回転', rz: 'Z回転' });
      },
    });
    S.ui = {
      $,
      panel,
      edit,
      element,
      input,
      fields,
      button,
      note,
      save,
      guard,
      refresh,
      pick,
      active,
      current,
      nextId,
      get view() {
        return view;
      },
      get d() {
        return d;
      },
      get rows() {
        return rows;
      },
      get tab() {
        return tab;
      },
      set tab(v) {
        tab = v;
      },
    };
    for (const [k, name] of Object.entries(S.types)) button($('add'), name, () => add(k));
    $('spring').onchange = () => {
      const kind = $('spring').value;
      if (!kind) return;
      $('spring').value = '';
      const s = S.spring.spec(kind);
      tab = '形状';
      edit(doc => {
        const p = S.part('extrude', nextId(doc));
        p.name = kind === 'hair' ? 'ひげぜんまい' : '主ぜんまい';
        p.height = s.b;
        p.profile = S.spring.neutral(s).map(pt => pt.map(x => +x.toFixed(6)).join(',')).join(' ');
        // Keep a new part separate from the default reel.
        p.x = rows.length ? 7 + Math.max(...rows.map(row => row.g.boundingBox.max.x)) : 0;
        doc.parts.push(p);
        return p.id;
      }, '無負荷の標準形状を追加しました。ぜんまい実験では標準寸法を使用します。', true);
    };
    $('import').onclick = () => guard(() => add('extrude', S.trace(AltDraft.selection())));
    $('copy').onclick = () => add(null, null, current());
    $('delete').onclick = () =>
      edit((doc) => {
        doc.parts = doc.parts.filter((p) => p.id !== id);
      });
    $('clear').onclick = () =>
      edit((doc) => {
        doc.parts = [];
        delete doc.params;
        delete doc.sheet;
        delete doc.linkage;
      }, '新規設計です。戻すと直前の設計に戻せます。');
    $('parts').onchange = (e) => pick(+e.target.value);
    $('undo').onclick = () => history(back, forward);
    $('redo').onclick = () => history(forward, back);
    $('save').onclick = () => {
      S.finishMotion?.();
      saved = JSON.stringify(d);
      save(new Blob([saved], { type: 'application/json' }), 'AltSpice-3D.json');
      note('設計データを保存しました。');
    };
    $('open').onclick = () => $('file').click();
    $('file').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      e.target.value = '';
      try {
        AltCAD.check(f.size < 8e6, 'ファイルの上限は8 MBです。');
        const next = JSON.parse(await f.text());
        if (
          edit(
            (doc) => {
              for (const k of Object.keys(doc)) delete doc[k];
              for (const k of Object.keys(next)) {
                AltCAD.check(!['__proto__', 'constructor', 'prototype'].includes(k));
                doc[k] = next[k];
              }
              if (doc.linkage) {
                S.linkageParts(doc);
                tab = '機構';
              }
              return doc.parts?.[0]?.id;
            },
            '設計を開きました。',
            true,
          )
        )
          saved = JSON.stringify(d);
      } catch (err) {
        note(err.message, true);
      }
    };
    window.addEventListener('beforeunload', (e) => {
      if (saved !== JSON.stringify(d)) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    $('fit').onclick = () => view.fit();
    for (const [key, y, p] of [
      ['iso', Math.PI / 4, 0.61548],
      ['top', 0, 1.57079],
      ['front', 0, 0],
      ['right', Math.PI / 2, 0],
    ])
      $(key).onclick = () => view.orient(y, p);
    for (const [label, k] of [
      ['＋', 1.25],
      ['−', 0.8],
    ])
      button($('views'), label, () => view.scale(k));
    for (const install of S.extensions || []) install(S.ui, tabs);
    function start() {
      const requested =
        location.hash === '#solid-umbrella' ||
        (!location.hash && document.body.dataset.start === 'mechanism');
      if (!view) {
        view = S.view($('canvas'), pick);
        if (requested) {
          d = S.linkageExample('umbrella');
          tab = '機構';
          saved = JSON.stringify(d);
        }
        const lock = globalThis.AltLocks?.route('solid');
        if (lock) {
          d = AltLocks.solid(lock);
          id = d.parts[0].id;
          saved = JSON.stringify(d);
        }
        const clock = location.hash.match(/^#solid-clock([345])$/);
        if (clock && S.verges) {
          d = clone(S.verges[Number(clock[1]) - 3].doc);
          id = 11;
          tab = '接触';
          saved = JSON.stringify(d);
        }
        rows = S.build(d);
      }
      refresh();
    }
    root.addEventListener('solidshow', start);
    root.addEventListener('solidhide', () => {
      S.finishMotion?.();
      S.stopTrial?.();
      S.cancelMotion?.();
    });
    if (!root.hidden) start();
  },
  { once: true },
);
