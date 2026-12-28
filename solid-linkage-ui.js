(function (S, T, C) {
  'use strict';
  const V = T.Vector3,
    clamp = (t) => Math.max(0, Math.min(1, t)),
    fmt = (x, n = 1) => x.toFixed(n);
  const isShade = (s) => s?.kind === 'umbrella';

  // The cloth is only a visual aid; it never enters the solids or the collision list.
  function fabric(s, i) {
    const pos = [],
      step = (2 * Math.PI) / s.n;
    function pt(k, u) {
      const [x, y] = s.points[k],
        w = k / (s.points.length - 1),
        q = 4 * u * (1 - u);
      const r = x * (1 - q * (1 - Math.cos(step / 2)) * 0.55) - 5 * w * q * s.t;
      return new V(r, y + 3 + q * w * w * s.t * ((26 * 8) / s.n), -s.thick / 2 - 0.25)
        .applyAxisAngle(new V(0, 1, 0), (i + u) * step)
        .toArray();
    }
    for (let k = 0; k < s.points.length; k++)
      for (let j = 0; j < 6; j++) {
        const u = j / 6,
          v = (j + 1) / 6,
          a = pt(k, u),
          b = pt(k, v);
        if (!k) pos.push(0, 3, 0, ...a, ...b);
        else {
          const c = pt(k - 1, u),
            d = pt(k - 1, v);
          pos.push(...a, ...b, ...c, ...c, ...b, ...d);
        }
      }
    return S.triangles(pos);
  }

  S.extensions.push((ui, tabs) => {
    const { $, element, panel, button, edit, input, note, guard } = ui;
    const stage = $('stage'),
      controls = element('div', stage),
      grip = element('button', stage, '↕ 下ろくろ'),
      light = element('div', stage),
      cover = element('div', stage);
    controls.id = 's-motion';
    grip.id = 's-grip';
    cover.id = 's-cover';
    light.id = 's-lamp';
    grip.title = '上下にドラッグして開閉。矢印キーでも動かせます';
    const play = button(controls, '▶ 往復', toggle),
      lo = button(controls, '閉じる', () => go(0)),
      range = element('input', controls),
      hi = button(controls, '開く', () => go(1)),
      percent = element('output', controls);
    Object.assign(range, { type: 'range', min: 0, max: 1, step: 'any', id: 's-travel' });
    const layers = ['骨組み', '半透明', '傘布'];
    let alpha = 1,
      state,
      raf = 0,
      run = 0,
      preview = false,
      drag = null,
      refreshStats,
      dy,
      lit = true;
    const shadeButtons = layers.map((text, i) =>
      button(cover, text, () => {
        alpha = i;
        shade();
        ui.view.draw();
      }),
    );
    const led = button(cover, 'LED', () => {
      lit = !lit;
      shade();
      ui.view.draw();
    });
    function shade() {
      shadeButtons.forEach((b, i) => b.setAttribute('aria-pressed', alpha === i));
      led.setAttribute('aria-pressed', lit);
      for (const mesh of ui.view.group.children) {
        if (mesh.userData.sector != null) {
          mesh.visible = alpha !== 0;
          Object.assign(mesh.material, { opacity: [0, 0.34, 0.98][alpha], depthWrite: alpha === 2 });
        }
        if (mesh.userData.lamp) mesh.material.emissive.setHex(lit ? 0xe8190b : 0);
      }
    }
    function load(kind, source) {
      finish();
      if (source) C.check(source.kind === 'umbrella', '製図で「長傘」を開いてください。');
      const d = S.linkageExample(kind, source);
      S.build(d);
      ui.tab = '機構';
      panel.scrollTop = 0;
      edit(
        (doc) => {
          for (const k of Object.keys(doc)) delete doc[k];
          Object.assign(doc, d);
          return 1;
        },
        '「寸法」で設計を変更できます。',
        true,
      );
    }
    for (const [kind, label] of Object.entries(S.linkageNames)) S.registerExample(label, () => load(kind));
    S.registerExample('製図の長傘を読込', () => load('umbrella', AltDraft.document().template || {}));
    const dimensions = tabs.寸法;
    tabs.寸法 = (p, r) => {
      if (p.link && isShade(ui.rows.motion)) {
        const count = ui.d.linkage.n;
        input(
          panel,
          '親骨の本数',
          count,
          (value) =>
            edit((doc) => {
              const n = Number(value);
              const fresh = S.linkageExample('umbrella', { ...C.template('umbrella').template, n });
              const keep = new Set(fresh.parts.map((q) => q.link));
              doc.linkage.n = n;
              doc.parts = doc.parts.filter((q) => !q.link || keep.has(q.link));
              for (const q of fresh.parts) {
                if (doc.parts.some((t) => t.link === q.link)) continue;
                q.id = ui.nextId(doc);
                doc.parts.push(q);
              }
              if (!doc.parts.some((q) => q.id === p.id)) return doc.parts.find((q) => q.link === 'runner').id;
            }),
          'select',
          { 8: '8 本', 12: '12 本' },
        );
      }
      dimensions(p, r);
    };
    const original = tabs.機構;
    function live(s) {
      range.value = s.t;
      percent.textContent = isShade(s) ? Math.round(100 * s.t) + '%' : fmt(s.driver, 0) + '°';
      range.setAttribute('aria-valuetext', percent.textContent);
      grip.setAttribute('aria-label', '下ろくろ　開き ' + Math.round(100 * s.t) + '%');
      refreshStats?.(s);
    }
    S.decorateLinkage = (rows, group) => {
      state = rows.motion;
      refreshStats = null;
      const show = !!state && ui.tab === '機構' && !!ui.current()?.link;
      stage.classList.toggle('moving', show);
      stage.classList.toggle('umbrella', show && isShade(state));
      $('tabs').classList.toggle('s-bound', !!ui.current()?.link);
      if (!show) return;
      const umbrella = isShade(state);
      lo.textContent = umbrella ? '閉じる' : '0°';
      hi.textContent = umbrella ? '開く' : '360°';
      range.setAttribute('aria-label', umbrella ? '下ろくろの移動量' : 'クランク角度');
      play.textContent = umbrella ? '▶ 往復' : '▶ 回転';
      if (umbrella) {
        const lampId = rows.find((r) => r.p.link === 'lamp').p.id;
        for (const mesh of group.children) mesh.userData.lamp = mesh.userData.id === lampId;
        for (let i = 0; i < state.n; i++) {
          const mesh = new T.Mesh(
            fabric(state, i),
            new T.MeshStandardMaterial({
              color: i % 2 ? 0x007e84 : 0x18afa3,
              side: T.DoubleSide,
              transparent: true,
              roughness: 0.72,
              metalness: 0,
            }),
          );
          mesh.userData.sector = i;
          group.add(mesh);
        }
        shade();
      }
      live(state);
    };
    S.projectLinkage = (camera, host) => {
      if (!stage.classList.contains('umbrella')) return;
      function place(el, y) {
        const p = new V(0, y, 0).project(camera);
        el.style.left = host.offsetLeft + ((1 + p.x) * host.clientWidth) / 2 + 'px';
        el.style.top = host.offsetTop + ((1 - p.y) * host.clientHeight) / 2 + 'px';
        return p.y;
      }
      const p = place(grip, state.R[1] - 16),
        q = place(light, 44);
      dy = (((q - p) * host.clientHeight) / 2 / (44 - state.R[1] + 16)) * (state.lower - state.upper);
      grip.hidden = dy < 12;
      light.hidden = !lit;
    };

    // During a gesture reuse every rigid mesh. Rebuild the flexible rib section
    // only once per frame. Saving/committing always uses the normal solid pipeline.
    function pose(t) {
      const s = S.solveLinkage(ui.d, clamp(t));
      const report = panel.querySelector('.s-link-report');
      if (report?.childElementCount) report.replaceChildren();
      run++;
      const slots = S.linkageLayout(s),
        world = new Map(),
        rigidOnly = ui.d.parts.every((p) => p.link);
      if (!rigidOnly) {
        state = s;
        const d = C.clone(ui.d);
        d.linkage.t = s.t;
        const resolved = S.resolve(d);
        for (const [id, m] of S.assembly(resolved, S.linkageParts(resolved))) world.set(id, m);
      }
      for (const mesh of ui.view.group.children) {
        const { id, sector, rest } = mesh.userData;
        if (sector != null) {
          mesh.geometry.dispose();
          mesh.geometry = fabric(s, sector);
          continue;
        }
        const p = ui.d.parts.find((p) => p.id === id);
        if (!p) continue;
        const slot = slots.get(p.link);
        if (p.link?.startsWith('rib')) {
          mesh.geometry.dispose();
          mesh.geometry = slot.geometry();
          mesh.children.forEach((edge) => (edge.visible = false));
          mesh.matrix.copy(slot.matrix);
        } else mesh.matrix.multiplyMatrices(slot?.matrix || world.get(id), rest);
        mesh.matrixAutoUpdate = false;
        mesh.matrixWorldNeedsUpdate = true;
      }
      state = s;
      preview = true;
      live(s);
      ui.view.draw();
    }
    function halt() {
      cancelAnimationFrame(raf);
      raf = 0;
      play.textContent = isShade(state) ? '▶ 往復' : '▶ 回転';
    }
    function finish() {
      halt();
      if (!preview) return;
      preview = false;
      const t = state.t;
      if (t === ui.d.linkage.t) ui.refresh();
      else
        edit((d) => {
          d.linkage.t = t;
        });
    }
    S.finishMotion = finish;
    S.cancelMotion = () => {
      halt();
      run++;
      drag = null;
      preview = false;
    };
    function go(t) {
      halt();
      preview = false;
      edit((d) => {
        d.linkage.t = t;
      });
    }
    function toggle() {
      if (raf) {
        finish();
        return;
      }
      run++;
      const u = isShade(state),
        start = performance.now(),
        from = state.t;
      let last = -Infinity;
      const frame = (now) => {
        if (now - last >= 24) {
          last = now;
          const x = (now - start) / (u ? 3000 : 4400);
          const t = u ? (1 + Math.cos(Math.acos(2 * from - 1) + x * Math.PI)) / 2 : (from + x) % 1;
          if (
            guard(() => {
              pose(t);
              return true;
            }) === false
          ) {
            halt();
            return;
          }
        }
        raf = requestAnimationFrame(frame);
      };
      play.textContent = 'Ⅱ 停止';
      raf = requestAnimationFrame(frame);
    }
    range.oninput = () =>
      guard(() => {
        halt();
        pose(+range.value);
      });
    range.onchange = finish;
    range.onpointercancel = finish;
    grip.onpointerdown = (e) => {
      halt();
      grip.setPointerCapture(e.pointerId);
      drag = [e.clientY, state.t, dy];
      e.preventDefault();
    };
    grip.onpointermove = (e) => {
      if (drag) guard(() => pose(drag[1] + (drag[0] - e.clientY) / drag[2]));
    };
    grip.onpointerup =
      grip.onpointercancel =
      grip.onlostpointercapture =
        () => {
          if (drag) {
            drag = null;
            finish();
          }
        };
    grip.onkeydown = (e) => {
      if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      go(clamp(state.t + (e.key === 'ArrowUp' ? 0.025 : -0.025)));
      grip.focus();
    };

    function report(parent, total) {
      finish();
      if (!parent.isConnected) parent = panel.querySelector('.s-link-report');
      if (!parent) return;
      const generation = ++run,
        doc = C.clone(ui.d),
        results = [];
      let i = 0,
        pairs = 0;
      parent.replaceChildren();
      const msg = element('p', parent);
      function next() {
        if (generation !== run || !parent.isConnected) return;
        const ok = guard(() => {
          if (total > 1) doc.linkage.t = i / (total - 1);
          const { pairs: n, hits } = S.checkMeshes(total === 1 ? ui.rows : S.build(doc));
          pairs += n;
          if (hits.length) results.push({ t: doc.linkage.t, hits });
          msg.textContent = '干渉検査中　' + ++i + ' / ' + total + ' 姿勢';
          if (i < total) {
            requestAnimationFrame(next);
            return;
          }
          msg.textContent =
            total +
            '姿勢・延べ' +
            pairs.toLocaleString('ja-JP') +
            '組　' +
            (results.length ? results.length + '姿勢に干渉候補' : '干渉を検出せず') +
            '。';
          if (total === 1) {
            const ids = new Set(hits.flatMap((h) => [h.a, h.b]));
            for (const m of ui.view.group.children)
              if (m.userData.id) m.material.emissive.setHex(ids.has(m.userData.id) ? 0xa32014 : 0);
            shade();
            ui.view.draw();
          }
          for (const r of results)
            button(
              parent,
              (isShade(state) ? fmt(100 * r.t) + '%' : fmt(360 * r.t) + '°') +
                '　' +
                r.hits.map((h) => h.names.join(' × ')).join('、'),
              () => go(r.t),
            );
        });
        if (ok === false) msg.textContent = '検査を中断しました。' + $('status').textContent;
      }
      next();
    }
    tabs.機構 = (p, row) => {
      if (!ui.d.linkage || !p.link) return original(p, row);
      const s = ui.rows.motion,
        u = isShade(s);
      note(
        u
          ? '下ろくろを上下にドラッグして開閉。背景をドラッグすると視点が回ります。'
          : 'スライダーで角度を変え、回転ボタンで連続運転します。',
      );
      const title = element('div', panel);
      title.className = 's-link-title';
      element('strong', title, S.linkageNames[s.kind]);
      element('span', title, u ? s.n + ' 本骨　/　手開き' : '閉ループ　/　1 回転');
      const stats = element('div', panel);
      stats.className = 's-kin';
      const stat = (name, unit) => {
        const cell = element('div', stats);
        element('span', cell, name);
        const v = element('b', cell);
        element('small', cell, unit);
        return (x) => (v.textContent = fmt(x));
      };
      const a = stat(u ? '露先間の投影幅' : '入力角', u ? 'mm' : '°'),
        b = stat(
          u ? '親骨の開き角' : s.kind === 'four' ? '揺動節の角度' : 'スライダ X',
          u || s.kind === 'four' ? '°' : 'mm',
        );
      const drive = input(
        panel,
        u ? '下ろくろの位置　頂点から下へ（mm）' : 'クランクの入力角（°）',
        +fmt(s.driver, 4),
        (v) => {
          if (v < Math.min(s.lower, s.upper) - 0.0001 || v > Math.max(s.lower, s.upper) + 0.0001) {
            drive.value = +fmt(state.driver, 4);
            throw Error('可動範囲内の値を入力してください。');
          }
          go(clamp((v - s.lower) / (s.upper - s.lower)));
        },
      );
      drive.id = 's-drive';
      drive.onfocus = () => {
        if (raf) {
          finish();
          $('drive').focus();
        }
      };
      if (u) element('p', panel, '閉 ' + fmt(s.lower, 3) + ' mm　→　開 ' + fmt(s.upper, 3) + ' mm');
      const data = element('div', panel);
      data.className = 's-link-values';
      function pair(k) {
        const row = element('div', data);
        element('span', row, k);
        const value = element('b', row);
        return (v) => (value.textContent = v);
      }
      const x = pair(u ? '親骨（上ピン〜露先）' : '連接棒'),
        y = pair(u ? '受骨（ピン間）' : 'クランク長'),
        pos = pair(u ? '連結ピン　半径 / 深さ' : '出力ピン　X / Y'),
        err = pair('拘束誤差');
      if (u) {
        pair('中棒との片側すき間')(fmt((s.bore - s.shaft) / 2, 3) + ' mm');
        pair('ピンの片側すき間')(fmt((s.hole - s.pin) / 2, 3) + ' mm');
      } else
        input(
          panel,
          '組立方向',
          s.sign,
          (v) =>
            edit((d) => {
              d.linkage.sign = +v;
            }),
          'select',
          { 1: '正側', '-1': '反対側' },
        );
      refreshStats = (q) => {
        a(u ? q.span : q.driver);
        b(u ? q.angle : q.kind === 'four' ? (C.angle(C.sub(q.P, q.D)) * 180) / Math.PI : q.P[0]);
        if (document.activeElement !== drive) drive.value = +fmt(q.driver, 4);
        x(fmt(u ? q.rib : C.dist(q.B, q.P), 3) + ' mm');
        y(fmt(u ? q.brace : C.dist(q.A, q.B), 3) + ' mm');
        pos((u ? [q.B[0], -q.B[1]] : q.P).map((k) => fmt(k)).join(' / ') + ' mm');
        err(q.residual < 1e-8 ? '＜ 10⁻⁸ mm' : q.residual.toExponential(2) + ' mm');
      };
      live(s);
      const result = element('div', panel);
      result.className = 's-link-report';
      result.setAttribute('role', 'status');
      const tests = element('div', panel);
      button(tests, '現姿勢を検査', () => report(result, 1));
      button(tests, '全域を65点検査', () => report(result, 65)).className = 's-primary';
      element('p', panel, '部品の干渉を調べます。抽出した姿勢の間は未検査です。');
      if (u)
        element(
          'p',
          panel,
          '開き角は鉛直下向きと、上ろくろから連結ピンを結ぶ線の角度です。親骨の曲がりは17区間の長さを保つ近似です。傘布と発光は表示用で、製図・立体出力・干渉検査には含みません。',
        );
      element('p', panel, '「寸法」で長さを変更できます。「外観」で現在の姿勢を GLB・STL に保存できます。');
    };
  });
})(AltSolid, THREE, AltCAD);
