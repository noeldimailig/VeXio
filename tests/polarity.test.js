import test from 'node:test';
import assert from 'node:assert/strict';
import { polarityStatus } from '../src/ui/polarity.js';
import { DEFS } from '../src/ui/parts/index.js';
import { createSimHal } from '../src/ui/sim-hal.js';

test('forward voltage is accepted', () => {
  assert.equal(polarityStatus([1], [0]), 'ok');
  assert.equal(polarityStatus([0.5], [0]), 'ok');
  assert.equal(polarityStatus([0, 1, 0], [0]), 'ok');
});

test('backwards wiring is detected', () => {
  assert.equal(polarityStatus([0], [1]), 'reverse');
  assert.equal(polarityStatus([0], [1, 0]), 'reverse');
});

test('unpowered and disconnected sides stay neutral', () => {
  assert.equal(polarityStatus([0], [0]), 'unpowered');
  assert.equal(polarityStatus([], [0]), 'unknown');
  assert.equal(polarityStatus([1], []), 'unknown');
});

test('polarized parts point at real pins', () => {
  for (const [type, def] of Object.entries(DEFS)) {
    if (!def.polarity) continue;
    for (const idx of [...(def.polarity.pos || []), ...(def.polarity.neg || [])]) {
      assert.ok(Number.isInteger(idx) && idx >= 0 && idx < def.pins.length, `${type} pin ${idx}`);
    }
  }
});

test('the polarized set matches real-life parts', () => {
  const marked = Object.entries(DEFS).filter(([, d]) => d.polarity).map(([t]) => t).sort();
  assert.deepEqual(marked, ['aa', 'battery', 'buck', 'buzzer', 'cap-elec', 'coin', 'dht', 'joystick', 'lcd', 'led', 'oled', 'rain', 'relay', 'rgb', 'seg', 'servo', 'soil', 'sonar', 'water']);
});

test('a relay with reversed power stays off', () => {
  const uno = { id: 'u', type: 'uno', x: 0, y: 0, rot: 0 };
  const relay = { id: 'r', type: 'relay', x: 300, y: 0, rot: 0, props: { ...DEFS.relay.props } };
  const state = { parts: [uno, relay], wires: [] };
  const sim = { pinStates: new Map(), serialBaud: 9600 };
  const hal = createSimHal({ state, sim, updatePinEdge() {}, onSerialPrint() {}, onSerialBegin() {}, onRender() {} });
  const pinIdx = (name) => DEFS.uno.pins.findIndex((p) => p.n === name);
  const wirePower = (vcc, gnd) => {
    state.wires = [
      { id: 'p1', a: { p: 'u', i: vcc }, b: { p: 'r', i: 0 } },
      { id: 'p2', a: { p: 'u', i: gnd }, b: { p: 'r', i: 1 } },
      { id: 'p3', a: { p: 'u', i: pinIdx('D7') }, b: { p: 'r', i: 2 } }
    ];
  };

  wirePower(pinIdx('5V'), pinIdx('GND'));
  hal.applyWorkerTelemetry({ pins: { 7: { logicLevel: true } } });
  assert.equal(relay._rev, false);
  assert.equal(relay.props.on, true);

  wirePower(pinIdx('GND'), pinIdx('5V'));
  hal.driveCircuitFromPins();
  assert.equal(relay._rev, true);
  assert.equal(relay.props.on, false);
});

test('an LED with no return path stays dark', () => {
  const uno = { id: 'u', type: 'uno', x: 0, y: 0, rot: 0 };
  const led = { id: 'l', type: 'led', x: 200, y: 0, rot: 0, props: { ...DEFS.led.props } };
  const state = { parts: [uno, led], wires: [] };
  const sim = { pinStates: new Map(), serialBaud: 9600 };
  const hal = createSimHal({ state, sim, updatePinEdge() {}, onSerialPrint() {}, onSerialBegin() {}, onRender() {} });

  state.wires = [{ id: 'w1', a: { p: 'u', i: 2 }, b: { p: 'l', i: 0 } }];
  hal.applyWorkerTelemetry({ pins: { 13: { logicLevel: true } } });
  assert.equal(led._rev, false);
  assert.equal(led.props.glow, false);
  assert.equal(led.brightness, 0);
});

test('a backwards LED is flagged and stays dark', () => {
  const uno = { id: 'u', type: 'uno', x: 0, y: 0, rot: 0 };
  const led = { id: 'l', type: 'led', x: 200, y: 0, rot: 0, props: { ...DEFS.led.props } };
  const state = { parts: [uno, led], wires: [] };
  const sim = { pinStates: new Map(), serialBaud: 9600 };
  const hal = createSimHal({ state, sim, updatePinEdge() {}, onSerialPrint() {}, onSerialBegin() {}, onRender() {} });
  const wireUp = (d13Pin, ledPin) => {
    state.wires = [
      { id: 'w1', a: { p: 'u', i: d13Pin }, b: { p: 'l', i: ledPin } },
      { id: 'w2', a: { p: 'u', i: 1 }, b: { p: 'l', i: ledPin === 0 ? 1 : 0 } }
    ];
  };

  wireUp(2, 0); // D13 -> anode, GND -> cathode
  hal.applyWorkerTelemetry({ pins: { 13: { logicLevel: true } } });
  assert.equal(led._rev, false);
  assert.equal(led.props.glow, true);

  wireUp(2, 1); // D13 -> cathode, GND -> anode
  hal.driveCircuitFromPins();
  assert.equal(led._rev, true);
  assert.equal(led.props.glow, false);

  wireUp(2, 0);
  hal.driveCircuitFromPins();
  assert.equal(led._rev, false);
  assert.equal(led.props.glow, true);
});