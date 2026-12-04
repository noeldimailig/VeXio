import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toNodeHandler } from 'better-auth/node';
import { createDatabase, initSchema, runAuthMigrations, createRepository } from './server/db.js';
import { createAuth } from './server/auth.js';
import { createApiHandler } from './server/api.js';
import { sendJson, serveStatic } from './server/http.js';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const MONACO_DIR = path.join(ROOT_DIR, 'node_modules', 'monaco-editor', 'min', 'vs');

export function createRequestHandler({ api, authHandler }) {
  return async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch (err) {
      if (!(err instanceof URIError)) throw err;
      return sendJson(res, 400, { error: 'Malformed URL path' });
    }

    if (pathname === '/api/auth' || pathname.startsWith('/api/auth/')) {
      try {
        return await authHandler(req, res);
      } catch (err) {
        console.error('Auth handler error:', err);
        if (!res.headersSent) sendJson(res, 500, { error: 'Authentication service error' });
        return;
      }
    }

    const handled = await api(req, res, url, pathname);
    if (handled) return;

    if (req.method === 'GET' || req.method === 'HEAD') {
      return serveStatic(pathname, res, {
        distDir: DIST_DIR,
        publicDir: PUBLIC_DIR,
        monacoDir: MONACO_DIR
      });
    }
    res.writeHead(405);
    res.end('Method Not Allowed');
  };
}

export async function createAppServer({
  databaseUrl = process.env.DATABASE_URL,
  pgliteDir = process.env.PGLITE_DIR
} = {}) {
  const db = createDatabase({ databaseUrl, pgliteDir });
  const auth = createAuth(db.pool);
  await runAuthMigrations(auth);
  await initSchema(db.pool);
  const repo = createRepository(db.pool);
  const api = createApiHandler({ auth, repo });
  const authHandler = toNodeHandler(auth);
  const server = http.createServer(createRequestHandler({ api, authHandler }));
  server.on('close', () => {
    db.close().catch((err) => console.error('Database close error:', err));
  });
  return { server, db, repo, auth };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '127.0.0.1';
  const { server, repo, db } = await createAppServer();
  const idleSeconds = Number(process.env.PROCTOR_IDLE_SECONDS) || 120;
  const sweeper = setInterval(() => {
    repo.sweepIdleAttempts(idleSeconds).catch((err) => console.error('Proctor sweep failed:', err.message));
  }, 60_000);
  sweeper.unref();

  const shutdown = async () => {
    clearInterval(sweeper);
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  server.listen(port, host, () => {
    const storage = process.env.DATABASE_URL ? 'PostgreSQL' : `embedded Postgres (${process.env.PGLITE_DIR || 'data/pglite'})`;
    console.log(`EmbedSim running at http://${host}:${port} using ${storage}`);
    if (fs.existsSync(DIST_DIR) && !fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
      console.warn('dist/ exists but has no index.html; run npm run build for production assets.');
    }
  });
}
