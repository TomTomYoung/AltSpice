(function (S, T, C) {
  'use strict';
  const V = T.Vector3,
    { check, fmt } = C;
  const defaults = { nx: 1, ny: 0, nz: 0, offset: 0, gap: 25, axis: 'y' };
  function section(g, normal, origin) {
    const n = normal.clone().normalize(),
      u = (Math.abs(n.y) > 0.999 ? new V(0, 0, -1) : new V(0, 1, 0)).cross(n).normalize(),
      v = u.clone().cross(n);
    const segments = [];
    S.each(g, (...tri) => {
      const d = tri.map((p) => n.dot(p.clone().sub(origin))),
        pts = [];
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3;
        if (d[i] > 1e-7 === d[j] > 1e-7) continue;
        const p = tri[i]
          .clone()
          .lerp(tri[j], d[i] / (d[i] - d[j]))
          .sub(origin);
        pts.push([u.dot(p), v.dot(p)]);
      }
      if (pts.length === 2 && C.dist(...pts) > 1e-6) segments.push(pts);
    });
    return segments;
  }
  function hatch(lines, step) {
    const edges = [];
    const levels = lines.flat().map(([x, y]) => y - x);
    if (!levels.length) return edges;
    const lo = levels.reduce((a, b) => Math.min(a, b)),
      hi = levels.reduce((a, b) => Math.max(a, b));
    for (let t = lo + step / 2; t < hi; t += step) {
      const xs = [];
      for (const [[x, y], [a, b]] of lines) {
        const z = y - x - t,
          w = b - a - t;
        if (z > 0 !== w > 0) xs.push(x + ((a - x) * z) / (z - w));
      }
      xs.sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i += 2)
        if (xs[i] - xs[i - 1] > 1e-6) edges.push([i - 1, i].map((k) => [xs[k], xs[k] + t]));
    }
    return edges;
  }
  // Depth-buffer hidden line removal. Retain planar creases and silhouette edges.
  function project(parts, view, center, span, crease = 0.97, detailed = false) {
    const N = 480,
      s = (N - 4) / span,
      depth = new Float32Array(N * N).fill(-Infinity);
    // At grazing angles a nearest-pixel Z test loses short pieces of the outline.
    // Bin projected triangles, then compare depths at the actual edge sample.
    const cells=detailed?Array.from({length:60*60},()=>[]):null;
    const cell=x=>Math.max(0,Math.min(59,Math.floor(x/8)));
    function exposed(px,py,z){
      for(const t of cells[cell(py)*60+cell(px)]){
        const f=((px-t.x)*t.dy-(py-t.y)*t.dx)*t.inv;
        if(f<0||f>1)continue;
        const b=((py-t.y)*t.u-(px-t.x)*t.v)*t.inv;
        if(b>=0&&b+f<=1&&t.z+f*t.dz+b*t.dh>z+span*.0001)return false;
      }
      return true;
    }
    const edges = new Map();
    const key = (v) => v.map((q) => Math.round(q * 1e5)).join('/');
    function map(p, delta) {
      const { x, y, z } = p.add(delta).sub(center);
      if (view === 0) return [x, z, y];
      if (view === 1) return [x, -y, z];
      if (view === 2) return [-z, -y, x];
      return [(x - z) / Math.SQRT2, (x + z - 2 * y) / Math.sqrt(6), (x + y + z) / Math.sqrt(3)];
    }
    for (const { g, delta } of parts)
      S.each(g, (...tri) => {
        const points = tri.map((p) => map(p, delta));
        const [a, b, c] = points.map((p) => new V(...p)),
          n = b.sub(a).cross(c.sub(a));
        if (n.length() < 1e-8) return;
        n.normalize();
        for (let i = 0; i < 3; i++) {
          const p = points[i],
            q = points[(i + 1) % 3],
            k = [key(p), key(q)].sort().join(':');
          const e = edges.get(k);
          if (e) e.keep = e.keep || n.dot(e.n) < crease || n.z * e.n.z < -1e-8;
          else edges.set(k, { p, q, n });
        }
        const [[x, y, z], [u, v, w], [j, k, l]] = points.map(([x, y, z]) => [
          x * s + N / 2,
          y * s + N / 2,
          z,
        ]);
        const det = (u - x) * (k - y) - (j - x) * (v - y);
        if (Math.abs(det) < 1e-7) return;
        if(detailed){
          const t={x,y,z,dx:j-x,dy:k-y,u:u-x,v:v-y,inv:1/det,dz:w-z,dh:l-z};
          for(let Y=cell(Math.min(y,v,k));Y<=cell(Math.max(y,v,k));Y++)
            for(let X=cell(Math.min(x,u,j));X<=cell(Math.max(x,u,j));X++)cells[Y*60+X].push(t);
          return;
        }
        for (let Y = Math.ceil(Math.min(y, v, k)); Y <= Math.max(y, v, k); Y++)
          for (let X = Math.ceil(Math.min(x, u, j)); X <= Math.max(x, u, j); X++) {
            const f = ((X - x) * (k - y) - (Y - y) * (j - x)) / det,
              t = ((Y - y) * (u - x) - (X - x) * (v - y)) / det;
            if (f >= 0 && t >= 0 && f + t <= 1)
              depth[Y * N + X] = Math.max(depth[Y * N + X], z + f * (w - z) + t * (l - z));
          }
      });
    const out = [];
    for (const { p, q, keep } of edges.values()) {
      if (!keep) continue;
      const len = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (len < 1e-5) continue;
      const steps = Math.ceil(len * s);
      const point = (t) => p.map((x, i) => x + t * (q[i] - x));
      let start = -1;
      for (let j = 0; j <= steps; j++) {
        const [x, y, z] = point((j + 0.5) / steps);
        const visible =
          j < steps && (detailed?exposed(x*s+N/2,y*s+N/2,z):
                depth[Math.round(x * s + N / 2) + N * Math.round(y * s + N / 2)] <= z + 1.7 / s);
        if (visible && start < 0) start = j;
        if (!visible && start >= 0) {
          out.push([point(start / steps).slice(0, 2), point(j / steps).slice(0, 2)]);
          start = -1;
        }
      }
    }
    return out;
  }
  // Join projected outlines at shared vertices before applying the CAD entity
  // limit. This keeps the vertices and does not bridge hidden-line gaps.
  function joinSegments(doc) {
    const points = new Map(),
      lines = new Map(),
      paths = [];
    function vertex(xy, layer) {
      const k = layer + '/' + xy.map((n) => Math.round(n * 1e4)).join('/');
      if (!points.has(k)) points.set(k, { xy, k, edges: new Set() });
      return points.get(k);
    }
    for (const e of doc.items) {
      if (e.k !== 'line') {
        paths.push(e);
        continue;
      }
      const [a, b] = e.p.map((q) => vertex(q, e.layer));
      const k = [a.k, b.k].sort().join(':');
      if (lines.has(k) || a === b) continue;
      const edge = { a, b, layer: e.layer };
      lines.set(k, edge);
      a.edges.add(edge);
      b.edges.add(edge);
    }
    for (const { a, b, layer } of lines.values()) {
      if (!a.edges.size) continue;
      function extend(v) {
        const p = [];
        while (v.edges.size) {
          const edge = v.edges.values().next().value;
          edge.a.edges.delete(edge);
          edge.b.edges.delete(edge);
          v = v === edge.a ? edge.b : edge.a;
          p.push(v.xy);
        }
        return p;
      }
      const p = extend(a).reverse().concat([a.xy], extend(a));
      paths.push({ k: p.length > 2 ? 'poly' : 'line', p, layer });
    }
    doc.items = [];
    doc.serial = 0;
    for (const e of paths) C.insert(doc, e);
  }
  function drawing(rows, settings = {}) {
    const opt = { ...defaults, ...settings },
      n = new V(...[opt.nx, opt.ny, opt.nz].map(S.number));
    check(
      n.length() > 1e-7 && ['x', 'y', 'z'].includes(opt.axis),
      '切断面に垂直なベクトルを指定してください。',
    );
    const visible = rows.filter((r) => !r.hidden);
    const tooth=visible.length===1&&visible[0].dental;
    if(tooth){
      const local=tooth.local.toNonIndexed();
      local.computeBoundingBox();
      visible[0]={...visible[0],g:local,landmarks:tooth.pins};
    }
    const parts = visible.map(({ g }) => ({ g, delta: new V() }));
    function bounds(a) {
      const box = new T.Box3();
      for (const { g, delta } of a) box.union(g.boundingBox.clone().translate(delta));
      return [box.getCenter(new V()), box.getSize(new V())];
    }
    const [center, size] = bounds(parts),
      span = size.length(),
      scale = Math.max(0.01, Math.ceil((span / 97) * 100) / 100);
    const muscle=visible.length===1&&visible[0].muscle;
    const bone=visible.length===1&&(muscle||tooth||visible[0].p.shapeSpecs)?visible[0]:null;
    const specs=tooth?bone.p.toothSpecs:muscle?bone.p.muscleSpecs:bone?.p.shapeSpecs;
    const bellyCut=muscle&&!Object.keys(settings).length;
    if(bellyCut){
      n.crossVectors(muscle.peak.x,muscle.peak.y).normalize();
      opt.offset=muscle.peak.center.clone().sub(center).dot(n);
    }
    const crease = bone ? .78 : rows.motion ? Math.cos((24 * Math.PI) / 180) : 0.97;
    const doc = C.empty();
    doc.paper = 'A3';
    doc.scale = scale;
    const insert = (k, p, props = {}) => C.insert(doc, { k, p, ...props });
    const text = (x, y, s, t = 3) =>
      insert('text', [[x * scale, y * scale]], { text: s, size: t * scale, layer: 1, weight: 600 });
    const line = (a, b, layer = 0) => {
      if (C.dist(a, b) > 1e-6) insert('line', [a, b], { layer });
    };
    const frame = (x, y, title) => {
      text(x - 59, y - 53, title, 3.5);
      return ([a, b]) => [x * scale + a, y * scale + b];
    };
    insert(
      'box',
      [
        [5 * scale, 5 * scale],
        [415 * scale, 292 * scale],
      ],
      { width: 0.3 },
    );
    text(
      13,
      17,
      'AltSpice   /   ' + (visible.length === 1 ? visible[0].p.name : '組立図　' + visible.length + ' 部品'),
      5,
    );
    text(305, 16, 'mm     1 : ' + fmt(scale) + '     A3');
    for (const [i, [x, y, label]] of [
      [74, 86, '平面図'],
      [74, 221, '正面図'],
      [210, 221, '右側面図'],
      [210, 86, '等角図'],
    ].entries()) {
      const at = frame(x, y, tooth?['切縁・咬合面','唇側・頬側面','遠心隣接面','等角図'][i]:label);
      if(tooth&&i===0){
        doc.layers[2].color='#157d78';doc.layers[2].dash='solid';doc.layers[2].name='歯冠の等高線';
        const g=parts[0].g;
        for(let offset=.35;offset<3;offset+=.5){
          const o=center.clone();o.y=g.boundingBox.max.y-offset;
          for(const [a,b] of section(g,new V(0,1,0),o))line(at(a),at(b),2);
        }
        for(const {point} of tooth.pins)if(point.y>0){
          const a=point.clone().sub(center);
          insert('circle',[at([a.x,a.z]),at([a.x+.9*scale,a.z])],{layer:1});
        }
      }
      for (const [a, b] of project(parts, i, center, span, crease, !!bone)) line(at(a), at(b));
      if(muscle&&(i===1||i===2)){
        doc.layers[2].dash=doc.layers[3].dash='solid';
        doc.layers[2].name='線維束';doc.layers[2].color='#bb4938';
        doc.layers[3].name='腱膜';doc.layers[3].color='#177f78';
        for(const [paths,layer] of [[muscle.strands,2],[muscle.septa,3]])
          for(const path of paths)insert('poly',path.map(q=>{
            const {x,y,z}=q.clone().sub(center);
            return at([i===1?x:-z,-y]);
          }),{layer,width:layer===2?.15:.32});
      }
      if (i < 3) {
        const w = i === 2 ? size.z : size.x,
          h = i === 0 ? size.z : size.y;
        const dim = (a, b, c, axis) => insert('dim', [at(a), at(b), at(c)], { axis, layer: 1 });
        if (i !== 0) dim([-w / 2, h / 2], [w / 2, h / 2], [0, h / 2 + 8 * scale], 'x');
        if (i === 1) dim([-w / 2, h / 2], [-w / 2, -h / 2], [-w / 2 - 8 * scale, 0], 'y');
      }
    }
    const cut = frame(346, 86, bellyCut?'筋腹断面 A–A　／　線維束の通過位置':'断面 A–A');
    const origin = bellyCut?muscle.peak.center:n.clone().normalize().multiplyScalar(S.number(opt.offset)).add(center);
    let count = 0;
    for (const { g } of parts) {
      const seg = section(g, n, origin);
      count += seg.length;
      if(bellyCut&&seg.length){
        // Detail view with its own scale. Use true intersections of the bundle
        // centrelines with the same plane, including more than one crossing.
        const extent=seg.flat().reduce((max,[x,y])=>Math.max(max,Math.abs(x),Math.abs(y)),.01);
        const zoom=39*scale/extent;
        const detail=seg.map(s=>s.map(([x,y])=>[x*zoom,y*zoom]));
        for(const [a,b] of detail)line(cut(a),cut(b));
        for(const [a,b] of hatch(detail,5*scale))line(cut(a),cut(b),1);
        const u=(Math.abs(n.y)>.999?new V(0,0,-1):new V(0,1,0)).cross(n).normalize(),v=u.clone().cross(n);
        for(const [paths,layer] of [[muscle.strands,2],[muscle.septa,3]])
          for(const path of paths)for(let j=1;j<path.length;j++){
            const a=path[j-1].clone().sub(origin),b=path[j].clone().sub(origin);
            const sa=a.dot(n),sb=b.dot(n);
            if((sa>0)===(sb>0))continue;
            const q=a.lerp(b,sa/(sa-sb)),x=u.dot(q)*zoom,y=v.dot(q)*zoom;
            if(Math.max(Math.abs(x),Math.abs(y))>44*scale)continue;
            const radius=Math.max(.53*scale,Math.min(3*scale,muscle.recipe.params.dia*zoom*.5));
            insert('circle',[cut([x,y]),cut([x+radius,y])],{layer,width:.29,fill:'#ffffff'});
          }
        text(287,138,'詳細縮尺 '+(zoom/scale).toFixed(2)+' : 1　　○ は中心線と切断面の交点',3.1);
        const point=origin.clone().sub(center),dx=n.x,dy=-n.y,len=Math.hypot(dx,dy);
        if(len>.08){
          const ends=[-1,1].map(sign=>[(74+sign*dy/len*13)*scale+point.x,
            (221-sign*dx/len*13)*scale-point.y]);
          insert('line',ends,{layer:1,dash:'center'});
          for(const [x,y] of ends)text(x/scale,y/scale-1,'A',2.8);
        }
      }else{
        for (const [a, b] of seg) line(cut(a), cut(b));
        for (const [a, b] of hatch(seg, 3 * scale)) line(cut(a), cut(b), 1);
      }
    }
    text(
      287,
      145,
      count
        ? (bellyCut?'筋腹最大断面の設計位置　経路 '+fmt(100*muscle.c)+' %':
          '法線 (' + n.toArray().join(', ') + ')　中心から ' + opt.offset + ' mm')
        : '指定した平面に断面はありません',
    );
    if(bone){
      const pins=(bone.landmarks||[]).map(({name,point})=>{
        const {x,y,z}=point.clone().sub(center);
        return {name,px:210+(x-z)/Math.SQRT2/scale,py:86+(x+z-2*y)/Math.sqrt(6)/scale};
      });
      for(const sign of [-1,1]){
        const group=pins.filter(q=>(q.px<210?-1:1)===sign).sort((a,b)=>a.py-b.py);
        let prev=35;
        group.forEach(({name,px,py},i)=>{
          const y=Math.min(136-(group.length-1-i)*8,Math.max(prev+8,py));
          prev=y;
          const x=210+54*sign;
          line([px*scale,py*scale],[x*scale,y*scale],1);
          insert('circle',[[px*scale,py*scale],[(px+.72)*scale,py*scale]],{layer:1});
          insert('text',[[(x+sign)*scale,(y+1)*scale]],{text:name,layer:1,size:2.8*scale,
            anchor:sign===1?'start':'end',halo:scale,weight:600});
        });
      }
      text(13,286,'外形寸法　'+size.toArray().map(fmt).join(' × ')+' mm');
      if(muscle){
        const p=bone.p;
        text(151,17,'筋部品図   /   '+p.id+'    '+p.muscle.name+'配列',3.6);
        text(13,25,'起始　'+p.attachments[0]+'    →    停止　'+p.attachments[1],3.5);
        text(151,25,'起始腱 '+muscle.prox.toFixed(1)+'　筋腹 '+muscle.belly.toFixed(1)+'　停止腱 '+muscle.dist.toFixed(1)+' mm',3.4);
        text(13,154,'線維束の投影　／　赤は代表線維束、緑は腱膜　　標準姿勢での経路長 '+fmt(muscle.rest)+' mm',3.4);
        text(130,286,'腱長率は標準姿勢の経路長に対する割合　　位置・方位は各骨の局所座標',3);
      }else if(tooth){
        text(151,17,'永久歯   /   FDI '+bone.p.tooth.number+'    '+bone.p.region,3.6);
        text(13,25,'歯軸基準　左が近心、右が遠心　／　歯頸部を高さ 0 とする',3.1);
        text(13,145,'歯冠の等高線　最高点下 0.35 mm から 0.5 mm 間隔',3);
        text(13,154,'咬頭・尖頭の設定値は基準面からの高さ　／　植立角度と移動量は組立時に適用',3.1);
        visible[0].g.dispose();
      }else text(151,17,'骨部品図   /   '+bone.p.id+'    '+bone.p.region,3.6);
      text(287,161,'形状設定   /   '+specs.length+' 項目',3.8);
      text(287,169,'設計寸法',3);text(346,169,'設定値',3);text(380,169,'調整範囲',3);
      if(doc.items.length>4000)joinSegments(doc);
      const source=doc[tooth?'toothSheet':muscle?'muscleSheet':'boneSheet']={version:1,id:bone.p.id,fields:[]};
      if(muscle)source.parents=[bone.p.path[0].on,bone.p.path.at(-1).on];
      const entries=muscle||tooth?specs:specs.slice().sort((a,b)=>
        +['full','thick','wide','ridge','turn','bend','depthBend'].includes(a[0])-
        +['full','thick','wide','ridge','turn','bend','depthBend'].includes(b[0]));
      entries.forEach(([key,label,,lo,hi,unit],i)=>{
        const y=175+i*5.58;
        text(287,y,label,3.1);
        const e=text(346,y,tooth?String(bone.p.tooth.params[key]):muscle?String(bone.p.muscle.params[key]):fmt(bone.p.sculpt.params[key]),3.25);
        source.fields.push({key,entity:e.id});
        text(361,y,unit||(tooth?'mm':'—'),2.8);text(380,y,fmt(lo)+' … '+fmt(hi),2.8);
        if(i%4===0)line([286*scale,(y-4)*scale],[406*scale,(y-4)*scale],1);
      });
      text(285,286,'作図用の近似値　／　設定値は全体倍率の適用前',2.9);
      return C.valid(doc);
    }
    const exploded = parts.map(({ g }, i) => {
      const delta = new V();
      delta[opt.axis] = i * S.number(opt.gap);
      return { g, delta };
    });
    const [ctr, extent] = bounds(exploded),
      ratio = span / extent.length();
    const iso = frame(346, 221, '分解図　' + opt.axis.toUpperCase() + ' 方向　' + opt.gap + ' mm（別縮尺）');
    for (const [a, b] of project(exploded, 3, ctr, extent.length(), crease))
      line(iso(C.mul(a, ratio)), iso(C.mul(b, ratio)));
    text(13, 286, '外形寸法　' + size.toArray().map(fmt).join(' × ') + ' mm');
    text(280, 286, '分解図　1 : ' + fmt(scale / ratio));
    if (doc.items.length > 10000) joinSegments(doc);
    return C.valid(doc);
  }
  Object.assign(S, { section, drawing });
  S.extensions.push((ui, tabs) => {
    const { panel, button, element, input, edit, save } = ui;
    const preview = element('div', document.getElementById('s-stage'));
    preview.id = 's-sheet';
    tabs.図面 = () => {
      const settings = { ...defaults, ...ui.d.sheet };
      const doc = drawing(ui.rows, settings),
        svg = C.sheetSVG(doc, doc.items);
      preview.replaceChildren(svg);
      ui.note('図面は設計に連動します。拡大や加筆、印刷は「製図で編集」を押してください。');
      button(panel, '製図で編集', () => AltDraft.open(doc)).className = 's-primary';
      button(panel, 'SVG 保存', () =>
        save(
          new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }),
          'AltSpice-views.svg',
        ),
      );
      element('strong', panel, '断面 A–A');
      element('p', panel, '切断面に垂直な方向を指定します。位置の基準は組立全体の中央です。');
      const group = element('div', panel);
      group.className = 's-fields';
      function set(k, v) {
        edit((d) => {
          d.sheet = { ...settings, [k]: v };
        });
      }
      for (const k of ['nx', 'ny', 'nz']) input(group, k.toUpperCase(), settings[k], (v) => set(k, v));
      input(panel, '中心からの距離 mm', settings.offset, (v) => set('offset', v));
      element('strong', panel, '分解図');
      input(panel, '分解する軸', settings.axis, (v) => set('axis', v), 'select', { x: 'X', y: 'Y', z: 'Z' });
      input(panel, '部品ごとの移動量 mm', settings.gap, (v) => set('gap', v));
      element(
        'p',
        panel,
        '寸法と配置に合わせて再作図します。「製図で編集」では現在の図面をコピーし、DXF や PDF に出力できます。',
      );
    };
  });
})(AltSolid, THREE, AltCAD);
