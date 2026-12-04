import { MONO, esc, pin, legs } from '../svg-utils.js';

const ledPins = [pin('Anode (+)', 9, 78, 0, 1), pin('Cathode (-)', 23, 78, 0, 1)];
function ledArt(p) {
  const c = esc(p.props.color);
  const bright = p.props.glow ? Math.max(0.1, Math.min(1, Number(p.brightness ?? 1))) : 0;
  let s = '';
  if (bright > 0) s += `<circle cx="16" cy="26" r="${16 + bright * 10}" fill="${c}" opacity="${(bright * 0.65).toFixed(2)}" filter="url(#fGlow)"/>`;
  s += '<path d="M9 50 V78" stroke="#c9ced6" stroke-width="2.2" stroke-linecap="round"/><path d="M23 50 V78" stroke="#c9ced6" stroke-width="2.2" stroke-linecap="round"/>';
  s += `<path d="M3 46 V22 A13 17 0 0 1 29 22 V46 Z" fill="${c}" fill-opacity="${bright > 0 ? (0.7 + bright * 0.25).toFixed(2) : '.88'}" stroke="rgba(0,0,0,.35)"/>`;
  s += `<rect x="1" y="46" width="30" height="5" rx="1.5" fill="${c}" stroke="rgba(0,0,0,.35)"/>`;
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
  s += '<path d="M15 48 V36 M23 48 V32 M31 48 V36" stroke="rgba(0,0,0,.35)" stroke-width="1.4" fill="none"/>';
  s += '<ellipse cx="15" cy="18" rx="3" ry="7" fill="#fff" opacity=".4" transform="rotate(-12 15 18)"/>';
  return s;
}

const btnPins = [pin('1a', 8, 8, -1, 0), pin('1b', 36, 8, 1, 0), pin('2a', 8, 36, -1, 0), pin('2b', 36, 36, 1, 0)];
function buttonArt(p) {
  const down = !!(p.pressed || p.props.latched);
  let s = '<rect width="44" height="44" rx="5" fill="#2a2f3b" stroke="#4a5266"/>';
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
    '<rect width="40" height="42" rx="4" fill="#2a5db0" stroke="#173a75"/><circle cx="20" cy="20" r="15" fill="#1d4590"/>' +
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

export const LIGHT_INPUT_DEFS = {
  led: {
    name: '5 mm LED', w: 32, h: 80, bb: [-8, -2, 40, 84], pins: ledPins, art: ledArt,
    props: { color: '#8b3fd8', glow: false },
    fields: [
      { k: 'color', l: 'Color', t: 'swatch', o: [['Purple', '#8b3fd8'], ['Red', '#e5322d'], ['Green', '#2ec866'], ['Yellow', '#f6d21f'], ['Blue', '#2f78f0'], ['White', '#f1f1f1'], ['Orange', '#f28a1b']] },
      { k: 'glow', l: 'Glow on', t: 'check' }
    ]
  },
  rgb: {
    name: 'RGB LED', w: 46, h: 84, bb: [-6, -2, 52, 86], pins: rgbPins, art: rgbArt,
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
  pot: {
    name: 'Potentiometer', w: 40, h: 60, bb: [-4, -2, 44, 62], pins: potPins, art: potArt,
    props: { pos: 50, ohms: 10000 },
    fields: [
      { k: 'pos', l: 'Knob position', t: 'range', min: 0, max: 100, unit: '%' },
      { k: 'ohms', l: 'Max resistance', t: 'select', num: true, o: [['1 kΩ', 1000], ['5 kΩ', 5000], ['10 kΩ', 10000], ['50 kΩ', 50000], ['100 kΩ', 100000]] }
    ]
  },
  ldr: {
    name: 'Photoresistor', w: 32, h: 60, bb: [-3, -2, 35, 62], pins: ldrPins, art: ldrArt,
    props: { light: 50 },
    fields: [{ k: 'light', l: 'Light level', t: 'range', min: 0, max: 100, unit: '%' }]
  }
};
