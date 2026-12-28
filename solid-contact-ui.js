(function (S) {
  'use strict';
  S.extensions.push((ui, tabs) => {
    const { element, input, button, edit, panel } = ui;
    const { gjk, sweep, vertices } = S.contact;
    const fmt = n => +n.toPrecision(6);
    tabs['接触'] = (p, r) => {
      element('strong', panel, '選択部品 A と固定部品 B');
      const others = ui.rows.filter(u => u !== r && !u.hidden);
      if (others.length && !r.hidden) {
        const opts = Object.fromEntries(others.map(u => [u.p.id, u.p.name + '  #' + u.p.id]));
        const out = element('p', panel);
        out.setAttribute('role', 'status');
        const reset = () => { out.textContent = '条件を変えたら再計算してください。'; };
        const b = input(panel, '固定 B', opts[27] ? 27 : others[0].p.id, reset, 'select', opts);
        const speed = ['X', 'Y', 'Z'].map((k, i) => input(panel, k + ' (mm/s)', i ? 0 : 10, reset));
        const spin = input(panel, 'Z回転 (°/s)', 0, reset);
        const time = input(panel, '時間 (秒)', 1, reset);
        function run() {
          out.textContent = '未判定';
          const A = vertices(r.g), B = vertices(others.find(u => u.p.id === +b.value).g);
          const q = gjk(A, B);
          out.textContent = (q.depth > 0 ? '重なり ' + fmt(q.depth) : 'すきま ' + fmt(q.distance)) + ' mm';
          const pivot = r.g.boundingBox.getCenter(new THREE.Vector3()).toArray();
          const hit = sweep(A, B, speed.map(e => e.valueAsNumber), time.valueAsNumber,
            [0, 0, spin.valueAsNumber * Math.PI / 180], pivot);
          out.textContent += hit.hit ? '　初接触 ' + fmt(hit.t) + ' 秒' : '　時間内に接触なし';
        }
        button(panel, '距離と初接触を計算', run);
        element('p', panel, 'GJK / EPA / 連続衝突判定。各部品の凸包を使うので穴や凹みは埋まります。A の外接箱中心の周りに等速回転し、並進します。');
        ui.guard(run);
      } else element('p', panel, '表示中の部品が2個以上あると検査できます。');
      element('strong', panel, '時計の設計例を開く');
      element('p', panel, '図面を入れ替えます。「戻す」で復元できます。周期実験は各例の原寸モデル専用です。');
      for (const {m, doc} of S.verges) {
        const line = element('div', panel);
        button(line, 'H0' + m.n + ' ' + m.name.split('と')[0], () => edit(d => {
          for (const k of Object.keys(d)) delete d[k];
          Object.assign(d, AltCAD.clone(doc));
          return 11;
        }, m.id + ' を開きました。', true));
        const link = element('a', line, '周期実験 ↗');
        link.href = document.querySelector('#s-bar a[href*="dynamics.html"]').href + '?clock=' + m.n;
        link.target = '_blank';
        link.rel = 'noopener';
      }
    };
  });
})(AltSolid);
