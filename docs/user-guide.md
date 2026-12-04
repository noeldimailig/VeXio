# User Guide

Arduino Bench is organized around a circuit canvas and a Workbench. The Parts
palette and Workbench can be resized or collapsed; the Workbench's tool windows
are separate from the primary Code Editor and are closed until opened.

## Classroom accounts

Arduino Bench has two account roles:

- **Instructor:** create a class, share its join code, build activities with
  starter code/circuits and automated tests, assign work to a class or an
  individual student, review submissions and proctoring flags, and save grades.
- **Student:** join a class with its code, open assigned activities in the
  proctored workspace, submit work, and review scores and feedback. The
  Playground remains available for ungraded practice.

Create an account from the sign-in screen. When `INSTRUCTOR_SIGNUP_CODE` is set
on the server, instructor sign-up requires that code. Activity attempts are
timed; switching tabs, leaving the window, pasting, or staying idle too long is
recorded for the instructor. Submitting ends the attempt and runs any automated
tests the instructor configured.

## Build a circuit

1. Add parts from the Parts palette to the canvas.
2. Move and rotate parts to arrange the circuit. Select a part to inspect its
   properties or use the selection controls to duplicate or delete it.
3. Connect component pins with wires. Use the canvas controls and gestures to
   pan and zoom when working on a larger circuit.
4. The Output window includes simulation/compiler messages and circuit
   information when available.

The canvas is a visual wiring model. It does not calculate analog electrical
behavior or replace real-hardware validation.

## Edit and run a sketch

1. Select an example or edit the C++ sketch in the Code Editor.
2. Select **Compile** to check the sketch, or **Run** to start the simulation.
   **Stop** ends the current run; **Reset** restores the Blink example.
3. Add the corresponding modeled components and connect them to the pins used
   by the sketch.

The simulator interprets Arduino-style C++ in a worker and models selected Uno
APIs and peripherals. It does not produce a `.hex`/AVR binary and cannot flash
or communicate with a physical Arduino.

## Workbench tools

Use the bottom tool buttons in the Workbench to open or focus a tool:

- **Serial Monitor** displays sketch serial output. Set its baud rate to match
  `Serial.begin(...)` in the sketch.
- **Oscilloscope** displays a selected simulated signal.
- **Output** shows compile/runtime messages and available circuit output.
- **Libraries** shows the library catalog and installed-library state.

Tools can be closed or pinned in the Workbench. The Code Editor remains the
primary window; opening a tool does not replace it.

### Library support

The runtime currently registers these headers: `Arduino.h`, `Wire.h`,
`SPI.h`, `EEPROM.h`, `Servo.h`, and `LiquidCrystal.h`. The library catalog also
contains entries for Adafruit SSD1306, DHT, Stepper, and Ultrasonic, but those
headers are not registered with the sketch runtime yet. Catalog entries and
editor suggestions do not guarantee runtime support.

## Keyboard and canvas controls

When focus is not in a text field or the editor:

| Action | Shortcut |
| --- | --- |
| Undo / redo | `Ctrl+Z` / `Ctrl+Y`, or `Ctrl+Shift+Z` |
| Select all parts | `Ctrl+A` |
| Rotate / duplicate selected part | `R` / `D` |
| Delete selected part | `Delete` or `Backspace` |
| Clear selection | `Esc` |
| Toggle Parts / Workbench panel | `[` / `]` |
| Pan canvas | Hold `Space` and drag, or use the middle mouse button |

On macOS, use `Command` in place of `Ctrl` for the modifier shortcuts.

## Saving and offline use

The browser stores working state locally and the server stores scenes,
preferences, libraries, classes, activities, attempts, and grades in PostgreSQL.
An initial online visit is needed for service-worker caching before the app
shell can be loaded offline.

Offline behavior is limited: scene changes have retry handling, but changes to
sketches, preferences, and libraries do not have equivalent reliable
reconciliation. Do not treat browser storage as a backup; export or otherwise
keep a separate copy of important sketches and scenes.

