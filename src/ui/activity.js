import { api } from './api-client.js';
import { toast, openModal, confirmDialog } from './ui-kit.js';
import { esc } from './svg-utils.js';

function testList(testResults) {
  if (!testResults || !Array.isArray(testResults.results) || !testResults.results.length) {
    return '<p class="muted">No automated tests were configured. Your instructor will review this submission.</p>';
  }
  return `<ul class="test-list">${testResults.results.map((test) => `
    <li class="test-item ${test.passed ? 'passed' : 'failed'}">
      <i class="fa-solid ${test.passed ? 'fa-circle-check' : 'fa-circle-xmark'}" aria-hidden="true"></i>
      <div><strong>${esc(test.name || 'Test')}</strong><span>${esc(test.detail || '')}</span></div>
    </li>`).join('')}</ul>`;
}

export function createActivitySession({ attempt, activity, bar, onExit }) {
  const id = attempt.id;
  const proctoring = attempt.proctoring || {};
  const idleSeconds = Math.max(30, Number(proctoring.idleSeconds) || 180);
  const maxTabSwitches = Math.max(0, Number(proctoring.maxTabSwitches) || 0);
  const autoSubmitOnMax = !!proctoring.autoSubmitOnTabSwitch;
  const deadline = attempt.deadlineAt ? new Date(attempt.deadlineAt).getTime() : null;

  let disposed = false;
  let submitted = false;
  let submitting = false;
  let lastInput = Date.now();
  let idleReported = false;
  let tabSwitches = Number(attempt.tabSwitches) || 0;
  let blurStart = null;
  let lastCode = null;
  let lastSceneJson = null;
  let autosaveTimer = 0;
  let heartbeatTimer = 0;
  let idleTimer = 0;
  let clockTimer = 0;
  let warnedFive = false;
  let warnedOne = false;
  const pendingFlags = [];

  const listeners = [];
  const on = (target, event, handler, options) => {
    target.addEventListener(event, handler, options);
    listeners.push(() => target.removeEventListener(event, handler, options));
  };

  function sendEvents(events, fallbackFlags = []) {
    if (disposed) return;
    api.post(`/api/attempts/${id}/events`, { events }).catch(() => {
      for (const flag of fallbackFlags) pendingFlags.push(flag);
    });
  }

  function currentWork() {
    const workspace = window.ArduinoBench;
    return {
      code: workspace ? workspace.getSketch() : '',
      scene: workspace ? workspace.getScene() : null
    };
  }

  async function saveNow({ keepalive = false } = {}) {
    if (submitted || disposed) return;
    const { code, scene } = currentWork();
    const sceneJson = JSON.stringify(scene || {});
    if (code === lastCode && sceneJson === lastSceneJson) {
      bar.setSave('Saved', 'ok');
      return;
    }
    bar.setSave('Saving…', '');
    try {
      if (keepalive && typeof fetch === 'function') {
        await fetch(`/api/attempts/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          keepalive: true,
          body: JSON.stringify({ code, scene })
        });
      } else {
        await api.put(`/api/attempts/${id}`, { code, scene });
      }
      lastCode = code;
      lastSceneJson = sceneJson;
      bar.setSave(`Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`, 'ok');
    } catch {
      bar.setSave('Save failed — retrying', 'error');
    }
  }

  function markInput() {
    lastInput = Date.now();
    idleReported = false;
  }

  function updateClock() {
    if (!deadline) {
      bar.setTimer(null);
      return;
    }
    const remaining = Math.round((deadline - Date.now()) / 1000);
    bar.setTimer(remaining);
    if (remaining <= 300 && !warnedFive && remaining > 0) {
      warnedFive = true;
      toast('5 minutes remaining on this activity.', 'info');
    }
    if (remaining <= 60 && !warnedOne && remaining > 0) {
      warnedOne = true;
      toast('1 minute remaining. Submit soon.', 'error');
    }
    if (remaining <= 0 && !submitting && !submitted) {
      toast('Time limit reached. Submitting your work…', 'error');
      submit({ auto: true, reason: 'time_limit' });
    }
  }

  function onVisibilityChange() {
    if (disposed || submitted) return;
    if (document.hidden) {
      tabSwitches += 1;
      const message = `Student switched away from the exam tab (${tabSwitches} time${tabSwitches === 1 ? '' : 's'}).`;
      sendEvents(
        [{ type: 'tab_hidden', detail: { count: tabSwitches } }],
        [{ type: 'tab_switch', message, severity: tabSwitches >= 3 ? 'high' : 'medium', detail: { count: tabSwitches } }]
      );
      saveNow({ keepalive: true }).catch(() => {});
      if (maxTabSwitches && tabSwitches >= maxTabSwitches) {
        toast(`Tab switch limit reached (${maxTabSwitches}). This attempt will be flagged.`, 'error', 6000);
        if (autoSubmitOnMax) {
          submitting = false;
          submit({ auto: true, reason: 'tab_switch_limit' });
        }
      }
    } else {
      markInput();
      sendEvents([{ type: 'activity' }]);
      if (tabSwitches > 0 && !submitted) {
        toast(`Leaving the activity tab was recorded (${tabSwitches} total).`, 'error');
      }
    }
  }

  function onBlur() {
    if (document.hidden || submitted) return;
    blurStart = Date.now();
  }

  function onFocus() {
    if (!blurStart || submitted) return;
    const durationMs = Date.now() - blurStart;
    blurStart = null;
    if (durationMs > 750) {
      sendEvents(
        [{ type: 'blur', detail: { durationMs } }],
        [{ type: 'window_blur', message: 'Student left the exam window.', severity: 'low', detail: { durationMs } }]
      );
      toast('Leaving the exam window was recorded.', 'error');
    }
  }

  function onPaste(event) {
    if (submitted) return;
    const detail = { target: event.target?.id || event.target?.className || 'unknown' };
    sendEvents(
      [{ type: 'paste', detail: { target: event.target?.id || '' } }],
      [{ type: 'paste', message: 'Clipboard paste detected in the code editor.', severity: 'high', detail }]
    );
    toast('Pasting is not allowed during a proctored activity. This was recorded.', 'error');
  }

  function onBeforeUnload(event) {
    if (submitted || disposed) return;
    saveNow({ keepalive: true }).catch(() => {});
    event.preventDefault();
    event.returnValue = '';
    return '';
  }

  function cleanup() {
    disposed = true;
    clearInterval(autosaveTimer);
    clearInterval(heartbeatTimer);
    clearInterval(idleTimer);
    clearInterval(clockTimer);
    for (const off of listeners) off();
    window.removeEventListener('beforeunload', onBeforeUnload);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  }

  function resultBody(response, { auto = false, reason = '' } = {}) {
    const attemptResult = response.attempt || {};
    const score = response.score != null ? response.score : attemptResult.autoScore;
    const maxScore = response.maxScore != null ? response.maxScore : attemptResult.maxScore;
    const tests = response.attempt?.testResults || attemptResult.testResults;
    const late = response.late || reason === 'time_limit';
    return `
      <div class="result-hero">
        <div class="result-score">${score != null ? esc(String(score)) : '—'}<span>${maxScore != null ? ` / ${esc(String(maxScore))}` : ''}</span></div>
        <div>
          <h3>${auto ? 'Attempt auto-submitted' : 'Attempt submitted'}</h3>
          <p>${attemptResult.status === 'graded' ? 'Automated grading was applied.' : 'Your instructor will review and grade this submission.'}</p>
          ${late ? '<p class="result-late"><i class="fa-solid fa-clock" aria-hidden="true"></i> Submitted after the time limit; a late flag was recorded.</p>' : ''}
        </div>
      </div>
      ${tests?.compileError ? `<div class="callout error"><strong>Compile error</strong><pre>${esc(tests.compileError)}</pre></div>` : ''}
      ${tests ? testList(tests) : ''}
      ${attemptResult.feedback ? `<div class="callout"><strong>Instructor feedback</strong><p>${esc(attemptResult.feedback)}</p></div>` : ''}
      <p class="muted">Your instructors can see proctoring events recorded during this attempt.</p>`;
  }

  async function submit({ auto = false, reason = '' } = {}) {
    if (submitted || submitting) return;
    if (!auto) {
      const ok = await confirmDialog({
        title: 'Submit this attempt?',
        message: 'Once submitted you cannot edit your code or circuit for this attempt. Your instructor will see all recorded proctoring events.',
        confirmText: 'Submit attempt',
        danger: true
      });
      if (!ok) return;
    }
    submitting = true;
    bar.setSubmitEnabled(false, '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Submitting…');
    await saveNow();
    const { code, scene } = currentWork();
    try {
      const response = await api.post(`/api/attempts/${id}/submit`, {
        code,
        scene,
        flagged: pendingFlags.length > 0,
        flags: pendingFlags
      });
      submitted = true;
      cleanup();
      bar.setTimer(null);
      bar.setSubmitVisible(false);
      bar.setSave('Submitted', 'ok');
      bar.setMode('Submitted');
      bar.setSubtitle(activity?.title || 'Activity');
      openModal({
        title: 'Submission result',
        size: 'lg',
        body: resultBody(response, { auto, reason }),
        dismissible: false,
        actions: [
          {
            label: '<i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to classroom',
            className: 'btn primary',
            onClick: () => {
              if (onExit) onExit(true);
            }
          }
        ]
      });
    } catch (error) {
      submitting = false;
      bar.setSubmitEnabled(true, '<i class="fa-solid fa-paper-plane" aria-hidden="true"></i> Submit');
      toast(error.message || 'Unable to submit this attempt.', 'error');
    }
  }

  bar.show({
    mode: activity?.title || 'Activity',
    subtitle: `${activity?.type === 'assessment' ? 'Assessment' : 'Activity'} · ${activity?.maxScore ?? 100} points · Proctored`
  });
  bar.onSubmit(() => submit());
  bar.onBack(async () => {
    if (submitted) {
      if (onExit) onExit(false);
      return;
    }
    const ok = await confirmDialog({
      title: 'Leave this activity?',
      message: 'Your work is autosaved, but the timer keeps running. Leaving the tab will be recorded as a proctoring event.',
      confirmText: 'Leave activity',
      danger: true
    });
    if (ok && onExit) onExit(false);
  });

  on(document, 'visibilitychange', onVisibilityChange);
  on(window, 'blur', onBlur);
  on(window, 'focus', onFocus);
  on(document, 'paste', onPaste, true);
  on(document, 'keydown', markInput, true);
  on(document, 'pointerdown', markInput, true);
  on(document, 'mousemove', markInput, { passive: true });
  on(document, 'scroll', markInput, { passive: true, capture: true });
  window.addEventListener('beforeunload', onBeforeUnload);

  autosaveTimer = setInterval(() => saveNow().catch(() => {}), 10_000);
  heartbeatTimer = setInterval(() => {
    if (!document.hidden && !submitted) sendEvents([{ type: 'activity' }]);
  }, 30_000);
  idleTimer = setInterval(() => {
    if (submitted || document.hidden) return;
    const idleMs = Date.now() - lastInput;
    if (idleMs >= idleSeconds * 1000 && !idleReported) {
      idleReported = true;
      sendEvents(
        [{ type: 'idle', detail: { seconds: Math.round(idleMs / 1000) } }],
        [{ type: 'idle', message: 'No keyboard or mouse activity for a prolonged period.', severity: 'medium', detail: { seconds: Math.round(idleMs / 1000) } }]
      );
      toast(`No activity detected for ${Math.round(idleMs / 1000)}s. This was flagged for cheating review.`, 'error', 6000);
    }
  }, 5_000);
  clockTimer = setInterval(updateClock, 1_000);

  updateClock();
  saveNow().catch(() => {});

  return {
    submit,
    dispose() {
      if (!submitted) saveNow({ keepalive: true }).catch(() => {});
      cleanup();
    }
  };
}
