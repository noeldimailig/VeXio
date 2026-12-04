import { MONO, pin, legs, sheen } from '../svg-utils.js';

function capValue(farads) {
  const n = Number(farads) || 0;
  if (n >= 1e-6) return `${Number((n * 1e6).toPrecision(3))} µF`;
  if (n >= 1e-9) return `${Number((n * 1e9).toPrecision(3))} nF`;
  return `${Number((n * 1e12).toPrecision(3))} pF`;
}

function ceramicCode(farads) {
  const n = Number(farads) || 0;
  if (n >= 1e-6) return '105';
  if (n >= 100e-9) return '104';
  if (n >= 10e-9) return '103';
  return '102';
}

const capPins = [pin('1', 14, 46), pin('2', 26, 46)];
function capArt(p) {
  const charge = Math.max(0, Math.min(1, Number(p._charge) || 0));
  let s = legs([[14, 46], [26, 46]], 35);
  s += '<path d="M6 22 C6 10 12 5 20 5 C28 5 34 10 34 22 C34 34 28 39 20 39 C12 39 6 34 6 22Z" fill="#dfad43" stroke="#93651d" stroke-width="1.2"/>';
  s += '<path d="M9 21 C9 12 13 8 20 8 C27 8 31 12 31 21" fill="none" stroke="#f5d37a" stroke-width="2.2" opacity=".75"/>';
  s += '<ellipse cx="20" cy="22" rx="10" ry="9" fill="#c7942f" opacity=".45"/>';
  s += `<text x="20" y="25" text-anchor="middle" font-size="6.4" font-weight="700" fill="#4a2d08" ${MONO}>${ceramicCode(p.props.farads)}</text>`;
  s += `<text x="20" y="33" text-anchor="middle" font-size="3.8" fill="#4a2d08" ${MONO}>${capValue(p.props.farads)}</text>`;
  if (charge > 0.02) s += `<circle cx="20" cy="22" r="18" fill="#6ed3ff" opacity="${(charge * 0.16).toFixed(2)}"/>`;
  s += '<text x="11.6" y="44" text-anchor="middle" font-size="4" fill="#c9d1de" stroke="#050913" stroke-width="1.4" paint-order="stroke" ' + MONO + '>1</text>';
  s += '<text x="28.4" y="44" text-anchor="middle" font-size="4" fill="#c9d1de" stroke="#050913" stroke-width="1.4" paint-order="stroke" ' + MONO + '>2</text>';
  return s;
}

const elecPins = [pin('+', 10, 48), pin('-', 30, 48)];
function elecArt(p) {
  const charge = Math.max(0, Math.min(1, Number(p._charge) || 0));
  let s = legs([[10, 48], [30, 48]], 39);
  s += '<rect x="3" y="10" width="34" height="31" rx="5" fill="#1b2531" stroke="#0a1018"/>' + sheen(3, 10, 34, 31, 5);
  s += '<ellipse cx="20" cy="10" rx="17" ry="5.5" fill="#33465c" stroke="#0a1018"/>';
  s += '<rect x="27" y="12" width="8" height="26" rx="2" fill="#dfe7f1" opacity=".92"/>';
  s += '<path d="M29 17 V33 M33 17 V33" stroke="#6d7c8e" stroke-width="1.1"/>';
  s += '<text x="31" y="28" text-anchor="middle" font-size="9" font-weight="700" fill="#17202b" ' + MONO + '>−</text>';
  s += '<ellipse cx="20" cy="41" rx="17" ry="5" fill="#101922" stroke="#0a1018"/>';
  if (charge > 0.02) s += `<rect x="5" y="${(38 - charge * 24).toFixed(1)}" width="30" height="${(charge * 24).toFixed(1)}" rx="3" fill="#55c7ff" opacity=".22"/>`;
  s += '<text x="7" y="22" font-size="8" font-weight="700" fill="#f0f6ff" ' + MONO + '>+</text>';
  s += '<text x="33" y="22" text-anchor="middle" font-size="8" font-weight="700" fill="#17202b" ' + MONO + '>−</text>';
  s += `<text x="19" y="34" text-anchor="middle" font-size="5.2" font-weight="700" fill="#e8f1fb" ${MONO}>${capValue(p.props.farads)}</text>`;
  s += '<text x="10" y="46" text-anchor="middle" font-size="4" fill="#c9d1de" ' + MONO + '>+</text>';
  s += '<text x="30" y="46" text-anchor="middle" font-size="4" fill="#c9d1de" ' + MONO + '>−</text>';
  return s;
}

const trPins = [pin('E', 9, 54), pin('B', 21, 54), pin('C', 33, 54)];
function transistorArt(p) {
  const pnp = p.props.kind === 'pnp';
  const on = !!p._on;
  const short = !!p._short;
  let s = legs([[9, 54], [21, 54], [33, 54]], 40);
  s += '<path d="M5 12 Q5 4 13 4 H29 Q37 4 37 12 V34 Q37 41 29 41 H13 Q5 41 5 34 Z" fill="#1b1f25" stroke="#080a0e"/>';
  s += '<path d="M8 11 Q8 7 13 7 H29 Q34 7 34 11 V16 H8 Z" fill="#2a3039" opacity=".9"/>';
  s += '<path d="M9 40 L15 28 H19 L13 40 Z" fill="#0e1116" opacity=".8"/>';
  s += `<text x="21" y="21" text-anchor="middle" font-size="5.8" font-weight="700" fill="#e8eef8" ${MONO}>2N390${pnp ? '6' : '4'}</text>`;
  s += `<text x="21" y="29" text-anchor="middle" font-size="5.4" font-weight="700" fill="${pnp ? '#ffb27a' : '#7fd4ff'}" ${MONO}>${pnp ? 'PNP' : 'NPN'}</text>`;
  s += '<circle cx="31" cy="12" r="2.6" fill="' + (short ? '#ff5b5b' : on ? '#5be08b' : '#26313d') + '" stroke="#0a1016"/>';
  if (on && !short) s += '<circle cx="31" cy="12" r="6" fill="#5be08b" opacity=".35" filter="url(#fGlow)"/>';
  s += '<text x="9" y="52" text-anchor="middle" font-size="4.2" fill="#c9d1de" stroke="#050913" stroke-width="1.6" paint-order="stroke" ' + MONO + '>E</text>';
  s += '<text x="21" y="52" text-anchor="middle" font-size="4.2" fill="#c9d1de" stroke="#050913" stroke-width="1.6" paint-order="stroke" ' + MONO + '>B</text>';
  s += '<text x="33" y="52" text-anchor="middle" font-size="4.2" fill="#c9d1de" stroke="#050913" stroke-width="1.6" paint-order="stroke" ' + MONO + '>C</text>';
  return s;
}

const trRatio = (p) => {
  const r = Number(p.props.ratio) || 0.5;
  return r >= 1 ? (r === 1 ? '1:1' : `1:${Number(r.toPrecision(2))}`) : `${Number((1 / r).toPrecision(2))}:1`;
};

const xfPins = [pin('P1', 12, 70), pin('P2', 28, 70), pin('S1', 56, 70), pin('S2', 72, 70)];
function transformerArt(p) {
  const on = !!p._acOn;
  const short = !!p._short;
  const ratio = Number(p.props.ratio) || 0.5;
  let s = legs([[12, 70], [28, 70], [56, 70], [72, 70]], 58);
  s += '<rect x="4" y="10" width="76" height="48" rx="3" fill="#343a45" stroke="#161a20"/>' + sheen(4, 10, 76, 48, 3);
  for (let y = 14; y <= 54; y += 5) s += `<path d="M6 ${y} H78" stroke="#565e6b" stroke-width=".8" opacity=".7"/>`;
  s += '<rect x="10" y="17" width="22" height="34" rx="4" fill="#a8662a" stroke="#5f3512"/>';
  s += '<rect x="52" y="17" width="22" height="34" rx="4" fill="#a8662a" stroke="#5f3512"/>';
  for (let i = 0; i < 5; i++) {
    s += `<path d="M12 ${21 + i * 6} H30" stroke="#e3a65c" stroke-width="1.8" opacity=".75"/>`;
    s += `<path d="M54 ${21 + i * 6} H72" stroke="#e3a65c" stroke-width="1.8" opacity=".75"/>`;
  }
  s += '<rect x="36" y="14" width="12" height="40" rx="2" fill="#1b1f26" stroke="#0b0d11"/>';
  s += '<path d="M38 18 H46 M38 24 H46 M38 30 H46 M38 36 H46 M38 42 H46 M38 48 H46" stroke="#6f7887" stroke-width="1.2"/>';
  s += `<text x="21" y="58" text-anchor="middle" font-size="4.6" font-weight="700" fill="#e8eef8" ${MONO}>P</text>`;
  s += `<text x="63" y="58" text-anchor="middle" font-size="4.6" font-weight="700" fill="#e8eef8" ${MONO}>S</text>`;
  s += `<text x="42" y="59" text-anchor="middle" font-size="4.4" font-weight="700" fill="#b9c6da" ${MONO}>${ratio === 1 ? '1:1' : trRatio(p)}</text>`;
  s += `<circle cx="72" cy="15" r="2.4" fill="${short ? '#ff5b5b' : on ? '#5be08b' : '#1e3026'}" stroke="#0b1a12"/>`;
  if (on && !short) s += '<circle cx="72" cy="15" r="6" fill="#5be08b" opacity=".35" filter="url(#fGlow)"/>';
  s += '<text x="12" y="68" text-anchor="middle" font-size="3.8" fill="#c9d1de" stroke="#050913" stroke-width="1.4" paint-order="stroke" ' + MONO + '>P1</text>';
  s += '<text x="28" y="68" text-anchor="middle" font-size="3.8" fill="#c9d1de" stroke="#050913" stroke-width="1.4" paint-order="stroke" ' + MONO + '>P2</text>';
  s += '<text x="56" y="68" text-anchor="middle" font-size="3.8" fill="#c9d1de" stroke="#050913" stroke-width="1.4" paint-order="stroke" ' + MONO + '>S1</text>';
  s += '<text x="72" y="68" text-anchor="middle" font-size="3.8" fill="#c9d1de" stroke="#050913" stroke-width="1.4" paint-order="stroke" ' + MONO + '>S2</text>';
  return s;
}

export const ELECTRONICS_DEFS = {
  cap: {
    name: 'Ceramic capacitor', w: 40, h: 50, bb: [-3, -2, 43, 52], pins: capPins, art: capArt,
    polNote: '<b>Not polarized</b> &mdash; either lead can go either way. Blocks DC; used for decoupling and AC coupling.',
    props: { farads: 100e-9 },
    fields: [{ k: 'farads', l: 'Capacitance', t: 'select', num: true, o: [['10 nF', 10e-9], ['100 nF', 100e-9], ['1 µF', 1e-6]] }]
  },
  'cap-elec': {
    name: 'Electrolytic capacitor', w: 40, h: 52, bb: [-3, -2, 43, 54], pins: elecPins, art: elecArt,
    polarity: { pos: [0], neg: [1] },
    polNote: '<b>Polarized</b> &mdash; the + lead goes to the more positive point. Reversing it can damage the capacitor.',
    props: { farads: 100e-6 },
    fields: [{ k: 'farads', l: 'Capacitance', t: 'select', num: true, o: [['1 µF', 1e-6], ['10 µF', 10e-6], ['47 µF', 47e-6], ['100 µF', 100e-6], ['470 µF', 470e-6]] }]
  },
  transistor: {
    name: 'NPN / PNP transistor', w: 42, h: 58, bb: [-3, -2, 45, 60], pins: trPins, art: transistorArt,
    polNote: '<b>Orientation matters</b> &mdash; E = emitter, B = base, C = collector. Always put a resistor in series with the base.',
    props: { kind: 'npn' },
    fields: [{ k: 'kind', l: 'Type', t: 'select', o: [['NPN (2N3904)', 'npn'], ['PNP (2N3906)', 'pnp']] }]
  },
  transformer: {
    name: 'Transformer', w: 84, h: 72, bb: [-3, -2, 87, 74], pins: xfPins, art: transformerArt,
    polNote: '<b>AC only</b> &mdash; it blocks DC and isolates the primary from the secondary. The primary needs a changing signal, such as PWM or tone().',
    props: { ratio: 0.5 },
    fields: [{ k: 'ratio', l: 'Turns ratio', t: 'select', num: true, o: [['1:1 isolation', 1], ['2:1 step-down', 0.5], ['5:1 step-down', 0.2], ['1:2 step-up', 2]] }]
  }
};
