export function rotv(x, y, deg) {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: x * c - y * s, y: x * s + y * c };
}

export function pinInfo(ref, partById, defs) {
  const p = partById(ref.p);
  if (!p) return null;
  const d = defs[p.type];
  const pn = d && d.pins[ref.i];
  if (!pn) return null;
  const cx = d.w / 2;
  const cy = d.h / 2;
  const v = rotv(pn.x - cx, pn.y - cy, p.rot);
  const dir = rotv(pn.dx, pn.dy, p.rot);
  return {
    x: p.x + cx + v.x,
    y: p.y + cy + v.y,
    dx: Math.round(dir.x),
    dy: Math.round(dir.y),
    isBoard: !!d.isBoard,
    bounds: d.isBoard ? null : partBounds(p, defs),
    part: p,
    pin: pn
  };
}

export function nearestPin(w, r, parts, partById, defs) {
  let best = null;
  let bd = r;
  for (const p of parts) {
    const pins = defs[p.type].pins;
    for (let i = 0; i < pins.length; i++) {
      const q = pinInfo({ p: p.id, i }, partById, defs);
      const dd = Math.hypot(q.x - w.x, q.y - w.y);
      if (dd < bd) {
        bd = dd;
        best = { p: p.id, i, x: q.x, y: q.y, part: p, pin: pins[i] };
      }
    }
  }
  return best;
}

const GAP = 28;
const BOARD_GAP = 6;
const MARGIN = 4;
const CORNER = 10;

function same(a, b) {
  return Math.abs(a - b) < 0.01;
}

function cleanPoints(list) {
  const out = [];
  for (const p of list) {
    const q = out[out.length - 1];
    if (q && same(q.x, p.x) && same(q.y, p.y)) continue;
    out.push(p);
  }
  for (let i = 1; i < out.length - 1;) {
    const a = out[i - 1];
    const b = out[i];
    const c = out[i + 1];
    if ((same(a.x, b.x) && same(b.x, c.x)) || (same(a.y, b.y) && same(b.y, c.y))) out.splice(i, 1);
    else i += 1;
  }
  return out;
}

function hitsBox(p, q, o, margin = MARGIN) {
  const x0 = o.x0 - margin;
  const x1 = o.x1 + margin;
  const y0 = o.y0 - margin;
  const y1 = o.y1 + margin;
  if (same(p.y, q.y)) return p.y > y0 && p.y < y1 && Math.max(p.x, q.x) > x0 && Math.min(p.x, q.x) < x1;
  if (same(p.x, q.x)) return p.x > x0 && p.x < x1 && Math.max(p.y, q.y) > y0 && Math.min(p.y, q.y) < y1;
  return false;
}

function hits(points, obstacles, margin = MARGIN) {
  let n = 0;
  for (let i = 0; i < points.length - 1; i++) {
    for (const o of obstacles) {
      if (hitsBox(points[i], points[i + 1], o, margin)) {
        n += 1;
        break;
      }
    }
  }
  return n;
}

function length(points) {
  let n = 0;
  for (let i = 0; i < points.length - 1; i++) n += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
  return n;
}

function best(candidates, obstacles, margin) {
  let pick = null;
  for (const core of candidates) {
    const n = hits(core, obstacles, margin);
    const score = n * 1e6 + length(core) + Math.max(0, core.length - 2) * 6;
    if (!pick || score < pick.score) pick = { core, n, score };
  }
  return pick;
}

function uniqSorted(vals) {
  const sorted = [...vals].sort((a, b) => a - b);
  const out = [];
  for (const v of sorted) {
    if (!out.length || !same(out[out.length - 1], v)) out.push(v);
  }
  return out;
}

function gridRoute(a, b, xs, ys, obstacles, margin) {
  const ux = uniqSorted(xs);
  const uy = uniqSorted(ys);
  const sx = ux.findIndex((v) => same(v, a.x));
  const sy = uy.findIndex((v) => same(v, a.y));
  const gx = ux.findIndex((v) => same(v, b.x));
  const gy = uy.findIndex((v) => same(v, b.y));
  if (sx < 0 || sy < 0 || gx < 0 || gy < 0) return null;

  const blocked = (x0, y0, x1, y1) => {
    const p = { x: x0, y: y0 };
    const q = { x: x1, y: y1 };
    return obstacles.some((o) => hitsBox(p, q, o, margin));
  };

  // State key: ix, iy, dir (0=none, 1=H, 2=V)
  const key = (ix, iy, dir) => `${ix},${iy},${dir}`;
  const dist = new Map([[key(sx, sy, 0), 0]]);
  const prev = new Map();
  const pq = [[0, sx, sy, 0]];
  const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 2], [0, -1, 2]];

  while (pq.length) {
    let bestIdx = 0;
    for (let i = 1; i < pq.length; i++) if (pq[i][0] < pq[bestIdx][0]) bestIdx = i;
    const [f, ix, iy, dir] = pq.splice(bestIdx, 1)[0];
    const ck = key(ix, iy, dir);
    const g = dist.get(ck);
    if (f - (Math.abs(ux[ix] - b.x) + Math.abs(uy[iy] - b.y)) > g + 0.01) continue;
    if (ix === gx && iy === gy) {
      const path = [{ x: ux[ix], y: uy[iy] }];
      let cur = ck;
      while (prev.has(cur)) {
        const p = prev.get(cur);
        path.push({ x: ux[p[0]], y: uy[p[1]] });
        cur = key(p[0], p[1], p[2]);
      }
      return cleanPoints(path.reverse());
    }
    for (const [dx, dy, ndir] of dirs) {
      const nx = ix + dx;
      const ny = iy + dy;
      if (nx < 0 || nx >= ux.length || ny < 0 || ny >= uy.length) continue;
      if (blocked(ux[ix], uy[iy], ux[nx], uy[ny])) continue;
      const step = Math.abs(ux[nx] - ux[ix]) + Math.abs(uy[ny] - uy[iy]);
      const bend = dir !== 0 && dir !== ndir ? 18 : 0;
      const ng = g + step + bend;
      const nk = key(nx, ny, ndir);
      if (ng < (dist.get(nk) ?? Infinity)) {
        dist.set(nk, ng);
        prev.set(nk, [ix, iy, dir]);
        const h = Math.abs(ux[nx] - b.x) + Math.abs(uy[ny] - b.y);
        pq.push([ng + h, nx, ny, ndir]);
      }
    }
  }
  return null;
}

function escapePoint(P, margin) {
  const g = P.isBoard ? BOARD_GAP : GAP;
  let x = P.x + (P.dx || 0) * g;
  let y = P.y + (P.dy || 0) * g;
  if (P.bounds) {
    const pad = margin + 4;
    if (P.dx > 0) x = Math.max(x, P.bounds.x1 + pad);
    else if (P.dx < 0) x = Math.min(x, P.bounds.x0 - pad);
    if (P.dy > 0) y = Math.max(y, P.bounds.y1 + pad);
    else if (P.dy < 0) y = Math.min(y, P.bounds.y0 - pad);
  }
  return { x, y };
}

export function wireRoute(A, B, obstacles = [], margin = MARGIN) {
  const a = escapePoint(A, margin);
  const b = escapePoint(B, margin);
  const activeObs = obstacles.filter((o) => {
    const insideA = a.x > o.x0 - margin && a.x < o.x1 + margin && a.y > o.y0 - margin && a.y < o.y1 + margin;
    const insideB = b.x > o.x0 - margin && b.x < o.x1 + margin && b.y > o.y0 - margin && b.y < o.y1 + margin;
    return !insideA && !insideB;
  });

  const xs = [a.x, b.x, (a.x + b.x) / 2];
  const ys = [a.y, b.y, (a.y + b.y) / 2];
  for (const o of activeObs) {
    xs.push(o.x0 - margin, o.x1 + margin);
    ys.push(o.y0 - margin, o.y1 + margin);
  }

  const simple = [];
  if (same(a.x, b.x) || same(a.y, b.y)) simple.push(cleanPoints([a, b]));
  else simple.push(cleanPoints([a, { x: b.x, y: a.y }, b]), cleanPoints([a, { x: a.x, y: b.y }, b]));
  for (const x of xs) simple.push(cleanPoints([a, { x, y: a.y }, { x, y: b.y }, b]));
  for (const y of ys) simple.push(cleanPoints([a, { x: a.x, y }, { x: b.x, y }, b]));

  let pick = best(simple, activeObs, margin);
  if (pick.n > 0) {
    const complex = [pick.core];
    for (const x of xs) {
      for (const y of ys) {
        complex.push(cleanPoints([a, { x, y: a.y }, { x, y }, { x: b.x, y }, b]));
        complex.push(cleanPoints([a, { x: a.x, y }, { x, y }, { x, y: b.y }, b]));
      }
    }
    pick = best(complex, activeObs, margin);
    if (pick.n > 0) {
      const astar = gridRoute(a, b, xs, ys, activeObs, margin);
      if (astar) pick = { core: astar, n: 0 };
    }
  }
  return cleanPoints([A, ...pick.core, B]);
}

export function wirePoints(A, B, wire, obstacles = [], margin = MARGIN) {
  if (wire && Array.isArray(wire.pts) && wire.pts.length) {
    return cleanPoints([{ x: A.x, y: A.y }, ...wire.pts, { x: B.x, y: B.y }]);
  }
  return wireRoute(A, B, obstacles, margin);
}

export function roundedPath(rawPts) {
  const pts = cleanPoints(rawPts);
  if (pts.length < 2) return `M${pts[0].x} ${pts[0].y}`;
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i - 1];
    const c = pts[i];
    const n = pts[i + 1];
    const d1 = Math.hypot(c.x - p.x, c.y - p.y);
    const d2 = Math.hypot(n.x - c.x, n.y - c.y);
    const r = Math.min(CORNER, d1 / 2, d2 / 2);
    if (r < 0.5) {
      d += ` L${c.x} ${c.y}`;
      continue;
    }
    const ix = c.x - ((c.x - p.x) / d1) * r;
    const iy = c.y - ((c.y - p.y) / d1) * r;
    const ox = c.x + ((n.x - c.x) / d2) * r;
    const oy = c.y + ((n.y - c.y) / d2) * r;
    d += ` L${ix} ${iy} Q${c.x} ${c.y} ${ox} ${oy}`;
  }
  return d + ` L${pts[pts.length - 1].x} ${pts[pts.length - 1].y}`;
}

export function wirePath(A, B, obstacles = [], margin = MARGIN) {
  return roundedPath(wireRoute(A, B, obstacles, margin));
}

export function partBounds(p, defs) {
  const d = defs[p.type];
  const cx = d.w / 2;
  const cy = d.h / 2;
  const b = d.bb;
  const xs = [];
  const ys = [];
  for (const c of [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]) {
    const v = rotv(c[0] - cx, c[1] - cy, p.rot);
    xs.push(p.x + cx + v.x);
    ys.push(p.y + cy + v.y);
  }
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

function holeKey(x, y) {
  return `${Math.round(x * 50)},${Math.round(y * 50)}`;
}

export function snapToBoard(part, parts, defs) {
  if (defs[part.type].isBoard) return false;
  const byId = (id) => parts.find((p) => p.id === id) || null;
  const pins = defs[part.type].pins.map((_, i) => pinInfo({ p: part.id, i }, byId, defs));
  const own = partBounds(part, defs);
  const cx = (own.x0 + own.x1) / 2;
  const cy = (own.y0 + own.y1) / 2;
  let best = null;

  for (const board of parts) {
    if (!defs[board.type].isBoard) continue;
    const b = partBounds(board, defs);
    if (cx < b.x0 || cx > b.x1 || cy < b.y0 || cy > b.y1) continue;
    const holes = defs[board.type].pins.map((_, i) => pinInfo({ p: board.id, i }, byId, defs));
    const keys = new Set(holes.map((h) => holeKey(h.x, h.y)));
    for (let i = 0; i < pins.length; i++) {
      for (const hole of holes) {
        const dx = hole.x - pins[i].x;
        const dy = hole.y - pins[i].y;
        const move = Math.hypot(dx, dy);
        const nx = cx + dx;
        const ny = cy + dy;
        // Two socket pitches: enough to clear the breadboard's wider center gap.
        if (move > 28 || nx < b.x0 || nx > b.x1 || ny < b.y0 || ny > b.y1) continue;
        let aligned = 0;
        for (const pin of pins) if (keys.has(holeKey(pin.x + dx, pin.y + dy))) aligned += 1;
        const score = aligned * 100 - move;
        if (!best || score > best.score) best = { dx, dy, score };
      }
    }
  }
  if (!best) return false;
  part.x += best.dx;
  part.y += best.dy;
  return true;
}

export function partsOnBoard(board, parts, defs) {
  const b = partBounds(board, defs);
  return parts.filter((p) => {
    if (p === board || defs[p.type].isBoard) return false;
    const q = partBounds(p, defs);
    const x = (q.x0 + q.x1) / 2;
    const y = (q.y0 + q.y1) / 2;
    return x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
  });
}

export function partsInBox(box, parts, defs) {
  const x0 = Math.min(box.x0, box.x1);
  const x1 = Math.max(box.x0, box.x1);
  const y0 = Math.min(box.y0, box.y1);
  const y1 = Math.max(box.y0, box.y1);
  return parts.filter((p) => {
    if (defs[p.type].isBoard) return false;
    const b = partBounds(p, defs);
    return b.x1 >= x0 && b.x0 <= x1 && b.y1 >= y0 && b.y0 <= y1;
  });
}

export function toWorld(e, ws, view) {
  const r = ws.getBoundingClientRect();
  return {
    x: (e.clientX - r.left - view.x) / view.z,
    y: (e.clientY - r.top - view.y) / view.z
  };
}
