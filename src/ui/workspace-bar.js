const $ = (id) => document.getElementById(id);

let submitHandler = null;
let backHandler = null;

function els() {
  return {
    bar: $('workspaceBar'),
    back: $('workspaceBack'),
    mode: $('workspaceMode'),
    subtitle: $('workspaceSubtitle'),
    save: $('workspaceSave'),
    timer: $('workspaceTimer'),
    submit: $('workspaceSubmit')
  };
}

export function createWorkspaceBar() {
  const refs = els();
  if (!refs.bar.dataset.bound) {
    refs.bar.dataset.bound = '1';
    refs.back.addEventListener('click', () => {
      if (backHandler) backHandler();
    });
    refs.submit.addEventListener('click', () => {
      if (submitHandler) submitHandler();
    });
  }

  return {
    show({ mode = 'Playground', subtitle = '' } = {}) {
      refs.mode.textContent = mode;
      refs.subtitle.textContent = subtitle;
      refs.bar.hidden = false;
      document.body.classList.add('has-workspace-bar');
      refs.timer.hidden = true;
      refs.timer.textContent = '';
      refs.save.textContent = '';
      refs.save.dataset.mode = '';
      refs.submit.hidden = true;
      refs.submit.disabled = false;
      refs.submit.innerHTML = '<i class="fa-solid fa-paper-plane" aria-hidden="true"></i> Submit';
      refs.back.disabled = false;
    },
    hide() {
      refs.bar.hidden = true;
      document.body.classList.remove('has-workspace-bar');
      submitHandler = null;
      backHandler = null;
    },
    setSubtitle(text) {
      refs.subtitle.textContent = text;
    },
    setMode(text) {
      refs.mode.textContent = text;
    },
    setTimer(seconds, text) {
      if (seconds == null) {
        refs.timer.hidden = true;
        refs.timer.textContent = '';
        refs.timer.dataset.tone = '';
        return;
      }
      refs.timer.hidden = false;
      const sign = seconds < 0 ? '-' : '';
      const value = Math.abs(seconds);
      const hours = Math.floor(value / 3600);
      const minutes = Math.floor((value % 3600) / 60);
      const secs = value % 60;
      refs.timer.textContent = text || `${sign}${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      refs.timer.dataset.tone = value <= 300 ? 'danger' : value <= 600 ? 'warn' : '';
    },
    setSave(text, mode = '') {
      refs.save.textContent = text;
      refs.save.dataset.mode = mode;
    },
    onSubmit(handler) {
      submitHandler = handler;
      refs.submit.hidden = !handler;
      refs.submit.disabled = !handler;
    },
    setSubmitVisible(visible) {
      refs.submit.hidden = !visible;
    },
    setSubmitEnabled(enabled, label) {
      refs.submit.disabled = !enabled;
      if (label) refs.submit.innerHTML = label;
    },
    onBack(handler) {
      backHandler = handler;
    },
    setBackEnabled(enabled) {
      refs.back.disabled = !enabled;
    }
  };
}
