import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS scenes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT 'Default Bench',
  view_x REAL NOT NULL DEFAULT 0,
  view_y REAL NOT NULL DEFAULT 0,
  view_z REAL NOT NULL DEFAULT 1,
  next_id INTEGER NOT NULL DEFAULT 0,
  wire_count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS parts (
  scene_id TEXT NOT NULL,
  id TEXT NOT NULL,
  type TEXT NOT NULL,
  x REAL NOT NULL,
  y REAL NOT NULL,
  rot INTEGER NOT NULL DEFAULT 0,
  props_json TEXT NOT NULL DEFAULT '{}',
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (scene_id, id),
  FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS wires (
  scene_id TEXT NOT NULL,
  id TEXT NOT NULL,
  a_part TEXT NOT NULL,
  a_pin INTEGER NOT NULL,
  b_part TEXT NOT NULL,
  b_pin INTEGER NOT NULL,
  color TEXT NOT NULL,
  pts_json TEXT,
  PRIMARY KEY (scene_id, id),
  FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ui_prefs (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS installed_libs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  header TEXT NOT NULL,
  installed_at INTEGER NOT NULL
);
`;

export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA);
  const cols = db.prepare('PRAGMA table_info(wires)').all();
  if (!cols.some((c) => c.name === 'pts_json')) {
    db.exec('ALTER TABLE wires ADD COLUMN pts_json TEXT');
  }

  const stmts = {
    getScene: db.prepare('SELECT id, name, view_x, view_y, view_z, next_id, wire_count, updated_at FROM scenes WHERE id = ?'),
    getParts: db.prepare('SELECT id, type, x, y, rot, props_json FROM parts WHERE scene_id = ? ORDER BY sort_order ASC'),
    getWires: db.prepare('SELECT id, a_part, a_pin, b_part, b_pin, color, pts_json FROM wires WHERE scene_id = ?'),
    upsertScene: db.prepare(`
      INSERT INTO scenes (id, name, view_x, view_y, view_z, next_id, wire_count, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        view_x = excluded.view_x,
        view_y = excluded.view_y,
        view_z = excluded.view_z,
        next_id = excluded.next_id,
        wire_count = excluded.wire_count,
        updated_at = excluded.updated_at
    `),
    delParts: db.prepare('DELETE FROM parts WHERE scene_id = ?'),
    delWires: db.prepare('DELETE FROM wires WHERE scene_id = ?'),
    insPart: db.prepare('INSERT INTO parts (scene_id, id, type, x, y, rot, props_json, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
    insWire: db.prepare('INSERT INTO wires (scene_id, id, a_part, a_pin, b_part, b_pin, color, pts_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
    getPref: db.prepare('SELECT value_json FROM ui_prefs WHERE key = ?'),
    setPref: db.prepare('INSERT INTO ui_prefs (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json'),
    getLibs: db.prepare('SELECT id, name, version, header, installed_at FROM installed_libs ORDER BY name ASC'),
    insLib: db.prepare(`
      INSERT INTO installed_libs (id, name, version, header, installed_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET version = excluded.version, installed_at = excluded.installed_at
    `),
    delLib: db.prepare('DELETE FROM installed_libs WHERE id = ?')
  };

  function getScene(sceneId = 'default') {
    const row = stmts.getScene.get(sceneId);
    if (!row) return null;
    const parts = stmts.getParts.all(sceneId).map((p) => {
      let props = {};
      try { props = JSON.parse(p.props_json); } catch { props = {}; }
      return { id: p.id, type: p.type, x: p.x, y: p.y, rot: p.rot, props };
    });
    const wires = stmts.getWires.all(sceneId).map((w) => {
      const out = {
        id: w.id,
        a: { p: w.a_part, i: w.a_pin },
        b: { p: w.b_part, i: w.b_pin },
        color: w.color
      };
      if (w.pts_json) {
        try {
          const pts = JSON.parse(w.pts_json);
          if (Array.isArray(pts) && pts.length) out.pts = pts;
        } catch { /* ignore */ }
      }
      return out;
    });
    return {
      id: row.id,
      name: row.name,
      parts,
      wires,
      view: { x: row.view_x, y: row.view_y, z: row.view_z },
      nextId: row.next_id,
      wireCount: row.wire_count,
      updatedAt: row.updated_at
    };
  }

  function saveScene(sceneId = 'default', data = {}) {
    if (!data || !Array.isArray(data.parts) || !Array.isArray(data.wires)) {
      throw new Error('Invalid scene payload: parts and wires arrays are required.');
    }
    const view = data.view && Number.isFinite(data.view.z)
      ? { x: Number(data.view.x) || 0, y: Number(data.view.y) || 0, z: Number(data.view.z) }
      : { x: 0, y: 0, z: 1 };
    const updatedAt = Number.isFinite(data.updatedAt) ? data.updatedAt : Date.now();
    const nextId = Number.isInteger(data.nextId) ? data.nextId : 0;
    const wireCount = Number.isInteger(data.wireCount) ? data.wireCount : 0;
    const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'Default Bench';

    db.exec('BEGIN IMMEDIATE');
    try {
      stmts.upsertScene.run(sceneId, name, view.x, view.y, view.z, nextId, wireCount, updatedAt);
      stmts.delParts.run(sceneId);
      stmts.delWires.run(sceneId);
      data.parts.forEach((p, idx) => {
        if (!p || typeof p.id !== 'string' || typeof p.type !== 'string') return;
        stmts.insPart.run(
          sceneId,
          p.id,
          p.type,
          Number(p.x) || 0,
          Number(p.y) || 0,
          Number(p.rot) || 0,
          JSON.stringify(p.props && typeof p.props === 'object' ? p.props : {}),
          idx
        );
      });
      for (const w of data.wires) {
        if (!w || typeof w.id !== 'string' || !w.a || !w.b) continue;
        const ptsJson = Array.isArray(w.pts) && w.pts.length ? JSON.stringify(w.pts) : null;
        stmts.insWire.run(
          sceneId,
          w.id,
          String(w.a.p),
          Number(w.a.i) || 0,
          String(w.b.p),
          Number(w.b.i) || 0,
          typeof w.color === 'string' ? w.color : '#ffd23f',
          ptsJson
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return { updatedAt };
  }

  function getPrefs(key = 'layout') {
    const row = stmts.getPref.get(key);
    if (!row) return null;
    try { return JSON.parse(row.value_json); } catch { return null; }
  }

  function savePrefs(key = 'layout', value = {}) {
    stmts.setPref.run(key, JSON.stringify(value));
  }

  function getLibs() {
    return stmts.getLibs.all().map((r) => ({
      id: r.id,
      name: r.name,
      version: r.version,
      header: r.header,
      installedAt: r.installed_at
    }));
  }

  function installLib(lib) {
    if (!lib || typeof lib.id !== 'string' || typeof lib.header !== 'string') {
      throw new Error('Invalid library payload');
    }
    stmts.insLib.run(
      lib.id,
      String(lib.name || lib.id),
      String(lib.version || '1.0.0'),
      lib.header,
      Number.isFinite(lib.installedAt) ? lib.installedAt : Date.now()
    );
    return getLibs();
  }

  function uninstallLib(id) {
    stmts.delLib.run(String(id || ''));
    return getLibs();
  }

  return {
    getScene,
    saveScene,
    getPrefs,
    savePrefs,
    getLibs,
    installLib,
    uninstallLib,
    close: () => db.close()
  };
}
