import { MONO, esc, pin, legs, sheen } from '../svg-utils.js';

const ledPins = [pin('Anode (+)', 9, 78, 0, 1), pin('Cathode (-)', 23, 78, 0, 1)];
function ledArt(p) {
  const c = esc(p.props.color);
  const bright = p.props.glow ? Math.max(0.1, Math.min(1, Number(p.brightness ?? 1))) : 0;
  let s = '';
  if (bright > 0) s += `<circle cx="16" cy="26" r="${16 + bright * 10}" fill="${c}" opacity="${(bright * 0.65).toFixed(2)}" filter="url(#fGlow)"/>`;
  s += '<path d="M9 50 V78" stroke="#c9ced6" stroke-width="2.2" stroke-linecap="round"/><path d="M23 50 V78" stroke="#c9ced6" stroke-width="2.2" stroke-linecap="round"/>';
  s += `<path d="M3 46 V22 A13 17 0 0 1 29 22 V46 Z" fill="${c}" fill-opacity="${bright > 0 ? (0.7 + bright * 0.25).toFixed(2) : '.88'}" stroke="rgba(0,0,0,.35)"/>`;
  s += `<rect x="1" y="46" width="30" height="5" rx="1.5" fill="${c}" stroke="rgba(0,0,0,.35)"/>`;
  s += '<text x="5.4" y="50.4" font-size="6.2" font-weight="700" fill="#fff" stroke="rgba(0,0,0,.45)" stroke-width=".35" paint-order="stroke" ' + MONO + '>+</text>';
  s += '<text x="26.6" y="50.4" text-anchor="end" font-size="6.2" font-weight="700" fill="#fff" stroke="rgba(0,0,0,.45)" stroke-width=".35" paint-order="stroke" ' + MONO + '>−</text>';
  s += '<path d="M12 46 V31 L16 27 L20 31 V46" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="1.2"/>';
  s += '<ellipse cx="10" cy="16" rx="2.8" ry="6" fill="#fff" opacity=".4" transform="rotate(-12 10 16)"/>';
  return s;
}

const rgbPins = [pin('R', 2, 82, 0, 1), pin('GND (common -)', 16, 82, 0, 1), pin('G', 30, 82, 0, 1), pin('B', 44, 82, 0, 1)];
function rgbArt(p) {
  const c = esc(p.props.color);
  const off = p.props.color === '#dfe4ec';
  let s = '';
  if (!off) s += `<circle cx="23" cy="28" r="26" fill="${c}" opacity=".6" filter="url(#fGlow)"/>`;
  s += legs([[2, 82], [16, 82], [30, 82], [44, 82]], 52);
  s += `<path d="M7 48 V24 A16 18 0 0 1 39 24 V48 Z" fill="${c}" fill-opacity=".78" stroke="rgba(0,0,0,.35)"/>`;
  s += `<rect x="5" y="48" width="36" height="5" rx="1.5" fill="${c}" stroke="rgba(0,0,0,.35)"/>`;
  s += '<text x="16" y="52.5" text-anchor="middle" font-size="6" font-weight="700" fill="#fff" stroke="rgba(0,0,0,.45)" stroke-width=".35" paint-order="stroke" ' + MONO + '>−</text>';
  s += '<path d="M15 48 V36 M23 48 V32 M31 48 V36" stroke="rgba(0,0,0,.35)" stroke-width="1.4" fill="none"/>';
  s += '<ellipse cx="15" cy="18" rx="3" ry="7" fill="#fff" opacity=".4" transform="rotate(-12 15 18)"/>';
  return s;
}

const btnPins = [pin('1a', 8, 8, -1, 0), pin('1b', 36, 8, 1, 0), pin('2a', 8, 36, -1, 0), pin('2b', 36, 36, 1, 0)];
function buttonArt(p) {
  const down = !!(p.pressed || p.props.latched);
  let s = '<rect width="44" height="44" rx="5" fill="#2a2f3b" stroke="#4a5266"/>' + sheen(0, 0, 44, 44, 5);
  for (const [qx, qy] of [[4, 6], [32, 6], [4, 34], [32, 34]]) {
    s += `<rect x="${qx}" y="${qy}" width="8" height="4" fill="#c0c5cd"/>`;
  }
  s += `<circle cx="22" cy="22" r="${down ? 10 : 12}" fill="${esc(p.props.color)}" stroke="rgba(0,0,0,.45)"${down ? ' opacity=".75"' : ''}/><circle cx="22" cy="22" r="${down ? 6 : 8}" fill="#fff" opacity=".18"/>`;
  return s;
}

const potPins = [pin('Terminal 1', 6, 60, 0, 1), pin('Wiper', 20, 60, 0, 1), pin('Terminal 2', 34, 60, 0, 1)];
function potArt(p) {
  const a = -135 + 2.7 * p.props.pos;
  const kLabel = p.props.ohms >= 1000 ? `${Math.round(p.props.ohms / 1000)}k` : `${p.props.ohms || 100}`;
  return legs([[6, 60], [20, 60], [34, 60]], 40) +
    '<rect width="40" height="42" rx="4" fill="#245fd2" stroke="#173a75"/>' + sheen(0, 0, 40, 42, 4) + '<circle cx="20" cy="20" r="15" fill="#1b4fb8"/>' +
    `<g transform="rotate(${a} 20 20)"><circle cx="20" cy="20" r="12.5" fill="url(#gSilver)" stroke="#7c828a"/><rect x="18.4" y="9" width="3.2" height="11" rx="1.4" fill="#27303d"/></g>` +
    `<text x="20" y="39.5" text-anchor="middle" font-size="5" fill="#cfe0ff" ${MONO}>${esc(kLabel)}</text>`;
}

const ldrPins = [pin('Lead 1', 9, 58, 0, 1), pin('Lead 2', 23, 58, 0, 1)];
function ldrArt(p) {
  const lit = Math.max(0, Math.min(100, Number(p.props.light ?? 50)));
  let s = legs([[9, 58], [23, 58]], 28) +
    '<circle cx="16" cy="16" r="15" fill="#d3ad63" stroke="#8a6a2c"/><circle cx="16" cy="16" r="12" fill="none" stroke="#b98e43"/>' +
    '<path d="M6 9 H26 L7 13 H26 L7 17 H26 L7 21 H24" fill="none" stroke="#6b3d12" stroke-width="1.6" stroke-linejoin="round"/>';
  if (lit > 10) s += `<circle cx="16" cy="16" r="13" fill="#fff3b0" opacity="${(lit / 320).toFixed(2)}"/>`;
  return s;
}


const switchPins = [pin('COM', 25, 36), pin('NO', 40, 36), pin('NC', 10, 36)];
function switchArt(p) {
  const closed = !!p.props.closed;
  const leverX = closed ? 27 : 15;
  let s = legs([[10, 36], [25, 36], [40, 36]], 28);
  s += '<rect x="1" y="3" width="48" height="25" rx="4" fill="#1b1f27" stroke="#0a0c10"/>' + sheen(1, 3, 48, 25, 4);
  s += '<rect x="4" y="6" width="42" height="19" rx="2.5" fill="#2d3441" stroke="#4d5766"/>';
  s += '<path d="M9 21.5 H41" stroke="#596475" stroke-width="2.2" stroke-linecap="round"/>';
  s += `<rect x="${leverX}" y="7" width="14" height="18" rx="3" fill="#c6ccd6" stroke="#747d8a"/><rect x="${leverX + 2}" y="9" width="10" height="14" rx="2" fill="#eef2f8"/>`;
  s += `<path d="M10 22 H${closed ? 40 : 25}" stroke="${closed ? '#ffcf5a' : '#6c7686'}" stroke-width="2.4" stroke-linecap="round"/>`;
  s += '<text x="10" y="44" text-anchor="middle" font-size="4.6" fill="#c9d1de" ' + MONO + '>NC</text>';
  s += '<text x="25" y="44" text-anchor="middle" font-size="4.6" fill="#c9d1de" ' + MONO + '>COM</text>';
  s += '<text x="40" y="44" text-anchor="middle" font-size="4.6" fill="#c9d1de" ' + MONO + '>NO</text>';
  return s;
}


const switch3Pins = [pin('COM', 25, 36), pin('L', 10, 36), pin('R', 40, 36)];
function switch3Art(p) {
  const pos = p.props.pos || 'middle';
  const leverX = pos === 'left' ? 7 : pos === 'right' ? 33 : 20;
  let s = legs([[10, 36], [25, 36], [40, 36]], 28);
  s += '<rect x="1" y="3" width="48" height="25" rx="4" fill="#1b1f27" stroke="#0a0c10"/>' + sheen(1, 3, 48, 25, 4);
  s += '<rect x="4" y="6" width="42" height="19" rx="2.5" fill="#2d3441" stroke="#4d5766"/>';
  s += '<path d="M9 21.5 H41" stroke="#596475" stroke-width="2.2" stroke-linecap="round"/>';
  for (const x of [10, 25, 40]) s += `<circle cx="${x}" cy="21.5" r="1.8" fill="#7b8798"/>`;
  s += `<rect x="${leverX}" y="7" width="12" height="18" rx="3" fill="#c6ccd6" stroke="#747d8a"/><rect x="${leverX + 2}" y="9" width="8" height="14" rx="2" fill="#eef2f8"/>`;
  if (pos !== 'middle') s += `<path d="M25 22 H${pos === 'left' ? 10 : 40}" stroke="#ffcf5a" stroke-width="2.4" stroke-linecap="round"/>`;
  s += '<text x="10" y="44" text-anchor="middle" font-size="4.6" fill="#c9d1de" ' + MONO + '>L</text>';
  s += '<text x="25" y="44" text-anchor="middle" font-size="4.6" fill="#c9d1de" ' + MONO + '>COM</text>';
  s += '<text x="40" y="44" text-anchor="middle" font-size="4.6" fill="#c9d1de" ' + MONO + '>R</text>';
  return s;
}

const joyPins = [pin('GND', 10, 94), pin('VCC', 30, 94), pin('VRx', 50, 94), pin('VRy', 70, 94), pin('SW', 90, 94)];
function joystickArt(p) {
  const x = Math.max(0, Math.min(100, Number(p.props.x ?? 50)));
  const y = Math.max(0, Math.min(100, Number(p.props.y ?? 50)));
  const tx = ((x - 50) / 50) * 3.2;
  const ty = ((y - 50) / 50) * 3.2;
  let s = '<rect x="2" y="2" width="96" height="86" rx="4" fill="#1d5fb8" stroke="#123a70"/>' + sheen(2, 2, 96, 86, 4);
  s += '<text x="50" y="12" text-anchor="middle" font-size="5.2" font-weight="700" fill="#dcecff" ' + MONO + '>JOYSTICK</text>';
  for (const cx of [18, 82]) {
    s += `<circle cx="${cx}" cy="65" r="9" fill="#174a92" stroke="#0f3367"/><circle cx="${cx}" cy="65" r="5" fill="#aeb7c4" stroke="#737c88"/><path d="M${cx - 3} 65 H${cx + 3}" stroke="#5b6470" stroke-width="1.2"/>`;
  }
  s += '<circle cx="50" cy="39" r="25" fill="#174a92" stroke="#0f3367"/>';
  s += `<g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)})"><circle cx="50" cy="39" r="18" fill="#111827" stroke="#070b12"/><circle cx="50" cy="39" r="13" fill="#313b4d"/><circle cx="50" cy="39" r="7" fill="#59657a"/><circle cx="47" cy="35" r="3" fill="#fff" opacity=".22"/></g>`;
  s += `<circle cx="50" cy="76" r="6" fill="${p.props.pressed ? '#ffd25a' : '#0f3367'}" stroke="#0a254a"/>`;
  for (const x of [10, 30, 50, 70, 90]) {
    s += `<path d="M${x} 86 V94" stroke="#c0c5cd" stroke-width="2" stroke-linecap="round"/><rect x="${x - 2}" y="92" width="4" height="4" fill="#d5b04a"/>`;
  }
  s += '<text x="10" y="85" text-anchor="middle" font-size="4.2" fill="#dcecff" ' + MONO + '>GND</text>';
  s += '<text x="30" y="85" text-anchor="middle" font-size="4.2" fill="#dcecff" ' + MONO + '>+5V</text>';
  s += '<text x="50" y="85" text-anchor="middle" font-size="4.2" fill="#dcecff" ' + MONO + '>VRx</text>';
  s += '<text x="70" y="85" text-anchor="middle" font-size="4.2" fill="#dcecff" ' + MONO + '>VRy</text>';
  s += '<text x="90" y="85" text-anchor="middle" font-size="4.2" fill="#dcecff" ' + MONO + '>SW</text>';
  s += '<text x="4" y="78" font-size="7" font-weight="700" fill="#dcecff" ' + MONO + '>−</text>';
  s += '<text x="96" y="78" text-anchor="end" font-size="7" font-weight="700" fill="#dcecff" ' + MONO + '>+</text>';
  return s;
}

export const KEYPAD_KEYS = ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D'];
const keypadPins = Array.from({ length: 8 }, (_, i) => pin(i < 4 ? `R${i + 1}` : `C${i - 3}`, 8 + i * 12, 132));
function keypadArt(p) {
  const held = String(p.props.key ?? '');
  let s = '<rect x="2" y="2" width="96" height="124" rx="6" fill="#181c24" stroke="#090b0f"/>' + sheen(2, 2, 96, 124, 6);
  s += '<text x="50" y="10" text-anchor="middle" font-size="4.8" font-weight="700" fill="#c9d4e6" ' + MONO + '>4 × 4 KEYPAD</text>';
  KEYPAD_KEYS.forEach((k, i) => {
    const r = Math.floor(i / 4);
    const c = i % 4;
    const on = held === k;
    s += `<rect x="${9 + c * 22}" y="${18 + r * 22}" width="18" height="18" rx="3" fill="${on ? '#3cb6f4' : '#2a3140'}" stroke="${on ? '#8ad9ff' : '#465064'}"/>`;
    s += `<text x="${18 + c * 22}" y="${30.5 + r * 22}" text-anchor="middle" font-size="8" font-weight="700" fill="${on ? '#04121f' : '#e8eef8'}" ${MONO}>${esc(k)}</text>`;
  });
  for (let i = 0; i < 8; i++) {
    const x = 8 + i * 12;
    const label = i < 4 ? `R${i + 1}` : `C${i - 3}`;
    s += `<text x="${x}" y="122" text-anchor="middle" font-size="4.2" fill="#b9c6da" ${MONO}>${label}</text>`;
    s += `<path d="M${x} 126 V132" stroke="#c0c5cd" stroke-width="2" stroke-linecap="round"/><rect x="${x - 2}" y="132" width="4" height="4" fill="#d5b04a"/>`;
  }
  return s;
}

export const LIGHT_INPUT_DEFS = {
  led: {
    name: '5 mm LED', w: 32, h: 80, bb: [-8, -2, 40, 84], pins: ledPins, art: ledArt,
    polarity: { pos: [0], neg: [1] },
    props: { color: '#9b4dff', glow: false },
    fields: [
      { k: 'color', l: 'Color', t: 'swatch', o: [['Purple', '#9b4dff'], ['Red', '#e5322d'], ['Green', '#2ec866'], ['Yellow', '#f6d21f'], ['Blue', '#2f78f0'], ['White', '#f1f1f1'], ['Orange', '#f28a1b']] },
      { k: 'glow', l: 'Glow on', t: 'check' }
    ]
  },
  rgb: {
    name: 'RGB LED', w: 46, h: 84, bb: [-6, -2, 52, 86], pins: rgbPins, art: rgbArt,
    polarity: { pos: [0, 2, 3], neg: [1] },
    props: { color: '#dfe4ec' },
    fields: [{ k: 'color', l: 'Light color', t: 'swatch', o: [['Off', '#dfe4ec'], ['Red', '#e5322d'], ['Green', '#2ec866'], ['Blue', '#2f78f0'], ['Yellow', '#f6d21f'], ['Cyan', '#2ad3e6'], ['Magenta', '#d83fd0'], ['White', '#ffffff']] }]
  },
  button: {
    name: 'Push button', w: 44, h: 44, bb: [-6, -3, 50, 47], pins: btnPins, art: buttonArt,
    props: { color: '#d23b3b', latched: false },
    fields: [
      { k: 'color', l: 'Cap color', t: 'swatch', o: [['Red', '#d23b3b'], ['Blue', '#3b6fd2'], ['Green', '#3bb25a'], ['Yellow', '#e3c53a'], ['White', '#e8e8e8']] },
      { k: 'latched', l: 'Hold pressed', t: 'check' }
    ]
  },
  switch: {
    name: 'Slide switch', w: 50, h: 46, bb: [-4, -2, 54, 48], pins: switchPins, art: switchArt,
    polNote: '<b>3-pin SPDT</b> &mdash; use COM + NO for a simple on/off switch; NC is the opposite contact.',
    props: { closed: false },
    fields: [{ k: 'closed', l: 'Closed (COM to NO)', t: 'check' }]
  },

  switch3: {
    name: '3-position slider', w: 50, h: 46, bb: [-4, -2, 54, 48], pins: switch3Pins, art: switch3Art,
    polNote: '<b>3-position switch</b> &mdash; left connects COM to L, right connects COM to R, and the middle position is off.',
    props: { pos: 'middle' },
    fields: [{ k: 'pos', l: 'Position', t: 'select', o: [['Left (COM to L)', 'left'], ['Middle (off)', 'middle'], ['Right (COM to R)', 'right']] }]
  },

  pot: {
    name: 'Potentiometer', w: 40, h: 60, bb: [-4, -2, 44, 62], pins: potPins, art: potArt,
    props: { pos: 50, ohms: 10000 },
    fields: [
      { k: 'pos', l: 'Knob position', t: 'range', min: 0, max: 100, unit: '%' },
      { k: 'ohms', l: 'Max resistance', t: 'select', num: true, o: [['1 kΩ', 1000], ['5 kΩ', 5000], ['10 kΩ', 10000], ['50 kΩ', 50000], ['100 kΩ', 100000]] }
    ]
  },
  joystick: {
    name: 'Joystick module', w: 100, h: 98, bb: [-3, -2, 103, 102], pins: joyPins, art: joystickArt,
    polarity: { pos: [1], neg: [0] },
    props: { x: 50, y: 50, pressed: false },
    fields: [
      { k: 'x', l: 'X axis', t: 'range', min: 0, max: 100, unit: '%' },
      { k: 'y', l: 'Y axis', t: 'range', min: 0, max: 100, unit: '%' },
      { k: 'pressed', l: 'Button pressed', t: 'check' }
    ]
  },
  keypad: {
    name: '4 × 4 keypad', w: 100, h: 136, bb: [-3, -2, 103, 140], pins: keypadPins, art: keypadArt,
    polNote: '<b>Matrix scanning</b> &mdash; press a key here while the sketch runs, then release it.',
    props: { key: '' },
    fields: [{ k: 'key', l: 'Key pressed', t: 'keypad' }]
  },

  ldr: {
    name: 'Photoresistor', w: 32, h: 60, bb: [-3, -2, 35, 62], pins: ldrPins, art: ldrArt,
    props: { light: 50 },
    fields: [{ k: 'light', l: 'Light level', t: 'range', min: 0, max: 100, unit: '%' }]
  }
};
