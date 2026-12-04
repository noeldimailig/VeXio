import fs from 'node:fs';
import { DEFS } from './src/ui/parts/index.js';
const rows = [
  ['switch', 3.2, { closed: true }],
  ['joystick', 2.6, { x: 20, y: 80, pressed: true }],
  ['keypad', 1.9, { key: '5' }],
  ['speaker', 3.0, { on: true }],
  ['motor', 2.4, { on: true, dir: -1, speed: 70 }]
];
const cards = rows.map(([t, s, props]) => {
  const d = DEFS[t];
  const p = { id: 'new-' + t, props: { ...JSON.parse(JSON.stringify(d.props || {})), ...props } };
  return `<figure class="card"><svg width="${Math.round(d.w * s)}" height="${Math.round(d.h * s)}" viewBox="${d.bb[0]} ${d.bb[1]} ${d.bb[2] - d.bb[0]} ${d.bb[3] - d.bb[1]}">${d.art(p)}</svg><figcaption>${d.name}</figcaption></figure>`;
}).join('\n');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;padding:24px;background:#050913;color:#dce6f6;font:13px/1.4 system-ui,sans-serif}
h1{font-size:18px;margin:0 0 16px}h1 span{color:#8a99b5;font-weight:400;font-size:12px}
.grid{display:flex;flex-wrap:wrap;gap:18px;align-items:flex-end}
.card{margin:0;background:#0b1222;border:1px solid #1e2b49;border-radius:10px;padding:14px;display:grid;gap:8px;justify-items:center}
.card svg{display:block;overflow:visible}figcaption{color:#8a99b5;font-size:11px}
.motor-fan{animation:motor-spin 1s linear infinite;transform-box:fill-box;transform-origin:center}
.motor-fan.reverse{animation-direction:reverse}
@keyframes motor-spin{to{transform:rotate(360deg)}}
</style></head><body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<linearGradient id="gSilver" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eceef1"/><stop offset=".55" stop-color="#c3c7ce"/><stop offset="1" stop-color="#a9aeb6"/></linearGradient>
<linearGradient id="gShine" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient>
<filter id="fGlow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="8"/></filter>
</defs></svg>
<h1>New prototyping parts <span>switch, joystick, keypad, speaker, DC motor</span></h1>
<div class="grid">${cards}</div>
</body></html>`;
fs.writeFileSync('.tmp-new-parts.html', html);
