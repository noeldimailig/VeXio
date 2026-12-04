# Project Architecture and Setup

## What this project is

EmbedSim (shown in the UI as **Arduino Bench**) is a browser-based Arduino Uno
circuit workspace. It combines an SVG circuit editor, a Monaco C/C++ sketch
editor, a JavaScript ATmega328P/Arduino hardware model, and a small SQLite-backed
HTTP service for persistence.

The simulator runs locally in the browser; it does not compile an AVR binary or
connect to physical hardware. Sketches are interpreted by JSCPP and connected
to the hardware model through Arduino API bindings.

## Current development and production setup

### Requirements

- Node.js `>=22.5.0` (declared in `package.json`; the service uses
  `node:sqlite`).
- npm.

### Development

Install dependencies with `npm install`, then run these in separate terminals:

```powershell
npm run server
npm run dev
```

Open `http://localhost:5173`. Vite serves the frontend and proxies `/api` and
`/vendor` requests to the backend at `http://127.0.0.1:3000`.

The backend defaults to `127.0.0.1:3000`; `HOST` and `PORT` can override those
values. SQLite uses `data/embedsim.db` by default, configurable with
`EMBEDSIM_DB`.

### Production

```powershell
npm run build
npm start
```

The build writes the browser bundle to `dist/`. The Node server serves `dist/`
when that folder exists; otherwise it falls back to `public/`. The current
`public/` folder is empty, so build before starting the production server.

### Available scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start Vite on port 5173. |
| `npm run server` / `npm start` | Start the Node HTTP/API server. |
| `npm run build` | Create the production bundle in `dist/`. |
| `npm test` | Run Node's built-in test runner over `tests/*.test.js`. |

## Repository map

```text
index.html                 UI shell and browser entry point
styles.css                 Global layout, component and responsive styling
server.js                  HTTP API and static-file server
src/
  db.js                    SQLite schema and persistence operations
  engine/                  ATmega328P/Arduino board and peripheral model
  runtime/                 JSCPP worker, preprocessing, Arduino bindings/libraries
  ui/                      Application, rendering, interaction, panels and storage
    parts/                 Circuit part definitions and their properties
tests/                     Silicon-level and C++ integration tests
data/                      Default SQLite database and SQLite WAL files
public/                    Static-file fallback directory (currently empty)
dist/                      Vite production output
sw.js                      Service-worker shell cache and fetch handling
```

## Architecture and runtime flow

### Browser application

`index.html` loads `src/ui/app.js` as an ES module and `styles.css` for
presentation. The UI is organized as a single-page application without a
framework:

- `src/ui/app.js` owns the scene state and coordinates storage, rendering,
  panel behavior, undo/redo history, and user actions.
- `src/ui/renderer.js`, `geometry.js`, and `interaction.js` draw and manipulate
  circuit parts and wires in an SVG workspace.
- `src/ui/parts/` defines the component catalog, pin geometry, defaults, and
  component-specific behavior.
- `src/ui/panels.js` owns the Parts and Lab Tools panels, editor controls,
  serial monitor, oscilloscope, library UI, and simulation-worker lifecycle.
- `src/ui/storage.js` keeps browser-local state and synchronizes scene,
  preferences, sketches, and installed libraries with the API when available.
- `src/ui/history.js` provides scene undo/redo.

The visual design is a three-area bench: a resizable/collapsible parts palette,
central pan/zoom SVG canvas, and resizable/collapsible code panel. Code remains
the primary view, with Compile, Run, Stop, and Reset controls beneath the
editor. Serial, Scope, Output, and Libraries open in a separate bottom tool
window spanning the canvas and code panel; its tool selectors sit along the
bottom edge. The tool window is closed by default, can be resized, and supports
pin/auto-hide behavior, Output error notification, and remembered layout
preferences. Starting or compiling a sketch does not open a tool window or
switch away from Code. CSS grid areas and custom properties implement panel
sizing and dark-theme styling; the SVG is the interactive drawing surface.

### Sketch simulation

1. The editor in `src/ui/monaco-cpp.js` is initialized by `src/ui/panels.js`.
   `src/ui/arduino-cc.js` supplies editor diagnostics and installed-header
   awareness.
2. Compile and Run both start `src/runtime/arduino.worker.js` and send the
   sketch source. Compile initializes JSCPP to validate the sketch and returns
   without advancing the debugger; Run compiles and executes it. UI inputs
   (buttons and analog controls) are sent to the worker about every 33 ms
   during execution.
3. The worker preprocesses Arduino-flavored C++ in
   `src/runtime/CppPreprocessor.js`, runs it with JSCPP, and exposes Arduino APIs
   and supported library headers through `ArduinoBindings.js` and
   `ArduinoLibraries.js`.
4. `src/engine/ArduinoUno.js` models the Uno at 16 MHz, with a register bus,
   GPIO, timers, ADC, USART, TWI, SPI, EEPROM, interrupts, and watchdog
   peripherals. The worker advances this model and batches pin/serial/PWM
   telemetry back to the UI.
5. `src/ui/sim-hal.js` translates worker telemetry into circuit signals;
   `src/ui/sketch.js` supplies the net-building logic used to associate part
   pins, breadboard connections, and wires.

The worker keeps sketch execution off the UI thread. The circuit rendering and
hardware simulation are connected through the simplified net/HAL model; this
is a software simulation, not electrical/SPICE analysis.

### Persistence and HTTP service

`server.js` provides the static-file server and JSON endpoints:

| Endpoint | Responsibility |
| --- | --- |
| `/api/health` | Health check. |
| `/api/scene` | Read or replace a named scene. |
| `/api/prefs` | Read or save layout/sketch preferences. |
| `/api/libs` | List or remove installed libraries. |
| `/api/libs/install` | Install/update a library record. |

`src/db.js` creates SQLite tables for scenes, parts, wires, UI preferences, and
installed libraries. Scene writes use a transaction; SQLite foreign keys and
WAL mode are enabled. The browser also stores state in `localStorage` and
marks scene changes dirty before attempting server synchronization. This lets
the UI continue in local-only mode when the backend is unavailable. The
database directory is created automatically when the server opens the database.

## Tests and verification

The current tests cover C++/library integration and modeled ATmega328P
peripherals:

- `tests/cpp-integration.test.js` exercises JSCPP sketch execution, Arduino
  bindings, supported libraries, and syntax/type errors.
- `tests/silicon.test.js` exercises GPIO, interrupts, clock timing, PWM, ADC,
  USART, TWI, SPI, EEPROM, and watchdog behavior.

At the time this document was prepared, `npm test` passed all 15 tests and
`npm run build` completed successfully. The build reports non-fatal warnings
from JSCPP dependencies (browser externalization of `stream`/`util` and direct
`eval` use).

## Setup and maintenance findings

These are observations about the current code, not changes made as part of this
documentation:

1. **The service worker's precache list appears stale.** `sw.js` precaches paths
   such as `/src/app.js` and `/src/sketch.js`, but the current modules are under
   `/src/ui/`; the app entry is `/src/ui/app.js`. Since `cache.addAll()` rejects
   when a required asset is missing, service-worker installation is likely to
   fail. Registration errors are caught without UI feedback in `src/ui/app.js`.
   Revisit the precache list or remove it in favor of a build-aware asset
   strategy.
2. **Development needs two processes.** `npm run dev` starts only Vite; its API
   proxy expects the Node server on port 3000. Start `npm run server` as well
   for persistence and Monaco vendor requests.
3. **Production start does not build.** Run `npm run build` before `npm start`;
   otherwise the Node server falls back to the presently empty `public/`
   directory for static assets.
4. **There are apparent leftover/alternate entry files.** `src/main.js` is
   empty; `src/ui/main.panels.js` and `src/ui/main.sim-hal.js` duplicate code
   now present in `panels.js` and `sim-hal.js`. `src/runtime/SimulatorBridge.js`
   and `src/runtime/main.arduino.worker.js` also form an alternate worker
   surface. The active HTML entry imports `src/ui/app.js`, which creates the
   worker from `src/runtime/arduino.worker.js`. Confirm intended status before
   deleting or consolidating these files.
5. **The package description overstates the execution model.** It calls the
   app “cycle-accurate,” while source execution uses JSCPP's C++ interpreter
   stepping in batches and a modeled hardware system. Document simulator
   fidelity as modeled behavior rather than claiming exact silicon or native
   AVR execution unless that scope is independently validated.

## Useful source references

- [package.json](../package.json)
- [index.html](../index.html)
- [server.js](../server.js)
- [database module](../src/db.js)
- [application coordinator](../src/ui/app.js)
- [simulation panel and worker lifecycle](../src/ui/panels.js)
- [Arduino worker](../src/runtime/arduino.worker.js)
- [Uno model](../src/engine/ArduinoUno.js)
- [simulation tests](../tests)
