import { esc } from './svg-utils.js';

const toastHost = () => document.getElementById('toastHost');
const modalHost = () => document.getElementById('modalHost');

export function toast(message, type = 'info', timeout = 4500) {
  const host = toastHost();
  if (!host) return;
  const node = document.createElement('div');
  node.className = `toast toast-${type}`;
  node.innerHTML = `<i class="fa-solid ${type === 'error' ? 'fa-circle-exclamation' : type === 'success' ? 'fa-circle-check' : 'fa-circle-info'}" aria-hidden="true"></i><span>${esc(String(message))}</span>`;
  host.appendChild(node);
  requestAnimationFrame(() => node.classList.add('show'));
  setTimeout(() => {
    node.classList.remove('show');
    setTimeout(() => node.remove(), 250);
  }, timeout);
}

let modalCleanup = null;

export function closeModal() {
  const host = modalHost();
  if (!host) return;
  host.hidden = true;
  host.innerHTML = '';
  if (modalCleanup) {
    modalCleanup();
    modalCleanup = null;
  }
}

export function openModal({ title = '', body = '', actions = [], size = 'md', dismissible = true, onClose } = {}) {
  const host = modalHost();
  if (!host) return null;
  closeModal();
  host.hidden = false;
  host.innerHTML = `
    <div class="modal-backdrop" data-modal-backdrop></div>
    <section class="modal modal-${esc(size)}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header class="modal-head">
        <h2>${esc(title)}</h2>
        ${dismissible ? '<button type="button" class="panel-btn" data-modal-close aria-label="Close dialog"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>' : ''}
      </header>
      <div class="modal-body">${body}</div>
      ${actions.length ? '<footer class="modal-actions"></footer>' : ''}
    </section>`;

  const section = host.querySelector('.modal');
  const footer = host.querySelector('.modal-actions');
  if (footer) {
    for (const action of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = action.className || 'btn';
      btn.innerHTML = action.label;
      btn.disabled = !!action.disabled;
      btn.addEventListener('click', async () => {
        if (action.onClick) {
          const keep = await action.onClick({ close: closeModal, modal: section });
          if (keep === false) return;
        }
        if (action.close !== false) closeModal();
      });
      footer.appendChild(btn);
    }
  }

  const onKey = (event) => {
    if (event.key === 'Escape' && dismissible) closeModal();
  };
  document.addEventListener('keydown', onKey);
  const onBackdrop = (event) => {
    if (dismissible && event.target.hasAttribute('data-modal-backdrop')) closeModal();
  };
  const onCloseClick = (event) => {
    if (event.target.closest('[data-modal-close]')) closeModal();
  };
  host.addEventListener('click', onBackdrop);
  host.addEventListener('click', onCloseClick);
  modalCleanup = () => {
    document.removeEventListener('keydown', onKey);
    host.removeEventListener('click', onBackdrop);
    host.removeEventListener('click', onCloseClick);
    if (onClose) onClose();
  };
  return section;
}

export function confirmDialog({
  title = 'Please confirm',
  message = '',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  danger = false
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    openModal({
      title,
      body: `<p class="modal-message">${esc(message)}</p>`,
      dismissible: true,
      onClose: () => finish(false),
      actions: [
        {
          label: esc(cancelText),
          className: 'btn',
          onClick: () => finish(false)
        },
        {
          label: esc(confirmText),
          className: danger ? 'btn danger' : 'btn primary',
          onClick: () => finish(true)
        }
      ]
    });
  });
}

export function formatDate(value, fallback = '—') {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateTime(value, fallback = '—') {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

export function relativeTime(value, fallback = '—') {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  const diff = date.getTime() - Date.now();
  const abs = Math.abs(diff);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const fmt = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  let text;
  if (abs < minute) text = 'just now';
  else if (abs < hour) text = fmt(Math.round(abs / minute), 'minute');
  else if (abs < day) text = fmt(Math.round(abs / hour), 'hour');
  else text = fmt(Math.round(abs / day), 'day');
  if (text === 'just now') return text;
  return diff > 0 ? `in ${text}` : `${text} ago`;
}

export function scoreLabel(score, max, fallback = '—') {
  if (score == null) return fallback;
  if (max == null) return String(score);
  return `${score} / ${max}`;
}

export function percent(score, max) {
  if (score == null || !max) return null;
  return Math.round((Number(score) / Number(max)) * 1000) / 10;
}

export function badge(text, tone = '') {
  return `<span class="status-pill ${tone ? `tone-${tone}` : ''}">${esc(String(text))}</span>`;
}
