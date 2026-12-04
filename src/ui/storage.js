const SCENE_KEY = 'arduino-bench-v1';
const SYNC_KEY = 'arduino-bench-sync-v1';
const PREFS_KEY = 'arduino-bench-layout-v1';
const SKETCH_KEY = 'arduino-bench-sketch-v1';
const LIBS_KEY = 'arduino-bench-libs-v1';
const OLD_BANDS = { nkn: 100, rrn: 220, oon: 330, yvn: 470, nkr: 1000, yvr: 4700, nko: 10000, nky: 100000 };

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error(`Unable to save ${key} in local storage:`, error);
    return false;
  }
}

export function sanitizeScene(d, defs) {
  if (!d || !Array.isArray(d.parts)) return null;
  const parts = d.parts
    .filter((p) => p && Object.hasOwn(defs, p.type))
    .map((p) => {
      const props = { ...structuredClone(defs[p.type].props), ...(p.props || {}) };
      // Older scenes stored resistor band codes instead of ohms.
      if (p.type === 'resistor' && p.props && p.props.ohms == null && p.props.bands) {
        props.ohms = OLD_BANDS[p.props.bands] || 220;
      }
      return {
        id: p.id,
        type: p.type,
        x: p.x,
        y: p.y,
        rot: p.rot || 0,
        pressed: false,
        props
      };
    });
  const ids = new Set(parts.map((p) => p.id));
  const wires = (d.wires || [])
    .filter((w) => w && w.a && w.b && ids.has(w.a.p) && ids.has(w.b.p))
    .map((w) => {
      const clean = { id: w.id, a: w.a, b: w.b, color: w.color };
      if (Array.isArray(w.pts) && w.pts.length) {
        const pts = w.pts
          .filter((pt) => pt && Number.isFinite(pt.x) && Number.isFinite(pt.y))
          .map((pt) => ({ x: Number(pt.x), y: Number(pt.y) }));
        if (pts.length) clean.pts = pts;
      }
      return clean;
    });
  const nextId = d.nextId || parts.length + wires.length + 50;
  const wireCount = d.wireCount || 0;
  const view = d.view && Number.isFinite(d.view.z) ? d.view : null;
  return { parts, wires, view, nextId, wireCount, updatedAt: d.updatedAt || 0 };
}

export function createStorage(defs, onStatusChange) {
  let syncTimer = null;
  let prefsTimer = null;
  let sketchTimer = null;
  let sceneScope = 'default';

  function setStatus(mode, text) {
    if (onStatusChange) onStatusChange(mode, text);
  }

  function sceneKey() {
    return sceneScope === 'default' ? SCENE_KEY : `${SCENE_KEY}:${sceneScope}`;
  }

  function syncKey() {
    return sceneScope === 'default' ? SYNC_KEY : `${SYNC_KEY}:${sceneScope}`;
  }

  function sceneQuery() {
    return `?id=${encodeURIComponent(sceneScope)}`;
  }

  function setSceneScope(scope) {
    sceneScope = scope ? String(scope) : 'default';
  }

  function loadLocalScene() {
    return sanitizeScene(readJson(sceneKey()), defs);
  }

  async function pushScene(snapshot, locallySaved = true) {
    try {
      const res = await fetch(`/api/scene${sceneQuery()}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(snapshot),
        keepalive: true
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      writeJson(syncKey(), { dirty: false, updatedAt: snapshot.updatedAt });
      setStatus('synced', 'Saved (Postgres)');
    } catch {
      writeJson(syncKey(), { dirty: true, updatedAt: snapshot.updatedAt });
      setStatus('offline', locallySaved ? 'Offline (local)' : 'Save failed (local storage unavailable)');
    }
  }

  function saveScene(snapshot) {
    const payload = { ...snapshot, updatedAt: Date.now() };
    const sceneSaved = writeJson(sceneKey(), payload);
    const syncSaved = writeJson(syncKey(), { dirty: true, updatedAt: payload.updatedAt });
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => pushScene(payload, sceneSaved && syncSaved), 250);
  }

  async function syncWithServer(applyRemoteScene) {
    const syncMeta = readJson(syncKey());
    const local = readJson(sceneKey());
    try {
      const res = await fetch(`/api/scene${sceneQuery()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const remote = sanitizeScene(data && data.scene, defs);

      if (syncMeta && syncMeta.dirty && local) {
        await pushScene(local);
        return;
      }
      if (!remote && local) {
        await pushScene(local);
        return;
      }
      if (remote && (!local || remote.updatedAt > (local.updatedAt || 0))) {
        writeJson(sceneKey(), remote);
        writeJson(syncKey(), { dirty: false, updatedAt: remote.updatedAt });
        applyRemoteScene(remote);
      }
      setStatus('synced', 'Saved (Postgres)');
    } catch {
      setStatus('offline', 'Offline (local)');
    }
  }

  function loadPrefs(defaults) {
    const local = readJson(PREFS_KEY);
    return local ? { ...defaults, ...local } : { ...defaults };
  }

  function loadSketch(fallback) {
    try {
      const raw = localStorage.getItem(SKETCH_KEY);
      return raw == null ? fallback : raw;
    } catch {
      return fallback;
    }
  }

  function saveSketch(text) {
    let locallySaved = true;
    try {
      localStorage.setItem(SKETCH_KEY, text);
    } catch (error) {
      locallySaved = false;
      console.error('Unable to save sketch in local storage:', error);
    }
    clearTimeout(sketchTimer);
    sketchTimer = setTimeout(async () => {
      try {
        const res = await fetch('/api/prefs?key=sketch', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: text }),
          keepalive: true
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      } catch (error) {
        if (!locallySaved) {
          console.error('Unable to save sketch:', error);
          setStatus('offline', 'Sketch save failed (local storage unavailable)');
        }
      }
    }, 300);
  }

  async function syncSketch(applySketch) {
    try {
      const res = await fetch('/api/prefs?key=sketch', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.prefs?.code != null && localStorage.getItem(SKETCH_KEY) == null) {
        localStorage.setItem(SKETCH_KEY, data.prefs.code);
        applySketch(data.prefs.code);
      }
    } catch {
      /* offline */
    }
  }

  function savePrefs(prefs) {
    writeJson(PREFS_KEY, prefs);
    clearTimeout(prefsTimer);
    prefsTimer = setTimeout(async () => {
      try {
        await fetch('/api/prefs', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(prefs),
          keepalive: true
        });
      } catch {
        /* offline: localStorage already updated */
      }
    }, 200);
  }

  async function syncPrefs(applyPrefs) {
    try {
      const res = await fetch('/api/prefs', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.prefs && !readJson(PREFS_KEY)) {
        writeJson(PREFS_KEY, data.prefs);
        applyPrefs(data.prefs);
      }
    } catch {
      /* offline */
    }
  }

  window.addEventListener('online', () => {
    const syncMeta = readJson(syncKey());
    const local = readJson(sceneKey());
    if (syncMeta && syncMeta.dirty && local) pushScene(local);
  });

  function loadLocalLibs() {
    const list = readJson(LIBS_KEY);
    return Array.isArray(list) ? list : [];
  }

  async function installLib(lib) {
    const cur = loadLocalLibs().filter((x) => x.id !== lib.id);
    const entry = { id: lib.id, name: lib.name, version: lib.version, header: lib.header, installedAt: Date.now() };
    cur.push(entry);
    writeJson(LIBS_KEY, cur);
    try {
      await fetch('/api/libs/install', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry)
      });
    } catch { /* offline: cached locally */ }
    return cur;
  }

  async function uninstallLib(id) {
    const cur = loadLocalLibs().filter((x) => x.id !== id);
    writeJson(LIBS_KEY, cur);
    try {
      await fetch(`/api/libs?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch { /* offline */ }
    return cur;
  }

  async function syncLibs(applyLibs) {
    try {
      const res = await fetch('/api/libs', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const remote = Array.isArray(data?.libs) ? data.libs : [];
      const local = loadLocalLibs();
      if (!remote.length && local.length) {
        for (const lib of local) await installLib(lib);
        return;
      }
      if (remote.length) {
        writeJson(LIBS_KEY, remote);
        applyLibs(remote);
      }
    } catch { /* offline */ }
  }

  return {
    setSceneScope,
    loadLocalScene, saveScene, syncWithServer,
    loadPrefs, savePrefs, syncPrefs,
    loadSketch, saveSketch, syncSketch,
    loadLocalLibs, installLib, uninstallLib, syncLibs
  };
}
