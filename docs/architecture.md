# Architecture and Design

## Product boundary

Arduino Bench (the package/repository name is EmbedSim) is a browser-based
circuit and sketch simulator with a classroom portal. It combines an SVG circuit
editor, a C++ editor, a JSCPP interpreter, a modeled Arduino Uno, a
better-auth-authenticated Node.js service, and PostgreSQL persistence (with an
embedded PGlite fallback for local use).

It is not an AVR compiler, an electrical/SPICE simulator, or a hardware
programmer. The sketch runs as interpreted C++ in a Web Worker; the software
model translates supported Arduino APIs into simulated peripheral and circuit
signals.

## High-level flow

```text
index.html
  -> src/ui/main.js -> src/ui/portal.js
     -> better-auth session check, instructor/student portal
     -> workspace: src/ui/app.js
        -> panels, scene state, storage, rendering, and interaction
        -> Web Worker: src/runtime/arduino.worker.js
           -> C++ preprocessing + JSCPP + Arduino API bindings
           -> src/engine/ArduinoUno.js peripheral model
           -> simulated pins/serial/PWM telemetry
     -> localStorage and authenticated /api requests
        -> server.js -> server/api.js -> server/db.js -> PostgreSQL / PGlite
        -> /api/auth/* -> better-auth
        -> submission grading -> server/grader.js worker
```

The worker keeps sketch interpretation off the main UI thread. Circuit
rendering and simulated electrical signals are joined by the simplified net
and HAL layer; component visuals should not be read as a full electrical
analysis.

## Application and interface

- `src/ui/main.js` is the browser entry point. It starts the portal and gates the
  simulator behind an authenticated session.
- `src/ui/portal.js` renders instructor and student dashboards, class and
  activity management, submissions, flags, results, and the playground entry.
- `src/ui/app.js` owns the simulator state and coordinates storage, rendering,
  panel behavior, history, and user actions. It exposes the workspace bridge used
  by the portal (`setSketch`, `getSketch`, `setScene`, `getScene`,
  `setReadOnly`, `stopSimulation`).
- `src/ui/activity.js` runs a timed activity session: autosave, countdown,
  deadline auto-submit, and proctoring events (tab switch, window blur, paste,
  idle).
- `src/ui/renderer.js`, `geometry.js`, and `interaction.js` draw and manipulate
  parts and wires in an SVG canvas.
- `src/ui/parts/` contains the component catalog, pin geometry, defaults, and
  component behavior.
- `src/ui/panels.js` owns the Parts panel, primary Code Editor, separate
  Workbench tools, editor controls, and simulation-worker lifecycle.
- `src/ui/storage.js` stores browser-local state and communicates with the
  persistence API.
- `src/ui/history.js` provides scene undo and redo.

The interface uses a three-area layout: a resizable Parts palette, a central
pan-and-zoom canvas, and a resizable Workbench. The editor remains the primary
window. Serial Monitor, Oscilloscope, Output, and Libraries open as separate
Workbench tool windows and are not opened automatically when a sketch is
compiled or run. The Workbench remembers layout preferences.

## Sketch runtime

1. `src/ui/monaco-cpp.js` configures Monaco for C++ and Arduino-oriented
   completion. `src/ui/arduino-cc.js` supplies editor diagnostics and installed
   header awareness.
2. Compile and Run create/use `src/runtime/arduino.worker.js` and send the
   sketch source. Compile checks the sketch; Run executes it.
3. `src/runtime/CppPreprocessor.js` preprocesses Arduino-flavored C++.
   `ArduinoBindings.js` and `ArduinoLibraries.js` register supported APIs and
   library implementations with JSCPP.
4. `src/engine/ArduinoUno.js` models the ATmega328P/Uno peripherals, including
   GPIO, timers, ADC, USART, TWI, SPI, EEPROM, interrupts, and watchdog.
5. Worker telemetry is translated to circuit signals through the UI simulation
   HAL and sketch/net-building logic.

The runtime currently registers `Arduino.h`, `Wire.h`, `SPI.h`, `EEPROM.h`,
`Servo.h`, and `LiquidCrystal.h`. The UI library catalog additionally lists
Adafruit SSD1306, DHT, Stepper, and Ultrasonic, but the worker does not yet
register those headers. Those catalog entries should not be mistaken for
implemented runtime support.

## Persistence and service

`server.js` serves the frontend and mounts better-auth at `/api/auth/*`, the
authenticated classroom API from `server/api.js`, and the simulator persistence
API. Data access and schema management live in `server/db.js`, which uses
`pg.Pool` when `DATABASE_URL` is set and embedded Postgres (PGlite) otherwise.

Authentication and classroom routes (all require a session unless noted):

| Route | Methods | Purpose |
| --- | --- | --- |
| `/api/health` | `GET` | Public health check. |
| `/api/auth/*` | — | better-auth sign-up, sign-in, session, and sign-out. |
| `/api/me` | `GET` | Current user and role. |
| `/api/scene`, `/api/prefs`, `/api/libs` | `GET`, `PUT`, `POST`, `DELETE` | Per-user simulator persistence. |
| `/api/instructor/overview` | `GET` | Instructor dashboard summary. |
| `/api/classes` | `GET`, `POST` | List or create classes. |
| `/api/classes/:id` | `GET`, `PATCH` | Class record and settings. |
| `/api/classes/:id/record` | `GET` | Class roster, assignments, and grades. |
| `/api/classes/:id/students/:studentId` | `DELETE` | Remove a student. |
| `/api/classes/join` | `POST` | Join a class with its code. |
| `/api/activities` | `GET`, `POST` | List or create activities. |
| `/api/activities/:id` | `GET`, `PUT`, `DELETE` | Activity detail and editing. |
| `/api/assignments` | `GET`, `POST` | List or create assignments. |
| `/api/assignments/:id` | `DELETE` | Delete an assignment. |
| `/api/submissions` | `GET` | Instructor submission list. |
| `/api/submissions/:id` | `GET` | Submission detail with tests, code, and flags. |
| `/api/submissions/:id/grade` | `POST` | Save a manual grade and feedback. |
| `/api/flags` | `GET` | Proctoring flags. |
| `/api/flags/:id/resolve` | `POST` | Resolve a flag. |
| `/api/student/overview`, `/api/student/assignments`, `/api/student/results`, `/api/student/classes` | `GET` | Student dashboard data. |
| `/api/assignments/:id/attempts` | `GET`, `POST` | List attempts or start an attempt. |
| `/api/attempts/:id` | `GET`, `PUT` | Load or autosave an attempt. |
| `/api/attempts/:id/events` | `POST` | Record proctoring events and flags. |
| `/api/attempts/:id/submit` | `POST` | Submit and grade an attempt. |

Role checks are enforced in `server/api.js`: students can only access their own
attempts and results, and instructor routes verify ownership of the relevant
class, activity, assignment, or submission. Hidden test cases and instructor
notes are stripped from student-facing responses.

Scene writes use a transaction. The browser also uses `localStorage` so the
interface can retain local work when the server is unavailable. Synchronization
is incomplete: scene changes have retry handling, but sketch, preference, and
library changes do not have equivalent reliable retry/merge behavior. Offline
work in those categories may stay local or fail to reconcile after reconnect.

The service worker caches the application shell and manifest-listed build
assets after an initial online visit. `/api/` requests are excluded from the
service-worker cache.

## Trust and operational constraints

- **Sketches are code.** JSCPP's default `cstdlib` exposes `system()` using
  JavaScript `eval`; only run trusted sketches.
- **Sessions and secrets.** Set `BETTER_AUTH_SECRET` in production; the
  development fallback is insecure and is logged as a warning. Set
  `BETTER_AUTH_URL` and `APP_URL` to the deployed origin so better-auth accepts
  requests from the frontend. Instructor sign-up can be gated with
  `INSTRUCTOR_SIGNUP_CODE`.
- **Database location.** With `DATABASE_URL`, data lives in the configured
  PostgreSQL server. Otherwise the embedded database is stored in `PGLITE_DIR`
  (default `data/pglite`). Take regular backups and do not commit runtime data.
- **Offline is not a backup.** Keep independent copies of important scenes and
  sketches.
- **Known implementation gaps.** Oversized JSON payloads currently destroy the
  request socket instead of returning the intended structured `413` response;
  scene zoom validation also does not reject zero. These are service/data
  validation issues, not supported product behaviors.
- **Repository hygiene.** `node_modules/` is tracked in the existing history;
  verify `.gitignore` before adding generated or runtime data to a commit.

## Related source

- [Application coordinator](../src/ui/app.js)
- [Panel and worker lifecycle](../src/ui/panels.js)
- [Arduino worker](../src/runtime/arduino.worker.js)
- [Uno model](../src/engine/ArduinoUno.js)
- [Server](../server.js)
- [Authentication](../server/auth.js)
- [API routes](../server/api.js)
- [Database module](../server/db.js)
- [Automated grading](../server/grader.js)
- [Tests](../tests/)

