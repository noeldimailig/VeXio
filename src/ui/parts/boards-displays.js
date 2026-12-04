import { MONO, esc, pin, hdr, legs, sheen } from '../svg-utils.js';

const BOARD = 'M10 0 H372 L390 18 V92 L400 102 V270 L388 282 V300 Q388 315 373 315 H10 Q0 315 0 305 V10 Q0 0 10 0Z';
const T1 = [['AREF', 'AREF'], ['GND', 'GND'], ['D13', '13'], ['D12', '12'], ['D11 (PWM)', '~11'], ['D10 (PWM)', '~10'], ['D9 (PWM)', '~9'], ['D8', '8']];
const T2 = [['D7', '7'], ['D6 (PWM)', '~6'], ['D5 (PWM)', '~5'], ['D4', '4'], ['D3 (PWM)', '~3'], ['D2', '2'], ['D1 (TX)', 'TX 1'], ['D0 (RX)', 'RX 0']];
const PW = [['NC', 'NC'], ['IOREF', 'IOREF'], ['RESET', 'RESET'], ['3V3', '3.3V'], ['5V', '5V'], ['GND', 'GND'], ['GND', 'GND'], ['VIN', 'Vin']];
const AN = [['A0', 'A0'], ['A1', 'A1'], ['A2', 'A2'], ['A3', 'A3'], ['A4 (SDA)', 'A4'], ['A5 (SCL)', 'A5']];

const unoPins = [
  ...T1.map((t, i) => pin(t[0], 114 + 15 * i, 15)),
  ...T2.map((t, i) => pin(t[0], 267 + 15 * i, 15)),
  ...PW.map((t, i) => pin(t[0], 165 + 15 * i, 301, 0, 1)),
  ...AN.map((t, i) => pin(t[0], 304 + 15 * i, 301, 0, 1))
];

function topLabels(list, x0) {
  return list.map((t, i) => `<text transform="translate(${x0 + 15 * i - 2.3} 29) rotate(90)" font-size="6.4" fill="#eaf2f9" ${MONO}>${esc(t[1])}</text>`).join('');
}

function botLabels(list, x0) {
  return list.map((t, i) => `<text transform="translate(${x0 + 15 * i + 2.3} 286) rotate(-90)" font-size="6.4" fill="#eaf2f9" ${MONO}>${esc(t[1])}</text>`).join('');
}

function cap(x, y) {
  return `<circle cx="${x}" cy="${y}" r="19" fill="#e9ecf1" stroke="#9aa3b0"/>` +
    `<path d="M${x} ${y} L${x} ${y - 14} A14 14 0 0 1 ${x + 14} ${y} Z" fill="#6f7fcf"/>` +
    `<path d="M${x} ${y} L${x} ${y + 14} A14 14 0 0 1 ${x - 14} ${y} Z" fill="#6f7fcf"/>` +
    `<circle cx="${x}" cy="${y}" r="14" fill="none" stroke="#caa3cc" stroke-width="1.4"/><circle cx="${x}" cy="${y}" r="3" fill="#a9afbb"/>`;
}

function unoArt(p) {
  let s = `<path d="${BOARD}" fill="${esc(p.props.color)}" stroke="rgba(0,0,0,.5)" stroke-width="1.5"/><path d="${BOARD}" fill="url(#gShine)"/>`;
  for (const [hx, hy] of [[88, 14], [386, 100], [386, 268], [80, 299]]) {
    s += `<circle cx="${hx}" cy="${hy}" r="9" fill="#f4f6f8" stroke="rgba(0,0,0,.25)"/>`;
  }
  s += '<rect x="-24" y="55" width="86" height="70" rx="3" fill="url(#gSilver)" stroke="#7c828a"/><rect x="44" y="66" width="9" height="6" fill="#8d939b"/><rect x="44" y="82" width="9" height="6" fill="#8d939b"/><rect x="44" y="98" width="9" height="6" fill="#8d939b"/>';
  s += '<rect x="-15" y="244" width="82" height="49" rx="4" fill="#15181d" stroke="#000"/><rect x="-9" y="250" width="58" height="37" rx="3" fill="#252a32"/>';
  s += '<rect x="23" y="8" width="38" height="38" rx="5" fill="#c9ccd1" stroke="#8b9097"/><circle cx="42" cy="27" r="14" fill="#7d2020" stroke="#3b0e0e"/><circle cx="38" cy="23" r="4.5" fill="#b85a5a" opacity=".7"/>';
  s += '<rect x="82" y="25" width="44" height="30" rx="2" fill="#101318" stroke="#000"/>';
  for (let i = 0; i < 3; i++) {
    s += `<rect x="${92 + i * 12}" y="31" width="4" height="4" fill="#d5b04a"/><rect x="${92 + i * 12}" y="44" width="4" height="4" fill="#d5b04a"/>`;
  }
  s += '<rect x="366" y="126" width="30" height="44" rx="2" fill="#101318" stroke="#000"/>';
  for (let i = 0; i < 3; i++) {
    s += `<rect x="372" y="${132 + i * 12}" width="4" height="4" fill="#d5b04a"/><rect x="385" y="${132 + i * 12}" width="4" height="4" fill="#d5b04a"/>`;
  }
  s += `<rect x="117" y="117" width="31" height="31" rx="2" fill="#14171c" stroke="#000"/><text x="132.5" y="135" text-anchor="middle" font-size="7.5" fill="#d8dde4" ${MONO}>16U2</text>`;
  for (const [rx, ry] of [[74, 57], [74, 70], [74, 84], [74, 99], [74, 114], [110, 160], [124, 160], [137, 160], [165, 160], [180, 160], [155, 120], [30, 150], [30, 165], [172, 86], [172, 100]]) {
    s += `<rect x="${rx}" y="${ry}" width="11" height="6" rx="1" fill="#e3d9bf" stroke="#7f7459" stroke-width=".7"/>`;
  }
  s += '<rect x="83" y="146" width="72" height="30" rx="15" fill="#dde0e5" stroke="#98a0a8"/><rect x="95" y="152" width="48" height="18" rx="9" fill="none" stroke="#b6bcc4"/>';
  s += '<rect x="21" y="191" width="38" height="21" rx="2" fill="#12151a" stroke="#000"/><rect x="26" y="212" width="28" height="6" fill="#2a2f37"/>';
  s += `<rect x="106" y="190" width="26" height="22" rx="2" fill="#14171c" stroke="#000"/><text x="119" y="204" text-anchor="middle" font-size="6" fill="#cfd5dc" ${MONO}>358</text>`;
  ['L', 'TX', 'RX'].forEach((t, i) => {
    const y = 66 + i * 15;
    s += `<text x="148" y="${y + 5}" font-size="6.5" fill="#eaf2f9" ${MONO}>${t}</text><rect x="164" y="${y}" width="9" height="6" rx="1" fill="#e3d9bf" stroke="#7f7459" stroke-width=".7"/>`;
  });
  if (p.props.led) s += '<circle cx="343" cy="97" r="18" fill="#2fe086" opacity=".35" filter="url(#fGlow)"/>';
  s += `<rect x="333" y="91" width="20" height="12" rx="3" fill="${p.props.led ? '#35e08a' : '#1d4a35'}" stroke="rgba(0,0,0,.5)"/><text x="358" y="100" font-size="6.5" fill="#eaf2f9" ${MONO}>ON</text>`;
  s += `<rect x="165" y="197" width="219" height="46" rx="2" fill="#15181d" stroke="#000"/><text x="274" y="224" text-anchor="middle" font-size="9" letter-spacing="1.2" fill="#e8edf3" ${MONO}>ATMEGA328P</text>`;
  for (let i = 0; i < 14; i++) {
    s += `<rect x="${172 + i * 15.5}" y="194" width="5" height="3" fill="#a7adb5"/><rect x="${172 + i * 15.5}" y="243" width="5" height="3" fill="#a7adb5"/>`;
  }
  s += cap(109, 261) + cap(150, 261);
  s += '<rect x="116" y="292" width="24" height="11" fill="#15181d" stroke="#000"/><rect x="118" y="292" width="4" height="11" fill="#c7ccd3"/>';
  s += hdr(106, 6, 121, 18, T1.map((_, i) => 114 + 15 * i), 15);
  s += hdr(259, 6, 121, 18, T2.map((_, i) => 267 + 15 * i), 15);
  s += hdr(157, 292, 121, 18, PW.map((_, i) => 165 + 15 * i), 301);
  s += hdr(296, 292, 91, 18, AN.map((_, i) => 304 + 15 * i), 301);
  s += topLabels(T1, 114) + topLabels(T2, 267) + botLabels(PW, 165) + botLabels(AN, 304);
  s += `<text x="290" y="57" text-anchor="middle" font-size="7.5" font-weight="700" fill="#fff" ${MONO}>DIGITAL (PWM ~)</text><path d="M166 62 H388" stroke="#fff" stroke-width=".9"/>`;
  s += '<text x="262" y="152" text-anchor="middle" font-family="Space Grotesk,system-ui,sans-serif" font-weight="700" font-size="36" letter-spacing="1" fill="#fff">UNO</text>';
  s += `<text x="262" y="171" text-anchor="middle" font-size="7.5" fill="#eaf2f9" ${MONO}>ATmega328P · 16 MHz</text>`;
  s += `<text x="217" y="259" text-anchor="middle" font-size="7.5" font-weight="700" fill="#fff" ${MONO}>POWER</text><path d="M160 264 H276" stroke="#fff" stroke-width=".9"/>`;
  s += `<text x="342" y="259" text-anchor="middle" font-size="7.5" font-weight="700" fill="#fff" ${MONO}>ANALOG IN</text><path d="M296 264 H388" stroke="#fff" stroke-width=".9"/>`;
  return s;
}

const LCD_NAMES = ['VSS', 'VDD', 'V0', 'RS', 'RW', 'E', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'A', 'K'];
const lcdPins = LCD_NAMES.map((n, i) => pin(n, 79 + 14 * i, 12));

function lcdArt(p) {
  const on = !!p.props.light && !p._rev && !p._dead;
  const rows = [String(p.props.line1 || '').padEnd(16).slice(0, 16), String(p.props.line2 || '').padEnd(16).slice(0, 16)];
  let s = '<rect width="368" height="166" rx="5" fill="#16a34a" stroke="#0b7a36"/>' + sheen(0, 0, 368, 166, 5) + '<rect x="1" y="1" width="366" height="164" rx="4" fill="none" stroke="rgba(255,255,255,.22)"/>';
  for (const [hx, hy] of [[10, 10], [358, 10], [358, 156], [10, 156]]) {
    s += `<circle cx="${hx}" cy="${hy}" r="6.5" fill="#c9a24a"/><circle cx="${hx}" cy="${hy}" r="3.6" fill="#0c3a1a"/>`;
  }
  lcdPins.forEach((pn, i) => {
    s += `<circle cx="${pn.x}" cy="12" r="3.2" fill="#d8b24f"/><circle cx="${pn.x}" cy="12" r="1.3" fill="#0c3a1a"/>`;
    const label = i === 0 ? '−VSS' : i === 1 ? '+VDD' : i === 14 ? '+A' : i === 15 ? '−K' : LCD_NAMES[i];
    s += `<text transform="translate(${pn.x - 1.8} 20) rotate(90)" font-size="5.2" fill="#eaf7ee" ${MONO}>${label}</text>`;
  });
  s += '<rect x="20" y="34" width="328" height="104" rx="3" fill="url(#gSilver)" stroke="#7c828a"/><rect x="30" y="44" width="308" height="84" rx="2" fill="#12151d"/>';
  s += `<rect x="36" y="50" width="296" height="72" fill="${on ? '#2f66ea' : '#0a1230'}"/>`;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 16; c++) {
      const x = 40 + c * 18.1;
      const y = 55 + r * 34;
      const ch = rows[r][c];
      s += `<rect x="${x}" y="${y}" width="16.4" height="30" fill="${on ? '#4a82ff' : '#10204a'}"/>`;
      if (ch !== ' ' && !p._rev && !p._dead) s += `<text x="${x + 8.2}" y="${y + 22}" text-anchor="middle" font-size="22" fill="${on ? '#f4f8ff' : '#2a4585'}" ${MONO}>${esc(ch)}</text>`;
    }
  }
  s += `<text x="36" y="154" font-size="8" font-weight="700" fill="#fff" ${MONO}>LCD1602</text><text x="332" y="154" text-anchor="end" font-size="5.5" fill="#d9f3df" ${MONO}>HD44780 · 16x2</text>`;
  return s;
}

const OLED_NAMES = ['GND', 'VCC', 'SCL', 'SDA'];
const oledPins = OLED_NAMES.map((n, i) => pin(n, 36 + 14 * i, 8));

function oledArt(p) {
  const on = !!p.props.on && !p._rev && !p._dead;
  let s = '<rect width="114" height="108" rx="4" fill="#1d5ed8" stroke="#123a80"/>' + sheen(0, 0, 114, 108, 4) + '<rect x="42" y="3" width="32" height="10" rx="1.5" fill="#101318"/>';
  oledPins.forEach((pn, i) => {
    s += `<rect x="${pn.x - 1.6}" y="6.4" width="3.2" height="3.2" fill="#d5b04a"/>`;
    const label = i === 0 ? '−GND' : i === 1 ? '+VCC' : OLED_NAMES[i];
    s += `<text transform="translate(${pn.x - 1.6} 15) rotate(90)" font-size="4.2" fill="#e5efff" ${MONO}>${label}</text>`;
  });
  s += '<rect x="8" y="26" width="98" height="60" rx="2" fill="#0a0d14" stroke="#2b3550"/><rect x="13" y="31" width="88" height="50" fill="#000"/>';
  if (on) {
    s += `<text x="17" y="50" font-size="10" fill="#d7f3ff" ${MONO}>${esc(String(p.props.line1 || '').slice(0, 10))}</text>`;
    s += `<text x="17" y="68" font-size="10" fill="#d7f3ff" ${MONO}>${esc(String(p.props.line2 || '').slice(0, 10))}</text>`;
  }
  s += `<rect x="33" y="90" width="48" height="14" rx="1" fill="#c8921f"/><text x="8" y="102" font-size="5" fill="#e5efff" ${MONO}>0.9"</text><text x="106" y="102" text-anchor="end" font-size="5" fill="#e5efff" ${MONO}>I2C</text>`;
  return s;
}

const SEG_NAMES_TOP = ['G', 'F', 'COM', 'A', 'B'];
const SEG_NAMES_BOT = ['E', 'D', 'COM', 'C', 'DP'];
const segPins = [
  ...SEG_NAMES_TOP.map((n, i) => pin(n, 2 + 14 * i, 0, 0, -1)),
  ...SEG_NAMES_BOT.map((n, i) => pin(n, 2 + 14 * i, 70, 0, 1))
];
const SEG_RECTS = { a: [17, 10, 22, 5], b: [40, 14, 5, 19], c: [40, 37, 5, 19], d: [17, 56, 22, 5], e: [11, 37, 5, 19], f: [11, 14, 5, 19], g: [17, 33, 22, 5] };
const SEG_MAP = { '0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg', '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', '': '' };
export const DIGITS = [['8', '8'], ['0', '0'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['6', '6'], ['7', '7'], ['9', '9'], ['Dash', '-'], ['Blank', '']];

function segArt(p) {
  const off = p._rev || p._dead;
  const lit = off ? '' : (typeof p._liveSegs === 'string' ? p._liveSegs : (SEG_MAP[p.props.digit] || ''));
  const dpOn = off ? false : (p._liveSegs != null ? p._liveSegs.indexOf('.') >= 0 : !!p.props.dp);
  const onCol = esc(p.props.color || '#ff2f2f');
  let s = legs([[2, 0], [16, 0], [30, 0], [44, 0], [58, 0]], 4) + legs([[2, 70], [16, 70], [30, 70], [44, 70], [58, 70]], 66);
  s += '<rect x="0" y="4" width="60" height="62" rx="3" fill="#15171c" stroke="#000"/>' + sheen(0, 4, 60, 62, 3) + '<rect x="4" y="7" width="52" height="56" rx="2" fill="#0b0c10"/>';
  for (const k of Object.keys(SEG_RECTS)) {
    const r = SEG_RECTS[k];
    const on = lit.indexOf(k) >= 0;
    s += `<rect x="${r[0]}" y="${r[1]}" width="${r[2]}" height="${r[3]}" rx="2" fill="${on ? onCol : '#23161a'}"/>`;
  }
  s += `<circle cx="49" cy="59" r="2.5" fill="${dpOn ? onCol : '#23161a'}"/>`;
  if (lit || dpOn) s += `<rect x="4" y="7" width="52" height="56" fill="${onCol}" opacity=".08"/>`;
  return s;
}

const SEG4_BOT = [['E', 'E'], ['D', 'D'], ['DP', 'DP'], ['C', 'C'], ['G', 'G'], ['D4', 'Digit 4 select']];
const SEG4_TOP = [['D1', 'Digit 1 select'], ['A', 'A'], ['F', 'F'], ['D2', 'Digit 2 select'], ['D3', 'Digit 3 select'], ['B', 'B']];
const SEG4_X = [39, 53, 67, 81, 95, 109];
const seg4Pins = [
  ...SEG4_BOT.map((t, i) => pin(t[1], SEG4_X[i], 73, 0, 1)),
  ...SEG4_TOP.map((t, i) => pin(t[1], SEG4_X[i], 3, 0, -1))
];
const SEG4_OX = [6, 38, 82, 114];
const D4RECTS = { a: [5, 0, 18, 4], f: [1, 3, 4, 17], b: [23, 3, 4, 17], g: [5, 20, 18, 4], e: [1, 24, 4, 17], c: [23, 24, 4, 17], d: [5, 41, 18, 4] };

function clockDigits(p) {
  if (p.props.live) {
    const t = new Date();
    return { txt: (`0${t.getHours()}`).slice(-2) + (`0${t.getMinutes()}`).slice(-2), colon: t.getSeconds() % 2 === 0 };
  }
  return { txt: String(p.props.text || '').padEnd(4).slice(0, 4), colon: !!p.props.colon };
}

function seg4Art(p) {
  const c = clockDigits(p);
  const ON = esc(p.props.color || '#ff2f2f');
  const OFF = '#23161a';
  let any = false;
  let s = legs(SEG4_X.map((x) => [x, 73]), 64) + legs(SEG4_X.map((x) => [x, 3]), 8);
  s += '<rect x="0" y="8" width="150" height="56" rx="3" fill="#15171c" stroke="#000"/>' + sheen(0, 8, 150, 56, 3) + '<rect x="3" y="11" width="144" height="50" rx="2" fill="#0b0c10"/>';
  SEG4_OX.forEach((ox, i) => {
    const lit = SEG_MAP[c.txt.charAt(i)] || '';
    if (lit) any = true;
    for (const k of Object.keys(D4RECTS)) {
      const r = D4RECTS[k];
      s += `<rect x="${ox + r[0]}" y="${15 + r[1]}" width="${r[2]}" height="${r[3]}" rx="1.6" fill="${lit.indexOf(k) >= 0 ? ON : OFF}"/>`;
    }
    s += `<circle cx="${ox + 27}" cy="59" r="1.8" fill="${OFF}"/>`;
  });
  s += `<circle cx="74" cy="31" r="2.6" fill="${c.colon ? ON : OFF}"/><circle cx="74" cy="45" r="2.6" fill="${c.colon ? ON : OFF}"/>`;
  if (any) s += `<rect x="3" y="11" width="144" height="50" rx="2" fill="${ON}" opacity=".07"/>`;
  return s;
}

const BB_PITCH = 14;
const BB_X0 = 24;
const BB_TOP_ROWS = [['a', 54], ['b', 68], ['c', 82], ['d', 96], ['e', 110]];
const BB_BOT_ROWS = [['f', 138], ['g', 152], ['h', 166], ['i', 180], ['j', 194]];

function buildBreadboard(cols) {
  const w = BB_X0 * 2 + (cols - 1) * BB_PITCH;
  const h = 248;
  const rail = [];
  for (let c = 1; c + 4 <= cols; c += 6) for (let k = 0; k < 5; k++) rail.push(c + k);

  const pins = [];
  rail.forEach((c, i) => pins.push(pin(`Top - (${i + 1})`, BB_X0 + c * BB_PITCH, 18, 0, -1, 'top-')));
  rail.forEach((c, i) => pins.push(pin(`Top + (${i + 1})`, BB_X0 + c * BB_PITCH, 32, 0, -1, 'top+')));
  for (let c = 0; c < cols; c++) {
    const x = BB_X0 + c * BB_PITCH;
    for (const [r, y] of BB_TOP_ROWS) pins.push(pin(`${r}${c + 1}`, x, y, 0, -1, `t${c}`));
    for (const [r, y] of BB_BOT_ROWS) pins.push(pin(`${r}${c + 1}`, x, y, 0, 1, `b${c}`));
  }
  rail.forEach((c, i) => pins.push(pin(`Bottom - (${i + 1})`, BB_X0 + c * BB_PITCH, 216, 0, 1, 'bot-')));
  rail.forEach((c, i) => pins.push(pin(`Bottom + (${i + 1})`, BB_X0 + c * BB_PITCH, 230, 0, 1, 'bot+')));

  let s = `<rect width="${w}" height="${h}" rx="6" fill="#edf0f5" stroke="#9aa3b4" stroke-width="1.4"/>`;
  s += `<rect x="3" y="3" width="${w - 6}" height="${h - 6}" rx="4" fill="none" stroke="#ffffff" stroke-opacity=".75"/>`;
  // interlocking dovetail tabs
  s += '<rect x="-3" y="54" width="3" height="20" rx="1" fill="#dfe4ec" stroke="#9aa3b4"/><rect x="-3" y="174" width="3" height="20" rx="1" fill="#dfe4ec" stroke="#9aa3b4"/>';
  s += `<rect x="${w}" y="54" width="3" height="20" rx="1" fill="#dfe4ec" stroke="#9aa3b4"/><rect x="${w}" y="174" width="3" height="20" rx="1" fill="#dfe4ec" stroke="#9aa3b4"/>`;
  // rail stripes and divider lines
  s += `<path d="M18 10 H${w - 18}" stroke="#2f7fff" stroke-width="1.6" stroke-linecap="round"/><path d="M18 39 H${w - 18}" stroke="#f04438" stroke-width="1.6" stroke-linecap="round"/>`;
  s += `<path d="M18 209 H${w - 18}" stroke="#2f7fff" stroke-width="1.6" stroke-linecap="round"/><path d="M18 238 H${w - 18}" stroke="#f04438" stroke-width="1.6" stroke-linecap="round"/>`;
  s += `<path d="M8 42 H${w - 8} M8 206 H${w - 8}" stroke="#cfd5e0" stroke-width="1"/>`;
  // rail +/- signs
  for (const [y, sign, color] of [[20, '-', '#2f7fff'], [34, '+', '#f04438'], [218, '-', '#2f7fff'], [232, '+', '#f04438']]) {
    s += `<text x="12" y="${y}" text-anchor="middle" font-size="8" font-weight="700" fill="${color}" ${MONO}>${sign}</text>`;
    s += `<text x="${w - 12}" y="${y}" text-anchor="middle" font-size="8" font-weight="700" fill="${color}" ${MONO}>${sign}</text>`;
  }
  // center IC ravine
  s += `<rect x="14" y="119" width="${w - 28}" height="10" rx="2" fill="#d4dae4" stroke="#b9c2d1" stroke-width=".8"/>`;
  // row letters
  for (const [r, y] of [...BB_TOP_ROWS, ...BB_BOT_ROWS]) {
    s += `<text x="10" y="${y + 2.2}" text-anchor="middle" font-size="6.4" font-weight="600" fill="#525b6e" ${MONO}>${r}</text>`;
    s += `<text x="${w - 10}" y="${y + 2.2}" text-anchor="middle" font-size="6.4" font-weight="600" fill="#525b6e" ${MONO}>${r}</text>`;
  }
  // column numbers
  const marks = [1];
  for (let c = 5; c <= cols; c += 5) marks.push(c);
  for (const col of marks) {
    const x = BB_X0 + (col - 1) * BB_PITCH;
    s += `<text x="${x}" y="48" text-anchor="middle" font-size="5.6" fill="#525b6e" ${MONO}>${col}</text>`;
    s += `<text x="${x}" y="203.5" text-anchor="middle" font-size="5.6" fill="#525b6e" ${MONO}>${col}</text>`;
  }
  // socket holes
  for (const p of pins) {
    s += `<rect x="${p.x - 2.6}" y="${p.y - 2.6}" width="5.2" height="5.2" rx="1" fill="#171b24" stroke="#626b7d" stroke-width=".6"/>`;
  }
  return { w, h, pins, art: () => s };
}

const BREADBOARD = buildBreadboard(30);
const BREADBOARD_LARGE = buildBreadboard(63);

export const BOARD_DISPLAY_DEFS = {
  uno: {
    name: 'Arduino UNO', w: 400, h: 315, bb: [-28, -4, 432, 323], pins: unoPins, art: unoArt,
    props: { color: '#1587c9', led: true },
    fields: [
      { k: 'color', l: 'Board color', t: 'swatch', o: [['Classic blue', '#1587c9'], ['Teal', '#128f8c'], ['Black', '#1c2029'], ['Red', '#b02a2f']] },
      { k: 'led', l: 'Power LED on', t: 'check' }
    ]
  },
  breadboard: {
    name: 'Breadboard', w: BREADBOARD.w, h: BREADBOARD.h, bb: [-4, -4, BREADBOARD.w + 4, BREADBOARD.h + 4], pins: BREADBOARD.pins, art: BREADBOARD.art,
    isBoard: true,
    props: {},
    fields: []
  },
  'breadboard-lg': {
    name: 'Breadboard (large)', w: BREADBOARD_LARGE.w, h: BREADBOARD_LARGE.h, bb: [-4, -4, BREADBOARD_LARGE.w + 4, BREADBOARD_LARGE.h + 4], pins: BREADBOARD_LARGE.pins, art: BREADBOARD_LARGE.art,
    isBoard: true,
    props: {},
    fields: []
  },
  lcd: {
    name: 'LCD 1602', w: 368, h: 166, bb: [-4, -4, 372, 170], pins: lcdPins, art: lcdArt,
    polarity: { pos: [1], neg: [0] },
    props: { line1: 'Hello, UNO!', line2: 'LCD 16x2', light: false },
    fields: [
      { k: 'line1', l: 'Line 1 (16 characters)', t: 'text' },
      { k: 'line2', l: 'Line 2 (16 characters)', t: 'text' },
      { k: 'light', l: 'Backlight on', t: 'check' }
    ]
  },
  oled: {
    name: 'OLED 0.96"', w: 114, h: 108, bb: [-4, -4, 118, 112], pins: oledPins, art: oledArt,
    polarity: { pos: [1], neg: [0] },
    props: { line1: 'Hello', line2: 'OLED', on: false },
    fields: [
      { k: 'line1', l: 'Line 1 (10 characters)', t: 'text' },
      { k: 'line2', l: 'Line 2 (10 characters)', t: 'text' },
      { k: 'on', l: 'Display on', t: 'check' }
    ]
  },
  seg: {
    name: '7-segment', w: 60, h: 74, bb: [-4, -4, 64, 74], pins: segPins, art: segArt,
    polarity: { neg: [2, 7], common: 'cathode' },
    props: { digit: '8', dp: false, color: '#ff2f2f' },
    fields: [
      { k: 'digit', l: 'Digit shown', t: 'select', o: DIGITS },
      { k: 'color', l: 'LED color', t: 'swatch', o: [['Red', '#ff2f2f'], ['Green', '#17c964'], ['Blue', '#2f8bff'], ['Amber', '#ffab00']] },
      { k: 'dp', l: 'Decimal point on', t: 'check' }
    ]
  },
  seg4: {
    name: '4-digit clock', w: 150, h: 72, bb: [-4, -4, 154, 76], pins: seg4Pins, art: seg4Art,
    props: { live: true, text: '1234', colon: true, color: '#ff2f2f' },
    fields: [
      { k: 'live', l: 'Live clock (shows the current time)', t: 'check' },
      { k: 'color', l: 'LED color', t: 'swatch', o: [['Red', '#ff2f2f'], ['Green', '#17c964'], ['Blue', '#2f8bff'], ['Amber', '#ffab00']] },
      { k: 'text', l: 'Digits when not live (4)', t: 'text', max: 4 },
      { k: 'colon', l: 'Colon on when not live', t: 'check' }
    ]
  }
};
