import { MONO, esc, pin, legs, sheen } from '../svg-utils.js';

export const RES_COL = {
  k: { hex: '#111111', name: 'Black', d: 0, m: 1 },
  n: { hex: '#8a4b1f', name: 'Brown', d: 1, m: 10, tol: '±1%' },
  r: { hex: '#ff2d2d', name: 'Red', d: 2, m: 100, tol: '±2%' },
  o: { hex: '#ff8a1e', name: 'Orange', d: 3, m: 1000 },
  y: { hex: '#ffd60a', name: 'Yellow', d: 4, m: 10000 },
  g: { hex: '#17c964', name: 'Green', d: 5, m: 100000 },
  e: { hex: '#2f7bff', name: 'Blue', d: 6, m: 1000000 },
  v: { hex: '#a855f7', name: 'Violet', d: 7, m: 10000000 },
  a: { hex: '#9aa3ad', name: 'Gray', d: 8 },
  w: { hex: '#f8fafc', name: 'White', d: 9 },
  d: { hex: '#e0b13e', name: 'Gold', m: 0.1, tol: '±5%' },
  s: { hex: '#cbd5e1', name: 'Silver', m: 0.01, tol: '±10%' }
};
const DIGIT_COL = ['k', 'n', 'r', 'o', 'y', 'g', 'e', 'v', 'a', 'w'];

export function bandsFromOhms(ohms) {
  const raw = Number(ohms);
  const n = Number.isFinite(raw) && raw > 0 ? Math.max(0.1, raw) : 220;
  let exp = Math.floor(Math.log10(n)) - 1;
  let mant = Math.round(n / 10 ** exp);
  if (mant >= 100) { mant = Math.round(mant / 10); exp += 1; }
  if (mant < 10) { mant *= 10; exp -= 1; }
  const mult = exp < -1 ? 's' : exp === -1 ? 'd' : DIGIT_COL[Math.min(9, exp)];
  return DIGIT_COL[Math.floor(mant / 10)] + DIGIT_COL[mant % 10] + mult;
}

export function ohmsFromBands(b1, b2, mult) {
  const d1 = RES_COL[b1]?.d ?? 2;
  const d2 = RES_COL[b2]?.d ?? 2;
  const m = RES_COL[mult]?.m ?? 10;
  return Number(((d1 * 10 + d2) * m).toPrecision(4));
}

export function formatOhms(ohms) {
  const n = Number(ohms) || 0;
  if (n >= 1e6) return `${Number((n / 1e6).toPrecision(3))} MΩ`;
  if (n >= 1e3) return `${Number((n / 1e3).toPrecision(3))} kΩ`;
  return `${Number(n.toPrecision(3))} Ω`;
}

const resPins = [pin('Lead 1', 1, 8, -1, 0), pin('Lead 2', 71, 8, 1, 0)];
function resistorArt(p) {
  // A real axial resistor has a barrel body that narrows at the leads, not a flat pill.
  const key = String(p.id || 'res').replace(/[^\w-]/g, '');
  const b = bandsFromOhms(p.props.ohms).split('').map((k) => RES_COL[k].hex);
  const tolHex = (RES_COL[p.props.tol] || RES_COL.d).hex;
  const body = 'M14 8 C14 4.6 16.1 2.7 19.5 2.7 C23 2.7 31 3.4 36 3.4 C41 3.4 49 2.7 52.5 2.7 C55.9 2.7 58 4.6 58 8 C58 11.4 55.9 13.3 52.5 13.3 C49 13.3 41 12.6 36 12.6 C31 12.6 23 13.3 19.5 13.3 C16.1 13.3 14 11.4 14 8 Z';
  let s = `<defs><linearGradient id="rb${key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8e8c4"/><stop offset=".4" stop-color="#e9d4a8"/><stop offset=".78" stop-color="#d5bb85"/><stop offset="1" stop-color="#b3945f"/></linearGradient><linearGradient id="rs${key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".26"/></linearGradient><clipPath id="rc${key}"><path d="${body}"/></clipPath></defs>`;
  s += '<path d="M0 8 H14 M58 8 H72" stroke="#b3b9c2" stroke-width="2.4" stroke-linecap="round"/><path d="M0 7.1 H14 M58 7.1 H72" stroke="#f4f7fa" stroke-width=".9" stroke-linecap="round"/>';
  s += `<path d="${body}" fill="url(#rb${key})" stroke="rgba(90,68,30,.55)" stroke-width=".8"/>`;
  s += `<g clip-path="url(#rc${key})"><rect x="21" y="2" width="3.4" height="12" fill="${b[0]}"/><rect x="28" y="2" width="3.4" height="12" fill="${b[1]}"/><rect x="35" y="2" width="3.4" height="12" fill="${b[2]}"/><rect x="47" y="2" width="3.4" height="12" fill="${tolHex}"/></g>`;
  s += `<path d="${body}" fill="url(#rs${key})"/><path d="M20 4.5 C27 5.5 45 5.5 52 4.5" stroke="#fff" stroke-opacity=".5" stroke-width="1.1" fill="none" stroke-linecap="round"/>`;
  return s;
}

const buzzPins = [pin('+', 13, 48, 0, 1), pin('-', 27, 48, 0, 1)];
function buzzerArt(p) {
  let s = legs([[13, 48], [27, 48]], 36) +
    '<circle cx="20" cy="20" r="19" fill="#17191f" stroke="#000"/><circle cx="20" cy="20" r="19" fill="url(#gShine)"/><circle cx="20" cy="20" r="15" fill="none" stroke="#3a4050" stroke-width="1.4"/><circle cx="20" cy="20" r="3.6" fill="#07080a"/>' +
    `<text x="6" y="12" font-size="8" font-weight="700" fill="#cfd5de" ${MONO}>+</text>` +
    `<text x="30" y="12" text-anchor="end" font-size="8" font-weight="700" fill="#cfd5de" ${MONO}>−</text>`;
  if (p.props.on) {
    s += '<circle cx="20" cy="20" r="10" fill="none" stroke="#3cb6f4" stroke-width="1.2" stroke-dasharray="3 2" opacity=".85"/>';
    s += '<circle cx="20" cy="20" r="22" fill="none" stroke="#3cb6f4" stroke-width="1.1" stroke-dasharray="4 3" opacity=".55"/>';
  }
  return s;
}

const servoPins = [pin('GND', 1, 6, -1, 0), pin('V+ (5V)', 1, 20, -1, 0), pin('Signal', 1, 34, -1, 0)];
function servoArt(p) {
  const a = p.props.angle - 90;
  return '<path d="M22 6 H1" stroke="#7a4a25" stroke-width="2.6" stroke-linecap="round"/><path d="M22 20 H1" stroke="#d6322a" stroke-width="2.6" stroke-linecap="round"/><path d="M22 34 H1" stroke="#f08a24" stroke-width="2.6" stroke-linecap="round"/>' +
    '<rect x="16" y="14" width="72" height="12" rx="2" fill="#2568dc" stroke="#163a7a"/><circle cx="20.5" cy="20" r="2.4" fill="#0b1530"/><circle cx="83.5" cy="20" r="2.4" fill="#0b1530"/>' +
    `<text x="14" y="9.4" text-anchor="end" font-size="4.8" font-weight="700" fill="#d9a273" stroke="rgba(0,0,0,.55)" stroke-width=".5" paint-order="stroke" ${MONO}>−</text>` +
    `<text x="14" y="23.4" text-anchor="end" font-size="4.8" font-weight="700" fill="#ff9b91" stroke="rgba(0,0,0,.55)" stroke-width=".5" paint-order="stroke" ${MONO}>+</text>` +
    `<text x="14" y="37.4" text-anchor="end" font-size="4.8" font-weight="700" fill="#ffc27a" stroke="rgba(0,0,0,.55)" stroke-width=".5" paint-order="stroke" ${MONO}>S</text>` +
    '<rect x="22" y="4" width="56" height="32" rx="3" fill="#2568dc" stroke="#163a7a"/>' + sheen(22, 4, 56, 32, 3) + '<rect x="28" y="10" width="20" height="20" rx="2" fill="#1e57c8"/>' +
    `<g transform="rotate(${a} 66 20)"><rect x="60" y="15.5" width="42" height="9" rx="4.5" fill="#f1f3f6" stroke="#9aa1ab"/><circle cx="98" cy="20" r="1.6" fill="#9aa1ab"/><circle cx="66" cy="20" r="6" fill="#e5e8ed" stroke="#9aa1ab"/><circle cx="66" cy="20" r="2" fill="#6b7280"/></g>`;
}

const STEP_W = [['Blue (coil 1)', 38, '#2f6fe0'], ['Pink (coil 2)', 52, '#ee7bb6'], ['Yellow (coil 3)', 66, '#f2d33a'], ['Orange (coil 4)', 80, '#f08a24'], ['Red (+5V)', 94, '#d6322a']];
const stepPins = STEP_W.map((t) => pin(t[0], t[1], 140, 0, 1));
function stepperArt(p) {
  let s = STEP_W.map((t) => `<path d="M${t[1]} 118 V140" stroke="${t[2]}" stroke-width="2.6" stroke-linecap="round"/>`).join('');
  s += '<rect x="2" y="54" width="128" height="12" rx="6" fill="#aeb4bd" stroke="#6b727c"/><circle cx="10" cy="60" r="3.5" fill="#1b1f26"/><circle cx="122" cy="60" r="3.5" fill="#1b1f26"/>';
  s += '<circle cx="66" cy="60" r="50" fill="#b9bfc7" stroke="#6b727c" stroke-width="1.5"/><circle cx="66" cy="60" r="50" fill="url(#gShine)"/><circle cx="66" cy="60" r="42" fill="none" stroke="#8b929b"/><circle cx="66" cy="60" r="36" fill="#a8afb8"/>';
  s += `<text x="66" y="98" text-anchor="middle" font-size="6.5" fill="#3f464f" ${MONO}>28BYJ-48</text>`;
  s += '<rect x="34" y="104" width="64" height="16" rx="2" fill="#efece2" stroke="#b8b4a6"/>';
  s += `<g transform="rotate(${p.props.angle} 66 60)"><circle cx="66" cy="60" r="13" fill="#d8dce2" stroke="#8b929b"/><rect x="64.2" y="44" width="3.6" height="15" rx="1.4" fill="#2b64c8"/></g>`;
  return s;
}

const sonarX = [44, 58, 72, 86];
const sonarN = ['VCC', 'Trig', 'Echo', 'GND'];
const sonarPins = sonarN.map((n, i) => pin(n, sonarX[i], 59, 0, 1));
function sonarArt() {
  let s = '<rect width="130" height="66" rx="3" fill="#1668c9" stroke="#10397a"/>' + sheen(0, 0, 130, 66, 3);
  for (const cx of [32, 98]) {
    s += `<circle cx="${cx}" cy="30" r="22" fill="#c9cdd3" stroke="#7c828a"/><circle cx="${cx}" cy="30" r="18" fill="#8d939b"/><circle cx="${cx}" cy="30" r="13" fill="none" stroke="#5b616a"/><circle cx="${cx}" cy="30" r="7" fill="none" stroke="#5b616a"/><circle cx="${cx}" cy="30" r="2.5" fill="#5b616a"/>`;
  }
  s += `<rect x="55" y="34" width="20" height="9" rx="4" fill="#d5d8de" stroke="#8a8f97"/><text x="65" y="22" text-anchor="middle" font-size="5.6" fill="#e8f1ff" ${MONO}>HC-SR04</text>`;
  s += '<rect x="41" y="54" width="48" height="10" rx="1.5" fill="#101318"/>';
  sonarX.forEach((x, i) => {
    const label = i === 0 ? '+VCC' : i === 3 ? '−GND' : sonarN[i];
    s += `<rect x="${x - 2}" y="57" width="4" height="4" fill="#d5b04a"/><text x="${x}" y="51" text-anchor="middle" font-size="4.4" fill="#e8f1ff" ${MONO}>${label}</text>`;
  });
  return s;
}

const dhtN = ['VCC', 'DATA', 'NC', 'GND'];
const dhtPins = dhtN.map((n, i) => pin(n, 2 + 14 * i, 62, 0, 1));
function dhtArt() {
  let s = legs([[2, 62], [16, 62], [30, 62], [44, 62]], 50) + '<rect x="1" width="44" height="52" rx="3" fill="#2b9fe0" stroke="#1a5f96"/>' + sheen(1, 0, 44, 52, 3);
  for (let r = 0; r < 6; r++) s += `<rect x="9" y="${6 + r * 5}" width="28" height="2.6" rx="1" fill="#1b5f94"/>`;
  s += `<text x="23" y="47" text-anchor="middle" font-size="6.4" font-weight="700" fill="#eaf5ff" ${MONO}>DHT11</text>` +
    `<text x="5.5" y="47" font-size="6" font-weight="700" fill="#eaf5ff" ${MONO}>+</text><text x="40.5" y="47" text-anchor="end" font-size="6" font-weight="700" fill="#eaf5ff" ${MONO}>−</text>`;
  return s;
}

const relayPins = [pin('VCC', 3, 22, -1, 0), pin('GND', 3, 36, -1, 0), pin('IN', 3, 50, -1, 0), pin('NO', 118, 15, 1, 0), pin('COM', 118, 44, 1, 0), pin('NC', 118, 73, 1, 0)];
function relayArt(p) {
  let s = '<rect width="120" height="88" rx="3" fill="#1a6ad4" stroke="#123d78"/>' + sheen(0, 0, 120, 88, 3) + '<rect x="0" y="16" width="10" height="42" rx="1.5" fill="#101318"/>';
  [22, 36, 50].forEach((y, i) => {
    s += `<rect x="1" y="${y - 2}" width="4" height="4" fill="#d5b04a"/><text x="13" y="${y + 2}" font-size="5" fill="#e8f1ff" ${MONO}>${['+VCC', '−GND', 'IN'][i]}</text>`;
  });
  s += '<rect x="30" y="10" width="56" height="50" rx="2" fill="#2f86e8" stroke="#14407f"/>';
  s += `<text x="58" y="28" text-anchor="middle" font-size="6" fill="#eaf3ff" ${MONO}>SRD-05VDC</text><text x="58" y="38" text-anchor="middle" font-size="6" fill="#eaf3ff" ${MONO}>SL-C</text><text x="58" y="50" text-anchor="middle" font-size="5" fill="#eaf3ff" ${MONO}>10A 250VAC</text>`;
  [4, 33, 62].forEach((y, i) => {
    s += `<rect x="94" y="${y}" width="24" height="22" rx="2" fill="#2f8fe0" stroke="#123d78"/><circle cx="104" cy="${y + 11}" r="5.5" fill="#aeb5bf" stroke="#6b7280"/><path d="M101 ${y + 11} H107" stroke="#5b616a" stroke-width="1.4"/>`;
    s += `<text x="112" y="${y + 14}" font-size="5" fill="#e8f1ff" ${MONO}>${['NO', 'COM', 'NC'][i]}</text>`;
  });
  s += `<rect x="32" y="68" width="8" height="5" rx="1" fill="${p.props.on ? '#ff4b4b' : '#5a1717'}"/>`;
  if (p.props.on) s += '<circle cx="36" cy="70.5" r="9" fill="#ff4b4b" opacity=".4" filter="url(#fGlow)"/>';
  s += '<rect x="56" y="68" width="18" height="8" rx="1" fill="#14171c"/>';
  return s;
}


const spkPins = [pin('+', 24, 66), pin('-', 40, 66)];
function speakerArt(p) {
  const on = !!p.props.on;
  let s = legs([[24, 66], [40, 66]], 54);
  s += '<circle cx="32" cy="30" r="27" fill="#1d2129" stroke="#090b0f"/>';
  s += '<circle cx="32" cy="30" r="26" fill="url(#gSilver)" stroke="#7c828a"/>';
  s += '<circle cx="32" cy="30" r="21" fill="#252b35" stroke="#10141b"/>';
  s += '<circle cx="32" cy="30" r="16" fill="#151a22" stroke="#3a4352"/>';
  s += '<circle cx="32" cy="30" r="9" fill="#0c0f14" stroke="#4b5565"/>';
  s += '<circle cx="32" cy="30" r="4" fill="#5b6472"/>';
  s += '<circle cx="32" cy="30" r="2" fill="#9aa4b2"/>';
  for (const [x, y] of [[9, 10], [55, 10], [9, 50], [55, 50]]) s += `<circle cx="${x}" cy="${y}" r="1.4" fill="#59616d"/>`;
  s += '<text x="6" y="14" font-size="8" font-weight="700" fill="#c9d1de" ' + MONO + '>+</text>';
  s += '<text x="58" y="14" text-anchor="end" font-size="8" font-weight="700" fill="#c9d1de" ' + MONO + '>−</text>';
  if (on) {
    s += '<path d="M56 18 A17 17 0 0 1 56 42" fill="none" stroke="#3cb6f4" stroke-width="1.5" opacity=".8"/>';
    s += '<path d="M60 13 A24 24 0 0 1 60 47" fill="none" stroke="#3cb6f4" stroke-width="1.2" opacity=".5"/>';
  }
  return s;
}

const motorPins = [pin('M+', 18, 72), pin('M-', 34, 72)];
function motorArt(p) {
  const on = !!p.props.on;
  const rev = Number(p.props.dir) < 0;
  const speed = Math.max(0, Math.min(100, Number(p.props.speed) || 0));
  const dur = Math.max(0.3, 1.6 - (speed / 100) * 1.25);
  let s = legs([[18, 72], [34, 72]], 56);
  s += '<rect x="8" y="22" width="57" height="34" rx="7" fill="url(#gSilver)" stroke="#6b727c"/>' + sheen(8, 22, 57, 34, 7);
  s += '<rect x="8" y="22" width="12" height="34" rx="5" fill="#8b939e" stroke="#6b727c"/>';
  s += '<rect x="52" y="25" width="13" height="28" rx="4" fill="#aeb5bf" stroke="#6b727c"/>';
  s += '<rect x="64" y="36" width="9" height="6" rx="2" fill="#d6dbe2" stroke="#7c828a"/>';
  s += '<text x="31" y="39" text-anchor="middle" font-size="5.4" font-weight="700" fill="#39414b" ' + MONO + '>DC 3-6V</text>';
  s += '<text x="31" y="47" text-anchor="middle" font-size="4" fill="#505965" ' + MONO + '>MOTOR</text>';
  s += '<text x="13" y="31" text-anchor="middle" font-size="7" font-weight="700" fill="#39414b" ' + MONO + '>+</text>';
  s += '<text x="59" y="31" text-anchor="end" font-size="7" font-weight="700" fill="#39414b" ' + MONO + '>−</text>';
  const cls = on ? `motor-fan${rev ? ' reverse' : ''}` : '';
  s += `<g class="${cls}"${on ? ` style="animation-duration:${dur.toFixed(2)}s"` : ''}>`;
  s += '<circle cx="84" cy="39" r="18" fill="#242a34" stroke="#0f1216"/>';
  for (let i = 0; i < 5; i++) {
    s += `<path d="M84 39 L84 23" stroke="${on ? '#5fc8ff' : '#555f6f'}" stroke-width="6" stroke-linecap="round" transform="rotate(${i * 72} 84 39)"/>`;
  }
  s += '<circle cx="84" cy="39" r="6" fill="#c6ccd6" stroke="#6b727c"/><circle cx="84" cy="39" r="2.4" fill="#2b313a"/>';
  s += '</g>';
  s += on ? `<text x="104" y="22" text-anchor="middle" font-size="7" fill="#3cb6f4" ${MONO}>${rev ? '↺' : '↻'}</text>` : '';
  return s;
}

const batPins = [pin('+ (positive)', 13, 7, 0, -1), pin('- (negative)', 31, 7, 0, -1)];
function batteryArt(p) {
  const v = Number(p.props.voltage ?? 9);
  return '<rect x="2" y="12" width="40" height="66" rx="4" fill="#1d2026" stroke="#000"/><rect x="5" y="18" width="5" height="52" rx="2.5" fill="#fff" opacity=".1"/><path d="M2 16 Q2 12 6 12 H38 Q42 12 42 16 V34 H2 Z" fill="#e08a2e"/>' +
    '<circle cx="13" cy="7" r="5" fill="#b8bec7" stroke="#6b7280"/><rect x="26" y="2" width="10" height="10" rx="2" fill="#b8bec7" stroke="#6b7280"/>' +
    `<text x="13" y="29" text-anchor="middle" font-size="12" font-weight="700" fill="#1d2026" ${MONO}>+</text><text x="31" y="29" text-anchor="middle" font-size="12" font-weight="700" fill="#1d2026" ${MONO}>-</text>` +
    `<text x="22" y="62" text-anchor="middle" font-size="14" font-weight="700" fill="#e8ecf2" font-family="Space Grotesk,system-ui,sans-serif">${esc(v)}V</text>`;
}

const aaPins = [pin('+ (positive)', 15, 3, 0, -1), pin('- (negative)', 15, 83, 0, 1)];
function aaArt(p) {
  const v = Number(p.props.voltage ?? 1.5);
  return '<rect x="9" y="2" width="12" height="7" rx="2" fill="#c0c5cd" stroke="#6b7280"/><rect x="2" y="8" width="26" height="72" rx="4" fill="#20262e" stroke="#000"/><rect x="5" y="14" width="4" height="58" rx="2" fill="#fff" opacity=".1"/>' +
    '<path d="M2 12 Q2 8 6 8 H24 Q28 8 28 12 V28 H2 Z" fill="#f0bc2e"/><rect x="7" y="79" width="16" height="4" rx="1.5" fill="#8a8f97"/>' +
    `<text x="15" y="22" text-anchor="middle" font-size="11" font-weight="700" fill="#20262e" ${MONO}>+</text>` +
    `<text transform="translate(19 72) rotate(-90)" font-size="7.5" font-weight="700" fill="#e8ecf2" ${MONO}>AA ${esc(v)}V</text>`;
}

const coinPins = [pin('+ (positive)', 30, 3, 0, -1), pin('- (negative)', 30, 57, 0, 1)];
function coinArt(p) {
  const v = Number(p.props.voltage ?? 3);
  return '<circle cx="30" cy="30" r="28" fill="url(#gSilver)" stroke="#7c828a" stroke-width="1.5"/><circle cx="30" cy="30" r="22" fill="none" stroke="#9aa1ab"/>' +
    `<text x="30" y="17" text-anchor="middle" font-size="9" font-weight="700" fill="#4b525c" ${MONO}>+</text>` +
    `<text x="30" y="31" text-anchor="middle" font-size="7.5" font-weight="700" fill="#4b525c" ${MONO}>CR2032</text><text x="30" y="41" text-anchor="middle" font-size="6.5" fill="#4b525c" ${MONO}>${esc(v)}V</text>`;
}

export const OUTPUT_POWER_DEFS = {
  resistor: {
    name: 'Resistor', w: 72, h: 16, bb: [-2, 0, 74, 16], pins: resPins, art: resistorArt,
    props: { ohms: 220, tol: 'd' },
    fields: [
      { k: 'ohms', l: 'Resistance', t: 'resistor' },
      { k: 'tol', l: 'Tolerance band', t: 'select', o: [['±5% (Gold)', 'd'], ['±1% (Brown)', 'n'], ['±2% (Red)', 'r'], ['±10% (Silver)', 's']] }
    ]
  },
  buzzer: {
    name: 'Buzzer', w: 40, h: 48, bb: [-2, -2, 42, 50], pins: buzzPins, art: buzzerArt,
    polarity: { pos: [0], neg: [1] },
    props: { on: false, freq: 440 },
    fields: [
      { k: 'on', l: 'Active (sound on)', t: 'check' },
      { k: 'freq', l: 'Frequency (Hz)', t: 'range', min: 100, max: 2000, unit: ' Hz' }
    ]
  },
  speaker: {
    name: 'Speaker (8 Ω)', w: 64, h: 68, bb: [-3, -2, 67, 71], pins: spkPins, art: speakerArt,
    polNote: '<b>Not polarized</b> &mdash; either wire order works; <b>+</b> marks the phase.',
    props: { on: false, freq: 440 },
    fields: [
      { k: 'on', l: 'Tone playing', t: 'check' },
      { k: 'freq', l: 'Frequency (Hz)', t: 'range', min: 100, max: 2000, unit: ' Hz' }
    ]
  },

  servo: {
    name: 'Servo motor', w: 104, h: 40, bb: [-2, 0, 106, 40], pins: servoPins, art: servoArt,
    polarity: { pos: [1], neg: [0] },
    props: { angle: 90 },
    fields: [{ k: 'angle', l: 'Horn angle', t: 'range', min: 0, max: 180, unit: '°' }]
  },
  motor: {
    name: 'DC motor', w: 110, h: 78, bb: [-3, -2, 113, 81], pins: motorPins, art: motorArt,
    polNote: '<b>Not polarized</b> &mdash; swapping the two wires reverses the spin.',
    props: { on: false, dir: 1, speed: 0 },
    fields: [
      { k: 'on', l: 'Spinning', t: 'check' },
      { k: 'dir', l: 'Direction', t: 'select', num: true, o: [['Clockwise', 1], ['Counter-clockwise', -1]] },
      { k: 'speed', l: 'Speed', t: 'range', min: 0, max: 100, unit: '%' }
    ]
  },

  stepper: {
    name: 'Stepper motor', w: 132, h: 142, bb: [-2, -2, 134, 144], pins: stepPins, art: stepperArt,
    props: { angle: 0 },
    fields: [{ k: 'angle', l: 'Shaft angle', t: 'range', min: 0, max: 360, unit: '°' }]
  },
  sonar: {
    name: 'HC-SR04', w: 130, h: 66, bb: [-2, -2, 132, 68], pins: sonarPins, art: sonarArt,
    polarity: { pos: [0], neg: [3] },
    props: { dist: 45 },
    fields: [{ k: 'dist', l: 'Target distance', t: 'range', min: 2, max: 400, unit: ' cm' }]
  },
  dht: {
    name: 'DHT11 sensor', w: 46, h: 64, bb: [-3, -2, 49, 66], pins: dhtPins, art: dhtArt,
    polarity: { pos: [0], neg: [3] },
    props: { temp: 24, hum: 55 },
    fields: [
      { k: 'temp', l: 'Temperature', t: 'range', min: 0, max: 50, unit: ' °C' },
      { k: 'hum', l: 'Humidity', t: 'range', min: 20, max: 90, unit: '%' }
    ]
  },
  relay: {
    name: 'Relay module', w: 120, h: 88, bb: [-2, -2, 122, 90], pins: relayPins, art: relayArt,
    polarity: { pos: [0], neg: [1] },
    props: { on: false },
    fields: [{ k: 'on', l: 'Coil energized (LED on)', t: 'check' }]
  },
  battery: {
    name: '9V battery', w: 44, h: 80, bb: [-2, -2, 46, 82], pins: batPins, art: batteryArt,
    polarity: { pos: [0], neg: [1] },
    props: { voltage: 9 },
    fields: [{ k: 'voltage', l: 'Voltage (V)', t: 'number', min: 1, max: 24, step: 0.5 }]
  },
  aa: {
    name: 'AA battery', w: 30, h: 88, bb: [-2, -2, 32, 90], pins: aaPins, art: aaArt,
    polarity: { pos: [0], neg: [1] },
    props: { voltage: 1.5 },
    fields: [{ k: 'voltage', l: 'Voltage (V)', t: 'number', min: 0.5, max: 5, step: 0.1 }]
  },
  coin: {
    name: 'Coin cell', w: 60, h: 60, bb: [-2, -2, 62, 62], pins: coinPins, art: coinArt,
    polarity: { pos: [0], neg: [1] },
    props: { voltage: 3 },
    fields: [{ k: 'voltage', l: 'Voltage (V)', t: 'number', min: 1, max: 6, step: 0.5 }]
  }
};
