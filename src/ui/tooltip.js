import { esc } from './svg-utils.js';

let tipEl = null;

function ensureTip() {
  if (tipEl) return tipEl;
  tipEl = document.createElement('div');
  tipEl.className = 'tip';
  tipEl.setAttribute('role', 'tooltip');
  tipEl.hidden = true;
  document.body.appendChild(tipEl);
  return tipEl;
}

export function showTip(html, x, y, centered = false) {
  const tip = ensureTip();
  tip.innerHTML = html;
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  let left = centered ? x - r.width / 2 : x + 14;
  let top = centered ? y + 10 : y + 18;
  if (left + r.width > window.innerWidth - 8) left = window.innerWidth - r.width - 8;
  if (left < 8) left = 8;
  if (top + r.height > window.innerHeight - 8) top = y - r.height - (centered ? 10 : 12);
  if (top < 8) top = 8;
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

export function hideTip() {
  if (tipEl) tipEl.hidden = true;
}

function showFor(el, text) {
  const r = el.getBoundingClientRect();
  showTip(esc(text), r.left + r.width / 2, r.bottom, true);
}

export function initTooltips() {
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip], [title]');
    if (!el || el.contains(e.relatedTarget)) return;
    const title = el.getAttribute('title');
    if (title) {
      if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', title);
      el.dataset.tip = title;
      el.removeAttribute('title');
    }
    const text = el.dataset.tip;
    if (text) showFor(el, text);
  });

  document.addEventListener('pointerout', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (!el || (e.relatedTarget && el.contains(e.relatedTarget))) return;
    hideTip();
  });

  document.addEventListener('focusin', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip], [title]');
    if (!el) return;
    const title = el.getAttribute('title');
    if (title) {
      el.dataset.tip = title;
      el.removeAttribute('title');
    }
    if (el.dataset.tip) showFor(el, el.dataset.tip);
  });
  document.addEventListener('focusout', hideTip);
  document.addEventListener('pointerdown', hideTip);
  window.addEventListener('scroll', hideTip, true);
  window.addEventListener('wheel', hideTip, { passive: true });
}
