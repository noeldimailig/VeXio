import { DEFS } from './src/ui/parts/index.js';
import { buildNets } from './src/ui/sketch.js';
import { createSimHal } from './src/ui/sim-hal.js';
const pinIndex = (type, name) => DEFS[type].pins.findIndex((p) => p.n === name);
const wire = (a, ai, b, bi) => ({ id: 'w1', a: { p: a, i: ai }, b: { p: b, i: bi } });
const uno = { id: 'u', type: 'uno', x: 0, y: 0, rot: 0 };
const cap = { id: 'c', type: 'cap', x: 200, y: 0, rot: 0, props: { ...DEFS.cap.props } };
const led = { id: 'l', type: 'led', x: 300, y: 0, rot: 0, props: { ...DEFS.led.props } };
const wires = [
  wire('c', 0, 'u', pinIndex('uno', 'D9 (PWM)')),
  wire('c', 1, 'l', 0),
  wire('l', 1, 'u', pinIndex('uno', 'GND'))
];
const state = { parts: [uno, cap, led], wires, _topo: 1 };
const { find, groups } = buildNets(state.parts, state.wires, DEFS);
console.log('D9 root', find('u:' + pinIndex('uno', 'D9 (PWM)')));
console.log('cap0 root', find('c:0'));
console.log('cap1 root', find('c:1'));
console.log('led0 root', find('l:0'));
const sim = { pinStates: new Map([[9, { digital: 0, pwm: 128, freq: 490 }]]), serialBaud: 9600, _topo: 1 };
const hal = createSimHal({ state, sim, updatePinEdge() {}, onSerialPrint() {}, onSerialBegin() {}, onRender() {} });
hal.driveCircuitFromPins();
console.log('cap', { pass: cap._pass, charge: cap._charge, on: cap._on, dead: cap._dead });
console.log('led', led.brightness, led.props.glow);
