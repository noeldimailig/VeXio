import { BOARD_DISPLAY_DEFS, DIGITS } from './boards-displays.js';
import { LIGHT_INPUT_DEFS } from './lights-inputs.js';
import { OUTPUT_POWER_DEFS } from './outputs-power.js';

export const DEFS = {
  ...BOARD_DISPLAY_DEFS,
  ...LIGHT_INPUT_DEFS,
  ...OUTPUT_POWER_DEFS
};

function cyc(p, k, list) {
  const i = list.indexOf(p.props[k]);
  p.props[k] = list[(i + 1) % list.length];
}

const ACT = {
  uno: ['toggle the power LED', 'Power LED', (p) => { p.props.led = !p.props.led; }],
  lcd: ['toggle the backlight', 'Backlight', (p) => { p.props.light = !p.props.light; }],
  oled: ['turn the display on or off', 'Display', (p) => { p.props.on = !p.props.on; }],
  led: ['toggle the glow', 'Glow', (p) => { p.props.glow = !p.props.glow; }],
  rgb: ['change the color', 'Next color', (p) => cyc(p, 'color', DEFS.rgb.fields[0].o.map((o) => o[1]))],
  seg: ['show the next digit', 'Next digit', (p) => cyc(p, 'digit', DIGITS.map((o) => o[1]))],
  seg4: ['start or stop the live clock', 'Live clock', (p) => { p.props.live = !p.props.live; }],
  pot: ['turn the knob', 'Turn knob', (p) => { p.props.pos = p.props.pos >= 100 ? 0 : Math.min(100, Math.floor(p.props.pos / 25) * 25 + 25); }],
  resistor: ['pick the next value', 'Next value', (p) => {
    const vals = [100, 220, 330, 470, 1000, 4700, 10000, 100000];
    p.props.ohms = vals[(vals.indexOf(p.props.ohms) + 1) % vals.length];
  }],
  servo: ['move the horn', 'Move horn', (p) => cyc(p, 'angle', [0, 90, 180])],
  stepper: ['turn the shaft', 'Turn shaft', (p) => { p.props.angle = (p.props.angle + 45) % 360; }],
  buzzer: ['toggle the buzzer', 'Beep', (p) => { p.props.on = !p.props.on; }],
  relay: ['toggle the indicator LED', 'Relay LED', (p) => { p.props.on = !p.props.on; }]
};

for (const k of Object.keys(ACT)) {
  DEFS[k].hint = ACT[k][0];
  DEFS[k].act = ACT[k][1];
  DEFS[k].click = ACT[k][2];
}
DEFS.button.press = true;

export const ORDER = ['uno', 'breadboard', 'breadboard-lg', 'lcd', 'oled', 'led', 'rgb', 'seg', 'seg4', 'button', 'pot', 'ldr', 'resistor', 'buzzer', 'servo', 'stepper', 'sonar', 'dht', 'relay', 'battery', 'aa', 'coin'];
export const WIRE_COLORS = ['#ffd23f', '#ff6b6b', '#4ade80', '#38bdf8', '#c084fc', '#fb923c', '#f1f5f9', '#94a3b8'];
