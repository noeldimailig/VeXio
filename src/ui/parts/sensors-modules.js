import { MONO, pin, legs, sheen } from '../svg-utils.js';

const clampPct = (v) => Math.max(0, Math.min(100, Number(v) || 0));

const buckPins = [pin('IN+', 10, 62), pin('IN-', 26, 62), pin('OUT+', 48, 62), pin('OUT-', 64, 62)];
function buckArt(p) {
  const on = !!p._buckOn;
  const vout = Number(p.props.vout ?? 3.3);
  let s = legs([[10, 62], [26, 62], [48, 62], [64, 62]], 54);
  s += '<rect x="3" y="6" width="66" height="48" rx="4" fill="#146044" stroke="#093c2a"/>' + sheen(3, 6, 66, 48, 4);
  for (let i = 0; i < 4; i++) s += `<path d="M8 ${16 + i * 9} H64" stroke="#2a8f68" stroke-width=".7" opacity=".55"/>`;
  s += '<circle cx="25" cy="31" r="12" fill="#7a4a1e" stroke="#3d2410" stroke-width="1.4"/>';
  s += '<circle cx="25" cy="31" r="8" fill="#155a3e" stroke="#2d8a65"/>';
  s += '<circle cx="25" cy="31" r="3" fill="#a86b2e"/><path d="M14 31 H36" stroke="#d79a4e" stroke-width="2" stroke-linecap="round"/>';
  s += '<rect x="40" y="24" width="8" height="14" rx="2" fill="#182630" stroke="#0a1118"/><rect x="42" y="26" width="4" height="3" fill="#d7dee8"/>';
  s += '<rect x="51" y="24" width="8" height="14" rx="2" fill="#182630" stroke="#0a1118"/><rect x="53" y="26" width="4" height="3" fill="#d7dee8"/>';
  s += '<rect x="54" y="10" width="11" height="11" rx="2" fill="#246fd4" stroke="#154a91"/><circle cx="59.5" cy="15.5" r="3.2" fill="#c5ccd6" stroke="#6e7783"/><path d="M57.5 15.5 H61.5" stroke="#5b636e" stroke-width="1"/>';
  s += `<circle cx="45" cy="45" r="2.3" fill="${on ? '#53e08a' : '#184b35'}" stroke="#0b2a1c"/>`;
  if (on) s += '<circle cx="45" cy="45" r="6" fill="#53e08a" opacity=".38" filter="url(#fGlow)"/>';
  s += '<text x="9" y="14" font-size="4.6" font-weight="700" fill="#d8ffe9" ' + MONO + '>BUCK</text>';
  s += `<text x="58" y="45" text-anchor="end" font-size="5" font-weight="700" fill="#d8ffe9" ${MONO}>${vout.toFixed(1)}V</text>`;
  s += '<text x="10" y="51" text-anchor="middle" font-size="3.4" fill="#bfe9d3" ' + MONO + '>IN+</text>';
  s += '<text x="26" y="51" text-anchor="middle" font-size="3.4" fill="#bfe9d3" ' + MONO + '>IN−</text>';
  s += '<text x="48" y="51" text-anchor="middle" font-size="3.4" fill="#bfe9d3" ' + MONO + '>OUT+</text>';
  s += '<text x="64" y="51" text-anchor="middle" font-size="3.4" fill="#bfe9d3" ' + MONO + '>OUT−</text>';
  return s;
}

const soilPins = [pin('VCC', 12, 70), pin('GND', 28, 70), pin('DO', 44, 70), pin('AO', 60, 70)];
function soilArt(p) {
  const m = clampPct(p.props.moisture);
  let s = legs([[12, 70], [28, 70], [44, 70], [60, 70]], 62);
  s += '<path d="M18 14 V2 H23 V14" fill="none" stroke="#b9c0ca" stroke-width="3" stroke-linejoin="round"/>';
  s += '<path d="M49 14 V2 H54 V14" fill="none" stroke="#b9c0ca" stroke-width="3" stroke-linejoin="round"/>';
  s += '<rect x="4" y="14" width="64" height="48" rx="3" fill="#1b6b45" stroke="#0a3925"/>' + sheen(4, 14, 64, 48, 3);
  s += '<path d="M8 18 H64" stroke="#2f9364" stroke-width="1.2"/>';
  s += '<text x="10" y="26" font-size="4.6" font-weight="700" fill="#dcffe9" ' + MONO + '>SOIL</text>';
  s += '<path d="M48 22 Q53 27 48 32 Q43 27 48 22Z" fill="#57c8ff" stroke="#1f83b8" stroke-width=".7"/>';
  s += '<rect x="10" y="34" width="44" height="7" rx="3.5" fill="#0d3d2a" stroke="#062319"/>';
  s += `<rect x="11" y="35" width="${(42 * m / 100).toFixed(1)}" height="5" rx="2.5" fill="#58d68d"/>`;
  s += `<text x="62" y="40" text-anchor="end" font-size="4" font-weight="700" fill="#dcffe9" ${MONO}>${Math.round(m)}%</text>`;
  s += '<text x="10" y="51" font-size="3.2" fill="#bfe9d3" ' + MONO + '>VCC</text>';
  s += '<text x="26" y="51" font-size="3.2" fill="#bfe9d3" ' + MONO + '>GND</text>';
  s += '<text x="42" y="51" font-size="3.2" fill="#bfe9d3" ' + MONO + '>DO</text>';
  s += '<text x="58" y="51" font-size="3.2" fill="#bfe9d3" ' + MONO + '>AO</text>';
  s += '<text x="7" y="60" font-size="5" font-weight="700" fill="#cde9da" ' + MONO + '>+</text>';
  s += '<text x="31" y="60" text-anchor="middle" font-size="5" font-weight="700" fill="#cde9da" ' + MONO + '>−</text>';
  return s;
}

const rainPins = [pin('VCC', 10, 72), pin('GND', 28, 72), pin('DO', 46, 72), pin('AO', 64, 72)];
function rainArt(p) {
  const w = clampPct(p.props.wetness);
  let s = legs([[10, 72], [28, 72], [46, 72], [64, 72]], 58);
  s += '<rect x="2" y="12" width="72" height="46" rx="3" fill="#145a86" stroke="#08324d"/>' + sheen(2, 12, 72, 46, 3);
  s += '<text x="8" y="21" font-size="4.6" font-weight="700" fill="#dff4ff" ' + MONO + '>RAIN</text>';
  s += '<rect x="30" y="20" width="38" height="20" rx="1.5" fill="#0d3b56" stroke="#2a8fbd"/>';
  for (let i = 0; i < 5; i++) s += `<path d="M${33 + i * 8} 22 V38" stroke="#a9d9ee" stroke-width="1.1"/>`;
  for (let i = 0; i < 3; i++) s += `<path d="M31 24 H67" stroke="#a9d9ee" stroke-width=".7" opacity=".65"/>`;
  s += '<path d="M10 28 Q13 34 10 36 Q7 34 10 28Z" fill="#6ed3ff" stroke="#1d7ea8" stroke-width=".7"/>';
  s += '<path d="M19 26 Q22 31 19 33 Q16 31 19 26Z" fill="#6ed3ff" opacity=".8"/>';
  s += '<rect x="8" y="44" width="40" height="6" rx="3" fill="#093247" stroke="#06202e"/>';
  s += `<rect x="9" y="45" width="${(38 * w / 100).toFixed(1)}" height="4" rx="2" fill="#6ed3ff"/>`;
  s += `<text x="64" y="49" text-anchor="end" font-size="4" font-weight="700" fill="#dff4ff" ${MONO}>${Math.round(w)}%</text>`;
  s += '<text x="6" y="57" font-size="3.2" fill="#c9e8f7" ' + MONO + '>VCC</text>';
  s += '<text x="24" y="57" font-size="3.2" fill="#c9e8f7" ' + MONO + '>GND</text>';
  s += '<text x="42" y="57" font-size="3.2" fill="#c9e8f7" ' + MONO + '>DO</text>';
  s += '<text x="60" y="57" font-size="3.2" fill="#c9e8f7" ' + MONO + '>AO</text>';
  return s;
}

const waterPins = [pin('VCC', 10, 86), pin('GND', 28, 86), pin('DO', 46, 86), pin('AO', 64, 86)];
function waterArt(p) {
  const lvl = clampPct(p.props.level);
  let s = legs([[10, 86], [28, 86], [46, 86], [64, 86]], 70);
  for (let i = 0; i < 5; i++) s += `<path d="M${12 + i * 13} 20 V4" stroke="#b9c0ca" stroke-width="2.6" stroke-linecap="round"/>`;
  s += '<rect x="2" y="20" width="72" height="50" rx="3" fill="#1b4c7a" stroke="#0b2c48"/>' + sheen(2, 20, 72, 50, 3);
  s += '<text x="8" y="29" font-size="4.6" font-weight="700" fill="#e2f2ff" ' + MONO + '>WATER</text>';
  s += '<rect x="8" y="34" width="58" height="17" rx="2" fill="#0c2d46" stroke="#3a9bd1"/>';
  for (let i = 0; i < 6; i++) s += `<path d="M${10 + i * 10} 36 V49" stroke="#65b9e4" stroke-width="1" opacity=".6"/>`;
  s += `<rect x="8" y="${(49 - 15 * lvl / 100).toFixed(1)}" width="58" height="${(15 * lvl / 100).toFixed(1)}" rx="1" fill="#4fb4f0" opacity=".65"/>`;
  s += `<text x="64" y="59" text-anchor="end" font-size="4" font-weight="700" fill="#e2f2ff" ${MONO}>${Math.round(lvl)}%</text>`;
  s += '<text x="6" y="66" font-size="3.2" fill="#c9e8f7" ' + MONO + '>VCC</text>';
  s += '<text x="24" y="66" font-size="3.2" fill="#c9e8f7" ' + MONO + '>GND</text>';
  s += '<text x="42" y="66" font-size="3.2" fill="#c9e8f7" ' + MONO + '>DO</text>';
  s += '<text x="60" y="66" font-size="3.2" fill="#c9e8f7" ' + MONO + '>AO</text>';
  return s;
}

export const SENSOR_POWER_DEFS = {
  buck: {
    name: 'Buck converter', w: 72, h: 68, bb: [-3, -2, 75, 70], pins: buckPins, art: buckArt,
    polarity: { pos: [0], neg: [1] },
    polNote: '<b>Polarized input</b> &mdash; IN+ to 5 V/VIN, IN&minus; to GND. Reversing the input is dangerous. The output is regulated; VOUT+ and VOUT&minus; power the rest of the circuit.',
    props: { vout: 3.3 },
    fields: [{ k: 'vout', l: 'Output voltage', t: 'select', num: true, o: [['3.3 V', 3.3], ['5 V', 5]] }]
  },
  soil: {
    name: 'Soil moisture sensor', w: 72, h: 74, bb: [-3, -2, 75, 76], pins: soilPins, art: soilArt,
    polarity: { pos: [0], neg: [1] },
    polNote: '<b>Powered module</b> &mdash; VCC/GND must match. AO is analog (dry = high, wet = low); DO goes LOW when moisture crosses the threshold.',
    props: { moisture: 35, threshold: 40 },
    fields: [
      { k: 'moisture', l: 'Soil moisture', t: 'range', min: 0, max: 100, unit: '%' },
      { k: 'threshold', l: 'DO threshold', t: 'range', min: 0, max: 100, unit: '%' }
    ]
  },
  rain: {
    name: 'Rain sensor', w: 76, h: 78, bb: [-3, -2, 79, 80], pins: rainPins, art: rainArt,
    polarity: { pos: [0], neg: [1] },
    polNote: '<b>Powered module</b> &mdash; VCC/GND must match. AO rises with water on the grid; DO goes LOW above the threshold.',
    props: { wetness: 20, threshold: 45 },
    fields: [
      { k: 'wetness', l: 'Water on sensor', t: 'range', min: 0, max: 100, unit: '%' },
      { k: 'threshold', l: 'DO threshold', t: 'range', min: 0, max: 100, unit: '%' }
    ]
  },
  water: {
    name: 'Water level sensor', w: 76, h: 92, bb: [-3, -2, 79, 94], pins: waterPins, art: waterArt,
    polarity: { pos: [0], neg: [1] },
    polNote: '<b>Powered module</b> &mdash; VCC/GND must match. AO rises with water depth; DO goes LOW above the threshold.',
    props: { level: 30, threshold: 50 },
    fields: [
      { k: 'level', l: 'Water level', t: 'range', min: 0, max: 100, unit: '%' },
      { k: 'threshold', l: 'DO threshold', t: 'range', min: 0, max: 100, unit: '%' }
    ]
  }
};
