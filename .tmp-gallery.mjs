import fs from 'node:fs';
import { DEFS } from './src/ui/parts/index.js';
const rows = [
  ['led', 3.2, { color: '#ff3b3b', glow: false }, true],
  ['rgb', 2.6, { color: '#ff2d6a' }, true],
  ['buzzer', 3.2, { on: false }, true],
  ['servo', 2.6, { angle: 90 }, true],
  ['sonar', 2.2, { dist: 45 }, true],
  ['dht', 2.8, { temp: 24, hum: 55 }, false],
  ['relay', 2.0, { on: false }, true],
  ['lcd', 1.0, { line1: 'Hello, UNO!', line2: 'LCD 16x2', light: true }, false],
  ['oled', 3.0, { line1: 'Hello', line2: 'OLED', on: true }, false]
];
const cards = rows.map(([t, s, props, bad]) => {
  const d = DEFS[t];
  const p = { id: 'pol-' + t, props: { ...JSON.parse(JSON.stringify(d.props || {})), ...props }, pressed: false };
  const badge = bad ? `<g transform="translate(${d.bb[2] - 3} ${d.bb[1] + 3})"><circle r="6.5" fill="#e5484d" stroke="#0b1222" stroke-width="1.5"/><text y="3.2" text-anchor="middle" font-size="9.5" font-weight="800" fill="#fff">!</text></g>` : '';
  return `<figure class="card"><svg width="${Math.round(d.w * s)}" height="${Math.round(d.h * s)}" viewBox="${d.bb[0]} ${d.bb[1]} ${d.bb[2] - d.bb[0]} ${d.bb[3] - d.bb[1]}">${d.art(p)}${badge}</svg><figcaption>${d.name}</figcaption></figure>`;
}).join('\n');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;padding:24px;background:#050913;color:#dce6f6;font:13px/1.4 system-ui,sans-serif}
h1{font-size:18px;margin:0 0 16px}h1 span{color:#8a99b5;font-weight:400;font-size:12px}
.grid{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-end}
.card{margin:0;background:#0b1222;border:1px solid #1e2b49;border-radius:10px;padding:14px;display:grid;gap:8px;justify-items:center}
.card svg{display:block;filter:saturate(1.08) contrast(1.02)}figcaption{color:#8a99b5;font-size:11px}
</style></head><body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<linearGradient id="gSilver" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eceef1"/><stop offset=".55" stop-color="#c3c7ce"/><stop offset="1" stop-color="#a9aeb6"/></linearGradient>
<linearGradient id="gShine" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient>
<filter id="fGlow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="8"/></filter>
</defs></svg>
<h1>Polarity markings <span>+ and - on real-life polarized parts</span></h1>
<div class="grid">${cards}</div>
</body></html>`;
fs.writeFileSync('.tmp-polarity-preview.html', html);