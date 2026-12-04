import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './src/db.js';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const MONACO_DIR = path.join(ROOT_DIR, 'node_modules', 'monaco-editor', 'min', 'vs');
const DEFAULT_DB = path.join(ROOT_DIR, 'data', 'embedsim.db');
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm'
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(new Error('Invalid JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function serveFileFrom(baseDir, relPath, res) {
  const resolved = path.resolve(baseDir, relPath);
  if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(resolved, (err, content) => {
    if (err) {
      res.writeHead(err.code === 'ENOENT' ? 404 : 500);
      res.end(err.code === 'ENOENT' ? 'Not Found' : 'Server Error');
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(content);
  });
}

function serveStatic(reqPath, res) {
  if (reqPath.startsWith('/vendor/monaco/')) {
    return serveFileFrom(MONACO_DIR, reqPath.slice('/vendor/monaco/'.length), res);
  }
  const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const staticRoot = fs.existsSync(DIST_DIR) ? DIST_DIR : PUBLIC_DIR;
  return serveFileFrom(staticRoot, rel, res);
}

const ALLOWED_PREF_KEYS = new Set(['layout', 'sketch']);

export function createRequestHandler(db) {
  return async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    const sceneId = url.searchParams.get('id') || 'default';
    const prefKey = ALLOWED_PREF_KEYS.has(url.searchParams.get('key')) ? url.searchParams.get('key') : 'layout';

    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true });
    }
    if (pathname === '/api/scene' && req.method === 'GET') {
      return sendJson(res, 200, { scene: db.getScene(sceneId) });
    }
    if (pathname === '/api/scene' && req.method === 'PUT') {
      try {
        const body = await readJsonBody(req);
        const result = db.saveScene(sceneId, body);
        return sendJson(res, 200, { ok: true, updatedAt: result.updatedAt });
      } catch (err) {
        return sendJson(res, err.status || 400, { error: err.message });
      }
    }
    if (pathname === '/api/prefs' && req.method === 'GET') {
      return sendJson(res, 200, { prefs: db.getPrefs(prefKey) });
    }
    if (pathname === '/api/prefs' && req.method === 'PUT') {
      try {
        const body = await readJsonBody(req);
        db.savePrefs(prefKey, body);
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        return sendJson(res, err.status || 400, { error: err.message });
      }
    }
    if (pathname === '/api/libs' && req.method === 'GET') {
      return sendJson(res, 200, { libs: db.getLibs() });
    }
    if (pathname === '/api/libs/install' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const libs = db.installLib(body);
        return sendJson(res, 200, { ok: true, libs });
      } catch (err) {
        return sendJson(res, err.status || 400, { error: err.message });
      }
    }
    if (pathname === '/api/libs' && req.method === 'DELETE') {
      const id = url.searchParams.get('id') || '';
      return sendJson(res, 200, { ok: true, libs: db.uninstallLib(id) });
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      return serveStatic(pathname, res);
    }
    res.writeHead(405);
    res.end('Method Not Allowed');
  };
}

export function createAppServer({ dbPath = process.env.EMBEDSIM_DB || DEFAULT_DB } = {}) {
  const db = openDatabase(dbPath);
  const server = http.createServer(createRequestHandler(db));
  server.on('close', () => db.close());
  return { server, db };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '127.0.0.1';
  const { server } = createAppServer();
  server.listen(port, host, () => {
    console.log(`EmbedSim running offline-first at http://${host}:${port}`);
  });
}