// Connectivity is a graph of stable pin keys. Coordinates are only for display.
(function (root) {
  'use strict';
  const spec = (label, prefix, value, pins, model = '') => ({ label, prefix, value, pins, model });
  const horizontal = [['1', -50, 0], ['2', 50, 0]];
  const supply = [['+', 0, -50], ['-', 0, 50]];
  const bjt = [['C', 20, -50], ['B', -50, 0], ['E', 20, 50]];
  const mos = [['D', 20, -50], ['G', -50, 0], ['S', 20, 50], ['B', 50, 0]];
  const controlled = [['P', 0, -50], ['N', 0, 50], ['CP', -50, -20], ['CN', -50, 20]];
  const types = {
    V: spec('電圧源', 'V', 'DC 5', supply),
    R: spec('抵抗', 'R', '1k', horizontal),
    C: spec('コンデンサ', 'C', '100n', horizontal),
    L: spec('コイル', 'L', '1m', horizontal),
    I: spec('電流源', 'I', 'DC 1m', supply),
    D: spec('ダイオード', 'D', 'DGEN', [['A', -50, 0], ['K', 50, 0]], 'D'),
    GND: spec('GND', '', '', [['0', 0, -20]]),
    NPN: spec('NPN', 'Q', 'QN', bjt, 'NPN'),
    PNP: spec('PNP', 'Q', 'QP', bjt, 'PNP'),
    NMOS: spec('NMOS', 'M', 'MN', mos, 'NMOS'),
    PMOS: spec('PMOS', 'M', 'MP', mos, 'PMOS'),
    E: spec('電圧制御電圧源', 'E', '2', controlled),
    G: spec('電圧制御電流源', 'G', '1m', controlled),
    F: spec('電流制御電流源', 'F', 'V1 2', [['P', 0, -50], ['N', 0, 50]]),
    H: spec('電流制御電圧源', 'H', 'V1 1k', [['P', 0, -50], ['N', 0, 50]]),
    DOT: spec('接続点', '', '', [['・', 0, 0]])
  };
  const empty = () => ({ format: 'AltSpice-1', parts: [], wires: [], directives: [] });
  const snap = x => Math.round(x / 10) * 10;
  function free(prefix, names) {
    let n = 1;
    while (names.has(prefix + n)) n++;
    return prefix + n;
  }
  function add(board, type, x, y, turn = 0) {
    const t = types[type];
    const part = {
      key: free('p', new Set(board.parts.map(p => p.key))), type, x, y, turn,
      name: t.prefix ? free(t.prefix, new Set(board.parts.map(p => p.name.toUpperCase()))) : '',
      value: t.value
    };
    board.parts.push(part);
    return part;
  }
  function pins(part) {
    return types[part.type].pins.map(([label, dx, dy], i) => {
      for (let turn = 0; turn < part.turn; turn++) [dx, dy] = [-dy, dx];
      return { key: part.key + '.' + i, part, label, x: part.x + dx, y: part.y + dy };
    });
  }
  function connect(board, a, b, name = '') {
    if (a === b || board.wires.some(w => (w.a === a && w.b === b) || (w.a === b && w.b === a))) {
      throw Error('同じ端子や、すでに配線した端子の組です。');
    }
    const wire = { key: free('w', new Set(board.wires.map(w => w.key))), a, b, name };
    board.wires.push(wire);
    return wire;
  }
  function split(board, wire, point) {
    const key = add(board, 'DOT', point.x, point.y).key + '.0';
    const end = wire.b;
    wire.b = key;
    connect(board, key, end);
    return key;
  }
  function remove(board, key) {
    const affected = new Set([key]);
    do {
      board.parts = board.parts.filter(p => !affected.has(p.key));
      board.wires = board.wires.filter(w => !affected.has(w.key) &&
        !affected.has(w.a.split('.')[0]) && !affected.has(w.b.split('.')[0]));
      affected.clear();
      // Discard dead stubs, but retain bends and branches still in use.
      for (const p of board.parts) {
        if (p.type !== 'DOT') continue;
        const pin = p.key + '.0';
        if (board.wires.filter(w => w.a === pin || w.b === pin).length < 2) affected.add(p.key);
      }
    } while (affected.size);
  }

  function groups(keys) {
    const parent = new Map(keys.map(k => [k, k]));
    const find = k => {
      if (!parent.has(k)) throw Error('存在しない端子への配線があります。');
      while (k !== parent.get(k)) {
        parent.set(k, parent.get(parent.get(k)));
        k = parent.get(k);
      }
      return k;
    };
    return { find, join: (a, b) => parent.set(find(a), find(b)) };
  }
  const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?(?:meg|mil|[tgkmunpf])?(?:ohm|f|h|v|a)?$/i;
  const token = /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/;
  const validDirective = line => /^\.(?:model|param|ac|dc|op|tran|temp)\b/i.test(line) && !/[\r\n;\x00]/.test(line);
  function compile(board) {
    const all = board.parts.flatMap(pins);
    const parts = board.parts.filter(p => types[p.type].prefix);
    const edges = groups(all.map(p => p.key));
    const counts = new Map(), issues = [];
    const issue = (text, key) => issues.push({ text, key });
    const gnds = all.filter(t => t.part.type === 'GND');
    for (const wire of board.wires) {
      edges.join(wire.a, wire.b);
      for (const k of [wire.a, wire.b]) counts.set(k, (counts.get(k) || 0) + 1);
    }
    for (const g of gnds) edges.join(gnds[0].key, g.key);
    const nets = new Map(), netOf = new Map();
    for (const pin of all) {
      const id = edges.find(pin.key);
      if (!nets.has(id)) nets.set(id, { pins: [], wires: [], names: new Set(), ground: false });
      const net = nets.get(id);
      net.pins.push(pin);
      const label=pin.part.labels?.[pin.label];
      if (label) net.names.add(label);
      if (pin.part.type === 'GND') net.ground = true;
      netOf.set(pin.key, net);
    }
    for (const wire of board.wires) {
      const net = netOf.get(wire.a);
      net.wires.push(wire);
      if (wire.name.trim()) net.names.add(wire.name.trim());
    }
    const taken = new Map();
    for (const net of nets.values()) {
      const name = [...net.names][0];
      const target = net.wires.find(w => w.name.trim())?.key || net.wires[0]?.key || net.pins[0].part.key;
      if (!name) continue;
      if (net.ground || net.names.size > 1) issue('ネット名が競合しています。配線を選んで名前を整理してください。', target);
      if (!token.test(name) || /^0+$|^gnd$/i.test(name)) issue('ネット名には英数字などを使用し、接地には GND を置いてください。', target);
      if (taken.has(name.toUpperCase())) issue('離れた配線に同名のネットがあります。' + name, target);
      taken.set(name.toUpperCase(), net);
    }
    if (!parts.length) issue('電源や抵抗などの部品を置いてください。');
    if (parts.length && !gnds.length) issue('GND を置き、基準にする端子とつないでください。');
    let n = 1;
    for (const net of nets.values()) {
      while (taken.has('N' + n)) n++;
      net.name = net.ground ? '0' : [...net.names][0] || 'N' + n++;
      const electrical = net.pins.filter(t => types[t.part.type].prefix);
      for (const t of net.pins) {
        if (t.part.type === 'DOT') continue;
        if (!counts.get(t.key) || (!net.ground && electrical.length < 2)) {
          issue((t.part.name || 'GND') + ' の端子 ' + t.label + ' が未接続です。', t.part.key);
        }
      }
      if (net.ground && !electrical.length && net.wires.length) issue('GND を回路につないでください。', net.pins[0].part.key);
    }
    const models = new Map(), extra = [], refs = new Set();
    for (const line of board.directives) {
      const m = line.match(/^\.model\s+(\S+)\s+(\w+)/i);
      if (m) models.set(m[1].toUpperCase(), m[2].toUpperCase());
    }
    const island = groups([...nets.keys()]);
    const lines = ['* AltSpice'], row = new Map();
    for (const p of parts) {
      const spec = types[p.type], ref = p.name.trim(), value = p.value.trim();
      const name = ref.toUpperCase(), tokens = value.split(/\s+/);
      if (!token.test(ref) || name[0] !== spec.prefix || refs.has(name)) issue(spec.label + ' の部品名は ' + spec.prefix + ' から始め、重複を避けてください。', p.key);
      refs.add(name);
      if (!value || /[;\r\n\x00]/.test(value)) issue(ref + ' の値を1行で入力してください。', p.key);
      else if (spec.model) {
        const model = tokens[0].toUpperCase();
        if (!token.test(model)) issue(ref + ' のモデル名を確認してください。', p.key);
        else if (!models.has(model)) {
          models.set(model, spec.model);
          extra.push('.MODEL ' + tokens[0] + ' ' + spec.model);
        } else if (models.get(model) !== spec.model) issue(ref + ' のモデルの種類が一致しません。', p.key);
      } else if ('VI'.includes(p.type)) {
        const first=/^(DC|AC)$/i.test(tokens[0]) ? tokens[1] : tokens[0];
        if (!first || (!numeric.test(first) && !/^(?:\{|(?:PULSE|SIN|PWL|EXP|SFFM|AM|TRNOISE|TRRANDOM)(?:\(|$))/i.test(first))) {
          issue(ref + ' の電源値を確認してください（例 ' + spec.value + '）。', p.key);
        }
      } else if ('FH'.includes(p.type)) {
        if (!parts.some(q => q.type === 'V' && q.name.trim().toUpperCase() === tokens[0].toUpperCase()) || !tokens[1] || (!numeric.test(tokens[1]) && !tokens[1].startsWith('{'))) {
          issue(ref + ' に制御元の電圧源名と利得を指定してください。', p.key);
        }
      } else if (!'VI'.includes(p.type) && !numeric.test(tokens[0]) && !/^\{[^{}]+\}/.test(value)) {
        issue(ref + ' の数値を確認してください（例 ' + spec.value + '）。', p.key);
      }
      const ends = pins(p).map(pin => edges.find(pin.key));
      for (const end of ends) island.join(ends[0], end);
      if (ends[0] === ends[1] && !'QM'.includes(spec.prefix)) issue(ref + ' の両端が同一ネットです。', p.key);
      row.set(p.key, lines.length);
      lines.push([ref, ...ends.map(end => nets.get(end).name), value].join(' '));
    }
    if (gnds.length) {
      const ground = island.find(edges.find(gnds[0].key));
      const floating = parts.find(p => island.find(edges.find(p.key + '.0')) !== ground);
      if (floating) issue(floating.name + ' を含む回路が GND から独立しています。', floating.key);
    }
    lines.push(...extra, ...board.directives, '.END');
    return { parts, all, nets, netOf, counts, issues, row, lines, text: lines.join('\n') + '\n' };
  }

  function load(raw) {
    const b = JSON.parse(raw);
    const bad = () => { throw Error('AltSpice の図面ファイルを確認してください。'); };
    if (b?.format !== 'AltSpice-1' || !Array.isArray(b.parts) || !Array.isArray(b.wires) ||
        !Array.isArray(b.directives) || b.parts.length > 1000 || b.wires.length > 2000 ||
        !b.directives.every(s => typeof s === 'string' && validDirective(s))) bad();
    const keys = new Set(), field = s => typeof s === 'string' && !/[\n\r\0]/.test(s);
    for (const p of b.parts) {
      if (!p || typeof p.type!=='string' || typeof p.key!=='string' || !Object.hasOwn(types, p.type) || !/^p[1-9]\d*$/.test(p.key) || keys.has(p.key) ||
          ![p.x,p.y].every(x => Number.isFinite(x) && Math.abs(x) <= 1e6) || ![0,1,2,3].includes(p.turn) ||
          !field(p.name) || !field(p.value)) bad();
      if (p.labels && (typeof p.labels!=='object' || !Object.values(p.labels).every(field))) bad();
      keys.add(p.key);
    }
    for (const w of b.wires) {
      if (!w || typeof w.key!=='string' || !/^w[1-9]\d*$/.test(w.key) || keys.has(w.key) || !field(w.name) || w.a === w.b) bad();
      keys.add(w.key);
    }
    compile(b);
    return b;
  }

  function fromParsed(source, geometry, placement) {
    const b = empty(), nodes = new Map();
    if (source.warnings.length || source.directives.some(d => d.command !== 'END' && !validDirective(d.raw))) {
      throw Error('未対応の命令や診断があります。基本回路を使ってください。元の入力は残っています。');
    }
    b.directives = source.directives.filter(d => d.command !== 'END').map(d => d.raw);
    if (source.components.length>999) throw Error('1000部品以上の回路は取り込めません。');
    for (const [i,c] of source.components.entries()) {
      const type = c.type === 'Q' ? c.subtype || 'NPN' : c.type === 'M' ? c.subtype || 'NMOS' : c.type;
      const t = types[type];
      if (!t || t.prefix !== c.type || t.pins.length !== Object.keys(c.pins).length) throw Error(c.id + ' は図面編集の対象外です。');
      const box = geometry?.obstacles.find(o => o.id === c.id);
      const side = geometry?.terminals.find(a => a.ownerId === c.id && a.pin === t.pins[0][0])?.side;
      const turn = ['R','C','L','D'].includes(c.type) ? Math.max(0, ['left','up','right','down'].indexOf(side)) : 0;
      const p = add(b,type,box ? snap((box.x1+box.x2)/2) : 130+i%5*190,box ? snap((box.y1+box.y2)/2) : 120+Math.floor(i/5)*180,turn);
      const pos=placement?.[c.id];
      if (Array.isArray(pos)) [p.x,p.y,p.turn=0]=pos;
      p.name = c.id;
      p.value = c.raw.split(/\s+/).slice(1 + t.pins.length).join(' ');
      for (const [j,[label]] of t.pins.entries()) {
        const name = c.pins[label];
        if (!nodes.has(name)) nodes.set(name,[]);
        nodes.get(name).push(pins(p)[j]);
      }
    }
    for (const [name, terminals] of nodes) {
      if (name === '0') {
        // Separate ground symbols keep the feedback path clear in lesson layouts.
        for (const t of [...terminals]) {
          const pos=placement?.grounds?.[t.part.name+'.'+t.label];
          if (!pos) continue;
          const ground=add(b,'GND',...pos);
          connect(b,t.key,pins(ground)[0].key);
          terminals.splice(terminals.indexOf(t),1);
        }
        if (!terminals.length) continue;
        const base = terminals.reduce((a,t) => a.y > t.y ? a : t);
        const g = add(b,'GND',base.x,Math.max(...b.parts.map(p => p.y))+120);
        terminals.push(...pins(g));
      }
      if (terminals.length===1) {
        const {part,label}=terminals[0];
        (part.labels ??= {})[label]=name;
      }
      let last = terminals.shift(), first = true;
      const nearest = new Map();
      while (terminals.length) {
        let best;
        for (const t of terminals) {
          const cost = Math.abs(t.x-last.x)+Math.abs(t.y-last.y);
          if (!nearest.has(t) || cost < nearest.get(t).cost) nearest.set(t,{a:last,t,cost});
          const edge = nearest.get(t);
          if (!best || edge.cost < best.cost) best = edge;
        }
        connect(b,best.a.key,best.t.key,first && name !== '0' ? name : '');
        first=false;
        last=best.t;
        terminals.splice(terminals.indexOf(last),1);
      }
    }
    return b;
  }
  const api = { types, empty, snap, add, pins, connect, split, remove, compile, load, fromParsed };
  root.SpiceDraft = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
