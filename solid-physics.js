// Contact experiment in mm, kg and seconds. XPBD distance constraints use N/m.
// The graphics surface and the contact samples share the same trilinear weights.
(function (S, T, C) {
  'use strict';
  const V = T.Vector3,
    { check } = C,
    dt = 1 / 480,
    axes = ['x', 'y', 'z'];
  // density (g/cm³), Coulomb friction, restitution, spring stiffness, failure energy (mJ).
  const materials = {
    樹脂: [1.16, 0.34, 0.35, 7000, 0],
    アルミ: [2.7, 0.26, 0.51, 65000, 0],
    鋼: [7.8, 0.2, 0.59, 140000, 0],
    真鍮: [8.5, 0.28, 0.41, 90000, 0],
    ゴム: [1.2, 0.93, 0.81, 900, 0],
    ガラス: [2.5, 0.23, 0.44, 60000, 16],
    木材: [0.68, 0.46, 0.31, 8500, 0],
    豆腐: [1.02, 0.54, 0.08, 320, 4],
    スライム: [1.06, 0.71, 0.18, 120, 0],
  };
  function properties(p) {
    const [density, mu, bounce, spring, limit] = materials[S.appearance(p).kind];
    const o = {
      density,
      mu,
      bounce,
      spring,
      limit,
      dx: 0,
      dy: 0,
      dz: 0,
      drop: 50,
      speed: 75,
      tilt: 8,
      ...p.physics,
    };
    for (const [k, lo, hi] of [
      ['density', 0.001, 50],
      ['mu', 0, 4],
      ['bounce', 0, 1],
      ['spring', 1, 1e8],
      ['limit', 0, 1e8],
      ['drop', 0, 2000],
      ['speed', -5000, 5000],
      ['tilt', -180, 180],
      ...['dx', 'dy', 'dz'].map((k) => [k, -1e4, 1e4]),
    ])
      check(
        Number.isFinite(o[k]) && o[k] >= lo && o[k] <= hi,
        k + ' の範囲は ' + lo + ' 〜 ' + hi + ' です。',
      );
    return o;
  }
  // Integrate oriented tetrahedra about a nearby reference to avoid cancellation.
  function mass(g, o) {
    const ref = g.boundingBox.getCenter(new V()),
      moment = new V();
    let vol = 0;
    S.each(g, (a, b, c) => {
      a.sub(ref);
      b.sub(ref);
      c.sub(ref);
      const dv = a.dot(b.clone().cross(c)) / 6;
      moment.addScaledVector(a.add(b).add(c), dv / 4);
      vol += dv;
    });
    check(vol > 0, '体積を求められません。');
    const com = moment
      .divideScalar(vol)
      .add(ref)
      .add(new V(o.dx, o.dy, o.dz));
    const span = g.boundingBox.getSize(new V());
    check(
      axes.every((k) => Math.abs(com[k] - ref[k]) < span[k] * 0.5),
      '重心は部品外接箱の内側に設定してください。',
    );
    return { vol, com, kg: vol * o.density * 1e-6 };
  }
  function summary(rows) {
    const moment = new V();
    let kg = 0;
    for (const r of rows)
      if (!r.hidden) {
        const m = mass(r.g, properties(r.p));
        kg += m.kg;
        moment.addScaledVector(m.com, m.kg);
      }
    return { kg, com: moment.divideScalar(kg || 1) };
  }
  function particleBody(g, kg, com, velocity) {
    const box = g.boundingBox,
      span = box.getSize(new V()),
      vertices = g.attributes.position;
    const unit = (i) => new V(i & 1, (i >> 1) & 1, (i >> 2) & 1);
    const weights = (v) => {
      const a = v.clone().sub(box.min).divide(span);
      return Array.from(
        { length: 8 },
        (_, i) => (i & 1 ? a.x : 1 - a.x) * (i & 2 ? a.y : 1 - a.y) * (i & 4 ? a.z : 1 - a.z),
      );
    };
    const fractions = weights(com);
    const nodes = fractions.map((f, i) => ({
      w: 1 / (kg * f),
      mass: kg * f,
      x: unit(i).multiply(span).add(box.min),
      v: velocity.clone(),
      old: new V(),
    }));
    const links = [];
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < i; j++)
        links.push({ a: nodes[i], b: nodes[j], len: nodes[i].x.distanceTo(nodes[j].x), lambda: 0 });
    const samples = new Map(),
      map = [];
    for (let i = 0; i < vertices.count; i++) {
      const p = new V().fromBufferAttribute(vertices, i),
        key = p.toArray().join('/');
      if (!samples.has(key)) samples.set(key, weights(p));
      map.push(samples.get(key));
    }
    const points = [...samples.values()];
    check(points.length <= 18000, '落下試験の上限は異なる頂点18000点です。');
    return { g, nodes, links, map, points, kg };
  }
  function center(body, key = 'x') {
    const out = new V();
    for (const p of body.nodes) out.addScaledVector(p[key], p.mass);
    return out.divideScalar(body.kg);
  }
  function sample(body, weights, key = 'x') {
    const out = new V();
    for (let i = 0; i < 8; i++) out.addScaledVector(body.nodes[i][key], weights[i]);
    return out;
  }
  function surface(body) {
    const attr = body.g.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      const p = sample(body, body.map[i]);
      attr.setXYZ(i, p.x, p.y, p.z);
    }
    attr.needsUpdate = true;
    body.g.computeVertexNormals();
    body.g.computeBoundingBox();
    body.g.computeBoundingSphere();
    return body.g;
  }
  function step(body, o) {
    const { nodes, links, points } = body;
    const velocity = center(body, 'v');
    for (const p of nodes) {
      p.v.y -= 9810 * dt;
      p.old.copy(p.x);
      p.x.addScaledVector(p.v, dt);
    }
    const softness = 1 / (o.spring * dt * dt);
    for (const link of links) link.lambda = 0;
    const contacts = new Map(),
      delta = new V();
    // Sample the real surface, keeping the deepest contact in each octant.
    for (let iter = 0; iter < 6; iter++) {
      for (const link of links) {
        const { a, b, len } = link;
        delta.subVectors(a.x, b.x);
        const d = delta.length();
        if (d < 1e-8) continue;
        const l = (len - d - softness * link.lambda) / (a.w + b.w + softness);
        link.lambda += l;
        a.x.addScaledVector(delta, (l * a.w) / d);
        b.x.addScaledVector(delta, (-l * b.w) / d);
      }
      const deepest = Array(8);
      for (const w of points) {
        let y = 0,
          k = 0;
        for (let i = 0; i < 8; i++) {
          y += nodes[i].x.y * w[i];
          if (w[i] > w[k]) k = i;
        }
        if (y < 0 && (!deepest[k] || deepest[k].y > y)) deepest[k] = { w, y };
      }
      for (const c of deepest)
        if (c) {
          const w = c.w,
            y = sample(body, w).y;
          if (y >= 0) continue;
          const inv = w.reduce((s, x, i) => s + x * x * nodes[i].w, 0);
          const correction = -y / inv;
          const hit = contacts.get(w) || { old: sample(body, w, 'v').y, inv, j: 0 };
          hit.j += correction / dt;
          contacts.set(w, hit);
          nodes.forEach((p, i) => (p.x.y += correction * w[i] * p.w));
        }
    }
    for (const p of nodes) p.v.subVectors(p.x, p.old).divideScalar(dt);
    for (const [w, hit] of contacts) {
      const u = sample(body, w, 'v'),
        target = hit.old < -35 ? -hit.old * o.bounce : 0;
      const normal = Math.max(-hit.j, (target - u.y) / hit.inv);
      const shear = Math.min(1 / hit.inv, (o.mu * (hit.j + normal)) / (Math.hypot(u.x, u.z) || 1));
      const impulse = new V(-u.x * shear, normal, -u.z * shear);
      nodes.forEach((p, i) => p.v.addScaledVector(impulse, w[i] * p.w));
    }
    // Damping only along the links, preserving translation and angular momentum.
    let strain = 0;
    for (const { a, b, len } of links) {
      delta.subVectors(a.x, b.x);
      strain = Math.max(strain, Math.abs(delta.length() / len - 1));
      delta.normalize();
      const j = (delta.dot(a.v.clone().sub(b.v)) * 0.095) / (a.w + b.w);
      a.v.addScaledVector(delta, -j * a.w);
      b.v.addScaledVector(delta, j * b.w);
    }
    return { strain, energy: contacts.size ? (body.kg * Math.min(0, velocity.y) ** 2) / 2000 : 0 };
  }
  function fracture(body, energy, o) {
    const g = surface(body),
      bounds = g.boundingBox,
      ctr = bounds.getCenter(new V()),
      size = bounds.getSize(new V());
    const axis = size.x >= size.z ? 'x' : 'z',
      width = size.length() * 3;
    const vel = center(body, 'v'),
      info = [];
    for (const sign of [-1, 1]) {
      const pos = ctr.clone();
      pos[axis] += (sign * width) / 2;
      const cutter = new T.BoxGeometry(width, width, width).toNonIndexed().translate(...pos.toArray());
      const piece = S.boolean(g, cutter, 'intersect');
      const data = mass(piece, { ...o, dx: 0, dy: 0, dz: 0 });
      info.push({ piece, ...data, sign });
    }
    const total = info[0].kg + info[1].kg;
    const ratio = info[0].kg / total;
    check(ratio > 0.001 && ratio < 0.999, '破片が小さすぎます。');
    const released = Math.min(0.18 * energy, Math.max(0, energy - o.limit) * (1 - o.bounce ** 2) * 0.25);
    const relative = Math.sqrt((2000 * released) / (body.kg * ratio * (1 - ratio)));
    return info.map(({ piece, kg, com, sign }) => {
      const v = vel.clone();
      v[axis] += relative * (sign < 0 ? ratio - 1 : ratio);
      return particleBody(piece, (body.kg * kg) / total, com, v);
    });
  }
  function experiment(row) {
    const o = properties(row.p),
      g = row.g.clone(),
      { kg, com } = mass(g, o);
    g.translate(...com.clone().negate().toArray());
    g.rotateZ((o.tilt * Math.PI) / 180);
    g.computeBoundingBox();
    const start = new V(0, o.drop - g.boundingBox.min.y, 0);
    g.translate(...start.toArray());
    g.computeBoundingBox();
    const sim = {
      bodies: [particleBody(g, kg, start, new V(o.speed, 0, 0))],
      time: 0,
      peak: 0,
      strain: 0,
      broken: false,
      fail: '',
      start,
    };
    sim.step = () => {
      let current = 0;
      for (const body of sim.bodies) {
        const { strain, energy } = step(body, o);
        current = Math.max(current, strain);
        sim.peak = Math.max(energy, sim.peak);
        if (!sim.broken && !sim.fail && o.limit > 0 && energy >= o.limit) {
          try {
            sim.bodies = fracture(body, energy, o);
            sim.broken = true;
          } catch (e) {
            sim.fail = '分割できませんでした。' + e.message;
          }
          break;
        }
      }
      sim.strain = Math.max(sim.strain, current);
      sim.time += dt;
    };
    return sim;
  }
  Object.assign(S, { properties, mass, summary, experiment, center, surface, dt });
})(AltSolid, THREE, AltCAD);
(function (S, T, C) {
  'use strict';
  const V = T.Vector3,
    fmt = (n) => String(+n.toFixed(3)),
    xyz = (v) => v.toArray().map(fmt).join(', ');
  S.extensions.push((ui, tabs) => {
    const { panel, input, edit, button, element, refresh } = ui;
    S.registerExample('豆腐の落下試験', () => {
      ui.tab = '物理';
      const tofu = {
        ...S.part('extrude', 1),
        name: '豆腐',
        profile: '0,0 幅,0 幅,奥行 0,奥行',
        height: '高さ',
        finish: { kind: '豆腐' },
        edge: { kind: 'round', size: 1.3 },
      };
      edit(
        (d) => {
          delete d.sheet;
          delete d.linkage;
          d.params = '幅=48\n奥行=38\n高さ=28';
          d.parts = [tofu];
          return 1;
        },
        '「落下試験」を押してください。外観でゴムに変えると弾み方を比較できます。',
        true,
      );
    });
    let animation = 0;
    S.stopTrial = () => {
      cancelAnimationFrame(animation);
      animation = 0;
    };
    tabs.物理 = (p, r) => {
      const props = S.properties(p),
        m = S.mass(r.g, props),
        all = S.summary(ui.rows);
      const view = ui.view,
        marker = new T.Mesh(
          new T.SphereGeometry(Math.max(0.1, r.g.boundingBox.getSize(new V()).length() * 0.022), 16, 12),
          new T.MeshBasicMaterial({ color: 0xff483c, depthTest: false, transparent: true }),
        );
      marker.position.copy(m.com);
      marker.renderOrder = 10;
      view.group.add(marker);
      view.draw();
      element('strong', panel, '質量と重心　/　' + S.appearance(p).kind);
      function line(name, b) {
        return name + '　' + fmt(b.kg * 1000) + ' g\n重心 (' + xyz(b.com) + ') mm';
      }
      element(
        'div',
        panel,
        line('選択部品', m) +
          (ui.rows.filter((a) => !a.hidden).length > 1 ? '\n' + line('組立全体', all) : ''),
      ).className = 's-readout';
      element('p', panel, '赤い点は部品の重心です。下の数値で材質の初期値を変更できます。');
      if (r.hidden) {
        element('p', panel, '工具は試験対象から除いています。加工先の部品を選んでください。');
        return;
      }
      function group(keys) {
        const g = element('div', panel);
        g.className = 's-fields';
        for (const [k, label] of Object.entries(keys))
          input(g, label, props[k], (v) =>
            edit((_, q) => {
              (q.physics ??= {})[k] = v;
            }),
          ).dataset.physics = k;
      }
      group({ drop: '高さ mm', speed: '横速 mm/s', tilt: '傾き °' });
      let sim,
        paused = true,
        previous,
        carry = 0,
        frame;
      const readout = element('div', panel, '');
      readout.className = 's-readout';
      readout.hidden = true;
      function draw() {
        const rows = sim.bodies.map((b) => ({ p: r.p, g: S.surface(b) }));
        if (view.group.children.length !== rows.length || view.group.children[0]?.geometry !== rows[0].g) {
          view.update(rows, p.id, true);
          for (const mesh of view.group.children) for (const edge of mesh.children) edge.visible = false;
        }
        const bounds = frame.clone();
        for (const row of rows) bounds.union(row.g.boundingBox);
        view.trial(bounds);
        readout.hidden = false;
        readout.textContent =
          fmt(sim.time) +
          ' s　' +
          (sim.fail || (sim.broken ? '破断・2片' : '1体')) +
          '\n最大衝突エネルギー ' +
          fmt(sim.peak) +
          ' mJ\n最大ばねひずみ ' +
          fmt(100 * sim.strain) +
          ' %';
        ui.$('info').textContent =
          '落下試験　' + r.p.name + '　' + (paused ? '停止中' : '1/4 倍速') + '　' + fmt(sim.time) + ' s';
      }
      function pause() {
        paused = true;
        S.stopTrial();
        toggle.textContent = '再開';
      }
      function tick(now) {
        if (paused) return;
        carry += Math.min(0.05, (now - previous) / 1000) * 0.25;
        previous = now;
        while (carry >= S.dt && sim.time < 2) {
          sim.step();
          carry -= S.dt;
        }
        if (sim.time >= 2) {
          pause();
          toggle.disabled = single.disabled = true;
        }
        draw();
        if (!paused) animation = requestAnimationFrame(tick);
      }
      function play() {
        paused = false;
        previous = performance.now();
        toggle.textContent = '一時停止';
        animation = requestAnimationFrame(tick);
      }
      function start(run) {
        pause();
        sim = S.experiment(r);
        carry = 0;
        frame = sim.bodies[0].g.boundingBox.clone();
        frame.min.y = 0;
        toggle.disabled = single.disabled = false;
        ui.note('選択した部品単体を水平面に落としています。試験結果は元の設計に影響しません。');
        if (run) play();
        draw();
      }
      button(panel, '落下試験', () => start(true)).className = 's-primary';
      const toggle = button(panel, '一時停止', () => {
        if (paused) play();
        else {
          pause();
          draw();
        }
      });
      const single = button(panel, '5 ステップ進む', () => {
        if (!sim) start(false);
        pause();
        for (let i = 0; i < 5 && sim.time < 2; i++) sim.step();
        draw();
      });
      toggle.disabled = true;
      button(panel, '設計に戻す', () => refresh());
      group({ density: '密度 g/cm³', mu: '摩擦係数', bounce: '反発係数' });
      group({ dx: '重心差 X', dy: '重心差 Y', dz: '重心差 Z' });
      group({ spring: 'ばね N/m', limit: '破断 mJ' });
      button(panel, '材質の初期値に戻す', () =>
        edit((_, q) => {
          delete q.physics;
        }),
      );
      element(
        'p',
        panel,
        '重心差は世界座標での変位 mm。破断を 0 にすると分割しません。接地時の鉛直運動エネルギーで判定します。値は模型用の仮定です。',
      );
    };
  });
})(AltSolid, THREE, AltCAD);
