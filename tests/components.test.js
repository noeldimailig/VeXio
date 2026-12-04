import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFS } from '../src/ui/parts/index.js';
import { createSimHal } from '../src/ui/sim-hal.js';

const pinIndex = (type, name) => DEFS[type].pins.findIndex((p) => p.n === name);
const wire = (a, ai, b, bi) => ({ id: `w-${a}-${ai}-${b}-${bi}`, a: { p: a, i: ai }, b: { p: b, i: bi } });
const simOf = (parts, wires) => {
  const state = { parts, wires, _topo: 1 };
  const sim = { pinStates: new Map(), serialBaud: 9600, _topo: 1 };
  const hal = createSimHal({
    state, sim,
    updatePinEdge() {}, onSerialPrint() {}, onSerialBegin() {}, onRender() {}
  });
  return { state, sim, hal };
};
const uno = { id: 'u', type: 'uno', x: 0, y: 0, rot: 0 };
const part = (id, type, props) => ({ id, type, x: 200, y: 0, rot: 0, props: { ...DEFS[type].props, ...props } });

test('a closed slide switch pulls its throw low', () => {
  const sw = part('sw', 'switch', { closed: true });
  const { hal } = simOf([uno, sw], [
    wire('sw', 0, 'u', pinIndex('uno', 'GND')),
    wire('sw', 1, 'u', pinIndex('uno', 'D2'))
  ]);
  const snap = hal.getUiInputSnapshot();
  assert.equal(snap.digital[2], 0);
});

test('an open switch releases its throw to the pull-up', () => {
  const sw = part('sw', 'switch', { closed: false });
  const { hal } = simOf([uno, sw], [
    wire('sw', 0, 'u', pinIndex('uno', 'GND')),
    wire('sw', 1, 'u', pinIndex('uno', 'D2'))
  ]);
  const snap = hal.getUiInputSnapshot();
  assert.equal(snap.digital[2], null);
});

test('a keypad key is visible on its column while its row is low', () => {
  const kp = part('kp', 'keypad', { key: '1' });
  const { sim, hal } = simOf([uno, kp], [
    wire('kp', 0, 'u', pinIndex('uno', 'D2')),
    wire('kp', 4, 'u', pinIndex('uno', 'D3 (PWM)'))
  ]);
  sim.pinStates.set(2, { digital: 0, pwm: 0, freq: 0 });
  const snap = hal.getUiInputSnapshot();
  assert.equal(snap.digital[3], 0);
});

test('a joystick feeds its axis and button', () => {
  const joy = part('joy', 'joystick', { x: 75, y: 25, pressed: true });
  const { hal } = simOf([uno, joy], [
    wire('joy', 0, 'u', pinIndex('uno', 'GND')),
    wire('joy', 1, 'u', pinIndex('uno', '5V')),
    wire('joy', 2, 'u', pinIndex('uno', 'A0')),
    wire('joy', 3, 'u', pinIndex('uno', 'A1')),
    wire('joy', 4, 'u', pinIndex('uno', 'D2'))
  ]);
  const snap = hal.getUiInputSnapshot();
  assert.ok(Math.abs(snap.analog[0] - 3.75) < 0.01);
  assert.ok(Math.abs(snap.analog[1] - 1.25) < 0.01);
  assert.equal(snap.digital[2], 0);
});

test('a reversed joystick stops feeding inputs', () => {
  const joy = part('joy', 'joystick', { x: 75, y: 25, pressed: true });
  const { hal } = simOf([uno, joy], [
    wire('joy', 0, 'u', pinIndex('uno', '5V')),
    wire('joy', 1, 'u', pinIndex('uno', 'GND')),
    wire('joy', 2, 'u', pinIndex('uno', 'A0')),
    wire('joy', 4, 'u', pinIndex('uno', 'D2'))
  ]);
  hal.driveCircuitFromPins();
  assert.equal(joy._rev, true);
  assert.equal(joy._dead, true);
  const snap = hal.getUiInputSnapshot();
  assert.equal(snap.analog[0], 0);
  assert.equal(snap.digital[2], null);
});

test('a DC motor runs and reverses with its wiring', () => {
  const motor = part('m', 'motor', {});
  const { sim, hal } = simOf([uno, motor], [
    wire('m', 0, 'u', pinIndex('uno', 'D9 (PWM)')),
    wire('m', 1, 'u', pinIndex('uno', 'GND'))
  ]);
  sim.pinStates.set(9, { digital: 1, pwm: 255, freq: 0 });
  hal.driveCircuitFromPins();
  assert.equal(motor.props.on, true);
  assert.equal(motor.props.dir, 1);
  assert.equal(motor.props.speed, 100);
});

test('an open switch can use its normally closed contact', () => {
  const sw = part('sw', 'switch', { closed: false });
  const { hal } = simOf([uno, sw], [
    wire('sw', 0, 'u', pinIndex('uno', 'GND')),
    wire('sw', 2, 'u', pinIndex('uno', 'D2'))
  ]);
  const snap = hal.getUiInputSnapshot();
  assert.equal(snap.digital[2], 0);
});

test('reversing motor leads reverses the spin', () => {
  const motor = part('m', 'motor', {});
  const { sim, hal } = simOf([uno, motor], [
    wire('m', 0, 'u', pinIndex('uno', 'GND')),
    wire('m', 1, 'u', pinIndex('uno', 'D9 (PWM)'))
  ]);
  sim.pinStates.set(9, { digital: 1, pwm: 255, freq: 0 });
  hal.driveCircuitFromPins();
  assert.equal(motor.props.on, true);
  assert.equal(motor.props.dir, -1);
});


test('a three-position slider selects left, middle, or right', () => {
  const sw = part('sw', 'switch3', { pos: 'left' });
  const { state, hal } = simOf([uno, sw], [
    wire('sw', 0, 'u', pinIndex('uno', 'GND')),
    wire('sw', 1, 'u', pinIndex('uno', 'D2')),
    wire('sw', 2, 'u', pinIndex('uno', 'D3 (PWM)'))
  ]);
  assert.equal(hal.getUiInputSnapshot().digital[2], 0);
  assert.equal(hal.getUiInputSnapshot().digital[3], null);

  sw.props.pos = 'right';
  state._topo++;
  assert.equal(hal.getUiInputSnapshot().digital[2], null);
  assert.equal(hal.getUiInputSnapshot().digital[3], 0);

  sw.props.pos = 'middle';
  state._topo++;
  assert.equal(hal.getUiInputSnapshot().digital[2], null);
  assert.equal(hal.getUiInputSnapshot().digital[3], null);
});

test('a buck converter powers a load at its set output', () => {
  const buck = part('b', 'buck', { vout: 3.3 });
  const motor = part('m', 'motor', {});
  const { hal } = simOf([uno, buck, motor], [
    wire('b', 0, 'u', pinIndex('uno', '5V')),
    wire('b', 1, 'u', pinIndex('uno', 'GND')),
    wire('b', 2, 'm', 0),
    wire('b', 3, 'm', 1)
  ]);
  hal.driveCircuitFromPins();
  assert.equal(buck._buckOn, true);
  assert.equal(motor.props.on, true);
  assert.equal(motor.props.speed, 66);
});

test('a reversed buck input shuts its output down', () => {
  const buck = part('b', 'buck', { vout: 3.3 });
  const motor = part('m', 'motor', {});
  const { hal } = simOf([uno, buck, motor], [
    wire('b', 0, 'u', pinIndex('uno', 'GND')),
    wire('b', 1, 'u', pinIndex('uno', '5V')),
    wire('b', 2, 'm', 0),
    wire('b', 3, 'm', 1)
  ]);
  hal.driveCircuitFromPins();
  assert.equal(buck._rev, true);
  assert.equal(buck._buckOn, false);
  assert.equal(motor.props.on, false);
});

test('a soil sensor reports dry and wet readings', () => {
  const soil = part('s', 'soil', { moisture: 20, threshold: 40 });
  const { hal } = simOf([uno, soil], [
    wire('s', 0, 'u', pinIndex('uno', '5V')),
    wire('s', 1, 'u', pinIndex('uno', 'GND')),
    wire('s', 2, 'u', pinIndex('uno', 'D2')),
    wire('s', 3, 'u', pinIndex('uno', 'A0'))
  ]);
  hal.driveCircuitFromPins();
  let snap = hal.getUiInputSnapshot();
  assert.ok(Math.abs(snap.analog[0] - 3.9) < 0.01);
  assert.equal(snap.digital[2], 1);

  soil.props.moisture = 80;
  snap = hal.getUiInputSnapshot();
  assert.ok(Math.abs(snap.analog[0] - 2.1) < 0.01);
  assert.equal(snap.digital[2], 0);
});

test('a rain sensor gets wetter and crosses its threshold', () => {
  const rain = part('r', 'rain', { wetness: 80, threshold: 45 });
  const { hal } = simOf([uno, rain], [
    wire('r', 0, 'u', pinIndex('uno', '5V')),
    wire('r', 1, 'u', pinIndex('uno', 'GND')),
    wire('r', 2, 'u', pinIndex('uno', 'D3 (PWM)')),
    wire('r', 3, 'u', pinIndex('uno', 'A1'))
  ]);
  hal.driveCircuitFromPins();
  const snap = hal.getUiInputSnapshot();
  assert.ok(Math.abs(snap.analog[1] - 3.7) < 0.01);
  assert.equal(snap.digital[3], 0);
});


test('a water level sensor follows depth and threshold', () => {
  const water = part('w', 'water', { level: 25, threshold: 50 });
  const { hal } = simOf([uno, water], [
    wire('w', 0, 'u', pinIndex('uno', '5V')),
    wire('w', 1, 'u', pinIndex('uno', 'GND')),
    wire('w', 2, 'u', pinIndex('uno', 'D4')),
    wire('w', 3, 'u', pinIndex('uno', 'A2'))
  ]);
  hal.driveCircuitFromPins();
  let snap = hal.getUiInputSnapshot();
  assert.ok(Math.abs(snap.analog[2] - 1.5) < 0.01);
  assert.equal(snap.digital[4], 1);

  water.props.level = 75;
  snap = hal.getUiInputSnapshot();
  assert.ok(Math.abs(snap.analog[2] - 3.5) < 0.01);
  assert.equal(snap.digital[4], 0);
});


test('a ceramic capacitor stores charge but blocks steady current', () => {
  const cap = part('c', 'cap', { farads: 100e-9 });
  const { hal } = simOf([uno, cap], [
    wire('c', 0, 'u', pinIndex('uno', '5V')),
    wire('c', 1, 'u', pinIndex('uno', 'GND'))
  ]);
  hal.driveCircuitFromPins();
  assert.equal(cap._charge, 1);

  const series = part('cs', 'cap', {});
  const led = part('l', 'led', {});
  const seriesSim = simOf([uno, series, led], [
    wire('cs', 0, 'u', pinIndex('uno', 'D9 (PWM)')),
    wire('cs', 1, 'l', 0),
    wire('l', 1, 'u', pinIndex('uno', 'GND'))
  ]);
  seriesSim.sim.pinStates.set(9, { digital: 1, pwm: 255, freq: 0 });
  seriesSim.hal.driveCircuitFromPins();
  assert.equal(series._charge, 0);
  assert.equal(led.props.glow, false);
});


test('a capacitor couples a changing signal but still blocks DC', () => {
  const cap = part('c', 'cap', {});
  const led = part('l', 'led', {});
  const { sim, hal } = simOf([uno, cap, led], [
    wire('c', 0, 'u', pinIndex('uno', 'D9 (PWM)')),
    wire('c', 1, 'l', 0),
    wire('l', 1, 'u', pinIndex('uno', 'GND'))
  ]);
  sim.pinStates.set(9, { digital: 0, pwm: 128, freq: 490 });
  hal.driveCircuitFromPins();
  assert.equal(cap._pass, true);
  assert.equal(led.props.glow, true);
  assert.ok(Math.abs(led.brightness - 128 / 255) < 0.01);

  sim.pinStates.set(9, { digital: 1, pwm: 255, freq: 0 });
  hal.driveCircuitFromPins();
  assert.equal(cap._pass, false);
  assert.equal(led.props.glow, false);
});

test('an electrolytic capacitor warns when reversed', () => {
  const cap = part('c', 'cap-elec', {});
  const { hal } = simOf([uno, cap], [
    wire('c', 0, 'u', pinIndex('uno', 'GND')),
    wire('c', 1, 'u', pinIndex('uno', '5V'))
  ]);
  hal.driveCircuitFromPins();
  assert.equal(cap._rev, true);
  assert.equal(cap._charge, 0);
});

test('an NPN transistor switches a low-side LED', () => {
  const tr = part('t', 'transistor', { kind: 'npn' });
  const led = part('l', 'led', {});
  const { sim, hal } = simOf([uno, tr, led], [
    wire('l', 0, 'u', pinIndex('uno', '5V')),
    wire('l', 1, 't', 2),
    wire('t', 0, 'u', pinIndex('uno', 'GND')),
    wire('t', 1, 'u', pinIndex('uno', 'D2'))
  ]);
  sim.pinStates.set(2, { digital: 1, pwm: 255, freq: 0 });
  hal.driveCircuitFromPins();
  assert.equal(tr._on, true);
  assert.equal(tr._short, false);
  assert.equal(led.props.glow, true);
  assert.equal(led.brightness, 1);

  sim.pinStates.set(2, { digital: 0, pwm: 0, freq: 0 });
  hal.driveCircuitFromPins();
  assert.equal(tr._on, false);
  assert.equal(led.props.glow, false);
});

test('a PNP transistor switches a high-side LED', () => {
  const tr = part('t', 'transistor', { kind: 'pnp' });
  const led = part('l', 'led', {});
  const { sim, hal } = simOf([uno, tr, led], [
    wire('t', 0, 'u', pinIndex('uno', '5V')),
    wire('t', 2, 'l', 0),
    wire('l', 1, 'u', pinIndex('uno', 'GND')),
    wire('t', 1, 'u', pinIndex('uno', 'D2'))
  ]);
  sim.pinStates.set(2, { digital: 0, pwm: 0, freq: 0 });
  hal.driveCircuitFromPins();
  assert.equal(tr._on, true);
  assert.equal(led.props.glow, true);

  sim.pinStates.set(2, { digital: 1, pwm: 255, freq: 0 });
  hal.driveCircuitFromPins();
  assert.equal(tr._on, false);
  assert.equal(led.props.glow, false);
});

test('a transformer passes a PWM signal but not DC', () => {
  const xf = part('x', 'transformer', { ratio: 0.5 });
  const led = part('l', 'led', {});
  const { sim, hal } = simOf([uno, xf, led], [
    wire('x', 0, 'u', pinIndex('uno', 'D9 (PWM)')),
    wire('x', 1, 'u', pinIndex('uno', 'GND')),
    wire('x', 2, 'l', 0),
    wire('l', 1, 'x', 3)
  ]);
  sim.pinStates.set(9, { digital: 0, pwm: 128, freq: 490 });
  hal.driveCircuitFromPins();
  assert.equal(xf._acOn, true);
  assert.ok(Math.abs(led.brightness - (128 / 255) * 0.5) < 0.01);
  assert.equal(led.props.glow, true);

  sim.pinStates.set(9, { digital: 1, pwm: 255, freq: 0 });
  hal.driveCircuitFromPins();
  assert.equal(xf._acOn, false);
  assert.equal(led.props.glow, false);
});

test('a sensor powered by a buck uses the regulated voltage', () => {
  const buck = part('b', 'buck', { vout: 3.3 });
  const soil = part('s', 'soil', { moisture: 20, threshold: 40 });
  const { hal } = simOf([uno, buck, soil], [
    wire('b', 0, 'u', pinIndex('uno', '5V')),
    wire('b', 1, 'u', pinIndex('uno', 'GND')),
    wire('b', 2, 's', 0),
    wire('b', 3, 's', 1),
    wire('s', 2, 'u', pinIndex('uno', 'D2')),
    wire('s', 3, 'u', pinIndex('uno', 'A0'))
  ]);
  hal.driveCircuitFromPins();
  const snap = hal.getUiInputSnapshot();
  assert.ok(Math.abs(snap.analog[0] - 2.574) < 0.01);
  assert.equal(snap.digital[2], 1);
});

test('a speaker only sounds with a complete signal path', () => {
  const spk = part('spk', 'speaker', {});
  const { sim, hal } = simOf([uno, spk], [
    wire('spk', 0, 'u', pinIndex('uno', 'D8')),
    wire('spk', 1, 'u', pinIndex('uno', 'GND'))
  ]);
  sim.pinStates.set(8, { digital: 1, pwm: 255, freq: 440 });
  hal.driveCircuitFromPins();
  assert.equal(spk.props.on, true);
  assert.equal(spk.props.freq, 440);
});

test('a speaker with one lead disconnected stays silent', () => {
  const spk = part('spk', 'speaker', { on: true });
  const { sim, hal } = simOf([uno, spk], [
    wire('spk', 0, 'u', pinIndex('uno', 'D8'))
  ]);
  sim.pinStates.set(8, { digital: 1, pwm: 255, freq: 440 });
  hal.driveCircuitFromPins();
  assert.equal(spk.props.on, false);
});
