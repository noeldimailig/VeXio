# Development and Operations

## Requirements

- Node.js `>=22.5.0`.
- npm.
- Optional: Docker (or a local PostgreSQL server) when using an external
  database. Without `DATABASE_URL`, the server uses embedded Postgres (PGlite)
  and needs no separate database process.

For production installation, see [Deployment and installation](deployment.md).

Install the locked dependencies:

```powershell
npm ci
```

## Run locally

The frontend and API are separate processes during development. In PowerShell
terminal 1, start the API:

```powershell
$env:BETTER_AUTH_SECRET = 'replace-with-a-long-random-string'
$env:INSTRUCTOR_SIGNUP_CODE = 'your-instructor-code'
npm run server
```

The server creates an embedded Postgres database in `data/pglite` by default and
applies better-auth plus classroom migrations. To use a real PostgreSQL server
instead, set `DATABASE_URL`:

```powershell
$env:DATABASE_URL = 'postgres://avrjs:avrjs@localhost:5432/avrjs'
$env:BETTER_AUTH_SECRET = 'replace-with-a-long-random-string'
npm run server
```

In terminal 2:

```powershell
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite proxies `/api` and
`/vendor` to the server at `127.0.0.1:3000`.

## Build and serve production assets

```powershell
npm run build
$env:DATABASE_URL = 'postgres://user:password@db-host:5432/avrjs'
$env:BETTER_AUTH_SECRET = 'replace-with-a-long-random-string'
$env:BETTER_AUTH_URL = 'https://bench.example.edu'
$env:APP_URL = 'https://bench.example.edu'
npm start
```

Vite writes the browser bundle and asset manifest to `dist/`. The Node server
serves `dist/` when it exists; otherwise, it falls back to `public/`, which is
not a production frontend. Build before starting the production server.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server. |
| `npm run server` | Start the Node API and static-file server. |
| `npm start` | Start the same Node server for production use. |
| `npm run build` | Create the production frontend in `dist/`. |
| `npm test` | Run the Node.js test suite in `tests/`. |

There is currently no lint script in `package.json`.

## Configuration and data

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Address on which the Node server listens. |
| `PORT` | `3000` | Node server port. |
| `DATABASE_URL` | unset | PostgreSQL connection string. When unset, embedded PGlite is used. |
| `PGLITE_DIR` | `data/pglite` | Directory for the embedded database. |
| `BETTER_AUTH_SECRET` | development fallback | Session signing secret. Required in production. |
| `BETTER_AUTH_URL` | `http://localhost:3000` | Public base URL used by better-auth. |
| `APP_URL` | unset | Additional trusted frontend origin for better-auth. |
| `INSTRUCTOR_SIGNUP_CODE` | unset | When set, required to create instructor accounts. |
| `PROCTOR_IDLE_SECONDS` | `120` | Idle threshold used by the background sweep. |
| `PGSSL` | unset | Set to `true` to enable PostgreSQL SSL. |
| `PG_POOL_MAX` | `10` | Maximum PostgreSQL pool size. |

`DATABASE_URL` takes precedence. Without it, the server starts an embedded
Postgres instance at `PGLITE_DIR`; this is convenient for local use but should
not replace a managed database in production. Application tables and better-auth
tables are created automatically on startup.

The API is authenticated. Students can only read and modify their own attempts;
instructor routes check ownership. Keep the service on loopback unless TLS and
network access controls are in place; `HOST` changes the bind address but does
not add security. Set `BETTER_AUTH_URL` and `APP_URL` to the deployed origin so
better-auth accepts sign-in and sign-up requests.

## Database

The application schema lives in `server/db.js`. It covers:

- `classes`, `class_members`
- `activities`, `assignments`, `attempts`
- `attempt_events`, `flags`
- `scenes`, `ui_prefs`, `installed_libs`

better-auth owns `user`, `session`, `account`, and `verification`. The `user`
table carries the `role` field (`instructor` or `student`).

To run a local PostgreSQL server with the included Compose file:

```powershell
docker compose up -d postgres
$env:DATABASE_URL = 'postgres://avrjs:avrjs@localhost:5432/avrjs'
npm run server
```

## Tests

```powershell
npm test
npm run build
```

Tests cover JSCPP/Arduino integration, modeled peripherals, authenticated HTTP
flows, role checks, scene persistence, assignment submission, proctoring flags,
and automated grading against embedded Postgres. The production build may emit
non-fatal warnings from JSCPP dependencies, including browser externalization of
`stream`/`util` and their use of `eval`.

## Repository map

| Path | Responsibility |
| --- | --- |
| `index.html`, `styles.css` | UI shell, authentication screens, portal, and workspace layout. |
| `server.js` | HTTP server, better-auth mounting, API routing, and static files. |
| `server/db.js` | PostgreSQL/PGlite setup, schema, and repositories. |
| `server/auth.js` | better-auth configuration, roles, and session helpers. |
| `server/api.js` | Authenticated classroom and simulator API routes. |
| `server/grader.js`, `server/grading-worker.js` | Automated test-case evaluation in a worker. |
| `server/http.js` | JSON body handling and static-file helpers. |
| `src/ui/` | Application coordination, portal, storage, rendering, interactions, and panels. |
| `src/ui/portal.js` | Instructor and student portal views and activity runner. |
| `src/ui/activity.js` | Timed activity session, autosave, timer, and proctoring. |
| `src/ui/parts/` | Circuit component definitions and properties. |
| `src/runtime/` | C++ preprocessing, worker, Arduino bindings, and libraries. |
| `src/engine/` | ATmega328P and peripheral model. |
| `tests/` | Unit and integration tests. |
| `public/sw.js` | Service-worker asset caching and offline fetch handling. |
