import fs from 'node:fs';
import { DEFS } from './src/ui/parts/index.js';
const rows = [
  ['cap', 4.6, { farads: 100e-9 }, 'Ceramic 100 nF', { _charge: 0.8 }],
  ['cap-elec', 4.6, { farads: 100e-6 }, 'Electrolytic 100 µF', { _charge: 0.65 }],
  ['transistor', 4.2, { kind: 'npn' }, 'NPN off', { _on: false }],
  ['transistor', 4.2, { kind: 'npn' }, 'NPN on', { _on: true }],
  ['transistor', 4.2, { kind: 'pnp' }, 'PNP on', { _on: true }],
  ['transformer', 3.4, { ratio: 0.5 }, 'Transformer 2:1', { _acOn: true }],
  ['transformer', 3.4, { ratio: 1 }, 'Transformer 1:1', { _acOn: false }]
];
const cards = rows.map(([t, s, props, label, extra]) => {
  const d = DEFS[t];
  const p = { id: 'g-' + t + '-' + label, props: { ...JSON.parse(JSON.stringify(d.props || {})), ...props }, ...extra };
  return `<figure class="card"><svg width="${Math.round(d.w * s)}" height="${Math.round(d.h * s)}" viewBox="${d.bb[0]} ${d.bb[1]} ${d.bb[2] - d.bb[0]} ${d.bb[3] - d.bb[1]}">${d.art(p)}</svg><figcaption>${label}</figcaption></figure>`;
}).join('\n');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;padding:24px;background:#050913;color:#dce6f6;font:13px/1.4 system-ui,sans-serif}
h1{font-size:18px;margin:0 0 16px}h1 span{color:#8a99b5;font-weight:400;font-size:12px}
.grid{display:flex;flex-wrap:wrap;gap:18px;align-items:flex-end}
.card{margin:0;background:#0b1222;border:1px solid #1e2b49;border-radius:10px;padding:14px;display:grid;gap:8px;justify-items:center}
.card svg{display:block;overflow:visible}figcaption{color:#8a99b5;font-size:11px}
</style></head><body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<linearGradient id="gSilver" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eceef1"/><stop offset=".55" stop-color="#c3c7ce"/><stop offset="1" stop-color="#a9aeb6"/></linearGradient>
<linearGradient id="gShine" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient>
<filter id="fGlow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="8"/></filter>
</defs></svg>
<h1>New electronics <span>ceramic + electrolytic capacitors, NPN/PNP transistor, transformer</span></h1>
<div class="grid">${cards}</div>
</body></html>`;
fs.writeFileSync('.tmp-electronics-parts.html', html);
