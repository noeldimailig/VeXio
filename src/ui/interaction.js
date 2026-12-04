import { DEFS, WIRE_COLORS } from './parts/index.js';
import { nearestPin, partBounds, partsInBox, partsOnBoard, pinInfo, snapToBoard, toWorld, wirePoints } from './geometry.js';
import { pinHelp } from './pin-help.js';
import { hideTip, showTip } from './tooltip.js';
import { esc } from './svg-utils.js';

export function bindInteraction({ state, dom, renderer, actions }) {
  const { ws, partsG, floatEl } = dom;
  const ptrs = new Map();
  let pinch = null;
  let spaceHeld = false;
  let tipKey = '';

  function pinTip(hit, x, y) {
    const key = `${hit.p}:${hit.i}`;
    if (key === tipKey) return;
    tipKey = key;
    const help = pinHelp(hit.part.type, DEFS[hit.part.type], hit.pin);
    showTip(`<span class="tip-title">${esc(help.title)}</span><span class="tip-body">${esc(help.text)}</span><span class="tip-meta">${esc(hit.pin.n)} &middot; drag to start a wire</span>`, x, y);
  }

  function partTip(id, x, y) {
    const key = `p:${id}`;
    if (key === tipKey) return;
    const p = state.partById(id);
    if (!p) return;
    tipKey = key;
    const d = DEFS[p.type];
    showTip(`<span class="tip-title">${esc(d.name)}</span><span class="tip-body">${esc(d.desc)}</span><span class="tip-meta">Click to select and see details</span>`, x, y);
  }

  function clearTip() {
    if (!tipKey) return;
    tipKey = '';
    hideTip();
  }

  function wireObs() {
    return state.parts.filter((p) => !DEFS[p.type].isBoard).map((p) => partBounds(p, DEFS));
  }

  function materializeWirePts(w) {
    if (Array.isArray(w.pts) && w.pts.length) return;
    const idx = state.wires.indexOf(w);
    const A = pinInfo(w.a, state.partById, DEFS);
    const B = pinInfo(w.b, state.partById, DEFS);
    if (!A || !B) { w.pts = []; return; }
    const full = wirePoints(A, B, null, wireObs(), 4 + (Math.max(0, idx) % 4) * 5);
    w.pts = full.slice(1, -1).map((pt) => ({ x: pt.x, y: pt.y }));
  }

  function snapAxis(pt, neighbors, tol) {
    let { x, y } = pt;
    for (const n of neighbors) {
      if (!n) continue;
      if (Math.abs(x - n.x) < tol) x = n.x;
      if (Math.abs(y - n.y) < tol) y = n.y;
    }
    return { x, y };
  }

  ws.addEventListener('pointerdown', (e) => {
    clearTip();
    const mouse = e.pointerType === 'mouse';
    if (mouse && e.button !== 0 && e.button !== 1) return;
    if (mouse && e.button === 1) e.preventDefault();
    const r = ws.getBoundingClientRect();
    ptrs.set(e.pointerId, { x: e.clientX - r.left, y: e.clientY - r.top });
    try { ws.setPointerCapture(e.pointerId); } catch { /* ignore */ }

    if (ptrs.size === 2) {
      const a = Array.from(ptrs.values());
      pinch = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), cx: (a[0].x + a[1].x) / 2, cy: (a[0].y + a[1].y) / 2 };
      state.drag = null;
      renderer.renderOver();
      return;
    }

    if (mouse && (e.button === 1 || spaceHeld)) {
      state.drag = { t: 'pan', sx: e.clientX, sy: e.clientY, ox: state.view.x, oy: state.view.y, btn: e.button, moved: false };
      return;
    }

    const w = toWorld(e, ws, state.view);
    const endEl = e.target.closest && e.target.closest('.wire-end');
    const ptEl = e.target.closest && e.target.closest('.wire-pt');
    if ((endEl || ptEl) && state.sel && state.sel.k === 'wire') {
      const wire = state.wires.find((x) => x.id === state.sel.id);
      if (wire) {
        if (endEl) {
          const end = endEl.getAttribute('data-wend');
          const fixed = end === 'a' ? wire.b : wire.a;
          state.drag = { t: 'rewire', wid: wire.id, end, fixed, color: wire.color, to: w, snap: null };
          renderer.renderOver();
          renderer.renderStatus();
          return;
        }
        if (ptEl) {
          materializeWirePts(wire);
          const idx = Number(ptEl.getAttribute('data-wh'));
          state.drag = { t: 'wirePt', wid: wire.id, idx, moved: false, sx: e.clientX, sy: e.clientY };
          renderer.renderStatus();
          return;
        }
      }
    }

    const wEl = e.target.closest && e.target.closest('.wire');
    const pEl = e.target.closest && e.target.closest('.part');
    const p = pEl ? state.partById(pEl.getAttribute('data-id')) : null;

    // Shift-drag always draws a selection box; a Shift-click without movement toggles the part under it.
    if (mouse && e.shiftKey) {
      let startBoard = null;
      for (const q of state.parts) {
        if (!DEFS[q.type].isBoard) continue;
        const b = partBounds(q, DEFS);
        if (w.x >= b.x0 && w.x <= b.x1 && w.y >= b.y0 && w.y <= b.y1) { startBoard = q.id; break; }
      }
      state.drag = {
        t: 'marquee', x0: w.x, y0: w.y, x1: w.x, y1: w.y, startBoard,
        startPart: p && !DEFS[p.type].isBoard ? p.id : null,
        sx: e.clientX, sy: e.clientY, moved: false
      };
      return;
    }

    const rad = (e.pointerType === 'mouse' ? 8 : 12) / state.view.z;
    let hit = nearestPin(w, rad, state.parts, state.partById, DEFS);
    if (p) {
      if (DEFS[p.type].isBoard) {
        // Board sockets need a tight hit area, otherwise every click starts a wire and the board can't be grabbed.
        hit = nearestPin(w, Math.min(6, 4 / state.view.z), [p], state.partById, DEFS);
      } else {
        hit = nearestPin(w, rad, [p], state.partById, DEFS) || hit;
      }
    }
    // A part placed on a board must stay draggable even when its body covers board sockets.
    if (hit && !(p && !DEFS[p.type].isBoard && hit.p !== p.id)) {
      state.drag = { t: 'wire', from: { p: hit.p, i: hit.i }, to: w, snap: hit, sx: e.clientX, sy: e.clientY, moved: false };
      if (state.sel) actions.select(null);
      renderer.renderOver();
      renderer.renderStatus();
      return;
    }

    if (wEl) {
      const wid = wEl.getAttribute('data-wid');
      if (state.sel?.k === 'wire' && state.sel.id === wid) {
        const wr = state.wires.find((x) => x.id === wid);
        if (wr) {
          state.drag = { t: 'wireSeg', wid, sx: e.clientX, sy: e.clientY, startW: w };
          return;
        }
      }
      actions.select({ k: 'wire', id: wid });
      return;
    }
    if (p) {
      const cur = state.sel;
      const already = cur && cur.k === 'part' && cur.ids.includes(p.id);
      if (e.ctrlKey || e.metaKey) {
        const ids = already ? cur.ids.filter((id) => id !== p.id) : [...(cur && cur.k === 'part' ? cur.ids : []), p.id];
        actions.select(ids.length ? { k: 'part', ids } : null);
        return;
      }
      if (!already) actions.select({ k: 'part', ids: [p.id] });
      const ids = state.sel.k === 'part' ? state.sel.ids : [p.id];
      // Raise the whole selection in paint order, then include any parts sitting on a selected board.
      const picked = ids.map((id) => state.partById(id)).filter(Boolean);
      for (const q of picked) {
        state.parts.splice(state.parts.indexOf(q), 1);
        state.parts.push(q);
      }
      const targets = new Set(ids);
      for (const q of picked) {
        if (!DEFS[q.type].isBoard) continue;
        for (const kid of partsOnBoard(q, state.parts, DEFS)) targets.add(kid.id);
      }
      const orig = new Map();
      for (const id of targets) {
        const q = state.partById(id);
        if (q) orig.set(id, { x: q.x, y: q.y });
      }
      const wireOrig = new Map();
      for (const wr of state.wires) {
        if (Array.isArray(wr.pts) && wr.pts.length && orig.has(wr.a.p) && orig.has(wr.b.p)) {
          wireOrig.set(wr.id, wr.pts.map((pt) => ({ x: pt.x, y: pt.y })));
        }
      }
      state.drag = {
        t: 'move', id: p.id, dx: w.x - p.x, dy: w.y - p.y, anchor: { x: p.x, y: p.y },
        orig, wireOrig, moved: false, sx: e.clientX, sy: e.clientY
      };
      if (DEFS[p.type].press) p.pressed = true;
      return;
    }
    state.drag = { t: 'pan', sx: e.clientX, sy: e.clientY, ox: state.view.x, oy: state.view.y, btn: e.button, moved: false };
  });

  ws.addEventListener('pointermove', (e) => {
    const r = ws.getBoundingClientRect();
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX - r.left, y: e.clientY - r.top });

    if (pinch && ptrs.size === 2) {
      const a = Array.from(ptrs.values());
      const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      const cx = (a[0].x + a[1].x) / 2;
      const cy = (a[0].y + a[1].y) / 2;
      if (pinch.d > 0) actions.zoomAt(d / pinch.d, cx, cy);
      state.view.x += cx - pinch.cx;
      state.view.y += cy - pinch.cy;
      pinch = { d, cx, cy };
      renderer.applyView();
      return;
    }

    const w = toWorld(e, ws, state.view);
    if (state.drag) {
      if (state.drag.t === 'move') {
        const p = state.partById(state.drag.id);
        if (!p) {
          state.drag = null;
          return;
        }
        if (!state.drag.moved && Math.hypot(e.clientX - state.drag.sx, e.clientY - state.drag.sy) < 4) return;
        state.drag.moved = true;
        if (p.pressed) {
          p.pressed = false;
          renderer.refreshPart(p);
        }
        const ddx = w.x - state.drag.dx - state.drag.anchor.x;
        const ddy = w.y - state.drag.dy - state.drag.anchor.y;
        for (const [id, o] of state.drag.orig) {
          const q = state.partById(id);
          if (!q) continue;
          q.x = o.x + ddx;
          q.y = o.y + ddy;
          const qd = DEFS[q.type];
          const qg = partsG.querySelector(`[data-id="${id}"]`);
          if (qg) qg.setAttribute('transform', `translate(${q.x} ${q.y}) rotate(${q.rot} ${qd.w / 2} ${qd.h / 2})`);
        }
        if (state.drag.wireOrig) {
          for (const [wid, pts] of state.drag.wireOrig) {
            const wr = state.wires.find((x) => x.id === wid);
            if (wr) wr.pts = pts.map((pt) => ({ x: pt.x + ddx, y: pt.y + ddy }));
          }
        }
        renderer.updateFloat();
        renderer.renderWires();
      } else if (state.drag.t === 'wireSeg') {
        if (Math.hypot(e.clientX - state.drag.sx, e.clientY - state.drag.sy) < 4) return;
        const wr = state.wires.find((x) => x.id === state.drag.wid);
        if (!wr) { state.drag = null; return; }
        materializeWirePts(wr);
        const A = pinInfo(wr.a, state.partById, DEFS);
        const B = pinInfo(wr.b, state.partById, DEFS);
        const poly = [{ x: A.x, y: A.y }, ...wr.pts, { x: B.x, y: B.y }];
        let bestIdx = 0;
        let bestDist = Infinity;
        const sw = state.drag.startW;
        for (let i = 0; i < poly.length - 1; i++) {
          const a = poly[i], b = poly[i + 1];
          const dx = b.x - a.x, dy = b.y - a.y;
          const len2 = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((sw.x - a.x) * dx + (sw.y - a.y) * dy) / len2));
          const d = Math.hypot(sw.x - (a.x + t * dx), sw.y - (a.y + t * dy));
          if (d < bestDist) { bestDist = d; bestIdx = i; }
        }
        wr.pts.splice(bestIdx, 0, { x: w.x, y: w.y });
        state.drag = { t: 'wirePt', wid: wr.id, idx: bestIdx, moved: true, sx: state.drag.sx, sy: state.drag.sy };
        renderer.renderWires();
        renderer.renderOver();
        renderer.renderStatus();
      } else if (state.drag.t === 'wirePt') {
        const wr = state.wires.find((x) => x.id === state.drag.wid);
        if (!wr || !wr.pts || !wr.pts[state.drag.idx]) { state.drag = null; return; }
        if (!state.drag.moved && Math.hypot(e.clientX - state.drag.sx, e.clientY - state.drag.sy) < 3) return;
        state.drag.moved = true;
        const A = pinInfo(wr.a, state.partById, DEFS);
        const B = pinInfo(wr.b, state.partById, DEFS);
        const prev = state.drag.idx > 0 ? wr.pts[state.drag.idx - 1] : A;
        const next = state.drag.idx + 1 < wr.pts.length ? wr.pts[state.drag.idx + 1] : B;
        wr.pts[state.drag.idx] = snapAxis(w, [prev, next], 6 / state.view.z);
        renderer.renderWires();
        renderer.renderOver();
      } else if (state.drag.t === 'rewire') {
        state.drag.to = w;
        state.drag.snap = nearestPin(w, 10 / state.view.z, state.parts, state.partById, DEFS);
        if (state.drag.snap) pinTip(state.drag.snap, e.clientX, e.clientY);
        else clearTip();
        renderer.renderOver();
        renderer.renderStatus();
      } else if (state.drag.t === 'marquee') {
        if (!state.drag.moved && Math.hypot(e.clientX - state.drag.sx, e.clientY - state.drag.sy) > 3) state.drag.moved = true;
        state.drag.x1 = w.x;
        state.drag.y1 = w.y;
        renderer.renderOver();
      } else if (state.drag.t === 'wire') {
        if (Math.hypot(e.clientX - state.drag.sx, e.clientY - state.drag.sy) > 4) state.drag.moved = true;
        state.drag.to = w;
        state.drag.snap = nearestPin(w, 10 / state.view.z, state.parts, state.partById, DEFS);
        if (state.drag.snap) pinTip(state.drag.snap, e.clientX, e.clientY);
        else clearTip();
        renderer.renderOver();
        renderer.renderStatus();
      } else if (state.drag.t === 'pan') {
        const dx = e.clientX - state.drag.sx;
        const dy = e.clientY - state.drag.sy;
        if (Math.hypot(dx, dy) > 3) state.drag.moved = true;
        state.view.x = state.drag.ox + dx;
        state.view.y = state.drag.oy + dy;
        renderer.applyView();
        renderer.renderStatus();
      }
    } else if (e.pointerType === 'mouse') {
      const h = nearestPin(w, 9 / state.view.z, state.parts, state.partById, DEFS);
      const pe = e.target.closest && e.target.closest('.part');
      const hp = h ? null : (pe ? pe.getAttribute('data-id') : null);
      if ((h && h.p + h.i) !== (state.hover && state.hover.p + state.hover.i) || hp !== state.hoverPart) {
        state.hover = h;
        state.hoverPart = hp;
        renderer.renderOver();
        renderer.renderStatus();
        if (h) pinTip(h, e.clientX, e.clientY);
        else if (hp) partTip(hp, e.clientX, e.clientY);
        else clearTip();
      }
    }
  });

  ws.addEventListener('pointerleave', clearTip);

  function endPointer(e) {
    clearTip();
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (!state.drag) return;

    if (state.drag.t === 'rewire' && e.type === 'pointerup') {
      const { wid, end, fixed } = state.drag;
      const t = nearestPin(toWorld(e, ws, state.view), 10 / state.view.z, state.parts, state.partById, DEFS);
      const wire = state.wires.find((x) => x.id === wid);
      state.drag = null;
      if (wire) {
        if (t && !(t.p === fixed.p && t.i === fixed.i)) {
          const dupe = state.wires.some((w) => w.id !== wid && (
            (w.a.p === fixed.p && w.a.i === fixed.i && w.b.p === t.p && w.b.i === t.i) ||
            (w.b.p === fixed.p && w.b.i === fixed.i && w.a.p === t.p && w.a.i === t.i)
          ));
          if (!dupe) {
            wire[end] = { p: t.p, i: t.i };
            actions.select({ k: 'wire', id: wire.id });
            actions.save();
            actions.log('Wire reconnected', 'sys');
            return;
          }
        } else if (!t) {
          state.wires = state.wires.filter((w) => w.id !== wid);
          actions.select(null);
          actions.save();
          actions.log('Wire disconnected', 'sys');
          return;
        }
      }
      renderer.render();
      return;
    }

    if (state.drag.t === 'wireSeg') {
      state.drag = null;
      return;
    }

    if (state.drag.t === 'wirePt') {
      const movedPt = state.drag.moved;
      state.drag = null;
      renderer.renderOver();
      renderer.renderStatus();
      if (movedPt) actions.save();
      return;
    }

    if (state.drag.t === 'wire' && e.type === 'pointerup') {
      const t = nearestPin(toWorld(e, ws, state.view), 10 / state.view.z, state.parts, state.partById, DEFS);
      const f = state.drag.from;
      if (t && !(t.p === f.p && t.i === f.i)) {
        const dupe = state.wires.some((w) =>
          (w.a.p === f.p && w.a.i === f.i && w.b.p === t.p && w.b.i === t.i) ||
          (w.b.p === f.p && w.b.i === f.i && w.a.p === t.p && w.a.i === t.i)
        );
        if (!dupe) {
          const nw = {
            id: state.uid(),
            a: { p: f.p, i: f.i },
            b: { p: t.p, i: t.i },
            color: WIRE_COLORS[state.wireCount % WIRE_COLORS.length]
          };
          state.wireCount += 1;
          state.wires.push(nw);
          state.drag = null;
          actions.select({ k: 'wire', id: nw.id });
          actions.save();
          actions.log('Wire connected', 'sys');
          return;
        }
      }
      // A plain click on a board socket selects the board instead of doing nothing.
      if (!state.drag.moved) {
        const fromPart = state.partById(f.p);
        if (fromPart && DEFS[fromPart.type].isBoard) {
          state.drag = null;
          actions.select({ k: 'part', ids: [fromPart.id] });
          return;
        }
      }
    }

    const drag = state.drag;
    if (drag.t === 'marquee') {
      state.drag = null;
      if (e.type === 'pointerup') {
        const cur = state.sel && state.sel.k === 'part' ? state.sel.ids : [];
        // A Shift-click on a part or board toggles it instead of starting an empty box.
        const toggleId = drag.startPart || drag.startBoard;
        if (!drag.moved && toggleId) {
          const ids = cur.includes(toggleId) ? cur.filter((id) => id !== toggleId) : [...cur, toggleId];
          actions.select(ids.length ? { k: 'part', ids } : null);
          return;
        }
        let ids = partsInBox(drag, state.parts, DEFS).map((p) => p.id);
        if (drag.startBoard) ids = [drag.startBoard, ...ids];
        ids = [...new Set([...cur, ...ids])];
        actions.select(ids.length ? { k: 'part', ids } : null);
      } else {
        renderer.renderOver();
        renderer.renderStatus();
      }
      return;
    }

    let clicked = null;
    let snapped = false;
    if (drag.t === 'move') {
      const cp = state.partById(drag.id);
      if (cp) {
        if (cp.pressed) {
          cp.pressed = false;
          renderer.refreshPart(cp);
        }
        if (drag.moved && e.type === 'pointerup') {
          const before = { x: cp.x, y: cp.y };
          snapped = snapToBoard(cp, state.parts, DEFS);
          if (snapped) {
            // Snap the grabbed part, then shift the rest of the group by the same amount.
            const ddx = cp.x - before.x;
            const ddy = cp.y - before.y;
            for (const id of drag.orig.keys()) {
              if (id === cp.id) continue;
              const q = state.partById(id);
              if (!q) continue;
              q.x += ddx;
              q.y += ddy;
            }
          }
        }
        if (!drag.moved && e.type === 'pointerup') clicked = cp;
      }
    }

    const moved = (drag.t === 'move' && drag.moved) || (drag.t === 'pan' && drag.moved);
    state.drag = null;
    if (drag.t === 'pan' && !drag.moved && drag.btn === 0 && e.type === 'pointerup' && state.sel) {
      actions.select(null);
      return;
    }
    if (clicked && DEFS[clicked.type].click) {
      actions.clickPart(clicked);
      return;
    }
    if (snapped) renderer.render();
    else {
      renderer.renderOver();
      renderer.renderStatus();
      renderer.updateFloat();
    }
    if (moved) actions.save();
  }

  ws.addEventListener('pointerup', endPointer);
  ws.addEventListener('pointercancel', endPointer);
  ws.addEventListener('dblclick', (e) => {
    const ptEl = e.target.closest && e.target.closest('.wire-pt');
    if (ptEl && state.sel?.k === 'wire') {
      const wr = state.wires.find((x) => x.id === state.sel.id);
      const idx = Number(ptEl.getAttribute('data-wh'));
      if (wr && Array.isArray(wr.pts) && idx >= 0 && idx < wr.pts.length) {
        wr.pts.splice(idx, 1);
        if (!wr.pts.length) delete wr.pts;
        renderer.render();
        actions.save();
      }
      return;
    }
    const wEl = e.target.closest && e.target.closest('.wire');
    if (wEl) {
      const wr = state.wires.find((x) => x.id === wEl.getAttribute('data-wid'));
      if (!wr) return;
      materializeWirePts(wr);
      const pt = toWorld(e, ws, state.view);
      const A = pinInfo(wr.a, state.partById, DEFS);
      const B = pinInfo(wr.b, state.partById, DEFS);
      const poly = [{ x: A.x, y: A.y }, ...wr.pts, { x: B.x, y: B.y }];
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < poly.length - 1; i++) {
        const a = poly[i], b = poly[i + 1];
        const dx = b.x - a.x, dy = b.y - a.y;
        const len2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / len2));
        const d = Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
        if (d < bestDist) { bestDist = d; bestIdx = i; }
      }
      wr.pts.splice(bestIdx, 0, pt);
      actions.select({ k: 'wire', id: wr.id });
      actions.save();
    }
  });
  ws.addEventListener('pointerleave', () => {
    if ((state.hover || state.hoverPart) && !state.drag) {
      state.hover = null;
      state.hoverPart = null;
      renderer.renderOver();
      renderer.renderStatus();
    }
  });

  // Middle-button pan: suppress the browser's autoscroll on mousedown.
  ws.addEventListener('mousedown', (e) => {
    if (e.button === 1) e.preventDefault();
  });

  ws.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = ws.getBoundingClientRect();
    actions.zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    actions.save();
  }, { passive: false });

  floatEl.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !state.sel || state.sel.k !== 'part') return;
    const a = b.getAttribute('data-fa');
    if (a === 'rotate') actions.rotateSel();
    else if (a === 'dup') actions.dupSel();
    else if (a === 'del') actions.delSel();
    else if (a === 'props') actions.showInspector();
    else if (a === 'click') {
      const p = state.partById(state.sel.ids[0]);
      if (p && DEFS[p.type].click) actions.clickPart(p);
    }
  });

  document.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    const typing = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' ||
      Boolean(e.target && (e.target.isContentEditable || (e.target.closest && e.target.closest('.monaco-editor'))));
    if (e.code === 'Space' && !typing) {
      spaceHeld = true;
      e.preventDefault();
    }
    if (typing) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') {
      e.preventDefault();
      if (e.shiftKey) actions.redo();
      else actions.undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && k === 'y') {
      e.preventDefault();
      actions.redo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && k === 'a') {
      e.preventDefault();
      actions.select(state.parts.length ? { k: 'part', ids: state.parts.map((p) => p.id) } : null);
      return;
    }
    if (e.ctrlKey || e.metaKey) return;
    if (k === 'r') actions.rotateSel();
    else if (k === 'd') actions.dupSel();
    else if (k === 'delete' || k === 'backspace') {
      actions.delSel();
      e.preventDefault();
    } else if (k === 'escape') actions.select(null);
    else if (k === '[') actions.togglePanel('left');
    else if (k === ']') actions.togglePanel('right');
  });
  document.addEventListener('keyup', (e) => {
    if (e.code === 'Space') spaceHeld = false;
  });
  window.addEventListener('blur', () => {
    spaceHeld = false;
  });
}
