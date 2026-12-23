'use strict';

// One geometry record feeds placement, routing and symbol drawing. In
// particular a moved part cannot retain a stale rail tap or pin position.
function schematicPart(component, layout, parts) {
  const { positions, rails } = layout;
  const routing = SpiceSchematicRouting;
  const type = component.type;
  const block = type === 'X';
  const multi = block || type === 'Q' || type === 'M' || isVoltageControlledLinearSource(component);
  const dependent = isDependentSource(component);
  const source = dependent || type === 'V' || type === 'I';
  const half = dependent ? 24 : source ? 16 : 45;
  const pair = multi ? null : routing.twoTerminalPlacement(component, positions, rails, parts, {
    halfLength: half, orientation: source ? 'vertical' : null, parallelSpacing: 136
  });
  const point = multi ? routing.multiTerminalCenter(component, positions, rails) : pair.center;
  const horizontal = pair?.orientation === 'horizontal';
  const size = block ? subcircuitBlockSize(component) : null;
  const rx = block ? size.width / 2 + 16 : multi ? 42 : horizontal ? 46 : dependent ? 32 : 24;
  const ry = block ? size.height / 2 + 10 : multi ? 35 : horizontal ? 22 : source ? 30 : 46;
  const across = pair && rails[component.node1] && rails[component.node2];
  const upper = pair && [component.node1, component.node2].some(id => rails[id]?.kind === 'power');
  const lower = pair && [component.node1, component.node2].includes('0');
  return { component, pair, multi, rx, ry, horizontal, across, upper, lower, point };
}

function placeSchematicParts(parts, layout) {
  const { positions, rails } = layout;
  const top = Math.max(0, ...Object.values(rails).filter(r => r.kind === 'power').map(r => r.y));
  const list = parts.map(c => schematicPart(c, layout, parts));
  const heights = list.map(p => p.ry * 2);
  let bottom = Math.max(layout.height - 48, top + (list.some(p => p.multi) ? 520 : 310), top + Math.max(0, ...heights) + 120);
  layout.height = bottom + 48;
  if (rails['0']) positions['0'].y = rails['0'].y = bottom;
  const occupied = [];
  const groups = new Map();
  // Identical multi-terminal devices sit side by side so that their
  // collectors/drains can share a horizontal bus above the symbols.
  for (const part of list) {
    if (!part.multi) continue;
    const c = part.component;
    const key = JSON.stringify([c.type, c.pins]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(part);
  }
  for (const peers of groups.values()) {
    const start = Math.max(250, peers[0].point.x - (peers.length - 1) * 80);
    peers.forEach((p, i) => { p.point.x = start + i * 160; });
  }

  let supplyX = 104;
  const priority = part => part.across ? 0 : part.multi ? 1 : part.horizontal ? 2 : 3;
  for (const part of [...list].sort((a, b) => priority(a) - priority(b))) {
    const { component: c, rx, ry, point, pair } = part;
    const minY = top + ry + 40, maxY = bottom - ry - 40;
    let x = point.x, y = point.y;
    if (part.across) {
      x = supplyX;
      supplyX += 144;
      y = (top + bottom) / 2;
    } else if (part.multi) {
      y = (top + bottom) / 2;
    } else if (part.lower) {
      y = bottom - 108;
    } else if (part.upper) {
      y = top + 108;
    }
    x = Math.max(64 + rx, Math.round(x));
    y = Math.min(maxY, Math.max(minY, Math.round(y)));
    // Find the nearest free interval boundary. A right-hand escape is
    // always available, even when all existing rows are full.
    const xs = new Set([x]);
    const ys = new Set([y]);
    occupied.forEach(b => {
      xs.add(b.x1 - rx - 72);
      xs.add(b.x2 + rx + 72);
      ys.add(b.y1 - ry - 38);
      ys.add(b.y2 + ry + 38);
    });
    let best = Infinity;
    for (const cy of ys) {
      if (cy < minY || cy > maxY) continue;
      for (const cx of xs) {
        if (cx < 55 + rx) continue;
        const cost = Math.abs(cx - x) + Math.abs(cy - y) * (part.horizontal ? 0.85 : 2.5);
        if (cost >= best) continue;
        if (occupied.some(b => cx + rx + 72 > b.x1 && cx - rx - 72 < b.x2 &&
          cy + ry + 38 > b.y1 && cy - ry - 38 < b.y2)) continue;
        part.center = { x: cx, y: cy };
        best = cost;
      }
    }
    const { x: cx, y: cy } = part.center;
    part.box = { id: c.id, x1: cx - rx, x2: cx + rx, y1: cy - ry, y2: cy + ry };
    occupied.push(part.box);
    layout.width = Math.max(layout.width, part.box.x2 + 126);
    if (pair) {
      for (const key of ['terminal1', 'terminal2']) {
        pair[key] = { x: pair[key].x + cx - point.x, y: pair[key].y + cy - point.y };
      }
      pair.center = part.center;
    }
  }
  for (const part of list) {
    const target = layout.moves?.get(part.component.id);
    if (!target) continue;
    const dx = target.x - part.center.x, dy = target.y - part.center.y;
    part.center = { ...target };
    part.box.x1 += dx;
    part.box.x2 += dx;
    part.box.y1 += dy;
    part.box.y2 += dy;
    if (part.pair) {
      part.pair.center = part.center;
      for (const t of [part.pair.terminal1, part.pair.terminal2]) {
        t.x += dx;
        t.y += dy;
      }
    }
    bottom = Math.max(bottom, part.box.y2 + 46);
    layout.width = Math.max(layout.width, part.box.x2 + 126);
  }
  layout.height = bottom + 48;
  if (rails['0']) positions['0'].y = rails['0'].y = bottom;
  for (const r of Object.values(rails)) {
    r.x2 = layout.width - 55;
    positions[r.nodeId].x = layout.width / 2;
  }
  return list;
}

function partTerminals(part) {
  const { component: c, pair, center: { x, y }, box } = part;
  const terminals = [];
  function add(pin, anchor, side) {
    const netId = c.pins[pin];
    if (netId == null) return;
    const exit = { x: anchor.x, y: anchor.y };
    if (side === 'left') exit.x = box.x1 - 12;
    if (side === 'right') exit.x = box.x2 + 12;
    if (side === 'up') exit.y = box.y1 - 12;
    if (side === 'down') exit.y = box.y2 + 12;
    terminals.push({ key: c.id + ':' + pin, ownerId: c.id, pin, netId, anchor, side, exit });
  }
  if (pair) {
    Object.keys(c.pins).forEach((pin, i) => {
      const a = i ? pair.terminal2 : pair.terminal1;
      add(pin, a, part.horizontal ? (a.x < x ? 'left' : 'right') : (a.y < y ? 'up' : 'down'));
    });
  } else if (c.type === 'X') {
    for (const [pin, a] of Object.entries(getSubcircuitAnchors(x, y, c))) add(pin, a, a.side);
  } else {
    const [anchors, sides] = c.type === 'Q'
      ? [getBjtAnchors(x, y), { B: 'left', C: 'up', E: 'down', S: 'down' }]
      : c.type === 'M'
        ? [getMosfetAnchors(x, y), { G: 'left', D: 'up', S: 'down', B: 'right' }]
        : [getDependentSourceAnchors(x, y, true), { P: 'up', N: 'down', CP: 'left', CN: 'left' }];
    for (const [pin, a] of Object.entries(anchors)) add(pin, a, sides[pin]);
  }
  return terminals;
}

function planSchematic(parts, layout) {
  const router = SpiceObstacleRouter;
  const list = placeSchematicParts(parts, layout);
  const obstacles = list.map(part => part.box);
  const terminals = list.flatMap(partTerminals);
  const nets = new Map();
  const hubs = Object.create(null);
  const trunks = new Map();
  const segments = [];
  const stats = { routes: 0, obstacleDetours: 0, wireCrossingsAvoided: 0, remainingCrossings: 0,
    fallbacks: 0, obstructedRoutes: 0, obstacleViolations: 0, obstructedConnections: [],
    trunkBranches: 0, trunkLength: 0, trunkCrossings: 0 };
  for (const t of terminals) {
    if (!nets.has(t.netId)) nets.set(t.netId, []);
    nets.get(t.netId).push(t);
  }
  for (const r of Object.values(layout.rails)) {
    // Trim unused rail tails while keeping taps on the rail.
    const taps = (nets.get(r.nodeId) || []).map(t => t.exit.x);
    if (taps.length) {
      r.x1 = Math.min(...taps) - 46;
      r.x2 = Math.max(...taps) + 68;
      layout.positions[r.nodeId].x = (r.x1 + r.x2) / 2;
    }
    segments.push({ start: { x: r.x1, y: r.y }, end: { x: r.x2, y: r.y },
      ownerId: 'rail:' + r.nodeId, netId: r.nodeId, kind: 'rail' });
  }
  // Reserve the short, outward-only pin leads before planning other nets.
  const leads = terminals.map(t => ({ start: t.anchor, end: t.exit, netId: t.netId, ownerId: t.ownerId }));
  const ordered = [...nets].sort((a, b) => b[1].length - a[1].length);
  for (const [id, pins] of ordered) {
    if (layout.rails[id]) continue;
    const xs = pins.map(t => t.exit.x), ys = pins.map(t => t.exit.y);
    const median = SpiceNetTrunk.median;
    const vertical = pins.filter(t => t.side === 'up' || t.side === 'down');
    const horizontal = pins.filter(t => t.side === 'left' || t.side === 'right');
    const preferred = {
      x: vertical.length ? median(vertical.map(t => t.exit.x)) : median(xs),
      y: horizontal.length ? median(horizontal.map(t => t.exit.y)) : median(ys)
    };
    // Keep external single-pin nets visible as a short test point.
    if (pins.length === 1) {
      const t = pins[0];
      preferred.x += Math.sign(t.exit.x - t.anchor.x) * 16;
      preferred.y += Math.sign(t.exit.y - t.anchor.y) * 16;
    }
    if (vertical.length === 2 && vertical.every(t => t.side === 'up') && pins.length === 2) {
      preferred.y = Math.min(...ys);
    }
    if (pins.length === 2 && horizontal.length === 2) {
      // Select the elbow on an outward-facing side instead of a tiny
      // horizontal run halfway across the other signal levels.
      const left = pins.find(t => t.side === 'left') || pins[0];
      preferred.x = Math.min(...xs) - 12;
      preferred.y = left.exit.y;
    }
    const reserved = segments.concat(leads.filter(s => s.netId !== id));
    const masks = reserved.map(s => ({
      x1: Math.min(s.start.x, s.end.x), x2: Math.max(s.start.x, s.end.x),
      y1: Math.min(s.start.y, s.end.y), y2: Math.max(s.start.y, s.end.y)
    }));
    const hub = SpiceSchematicRouting.relocateHub(preferred, obstacles.concat(masks), 10);
    hubs[id] = hub;
    if (pins.length < 3) continue;
    const trunk = SpiceNetTrunk.planTrunk(id, pins.map(t => ({ ...t, anchor: t.exit })),
      hub, obstacles.concat(masks), reserved, router, { clearance: 10, laneStep: 20, minLength: 24, displacementWeight: 1.6 });
    if (!trunk) continue;
    trunks.set(id, trunk);
    segments.push({ start: trunk.start, end: trunk.end, netId: id, ownerId: 'net-trunk:' + id, kind: 'trunk' });
    stats.trunkLength += trunk.length;
    stats.trunkCrossings += trunk.crossings;
  }
  // Reserve hub space before any branches can occupy it.
  const hubsToAvoid = Object.entries(hubs).filter(([id]) => !trunks.has(id))
    .map(([netId, p]) => ({ start: { x: p.x - 3, y: p.y }, end: { x: p.x + 3, y: p.y }, netId }));
  for (const [id, pins] of ordered) {
    const other = segments.concat(leads, hubsToAvoid).filter(s => s.netId !== id);
    const rail = layout.rails[id], trunk = trunks.get(id);
    for (const t of pins) {
      let start = rail ? SpiceSchematicRouting.connectionPoint(id, t.exit, layout.positions, layout.rails)
        : trunk ? SpiceNetTrunk.projectionPoint(trunk, t.exit) : hubs[id];
      // A body tied to its own source can share that lead instead of
      // running a second line through the labels to the ground rail.
      if (rail && t.pin === 'B') {
        const source = pins.find(pin => pin.pin === 'S' && pin.ownerId === t.ownerId);
        if (source) start = source.exit;
      }
      const route = router.route(start, t.exit, obstacles, other,
        { clearance: 8, wireClearance: 12, bendPenalty: 28, crossingPenalty: 220, overlapPenalty: 1500, allowStraightCrossing: true });
      stats.routes++;
      if (trunk) stats.trunkBranches++;
      if (route.directBlocked && route.points.length > 2) stats.obstacleDetours++;
      if (Number.isFinite(route.directCrossings)) stats.wireCrossingsAvoided += Math.max(0, route.directCrossings - route.crossings);
      if (route.usedFallback) stats.fallbacks++;
      const blocked = new Set(route.blockedBy);
      for (const box of obstacles) {
        if (box.id !== t.ownerId && router.segmentIntersectsRectInterior(t.anchor, t.exit, box)) blocked.add(box.id);
      }
      if (blocked.size) {
        stats.obstructedRoutes++;
        stats.obstacleViolations += blocked.size;
        stats.obstructedConnections.push({ ownerId: t.ownerId, netId: id, blockedBy: [...blocked] });
      }
      const path = router.compressPath([...route.points, t.anchor]);
      segments.push(...router.pathSegments(path, { ownerId: t.ownerId, netId: id, pin: t.pin, obstructed: !!blocked.size }));
    }
  }
  stats.netTrunks = trunks.size;
  stats.routedSegments = segments.length;
  return { list, obstacles, terminals, hubs, trunks, segments, stats, layout };
}
