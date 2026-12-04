import { DEFS, WIRE_COLORS } from './parts/index.js';
import { esc } from './svg-utils.js';
import { partBounds, pinInfo, roundedPath, wirePath, wirePoints } from './geometry.js';
import { icon } from './icons.js';

export function createRenderer(state, dom) {
  const { ws, world, partsG, wiresG, over, canvas, statusEl, floatEl, btnRotate, btnDup, btnDel } = dom;

  function partMarkup(p) {
    const d = DEFS[p.type];
    const cx = d.w / 2;
    const cy = d.h / 2;
    const b = d.bb;
    const isSel = state.sel && state.sel.k === 'part' && state.sel.ids.includes(p.id);
    const badge = p._rev
      ? `<g class="pol-bad" transform="translate(${b[2] - 2} ${b[1] + 2}) rotate(${-(p.rot || 0)})" data-tip="Reverse polarity - swap the + and - connections.">` +
        '<circle r="6.5" fill="#e5484d" stroke="var(--panel)" stroke-width="1.5"/>' +
        '<text y="3.2" text-anchor="middle" font-size="9.5" font-weight="800" fill="#fff">!</text></g>'
      : '';
    return `<g class="part" data-id="${p.id}" transform="translate(${p.x} ${p.y}) rotate(${p.rot} ${cx} ${cy})">` +
      `<rect x="${b[0]}" y="${b[1]}" width="${b[2] - b[0]}" height="${b[3] - b[1]}" fill="transparent"/>` +
      d.art(p) + badge +
      (isSel ? `<rect class="selbox" x="${b[0] - 4}" y="${b[1] - 4}" width="${b[2] - b[0] + 8}" height="${b[3] - b[1] + 8}" rx="6" vector-effect="non-scaling-stroke"/>` : '') +
      '</g>';
  }

  function updateFloat() {
    const sel = state.sel;
    const picked = sel && sel.k === 'part' ? sel.ids.map((id) => state.partById(id)).filter(Boolean) : [];
    if (!picked.length) {
      floatEl.hidden = true;
      return;
    }
    const p = picked.length === 1 ? picked[0] : null;
    const d = p ? DEFS[p.type] : null;
    floatEl.innerHTML = `<span class="fn">${p ? d.name : `${picked.length} parts`}</span>` +
      (p && d.click ? `<button class="fbtn primary" data-fa="click" aria-label="${esc(d.act)}" title="${esc(d.act)}">${d.act}</button>` : '') +
      (p ? `<button class="fbtn" data-fa="props" aria-label="Show properties" title="Show properties">${icon('sliders')}</button>` : '') +
      `<button class="fbtn" data-fa="rotate" aria-label="Rotate" title="Rotate">${icon('arrows-spin')}</button>` +
      `<button class="fbtn" data-fa="dup" aria-label="Copy" title="Copy">${icon('copy')}</button>` +
      `<button class="fbtn danger" data-fa="del" aria-label="Delete" title="Delete">${icon('trash-can')}</button>`;
    floatEl.hidden = false;
    let b = partBounds(picked[0], DEFS);
    for (const q of picked.slice(1)) {
      const qb = partBounds(q, DEFS);
      b = { x0: Math.min(b.x0, qb.x0), y0: Math.min(b.y0, qb.y0), x1: Math.max(b.x1, qb.x1), y1: Math.max(b.y1, qb.y1) };
    }
    const r = ws.getBoundingClientRect();
    const fw = floatEl.offsetWidth || 260;
    const cx = Math.max(fw / 2 + 8, Math.min(r.width - fw / 2 - 8, state.view.x + ((b.x0 + b.x1) / 2) * state.view.z));
    const top = state.view.y + b.y0 * state.view.z - 12;
    const below = top < 56;
    floatEl.style.left = `${cx}px`;
    floatEl.style.top = `${below ? state.view.y + b.y1 * state.view.z + 12 : top}px`;
    floatEl.style.transform = below ? 'translate(-50%,0)' : 'translate(-50%,-100%)';
  }

  function applyView() {
    world.setAttribute('transform', `translate(${state.view.x} ${state.view.y}) scale(${state.view.z})`);
    const g = 24 * state.view.z;
    canvas.style.backgroundSize = `${g}px ${g}px`;
    canvas.style.backgroundPosition = `${state.view.x}px ${state.view.y}px`;
    updateFloat();
  }

  function obstacles() {
    // Boards are routing surfaces: wires must reach sockets on top of them.
    return state.parts.filter((p) => !DEFS[p.type].isBoard).map((p) => partBounds(p, DEFS));
  }

  function refreshPart(p) {
    const g = partsG.querySelector(`[data-id="${p.id}"]`);
    if (!g) return;
    const t = document.createElement('div');
    t.innerHTML = `<svg>${partMarkup(p)}</svg>`;
    const ng = t.firstChild && t.firstChild.firstChild;
    if (ng) g.parentNode.replaceChild(ng, g);
  }

  function renderWires() {
    const obs = obstacles();
    wiresG.innerHTML = state.wires.map((w, idx) => {
      const A = pinInfo(w.a, state.partById, DEFS);
      const B = pinInfo(w.b, state.partById, DEFS);
      if (!A || !B) return '';
      const d = roundedPath(wirePoints(A, B, w, obs, 4 + (idx % 4) * 5));
      const isSel = state.sel && state.sel.k === 'wire' && state.sel.id === w.id;
      return `<g class="wire" data-wid="${w.id}">` +
        (isSel ? `<path d="${d}" fill="none" stroke="#3cb6f4" stroke-opacity=".45" stroke-width="9" stroke-linecap="round"/>` : '') +
        `<path d="${d}" fill="none" stroke="#000" stroke-opacity=".4" stroke-width="5" stroke-linecap="round"/>` +
        `<path d="${d}" fill="none" stroke="${esc(w.color)}" stroke-width="3" stroke-linecap="round"/>` +
        `<circle cx="${A.x}" cy="${A.y}" r="3.2" fill="${esc(w.color)}" stroke="#000" stroke-opacity=".5"/>` +
        `<circle cx="${B.x}" cy="${B.y}" r="3.2" fill="${esc(w.color)}" stroke="#000" stroke-opacity=".5"/>` +
        `<path class="wire-hit" d="${d}" fill="none" stroke="transparent" stroke-width="14" stroke-linecap="round"/></g>`;
    }).join('');
  }

  function renderOver() {
    let s = '';
    const r = 1 / state.view.z;
    const obs = obstacles();
    if (state.drag && (state.drag.t === 'wire' || state.drag.t === 'rewire')) {
      const fromRef = state.drag.t === 'wire' ? state.drag.from : state.drag.fixed;
      const A = pinInfo(fromRef, state.partById, DEFS);
      const to = state.drag.snap || state.drag.to;
      const color = state.drag.color || WIRE_COLORS[state.wireCount % WIRE_COLORS.length];
      if (A && to) {
        s += `<path pointer-events="none" d="${wirePath(A, { x: to.x, y: to.y, dx: 0, dy: 0 }, obs)}" fill="none" stroke="${esc(color)}" stroke-width="3" stroke-dasharray="6 5" stroke-linecap="round"/>`;
      }
      if (A) s += `<circle pointer-events="none" cx="${A.x}" cy="${A.y}" r="7" fill="#3cb6f4" fill-opacity=".25" stroke="#3cb6f4" stroke-width="${1.5 * r}"/>`;
    }
    if (state.drag && state.drag.t === 'marquee') {
      const { x0, y0, x1, y1 } = state.drag;
      s += `<rect pointer-events="none" x="${Math.min(x0, x1)}" y="${Math.min(y0, y1)}" width="${Math.abs(x1 - x0)}" height="${Math.abs(y1 - y0)}" fill="#3cb6f4" fill-opacity=".12" stroke="#3cb6f4" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"/>`;
    }
    const h = state.drag && (state.drag.t === 'wire' || state.drag.t === 'rewire') ? state.drag.snap : state.hover;
    if (h) {
      if (h.pin.net && DEFS[h.part.type].isBoard) {
        const pins = DEFS[h.part.type].pins;
        for (let i = 0; i < pins.length; i++) {
          if (pins[i].net !== h.pin.net) continue;
          const q = pinInfo({ p: h.part.id, i }, state.partById, DEFS);
          if (q) s += `<circle pointer-events="none" cx="${q.x}" cy="${q.y}" r="4.5" fill="#4ade80" fill-opacity=".22" stroke="#4ade80" stroke-width="${1.1 * r}"/>`;
        }
      }
      s += `<circle pointer-events="none" cx="${h.x}" cy="${h.y}" r="7" fill="#3cb6f4" fill-opacity=".25" stroke="#3cb6f4" stroke-width="${1.5 * r}"/>`;
    }
    if (state.sel && state.sel.k === 'wire' && (!state.drag || state.drag.t === 'wirePt')) {
      const idx = state.wires.findIndex((x) => x.id === state.sel.id);
      const w = idx >= 0 ? state.wires[idx] : null;
      if (w) {
        const A = pinInfo(w.a, state.partById, DEFS);
        const B = pinInfo(w.b, state.partById, DEFS);
        if (A && B) {
          const pts = wirePoints(A, B, w, obs, 4 + (idx % 4) * 5);
          for (let i = 1; i < pts.length - 1; i++) {
            s += `<circle class="wire-pt" data-wh="${i - 1}" cx="${pts[i].x}" cy="${pts[i].y}" r="${4.2 * r}" fill="#3cb6f4" stroke="#050913" stroke-width="${1.2 * r}"/>`;
          }
          s += `<circle class="wire-end" data-wend="a" cx="${A.x}" cy="${A.y}" r="${5.2 * r}" fill="#3cb6f4" stroke="#ffffff" stroke-width="${1.4 * r}"/>`;
          s += `<circle class="wire-end" data-wend="b" cx="${B.x}" cy="${B.y}" r="${5.2 * r}" fill="#3cb6f4" stroke="#ffffff" stroke-width="${1.4 * r}"/>`;
        }
      }
    }
    over.innerHTML = s;
  }

  function renderStatus() {
    if (state.drag && state.drag.t === 'rewire') {
      const h = state.drag.snap;
      statusEl.innerHTML = h
        ? `${DEFS[h.part.type].name} &middot; <b>${esc(h.pin.n)}</b> &mdash; release to reconnect`
        : 'Drag to a pin to reconnect, or release on empty canvas to disconnect';
      return;
    }
    if (state.drag && state.drag.t === 'wirePt') {
      statusEl.textContent = 'Drag to adjust wire bend · double-click a handle to remove it';
      return;
    }
    const h = state.drag && state.drag.t === 'wire' ? state.drag.snap : state.hover;
    if (h) {
      statusEl.innerHTML = `${DEFS[h.part.type].name} &middot; <b>${esc(h.pin.n)}</b>${state.drag && state.drag.t === 'wire' ? ' &mdash; release to connect' : ' &mdash; drag to start a wire'}`;
    } else if (state.hoverPart && state.partById(state.hoverPart)) {
      const hd = DEFS[state.partById(state.hoverPart).type];
      statusEl.innerHTML = `${hd.name} &middot; ${hd.click ? `<b>click</b> to ${hd.hint}` : (hd.press ? '<b>hold</b> to press it' : '<b>click</b> to select')} &middot; drag to move`;
    } else if (state.sel && state.sel.k === 'part' && state.sel.ids.length > 1) {
      statusEl.textContent = `${state.sel.ids.length} parts selected · drag any of them to move the group`;
    } else {
      statusEl.textContent = `${state.parts.length} parts · ${state.wires.length} wires · ${Math.round(state.view.z * 100)}%`;
    }
  }

  function updateTools() {
    const hasParts = !!(state.sel && state.sel.k === 'part' && state.sel.ids.length);
    btnRotate.disabled = !hasParts;
    btnDup.disabled = !hasParts;
    btnDel.disabled = !state.sel;
  }

  function render() {
    applyView();
    const boards = state.parts.filter((p) => DEFS[p.type].isBoard);
    const others = state.parts.filter((p) => !DEFS[p.type].isBoard);
    partsG.innerHTML = [...boards, ...others].map(partMarkup).join('');
    renderWires();
    renderOver();
    renderStatus();
    updateTools();
  }

  return { applyView, refreshPart, renderWires, renderOver, renderStatus, updateFloat, updateTools, render };
}
