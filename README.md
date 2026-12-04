# Arduino Bench (EmbedSim)

Arduino Bench is a browser-based classroom workspace for building simple
Arduino Uno circuits, editing C++ sketches, and observing their simulated
behavior. It combines an SVG circuit canvas, a Monaco editor, a modeled
ATmega328P runtime, a PostgreSQL-backed classroom service, and better-auth
authentication for instructors and students.

> **Important:** This is a software model, not an AVR toolchain or connection to
> physical hardware. Sketches are interpreted with JSCPP. Run only sketches you
> trust; the interpreter exposes a `system()` implementation backed by
> JavaScript `eval`.

## What it includes

- Circuit parts, wiring, canvas navigation, and scene editing.
- Arduino-style C++ editing, compile/run/stop/reset controls, and a background
  simulation worker.
- Separate Workbench windows for Serial Monitor, Oscilloscope, Output, and
  Libraries.
- Instructor and student portals with better-auth email/password accounts.
- Classes with join codes, activities, assignments, and direct student
  assignment.
- Timed, proctored activity attempts with autosave, deadline enforcement, tab
  switch / window blur / paste / idle monitoring, and instructor cheating
  review.
- Server-side automated grading with compile checks, serial-output checks, pin
  toggles, and source checks. Hidden tests are redacted for students.
- PostgreSQL persistence. Real PostgreSQL is used when `DATABASE_URL` is set;
  otherwise the server starts an embedded Postgres (PGlite) instance so the app
  works out of the box.
- Offline shell assets after the service worker has installed on an initial
  online visit.

## Roles

- **Instructor:** create classes, share join codes, build activities with test
  cases, assign work to a class or a student, review submissions and proctoring
  flags, grade work, and view class records.
- **Student:** join classes, open assigned activities in a proctored workspace,
  submit work, review scores and feedback, and practice freely in the
  playground.

Instructor accounts can be gated with `INSTRUCTOR_SIGNUP_CODE`. When the
variable is set, creating an instructor account requires that code.

## Quick start

Requirements: Node.js `>=22.5.0` and npm.

```powershell
npm ci
```

Start the API and static server:

```powershell
$env:BETTER_AUTH_SECRET = 'replace-with-a-long-random-string'
$env:INSTRUCTOR_SIGNUP_CODE = 'your-instructor-code'
npm run server
```

The server starts an embedded Postgres database in `data/pglite` by default and
listens on `http://127.0.0.1:3000`. Open that address, create an instructor
account with the code above, then create a class and an activity.

For frontend development with Vite hot reload, run two terminals:

```powershell
# terminal 1
$env:BETTER_AUTH_SECRET = 'replace-with-a-long-random-string'
npm run server

# terminal 2
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite proxies `/api` and
`/vendor` to the Node server at `127.0.0.1:3000`.

## Using PostgreSQL

Set `DATABASE_URL` to use a real PostgreSQL server instead of embedded PGlite:

```powershell
$env:DATABASE_URL = 'postgres://avrjs:avrjs@localhost:5432/avrjs'
$env:BETTER_AUTH_SECRET = 'replace-with-a-long-random-string'
npm run server
```

A local database can be started with the included Compose file:

```powershell
docker compose up -d postgres
$env:DATABASE_URL = 'postgres://avrjs:avrjs@localhost:5432/avrjs'
npm run server
```

The server applies better-auth migrations and the application schema on
startup. See [.env.example](.env.example) for all configuration variables.

## Production

Build the frontend before starting the Node server:

```powershell
npm run build
$env:DATABASE_URL = 'postgres://user:password@db-host:5432/avrjs'
$env:BETTER_AUTH_SECRET = 'replace-with-a-long-random-string'
$env:BETTER_AUTH_URL = 'https://bench.example.edu'
$env:APP_URL = 'https://bench.example.edu'
npm start
```

Set `BETTER_AUTH_URL` and `APP_URL` to the public origin so better-auth accepts
requests from the deployed frontend. The server listens on `127.0.0.1:3000` by
default; set `HOST` and `PORT` when running behind a reverse proxy.

For full installation instructions, PostgreSQL setup, TLS reverse-proxy
configuration, systemd, Docker, backups, and upgrades, see
[Deployment and installation](docs/deployment.md).

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | unset | PostgreSQL connection string. When unset, embedded PGlite is used. |
| `PGLITE_DIR` | `data/pglite` | Data directory for embedded Postgres. |
| `BETTER_AUTH_SECRET` | development fallback | Session signing secret. Set this in production. |
| `BETTER_AUTH_URL` | `http://localhost:3000` | Public base URL for better-auth. |
| `APP_URL` | unset | Additional trusted frontend origin, such as `http://localhost:5173`. |
| `INSTRUCTOR_SIGNUP_CODE` | unset | When set, required to create an instructor account. |
| `HOST` | `127.0.0.1` | Address on which the Node server listens. |
| `PORT` | `3000` | Node server port. |
| `PROCTOR_IDLE_SECONDS` | `120` | Idle threshold used by the background proctoring sweep. |
| `PGSSL` | unset | Set to `true` to enable SSL for PostgreSQL connections. |
| `PG_POOL_MAX` | `10` | Maximum PostgreSQL pool size. |

## Documentation

- [User guide](docs/user-guide.md)
- [Development and operations](docs/development.md)
- [Deployment and installation](docs/deployment.md)
- [Architecture and design](docs/architecture.md)
- [Documentation index and setup findings](docs/architecture-and-setup.md)

## Security and data notes

- The sketch interpreter's `system()` implementation uses JavaScript `eval`.
  Treat sketches as executable code and do not run untrusted sketches.
- All classroom API routes require an authenticated session. Students can only
  access their own attempts and results; instructor routes verify ownership of
  the class, activity, or submission.
- Always set `BETTER_AUTH_SECRET` in production. The development fallback is
  intentionally insecure and is logged as a warning.
- The embedded database and application data live in `data/`. Use
  `DATABASE_URL` and a managed PostgreSQL service for production deployments,
  and take regular backups.
- Offline persistence is not a complete synchronization system. Scene changes
  have retry handling, but code, preferences, and library changes may remain
  browser-local or fail to reconcile after reconnecting. Keep separate backups
  of important work.
- Sketches submitted for grading run in a Node worker with time and cycle
  limits. Automated grading is a classroom aid, not a substitute for review.
