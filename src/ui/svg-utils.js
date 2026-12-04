export const MONO = 'font-family="JetBrains Mono,ui-monospace,SFMono-Regular,Consolas,monospace"';
export const SILVER = '#c0c5cd';

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

export function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ESC_MAP[c]);
}

export function pin(n, x, y, dx = 0, dy = -1, net = null) {
  return net ? { n, x, y, dx, dy, net } : { n, x, y, dx, dy };
}

export function hdr(x, y, w, h, xs, yc) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="#101318" stroke="#000" stroke-width=".5"/>` +
    xs.map((px) => `<rect x="${px - 2}" y="${yc - 2}" width="4" height="4" fill="#d5b04a"/>`).join('');
}

export function legs(list, y0) {
  return list.map((l) => `<path d="M${l[0]} ${y0} V${l[1]}" stroke="${SILVER}" stroke-width="2.3" stroke-linecap="round"/>`).join('');
}

// Shared top-light/edge-shade overlay so every part gets the same crisp finish.
export function sheen(x, y, w, h, rx = 0) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''} fill="url(#gShine)"/>`;
}
