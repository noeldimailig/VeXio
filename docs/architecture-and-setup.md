# Documentation Index

This file is retained as a landing page for the original architecture/setup
documentation path. The current material is split by audience:

- [User guide](user-guide.md): circuit editing, sketches, Workbench tools,
  shortcuts, and offline behavior.
- [Development and operations](development.md): prerequisites, local setup,
  production build, configuration, and tests.
- [Deployment and installation](deployment.md): server installation, PostgreSQL,
  TLS reverse proxy, systemd, Docker, backups, and upgrades.
- [Architecture and design](architecture.md): application layers, simulation
  flow, persistence, service routes, and known constraints.

## Project at a glance

Arduino Bench (EmbedSim) is a browser-based Arduino Uno circuit workspace. It
uses an SVG canvas, Monaco C++ editor, JSCPP sketch interpreter, modeled
ATmega328P peripherals, browser storage, a better-auth-authenticated Node.js
service, and PostgreSQL persistence.

The project is a simulator, not an AVR compiler or a physical-hardware tool.
Sketches are interpreted in a worker and supported APIs feed a simplified
hardware/circuit model.

## Current setup

- Requires Node.js `>=22.5.0` and npm.
- Development uses `npm run server` and `npm run dev` in separate terminals.
- Production uses `npm run build` before `npm start`.
- The server defaults to `127.0.0.1:3000`; Vite uses port `5173`.
- Set `BETTER_AUTH_SECRET` before using the server. Use `DATABASE_URL` for a
  real PostgreSQL server; without it the server starts embedded Postgres
  (PGlite) in `data/pglite`.

See [Development and operations](development.md) for PowerShell commands and
configuration details.
