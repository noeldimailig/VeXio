import { DEFS } from './parts/index.js';
import { partBounds, snapToBoard } from './geometry.js';
import { createRenderer } from './renderer.js';
import { createStorage, sanitizeScene } from './storage.js';
import { createPanels } from './panels.js';
import { bindInteraction } from './interaction.js';
import { createHistory } from './history.js';

const $ = (id) => document.getElementById(id);

const dom = {
  appEl: $('app'),
  ws: $('ws'),
  world: $('world'),
  partsG: $('partsG'),
  wiresG: $('wiresG'),
  over: $('over'),
  canvas: $('canvas'),
  statusEl: $('status'),
  floatEl: $('float'),
  paletteEl: $('palette'),
  propsEl: $('props'),
  inspectorEl: $('inspector'),
  inspectorTitleEl: $('inspectorTitle'),
  inspectorCloseEl: $('inspectorClose'),
  syncBadgeEl: $('syncBadge'),
  btnUndo: $('tUndo'),
  btnRedo: $('tRedo'),
  btnRotate: $('tRotate'),
  btnDup: $('tDup'),
  btnDel: $('tDel'),
  resLeft: $('resLeft'),
  resRight: $('resRight'),
  collapseLeft: $('collapseLeft'),
  collapseRight: $('collapseRight'),
  reopenLeft: $('reopenLeft'),
  reopenRight: $('reopenRight'),
  toggleLeft: $('tToggleLeft'),
  toggleRight: $('tToggleRight')
};

const state = {
  parts: [],
  wires: [],
  view: { x: 0, y: 0, z: 1 },
  nextId: 0,
  wireCount: 0,
  sel: null,
  hover: null,
  hoverPart: null,
  drag: null,
  uid() {
    state.nextId += 1;
    return `p${state.nextId}`;
  },
  partById(id) {
    return state.parts.find((p) => p.id === id) || null;
  }
};

const history = createHistory();

function sceneSnapshot() {
  return {
    parts: state.parts,
    wires: state.wires,
    nextId: state.nextId,
    wireCount: state.wireCount
  };
}

function updateHistoryButtons() {
  dom.btnUndo.disabled = !history.canUndo();
  dom.btnRedo.disabled = !history.canRedo();
}

function addPart(type, x, y, props, rot = 0) {
  const p = {
    id: state.uid(),
    type,
    x,
    y,
    rot,
    pressed: false,
    props: props ? structuredClone(props) : structuredClone(DEFS[type].props)
  };
  state.parts.push(p);
  snapToBoard(p, state.parts, DEFS);
  return p;
}

function defaultScene() {
  state.parts = [];
  state.wires = [];
  state.nextId = 0;
  state.sel = null;
  state.wireCount = 0;
  addPart('lcd', 158, 80);
  addPart('oled', 630, 105);
  addPart('led', 62, 305);
  addPart('uno', 287, 290);
}

function applySceneData(data) {
  state.parts = data.parts;
  state.wires = data.wires;
  state.nextId = data.nextId;
  state.wireCount = data.wireCount;
  if (data.view) state.view = data.view;
  state.sel = null;
  state._topo = (state._topo || 0) + 1;
  for (const p of state.parts) snapToBoard(p, state.parts, DEFS);
  history.reset(sceneSnapshot());
}

const storage = createStorage(DEFS, (mode, text) => {
  dom.syncBadgeEl.textContent = text;
  dom.syncBadgeEl.dataset.mode = mode;
});

const renderer = createRenderer(state, dom);

function save(op) {
  state._topo = (state._topo || 0) + 1;
  if (panels) panels.refreshPolarity();
  history.record(sceneSnapshot(), op);
  storage.saveScene({ ...sceneSnapshot(), view: state.view });
  updateHistoryButtons();
}

let panels;

function restore(snap) {
  state.parts = snap.parts;
  state.wires = snap.wires;
  state.nextId = snap.nextId;
  state.wireCount = snap.wireCount;
  state.sel = null;
  state.drag = null;
  state._topo = (state._topo || 0) + 1;
  panels.buildProps();
  renderer.render();
  storage.saveScene({ ...snap, view: state.view });
  updateHistoryButtons();
}

const actions = {
  save,
  undo() {
    const snap = history.undo();
    if (snap) restore(snap);
  },
  redo() {
    const snap = history.redo();
    if (snap) restore(snap);
  },
  showInspector() {
    panels.showInspector();
  },
  log(text, cls) {
    panels.log(text, cls);
  },
  select(s) {
    state.sel = s;
    panels.buildProps();
    renderer.render();
  },
  rotateSel() {
    if (!state.sel || state.sel.k !== 'part') return;
    for (const id of state.sel.ids) {
      const p = state.partById(id);
      if (!p) continue;
      p.rot = (p.rot + 90) % 360;
      snapToBoard(p, state.parts, DEFS);
    }
    renderer.render();
    save();
  },
  dupSel() {
    if (!state.sel || state.sel.k !== 'part') return;
    const made = [];
    for (const id of state.sel.ids) {
      const p = state.partById(id);
      if (p) made.push(addPart(p.type, p.x + 28, p.y + 28, p.props, p.rot).id);
    }
    actions.select(made.length ? { k: 'part', ids: made } : null);
    save();
  },
  delSel() {
    if (!state.sel) return;
    if (state.sel.k === 'part') {
      const ids = new Set(state.sel.ids);
      state.parts = state.parts.filter((p) => !ids.has(p.id));
      state.wires = state.wires.filter((w) => !ids.has(w.a.p) && !ids.has(w.b.p));
    } else {
      state.wires = state.wires.filter((w) => w.id !== state.sel.id);
    }
    actions.select(null);
    save();
  },
  addPartAtCenter(type) {
    const d = DEFS[type];
    const r = dom.ws.getBoundingClientRect();
    const cx = (r.width / 2 - state.view.x) / state.view.z;
    const cy = (r.height / 2 - state.view.y) / state.view.z;
    const off = (state.parts.length % 5) * 18;
    const p = addPart(type, cx - d.w / 2 + off, cy - d.h / 2 + off);
    actions.select({ k: 'part', ids: [p.id] });
    save();
  },
  clickPart(p) {
    DEFS[p.type].click(p);
    panels.buildProps();
    renderer.render();
    save();
  },
  updatePartProp(partId, key, value) {
    const p = state.partById(partId);
    if (!p) return;
    p.props[key] = value;
    renderer.render();
    save(`prop:${partId}:${key}`);
  },
  setWireColor(wireId, color) {
    const w = state.wires.find((x) => x.id === wireId);
    if (!w) return;
    w.color = color;
    panels.buildProps();
    renderer.render();
    save(`wire:${wireId}:color`);
  },
  zoomAt(f, px, py) {
    const nz = Math.max(0.15, Math.min(4, state.view.z * f));
    const ratio = nz / state.view.z;
    state.view.x = px - (px - state.view.x) * ratio;
    state.view.y = py - (py - state.view.y) * ratio;
    state.view.z = nz;
    renderer.applyView();
    renderer.renderOver();
    renderer.renderStatus();
  },
  fit() {
    const r = dom.ws.getBoundingClientRect();
    if (!state.parts.length || r.width < 10) return;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of state.parts) {
      const b = partBounds(p, DEFS);
      x0 = Math.min(x0, b.x0);
      y0 = Math.min(y0, b.y0);
      x1 = Math.max(x1, b.x1);
      y1 = Math.max(y1, b.y1);
    }
    const bw = x1 - x0;
    const bh = y1 - y0;
    const z = Math.min((r.width - 48) / bw, (r.height - 60) / bh, 1.6);
    state.view.z = z;
    state.view.x = (r.width - bw * z) / 2 - x0 * z;
    state.view.y = (r.height - bh * z) / 2 - y0 * z;
    renderer.applyView();
    renderer.renderOver();
    renderer.renderStatus();
    save();
  },
  togglePanel(side) {
    panels.togglePanel(side);
  }
};

panels = createPanels({
  state,
  dom,
  storage,
  actions,
  renderer,
  onLayoutChange() {
    renderer.updateFloat();
    renderer.renderStatus();
  }
});

bindInteraction({ state, dom, renderer, actions });

dom.btnUndo.addEventListener('click', actions.undo);
dom.btnRedo.addEventListener('click', actions.redo);
dom.btnRotate.addEventListener('click', actions.rotateSel);
dom.btnDup.addEventListener('click', actions.dupSel);
dom.btnDel.addEventListener('click', actions.delSel);
$('tZoomIn').addEventListener('click', () => {
  const r = dom.ws.getBoundingClientRect();
  actions.zoomAt(1.25, r.width / 2, r.height / 2);
  save();
});
$('tZoomOut').addEventListener('click', () => {
  const r = dom.ws.getBoundingClientRect();
  actions.zoomAt(0.8, r.width / 2, r.height / 2);
  save();
});
$('tFit').addEventListener('click', actions.fit);

let resetTimer = null;
$('tReset').addEventListener('click', () => {
  const b = $('tReset');
  if (!resetTimer) {
    b.textContent = 'Click again to reset';
    resetTimer = setTimeout(() => {
      b.textContent = 'Reset scene';
      resetTimer = null;
    }, 3000);
    return;
  }
  clearTimeout(resetTimer);
  resetTimer = null;
  b.textContent = 'Reset scene';
  defaultScene();
  panels.buildProps();
  renderer.render();
  actions.fit();
});

setInterval(() => {
  state.parts.forEach((p) => {
    if (p.type === 'seg4' && p.props.live) renderer.refreshPart(p);
  });
}, 1000);

if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => {
    renderer.updateFloat();
    renderer.renderStatus();
  }).observe(dom.canvas);
}

window.addEventListener('resize', () => {
  panels.applyLayout();
  renderer.renderStatus();
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch((err) => {
    console.error('Service worker registration failed:', err);
  });
}

/* ---------- Workspace lifecycle ---------- */
let mounted = false;
let activeScope = null;
let currentSession = null;

function safeScene(scene) {
  return sanitizeScene(scene, DEFS);
}

const workspaceApi = {
  setSketch(code) {
    panels.setSketch(String(code ?? ''));
  },
  getSketch() {
    return panels.getSketch();
  },
  setScene(scene) {
    const clean = safeScene(scene);
    if (clean) {
      if (!clean.view) clean.view = { x: 0, y: 0, z: 1 };
      applySceneData(clean);
      panels.buildProps();
      renderer.render();
      updateHistoryButtons();
      if (!scene || !scene.view) requestAnimationFrame(() => actions.fit());
    }
  },
  getScene() {
    return { ...sceneSnapshot(), view: { ...state.view }, updatedAt: Date.now() };
  },
  setReadOnly(readOnly) {
    panels.setReadOnly(!!readOnly);
  },
  stopSimulation() {
    panels.stopSimulation();
  },
  refreshLayout() {
    panels.applyLayout();
    renderer.updateFloat();
    renderer.renderStatus();
  }
};

async function bootScene() {
  panels.buildPalette();
  const local = storage.loadLocalScene();
  if (local) applySceneData(local);
  else defaultScene();
  history.reset(sceneSnapshot());

  panels.buildProps();
  renderer.render();
  updateHistoryButtons();
  panels.log('Arduino Bench ready', 'sys');
  if (!local || !local.view) requestAnimationFrame(() => actions.fit());

  try {
    await storage.syncWithServer((remote) => {
      applySceneData(remote);
      panels.buildProps();
      renderer.render();
      updateHistoryButtons();
      if (!remote.view) requestAnimationFrame(() => actions.fit());
    });
  } catch {
    /* offline: local scene remains usable */
  }
}

export async function mountWorkspace(options = {}) {
  currentSession = options.session || currentSession;
  document.getElementById('bootScreen')?.setAttribute('hidden', '');
  dom.appEl.hidden = false;

  const scope = options.sceneScope || 'default';
  if (!mounted || scope !== activeScope) {
    storage.setSceneScope(scope);
    activeScope = scope;
    await bootScene();
    mounted = true;
  }

  await panels.whenEditorReady();

  if (options.activity) {
    if (options.activity.starterScene) workspaceApi.setScene(options.activity.starterScene);
    if (options.activity.starterCode) panels.setSketch(String(options.activity.starterCode));
  }

  panels.applyLayout();
  requestAnimationFrame(() => {
    panels.applyLayout();
    renderer.updateFloat();
    renderer.renderStatus();
  });

  window.ArduinoBench = workspaceApi;
  window.dispatchEvent(new CustomEvent('arduino-bench:mounted', { detail: options }));
  return workspaceApi;
}

export function unmountWorkspace() {
  panels.stopSimulation();
  dom.appEl.hidden = true;
}

export function getWorkspaceSession() {
  return currentSession;
}
