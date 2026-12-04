import { initPortal } from './portal.js';
import { initTheme } from './theme.js';
import { initTooltips } from './tooltip.js';

initTheme();
initTooltips();

initPortal().catch((error) => {
  console.error('Unable to start Arduino Bench:', error);
  const boot = document.getElementById('bootScreen');
  if (boot) {
    boot.hidden = false;
    boot.innerHTML = `<p>Unable to start Arduino Bench. ${error?.message ? String(error.message) : ''}</p>`;
  }
});
