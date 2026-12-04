const KEY = 'embedsim-theme';
const MODES = ['system', 'light', 'dark'];
const mq = window.matchMedia('(prefers-color-scheme: dark)');

function savedMode() {
  try {
    const v = localStorage.getItem(KEY);
    return MODES.includes(v) ? v : 'system';
  } catch {
    return 'system';
  }
}

export function resolvedTheme() {
  const mode = savedMode();
  return mode === 'system' ? (mq.matches ? 'dark' : 'light') : mode;
}

function paint() {
  const mode = savedMode();
  const resolved = resolvedTheme();
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themeMode = mode;
  root.style.colorScheme = resolved;

  for (const btn of document.querySelectorAll('[data-theme-toggle]')) {
    const icon = btn.querySelector('i');
    if (icon) icon.className = `fa-solid fa-${mode === 'system' ? 'circle-half-stroke' : mode === 'light' ? 'sun' : 'moon'}`;
    const next = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
    btn.title = `Theme: ${mode}. Click for ${next}.`;
    btn.setAttribute('aria-label', `Color theme: ${mode}. Switch to ${next}.`);
  }
  window.dispatchEvent(new CustomEvent('arduino-bench:theme', { detail: { mode, resolved } }));
}

export function initTheme() {
  paint();
  mq.addEventListener('change', paint);
  document.addEventListener('click', (e) => {
    const btn = e.target.closest && e.target.closest('[data-theme-toggle]');
    if (!btn) return;
    const next = MODES[(MODES.indexOf(savedMode()) + 1) % MODES.length];
    try { localStorage.setItem(KEY, next); } catch { /* private mode */ }
    paint();
  });
}
