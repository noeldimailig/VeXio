import fs from 'node:fs';
import { DEFS } from './src/ui/parts/index.js';
const rows = [
  ['switch3', 3.2, { pos: 'left' }, 'Left'],
  ['switch3', 3.2, { pos: 'middle' }, 'Middle'],
  ['switch3', 3.2, { pos: 'right' }, 'Right'],
  ['buck', 3.0, { vout: 3.3 }, 'Buck 3.3 V', true],
  ['buck', 3.0, { vout: 5 }, 'Buck 5 V', true],
  ['soil', 3.0, { moisture: 65, threshold: 40 }, 'Soil 65%'],
  ['rain', 3.0, { wetness: 75, threshold: 45 }, 'Rain 75%'],
  ['water', 3.0, { level: 55, threshold: 50 }, 'Water 55%']
];
const cards = rows.map(([t, s, props, label, on]) => {
  const d = DEFS[t];
  const p = { id: 'g-' + t + '-' + label, props: { ...JSON.parse(JSON.stringify(d.props || {})), ...props } };
  if (on) p._buckOn = true;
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
<h1>New parts <span>3-position slider, buck converter, soil, rain, water level</span></h1>
<div class="grid">${cards}</div>
</body></html>`;
fs.writeFileSync('.tmp-sensor-parts.html', html);
