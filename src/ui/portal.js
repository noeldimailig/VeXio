import { api, getSession, signIn, signUp, signOut } from './api-client.js';
import { createWorkspaceBar } from './workspace-bar.js';
import { createActivitySession } from './activity.js';
import {
  toast,
  openModal,
  confirmDialog,
  formatDate,
  formatDateTime,
  relativeTime,
  scoreLabel,
  percent,
  badge
} from './ui-kit.js';
import { esc } from './svg-utils.js';

const $ = (id) => document.getElementById(id);

const bar = createWorkspaceBar();

const state = {
  session: null,
  section: 'overview',
  authTab: 'signin',
  selectedClassId: null,
  activityDraft: null,
  assignActivityId: null,
  submissionFilter: '',
  flagFilter: 'open',
  activitySession: null,
  workspaceModule: null,
  busy: false
};

const NAV = {
  instructor: [
    ['overview', 'Overview', 'gauge-high'],
    ['classes', 'Classes', 'users'],
    ['activities', 'Activities', 'clipboard-list'],
    ['assignments', 'Assignments', 'list-check'],
    ['submissions', 'Submissions', 'file-code'],
    ['flags', 'Cheating flags', 'flag']
  ],
  student: [
    ['overview', 'Overview', 'gauge-high'],
    ['assignments', 'Assignments', 'clipboard-list'],
    ['classes', 'My classes', 'users'],
    ['results', 'Results', 'chart-simple'],
    ['playground', 'Playground', 'flask']
  ]
};

function role() {
  return state.session?.user?.role === 'instructor' ? 'instructor' : 'student';
}

function allowedSections() {
  return NAV[role()].map(([key]) => key);
}

function showView(name) {
  $('authView').hidden = name !== 'auth';
  $('portalView').hidden = name !== 'portal';
  if (name === 'portal') {
    $('bootScreen')?.setAttribute('hidden', '');
  }
}

/* -------------------------------------------------------------------------- */
/* Authentication                                                             */
/* -------------------------------------------------------------------------- */

function renderAuthChrome() {
  const signup = state.authTab === 'signup';
  const kicker = $('authKicker');
  const title = $('authTitle');
  const subtitle = $('authSubtitle');
  const switchEl = $('authSwitch');
  if (!kicker || !title || !subtitle || !switchEl) return;

  kicker.textContent = signup ? 'Join the classroom' : 'Welcome back';
  title.textContent = signup ? 'Create your account' : 'Sign in to your classroom';
  subtitle.textContent = signup
    ? 'Choose your role and we will set up the right workspace.'
    : 'Use your school account to continue where you left off.';
  switchEl.innerHTML = signup
    ? 'Already have an account? <button type="button" data-auth-mode="signin">Sign in</button>'
    : 'New to Arduino Bench? <button type="button" data-auth-mode="signup">Create an account</button>';
}

function renderAuthForm() {
  const form = $('authForm');
  if (!form) return;
  const signup = state.authTab === 'signup';
  renderAuthChrome();

  form.innerHTML = `
    ${signup ? `
      <label class="field"><span>Full name</span>
        <span class="input-wrap"><i class="fa-solid fa-user" aria-hidden="true"></i><input name="name" type="text" autocomplete="name" required minlength="2" placeholder="Ada Lovelace"></span>
      </label>

      <fieldset class="role-picker">
        <legend>I'm joining as</legend>
        <div class="role-grid">
          <label class="role-option">
            <input class="sr-only" type="radio" name="role" value="student" checked>
            <span class="role-icon"><i class="fa-solid fa-graduation-cap" aria-hidden="true"></i></span>
            <span class="role-copy"><strong>Student</strong><small>Build and explore circuits</small></span>
            <span class="role-check"><i class="fa-solid fa-check" aria-hidden="true"></i></span>
          </label>
          <label class="role-option">
            <input class="sr-only" type="radio" name="role" value="instructor">
            <span class="role-icon"><i class="fa-solid fa-chalkboard-user" aria-hidden="true"></i></span>
            <span class="role-copy"><strong>Instructor</strong><small>Create classes and activities</small></span>
            <span class="role-check"><i class="fa-solid fa-check" aria-hidden="true"></i></span>
          </label>
        </div>
      </fieldset>

      <label class="field" id="instructorCodeField" hidden><span>Instructor access code</span>
        <span class="input-wrap"><i class="fa-solid fa-key" aria-hidden="true"></i><input name="instructorCode" type="text" autocomplete="off" placeholder="Provided by your school"></span>
      </label>
    ` : ''}
    <label class="field"><span>Email</span>
      <span class="input-wrap"><i class="fa-solid fa-envelope" aria-hidden="true"></i><input name="email" type="email" autocomplete="email" required placeholder="you@school.edu"></span>
    </label>
    <label class="field"><span>Password</span>
      <span class="input-wrap has-reveal">
        <i class="fa-solid fa-lock" aria-hidden="true"></i>
        <input name="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" required minlength="8" placeholder="At least 8 characters">
        <button type="button" class="field-reveal" data-reveal-password aria-label="Show password" title="Show password"><i class="fa-solid fa-eye" aria-hidden="true"></i></button>
      </span>
    </label>
    <button type="submit" class="btn primary auth-submit">
      <i class="fa-solid ${signup ? 'fa-user-plus' : 'fa-arrow-right-to-bracket'}" aria-hidden="true"></i>
      ${signup ? 'Create account' : 'Continue'}
    </button>
    <p class="auth-error" id="authError" role="alert" hidden></p>
  `;

  const roleInputs = Array.from(form.querySelectorAll('input[name="role"]'));
  const codeField = form.querySelector('#instructorCodeField');
  const syncRole = () => {
    let instructor = false;
    roleInputs.forEach((input) => {
      const selected = input.checked;
      input.closest('.role-option')?.classList.toggle('selected', selected);
      if (selected) instructor = input.value === 'instructor';
    });
    if (codeField) codeField.hidden = !instructor;
  };
  roleInputs.forEach((input) => input.addEventListener('change', syncRole));
  if (roleInputs.length) syncRole();

  form.querySelectorAll('[data-reveal-password]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = button.closest('.input-wrap')?.querySelector('input');
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      const label = show ? 'Hide password' : 'Show password';
      button.setAttribute('aria-label', label);
      button.setAttribute('title', label);
      button.innerHTML = `<i class="fa-solid ${show ? 'fa-eye-slash' : 'fa-eye'}" aria-hidden="true"></i>`;
    });
  });

  form.onsubmit = async (event) => {
    event.preventDefault();
    const button = form.querySelector('.auth-submit');
    const errorEl = form.querySelector('#authError');
    errorEl.hidden = true;
    button.disabled = true;
    const original = button.innerHTML;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Please wait…';
    const data = Object.fromEntries(new FormData(form).entries());
    try {
      if (signup) {
        await signUp({
          name: String(data.name || '').trim(),
          email: String(data.email || '').trim(),
          password: String(data.password || ''),
          role: data.role === 'instructor' ? 'instructor' : 'student',
          instructorCode: String(data.instructorCode || '').trim()
        });
        toast('Account created. Welcome to Arduino Bench.', 'success');
      } else {
        await signIn({
          email: String(data.email || '').trim(),
          password: String(data.password || '')
        });
      }
      window.location.reload();
    } catch (error) {
      errorEl.textContent = error.message || (signup ? 'Unable to create your account.' : 'Unable to sign in.');
      errorEl.hidden = false;
      button.disabled = false;
      button.innerHTML = original;
    }
  };
}

function bindAuthModes() {
  const switchEl = $('authSwitch');
  if (!switchEl) return;
  switchEl.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-auth-mode]');
    if (!trigger) return;
    const mode = trigger.getAttribute('data-auth-mode');
    if (mode === state.authTab) return;
    state.authTab = mode;
    renderAuthForm();
  });
}

function showAuth() {
  showView('auth');
  renderAuthForm();
}

/* -------------------------------------------------------------------------- */
/* Portal shell                                                               */
/* -------------------------------------------------------------------------- */

function showPortal() {
  showView('portal');
  const user = state.session.user;
  $('portalUserName').textContent = user.name || user.email;
  const roleEl = $('portalRole');
  roleEl.textContent = role();
  roleEl.dataset.role = role();

  const nav = $('portalNav');
  nav.innerHTML = NAV[role()].map(([key, label, icon]) => `
    <button type="button" class="portal-tab${key === state.section ? ' active' : ''}" data-section="${key}">
      <i class="fa-solid fa-${icon}" aria-hidden="true"></i><span>${esc(label)}</span>
    </button>`).join('');
  nav.querySelectorAll('[data-section]').forEach((button) => {
    button.addEventListener('click', () => switchSection(button.getAttribute('data-section')));
  });

  $('logoutBtn').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Sign out?',
      message: 'You will return to the sign-in screen.',
      confirmText: 'Sign out'
    });
    if (!ok) return;
    await signOut();
    window.location.reload();
  });

  if (!allowedSections().includes(state.section)) state.section = 'overview';
  renderSection(state.section);
}

function switchSection(section) {
  if (!allowedSections().includes(section)) return;
  state.section = section;
  if (section !== 'classes') state.selectedClassId = null;
  document.querySelectorAll('.portal-tab').forEach((tab) => {
    tab.classList.toggle('active', tab.getAttribute('data-section') === section);
  });
  renderSection(section);
}

function setMain(html) {
  const main = $('portalMain');
  main.innerHTML = html;
  main.scrollTop = 0;
}

function loading(label = 'Loading…') {
  setMain(`<div class="portal-loading"><i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i><p>${esc(label)}</p></div>`);
}

async function renderSection(section) {
  loading();
  try {
    if (role() === 'instructor') {
      if (section === 'overview') return await renderInstructorOverview();
      if (section === 'classes') return await renderClasses();
      if (section === 'activities') return await renderActivities();
      if (section === 'assignments') return await renderAssignments();
      if (section === 'submissions') return await renderSubmissions();
      if (section === 'flags') return await renderFlags();
    } else {
      if (section === 'overview') return await renderStudentOverview();
      if (section === 'assignments') return await renderStudentAssignments();
      if (section === 'classes') return await renderStudentClasses();
      if (section === 'results') return await renderStudentResults();
      if (section === 'playground') return await renderPlayground();
    }
  } catch (error) {
    setMain(`<div class="empty-state"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i><h2>Unable to load this section</h2><p>${esc(error.message || 'Unknown error')}</p><button class="btn" type="button" data-retry>Try again</button></div>`);
    const retry = $('portalMain').querySelector('[data-retry]');
    if (retry) retry.addEventListener('click', () => renderSection(section));
  }
}

function pageHeader(title, subtitle, actions = '') {
  return `<header class="page-head"><div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div><div class="page-actions">${actions}</div></header>`;
}

function statCard(label, value, icon, tone = '') {
  return `<article class="stat-card ${tone}">
    <div class="stat-icon"><i class="fa-solid fa-${icon}" aria-hidden="true"></i></div>
    <div><span>${esc(label)}</span><strong>${esc(String(value))}</strong></div>
  </article>`;
}

function emptyState(title, message, action = '') {
  return `<div class="empty-state"><i class="fa-solid fa-inbox" aria-hidden="true"></i><h2>${esc(title)}</h2><p>${esc(message)}</p>${action}</div>`;
}

function statusBadge(status) {
  const map = {
    in_progress: ['In progress', 'warn'],
    submitted: ['Needs grading', 'info'],
    graded: ['Graded', 'ok'],
    expired: ['Expired', 'danger']
  };
  const [label, tone] = map[status] || [status, ''];
  return badge(label, tone);
}

/* -------------------------------------------------------------------------- */
/* Instructor — overview                                                      */
/* -------------------------------------------------------------------------- */

async function renderInstructorOverview() {
  const [overview, assignments, flags] = await Promise.all([
    api.get('/api/instructor/overview'),
    api.get('/api/assignments'),
    api.get('/api/flags?resolved=false')
  ]);
  const recentFlags = flags.flags.slice(0, 5);
  const upcoming = assignments.assignments.slice(0, 5);

  setMain(`
    ${pageHeader('Instructor dashboard', `Welcome back, ${state.session.user.name}. Here is what needs attention.`, `
      <button class="btn primary" type="button" data-go="activities"><i class="fa-solid fa-plus" aria-hidden="true"></i> New activity</button>
      <button class="btn" type="button" data-go="assignments"><i class="fa-solid fa-list-check" aria-hidden="true"></i> Assign work</button>`)}
    <div class="stat-grid">
      ${statCard('Classes', overview.classes, 'users')}
      ${statCard('Activities', overview.activities, 'clipboard-list')}
      ${statCard('Submissions', overview.submissions, 'file-code')}
      ${statCard('Pending grading', overview.pendingGrading, 'pen-to-square', overview.pendingGrading ? 'warn' : '')}
      ${statCard('Open cheating flags', overview.openFlags, 'flag', overview.openFlags ? 'danger' : '')}
    </div>
    <div class="split-grid">
      <section class="panel-card">
        <div class="panel-card-head"><h2><i class="fa-solid fa-flag" aria-hidden="true"></i> Cheating review</h2><button class="btn small" data-go="flags">View all</button></div>
        ${recentFlags.length ? `<div class="mini-list">${recentFlags.map((flag) => `
          <button type="button" class="mini-row" data-flag-submission="${flag.attemptId}">
            <span class="severity-dot ${esc(flag.severity)}"></span>
            <span class="mini-main"><strong>${esc(flag.studentName || 'Student')}</strong><small>${esc(flag.message)}</small></span>
            <span class="mini-time">${esc(relativeTime(flag.createdAt))}</span>
          </button>`).join('')}</div>` : '<p class="muted pad">No open cheating flags. Good.</p>'}
      </section>
      <section class="panel-card">
        <div class="panel-card-head"><h2><i class="fa-solid fa-list-check" aria-hidden="true"></i> Assignments</h2><button class="btn small" data-go="assignments">Manage</button></div>
        ${upcoming.length ? `<div class="mini-list">${upcoming.map((assignment) => `
          <div class="mini-row">
            <span class="mini-main"><strong>${esc(assignment.activityTitle || 'Activity')}</strong><small>${esc(assignment.className || assignment.studentName || 'Direct assignment')} · due ${esc(formatDate(assignment.dueAt, 'any time'))}</small></span>
            <span class="badge-soft">${esc(String(assignment.attemptCount || 0))} attempt(s)</span>
          </div>`).join('')}</div>` : '<p class="muted pad">No assignments yet. Create an activity and assign it to a class.</p>'}
      </section>
    </div>
  `);

  $('portalMain').querySelectorAll('[data-go]').forEach((button) => {
    button.addEventListener('click', () => switchSection(button.getAttribute('data-go')));
  });
  $('portalMain').querySelectorAll('[data-flag-submission]').forEach((button) => {
    button.addEventListener('click', () => openSubmission(button.getAttribute('data-flag-submission')));
  });
}

/* -------------------------------------------------------------------------- */
/* Instructor — classes                                                       */
/* -------------------------------------------------------------------------- */

async function renderClasses() {
  if (state.selectedClassId) return renderClassDetail(state.selectedClassId);

  const { classes } = await api.get('/api/classes');
  setMain(`
    ${pageHeader('Classes', 'Create a class, share the join code, and review class records.')}
    <section class="panel-card">
      <div class="panel-card-head"><h2><i class="fa-solid fa-plus" aria-hidden="true"></i> Create class</h2></div>
      <form class="inline-form" id="classForm">
        <label class="field"><span>Class name</span><input name="name" required placeholder="Embedded Systems 101"></label>
        <label class="field"><span>Section</span><input name="section" placeholder="A / MWF 9:00"></label>
        <button class="btn primary" type="submit"><i class="fa-solid fa-plus" aria-hidden="true"></i> Create class</button>
      </form>
    </section>
    ${classes.length ? `<div class="card-grid">${classes.map((cls) => `
      <article class="panel-card class-card">
        <div class="panel-card-head"><h2>${esc(cls.name)}</h2><span class="badge-soft">${esc(String(cls.studentCount))} student(s)</span></div>
        <p class="muted">${esc(cls.section || 'No section')}</p>
        <div class="join-code"><span>Join code</span><code>${esc(cls.joinCode)}</code><button class="btn small" data-copy="${esc(cls.joinCode)}"><i class="fa-solid fa-copy" aria-hidden="true"></i></button></div>
        <div class="row">
          <button class="btn small" data-open-class="${cls.id}"><i class="fa-solid fa-table-list" aria-hidden="true"></i> Class record</button>
          <button class="btn small" data-assign-class="${cls.id}"><i class="fa-solid fa-list-check" aria-hidden="true"></i> Assign</button>
        </div>
      </article>`).join('')}</div>` : emptyState('No classes yet', 'Create your first class and share the join code with students.')}
  `);

  $('classForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    try {
      await api.post('/api/classes', data);
      toast('Class created.', 'success');
      renderClasses();
    } catch (error) {
      toast(error.message, 'error');
    }
  });
  $('portalMain').querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', () => copyText(button.getAttribute('data-copy')));
  });
  $('portalMain').querySelectorAll('[data-open-class]').forEach((button) => {
    button.addEventListener('click', () => {
      state.selectedClassId = button.getAttribute('data-open-class');
      renderSection('classes');
    });
  });
  $('portalMain').querySelectorAll('[data-assign-class]').forEach((button) => {
    button.addEventListener('click', () => {
      state.assignActivityId = null;
      state.assignClassId = button.getAttribute('data-assign-class');
      switchSection('assignments');
    });
  });
}

async function renderClassDetail(classId) {
  const record = await api.get(`/api/classes/${classId}/record`);
  const { class: cls, students, assignments, attempts } = record;
  const averages = students.map((student) => student.average).filter((value) => value != null);
  const classAverage = averages.length ? Math.round((averages.reduce((sum, value) => sum + value, 0) / averages.length) * 10) / 10 : null;

  setMain(`
    ${pageHeader(cls.name, 'Class record, roster, and assessment history.', `
      <button class="btn" type="button" data-back-classes><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> All classes</button>
      <button class="btn primary" type="button" data-assign-here><i class="fa-solid fa-list-check" aria-hidden="true"></i> Assign activity</button>`)}
    <div class="stat-grid">
      ${statCard('Students', students.length, 'user-graduate')}
      ${statCard('Assignments', assignments.length, 'clipboard-list')}
      ${statCard('Class average', classAverage != null ? `${classAverage}%` : '—', 'chart-line')}
      ${statCard('Flagged attempts', attempts.filter((a) => a.flagged).length, 'flag')}
    </div>
    <section class="panel-card">
      <div class="panel-card-head"><h2>Roster</h2><div class="join-code compact"><span>Join code</span><code>${esc(cls.joinCode)}</code><button class="btn small" data-copy="${esc(cls.joinCode)}"><i class="fa-solid fa-copy" aria-hidden="true"></i></button></div></div>
      ${students.length ? `<div class="table-scroll"><table class="data-table">
        <thead><tr><th>Student</th><th>Email</th><th>Attempts</th><th>Average</th><th>Flags</th><th></th></tr></thead>
        <tbody>${students.map((student) => `
          <tr>
            <td><strong>${esc(student.name)}</strong></td>
            <td>${esc(student.email)}</td>
            <td>${student.attempts}</td>
            <td>${student.average != null ? `${student.average}%` : '—'}</td>
            <td>${student.flagged ? badge(String(student.flagged), 'danger') : '—'}</td>
            <td><button class="btn small danger" data-remove-student="${student.id}">Remove</button></td>
          </tr>`).join('')}</tbody>
      </table></div>` : '<p class="muted pad">No students have joined yet. Share the join code above.</p>'}
    </section>
    <section class="panel-card">
      <div class="panel-card-head"><h2>Assigned work</h2></div>
      ${assignments.length ? `<div class="table-scroll"><table class="data-table">
        <thead><tr><th>Activity</th><th>Type</th><th>Points</th><th>Due</th><th>Attempts allowed</th></tr></thead>
        <tbody>${assignments.map((a) => `<tr><td>${esc(a.title)}</td><td>${esc(a.type)}</td><td>${a.maxScore}</td><td>${esc(formatDate(a.dueAt, '—'))}</td><td>${a.maxAttempts}</td></tr>`).join('')}</tbody>
      </table></div>` : '<p class="muted pad">No work assigned to this class yet.</p>'}
    </section>
    <section class="panel-card">
      <div class="panel-card-head"><h2>Attempts</h2><span class="badge-soft">${attempts.length}</span></div>
      ${attempts.length ? `<div class="table-scroll"><table class="data-table">
        <thead><tr><th>Student</th><th>Activity</th><th>Status</th><th>Auto score</th><th>Final score</th><th>Submitted</th><th></th></tr></thead>
        <tbody>${attempts.map((attempt) => `
          <tr class="${attempt.flagged ? 'flagged-row' : ''}">
            <td>${esc(attempt.studentName || '')}</td>
            <td>${esc(attempt.activityTitle || '')}</td>
            <td>${statusBadge(attempt.status)}${attempt.flagged ? ' ' + badge('Flagged', 'danger') : ''}</td>
            <td>${scoreLabel(attempt.autoScore, attempt.maxScore)}</td>
            <td>${scoreLabel(attempt.manualScore, attempt.maxScore)}</td>
            <td>${esc(formatDateTime(attempt.submittedAt, '—'))}</td>
            <td><button class="btn small" data-submission="${attempt.id}">Review</button></td>
          </tr>`).join('')}</tbody>
      </table></div>` : '<p class="muted pad">No attempts recorded for this class yet.</p>'}
    </section>
  `);

  $('portalMain').querySelector('[data-back-classes]').addEventListener('click', () => {
    state.selectedClassId = null;
    renderSection('classes');
  });
  $('portalMain').querySelector('[data-assign-here]').addEventListener('click', () => {
    state.assignActivityId = null;
    state.assignClassId = classId;
    switchSection('assignments');
  });
  $('portalMain').querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', () => copyText(button.getAttribute('data-copy')));
  });
  $('portalMain').querySelectorAll('[data-remove-student]').forEach((button) => {
    button.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Remove student?',
        message: 'The student will be removed from this class. Their attempts remain in the class record.',
        confirmText: 'Remove',
        danger: true
      });
      if (!ok) return;
      try {
        await api.del(`/api/classes/${classId}/students/${button.getAttribute('data-remove-student')}`);
        toast('Student removed from class.', 'success');
        renderClassDetail(classId);
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  });
  $('portalMain').querySelectorAll('[data-submission]').forEach((button) => {
    button.addEventListener('click', () => openSubmission(button.getAttribute('data-submission')));
  });
}

/* -------------------------------------------------------------------------- */
/* Instructor — activities                                                    */
/* -------------------------------------------------------------------------- */

const TEST_TYPES = [
  ['compile', 'Sketch compiles / runs'],
  ['serial_contains', 'Serial output contains'],
  ['serial_regex', 'Serial output matches regex'],
  ['serial_equals', 'Serial output has exact line'],
  ['pin_toggles', 'Pin toggles at least N times'],
  ['pin_high', 'Pin goes HIGH'],
  ['pin_low', 'Pin goes LOW'],
  ['code_contains', 'Source contains text'],
  ['code_regex', 'Source matches regex']
];

function testRow(test = {}) {
  const type = test.type || 'serial_contains';
  return `<div class="test-row" data-test-row>
    <input data-f="name" type="text" placeholder="Test name" value="${esc(test.name || '')}">
    <select data-f="type">${TEST_TYPES.map(([value, label]) => `<option value="${value}"${value === type ? ' selected' : ''}>${label}</option>`).join('')}</select>
    <input data-f="expected" type="text" placeholder="Expected text / regex" value="${esc(test.expected || '')}">
    <input data-f="pin" type="number" min="0" max="19" step="1" placeholder="Pin" value="${test.pin ?? ''}">
    <input data-f="minCount" type="number" min="1" step="1" placeholder="Min" value="${test.minCount ?? 1}">
    <label class="test-weight"><span>Weight</span><input data-f="weight" type="number" min="0.1" step="0.1" value="${test.weight ?? 1}"></label>
    <label class="test-hidden"><input data-f="hidden" type="checkbox"${test.hidden ? ' checked' : ''}> Hidden</label>
    <button type="button" class="btn small danger" data-remove-test aria-label="Remove test"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
  </div>`;
}

function activityEditor(activity = null) {
  const draft = activity || state.activityDraft || {};
  const tests = Array.isArray(draft.testCases) && draft.testCases.length ? draft.testCases : [{ type: 'compile', name: 'Sketch compiles', weight: 1 }];
  return `<section class="panel-card editor-card">
    <div class="panel-card-head">
      <h2><i class="fa-solid fa-${activity ? 'pen-to-square' : 'plus'}" aria-hidden="true"></i> ${activity ? 'Edit activity' : 'New activity'}</h2>
      <button class="btn small" type="button" data-cancel-activity>Cancel</button>
    </div>
    <form id="activityForm" class="stack-form">
      <div class="form-grid two">
        <label class="field"><span>Title</span><input name="title" required placeholder="Blink an LED" value="${esc(draft.title || '')}"></label>
        <label class="field"><span>Type</span><select name="type">
          <option value="activity"${draft.type !== 'assessment' ? ' selected' : ''}>Activity</option>
          <option value="assessment"${draft.type === 'assessment' ? ' selected' : ''}>Assessment</option>
        </select></label>
      </div>
      <label class="field"><span>Short description</span><input name="description" placeholder="What students will build or demonstrate" value="${esc(draft.description || '')}"></label>
      <label class="field"><span>Instructions</span><textarea name="instructions" rows="4" placeholder="Explain the task, required pins, and what the automated tests check.">${esc(draft.instructions || '')}</textarea></label>
      <div class="form-grid three">
        <label class="field"><span>Time limit (minutes)</span><input name="timeLimitMinutes" type="number" min="1" max="600" value="${draft.timeLimitMinutes ?? 60}"></label>
        <label class="field"><span>Maximum score</span><input name="maxScore" type="number" min="1" max="1000" value="${draft.maxScore ?? 100}"></label>
        <label class="field checkbox-field"><span>Automated grading</span><label class="inline-chk"><input name="autoGrade" type="checkbox"${draft.autoGrade !== false ? ' checked' : ''}> Publish automated score immediately</label></label>
      </div>
      <label class="field"><span>Starter sketch (C++)</span><textarea name="starterCode" rows="8" class="code-input" placeholder="void setup() {\n}\nvoid loop() {\n}">${esc(draft.starterCode || '')}</textarea></label>
      <label class="field"><span>Starter circuit JSON (optional)</span><textarea name="starterScene" rows="3" class="code-input" placeholder='{"parts":[],"wires":[]}'>${esc(draft.starterScene ? JSON.stringify(draft.starterScene, null, 2) : '')}</textarea></label>
      <div class="test-builder">
        <div class="test-builder-head"><h3>Automated test cases</h3><button class="btn small" type="button" id="addTest"><i class="fa-solid fa-plus" aria-hidden="true"></i> Add test</button></div>
        <p class="muted">Tests run in a sandbox after the student submits. Each test contributes its weight to the automated score.</p>
        <div id="testRows">${tests.map(testRow).join('')}</div>
      </div>
      <div class="row end">
        <button class="btn" type="button" data-cancel-activity>Cancel</button>
        <button class="btn primary" type="submit"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> ${activity ? 'Save changes' : 'Create activity'}</button>
      </div>
    </form>
  </section>`;
}

function bindActivityEditor(activity = null) {
  const form = $('activityForm');
  if (!form) return;
  const rows = $('testRows');
  $('addTest').addEventListener('click', () => {
    rows.insertAdjacentHTML('beforeend', testRow({ type: 'serial_contains', weight: 1 }));
    bindTestRow(rows.lastElementChild);
  });
  rows.querySelectorAll('[data-test-row]').forEach(bindTestRow);
  form.querySelectorAll('[data-cancel-activity]').forEach((button) => {
    button.addEventListener('click', () => {
      state.activityDraft = null;
      renderActivities();
    });
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    let starterScene = null;
    if (String(data.starterScene || '').trim()) {
      try {
        starterScene = JSON.parse(data.starterScene);
      } catch {
        toast('Starter circuit JSON is invalid.', 'error');
        return;
      }
    }
    const testCases = [...rows.querySelectorAll('[data-test-row]')].map((row, index) => {
      const value = (name) => row.querySelector(`[data-f="${name}"]`)?.value ?? '';
      const checked = (name) => !!row.querySelector(`[data-f="${name}"]`)?.checked;
      const pinValue = value('pin');
      return {
        id: `test-${index + 1}`,
        name: value('name') || `Test ${index + 1}`,
        type: value('type'),
        expected: value('expected'),
        pin: pinValue === '' ? null : Number(pinValue),
        minCount: Number(value('minCount')) || 1,
        weight: Number(value('weight')) || 1,
        hidden: checked('hidden')
      };
    });
    const payload = {
      title: data.title,
      description: data.description,
      instructions: data.instructions,
      type: data.type,
      timeLimitMinutes: Number(data.timeLimitMinutes),
      maxScore: Number(data.maxScore),
      autoGrade: !!form.querySelector('[name="autoGrade"]').checked,
      starterCode: data.starterCode,
      starterScene,
      testCases
    };
    try {
      if (activity) await api.put(`/api/activities/${activity.id}`, payload);
      else await api.post('/api/activities', payload);
      toast(activity ? 'Activity updated.' : 'Activity created.', 'success');
      state.activityDraft = null;
      renderActivities();
    } catch (error) {
      toast(error.message, 'error');
    }
  });
}

function bindTestRow(row) {
  const remove = row.querySelector('[data-remove-test]');
  if (remove) remove.addEventListener('click', () => row.remove());
}

async function renderActivities() {
  if (state.activityDraft) {
    const editing = state.activityDraft.id
      ? (await api.get(`/api/activities/${state.activityDraft.id}`)).activity
      : null;
    setMain(pageHeader('Activities', 'Build reusable activities and automated test cases.') + activityEditor(editing));
    bindActivityEditor(editing);
    return;
  }

  const { activities } = await api.get('/api/activities');
  setMain(`
    ${pageHeader('Activities', 'Build reusable activities and automated test cases.', '<button class="btn primary" type="button" data-new-activity><i class="fa-solid fa-plus" aria-hidden="true"></i> New activity</button>')}
    ${activities.length ? `<div class="card-grid">${activities.map((activity) => `
      <article class="panel-card activity-card">
        <div class="panel-card-head">
          <h2>${esc(activity.title)}</h2>
          ${badge(activity.type, activity.type === 'assessment' ? 'warn' : 'info')}
        </div>
        <p class="muted">${esc(activity.description || 'No description')}</p>
        <div class="meta-row">
          <span><i class="fa-solid fa-clock" aria-hidden="true"></i> ${activity.timeLimitMinutes} min</span>
          <span><i class="fa-solid fa-star" aria-hidden="true"></i> ${activity.maxScore} pts</span>
          <span><i class="fa-solid fa-vial" aria-hidden="true"></i> ${Array.isArray(activity.testCases) ? activity.testCases.length : 0} test(s)</span>
          <span><i class="fa-solid fa-list-check" aria-hidden="true"></i> ${activity.assignmentCount} assigned</span>
        </div>
        <div class="row">
          <button class="btn small" data-edit-activity="${activity.id}"><i class="fa-solid fa-pen" aria-hidden="true"></i> Edit</button>
          <button class="btn small primary" data-assign-activity="${activity.id}"><i class="fa-solid fa-list-check" aria-hidden="true"></i> Assign</button>
          <button class="btn small danger" data-delete-activity="${activity.id}"><i class="fa-solid fa-trash-can" aria-hidden="true"></i></button>
        </div>
      </article>`).join('')}</div>` : emptyState('No activities yet', 'Create an activity with starter code and automated tests, then assign it.', '<button class="btn primary" data-new-activity><i class="fa-solid fa-plus" aria-hidden="true"></i> New activity</button>')}
  `);

  $('portalMain').querySelectorAll('[data-new-activity]').forEach((button) => {
    button.addEventListener('click', () => {
      state.activityDraft = { testCases: [{ type: 'compile', name: 'Sketch compiles', weight: 1 }] };
      renderActivities();
    });
  });
  $('portalMain').querySelectorAll('[data-edit-activity]').forEach((button) => {
    button.addEventListener('click', () => {
      state.activityDraft = { id: button.getAttribute('data-edit-activity') };
      renderActivities();
    });
  });
  $('portalMain').querySelectorAll('[data-assign-activity]').forEach((button) => {
    button.addEventListener('click', () => {
      state.assignActivityId = button.getAttribute('data-assign-activity');
      state.assignClassId = null;
      switchSection('assignments');
    });
  });
  $('portalMain').querySelectorAll('[data-delete-activity]').forEach((button) => {
    button.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Delete activity?',
        message: 'Assignments and submissions that reference this activity will also be removed.',
        confirmText: 'Delete',
        danger: true
      });
      if (!ok) return;
      try {
        await api.del(`/api/activities/${button.getAttribute('data-delete-activity')}`);
        toast('Activity deleted.', 'success');
        renderActivities();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  });
}

/* -------------------------------------------------------------------------- */
/* Instructor — assignments                                                   */
/* -------------------------------------------------------------------------- */

async function renderAssignments() {
  const [activityRes, classRes, studentRes, assignmentRes] = await Promise.all([
    api.get('/api/activities'),
    api.get('/api/classes'),
    api.get('/api/students'),
    api.get('/api/assignments')
  ]);
  const { activities } = activityRes;
  const { classes } = classRes;
  const { students } = studentRes;
  const assignments = assignmentRes.assignments;
  const selectedActivity = state.assignActivityId || '';

  setMain(`
    ${pageHeader('Assignments', 'Assign an activity to a whole class or to one student.')}
    <section class="panel-card">
      <div class="panel-card-head"><h2><i class="fa-solid fa-list-check" aria-hidden="true"></i> New assignment</h2></div>
      ${activities.length && (classes.length || students.length) ? `<form id="assignmentForm" class="stack-form">
        <div class="form-grid three">
          <label class="field"><span>Activity</span><select name="activityId" required>
            <option value="">Choose an activity…</option>
            ${activities.map((activity) => `<option value="${activity.id}"${activity.id === selectedActivity ? ' selected' : ''}>${esc(activity.title)} (${activity.type})</option>`).join('')}
          </select></label>
          <label class="field"><span>Assign to</span><select name="targetType" id="assignTargetType">
            <option value="class"${state.assignClassId ? ' selected' : ''}>Whole class</option>
            <option value="student">Specific student</option>
          </select></label>
          <label class="field" id="assignTargetField"><span>Class</span><select name="classId" id="assignClass">
            ${classes.length ? classes.map((cls) => `<option value="${cls.id}"${cls.id === state.assignClassId ? ' selected' : ''}>${esc(cls.name)}${cls.section ? ` (${esc(cls.section)})` : ''}</option>`).join('') : '<option value="">No classes yet</option>'}
          </select></label>
        </div>
        <div class="form-grid three">
          <label class="field"><span>Due date (optional)</span><input name="dueAt" type="datetime-local"></label>
          <label class="field"><span>Attempts allowed</span><input name="maxAttempts" type="number" min="1" max="20" value="1"></label>
          <label class="field"><span>Idle flag threshold (seconds)</span><input name="idleSeconds" type="number" min="30" max="1800" value="180"></label>
        </div>
        <div class="form-grid two">
          <label class="field"><span>Tab-switch limit (0 = flag only)</span><input name="maxTabSwitches" type="number" min="0" max="50" value="0"></label>
          <label class="field checkbox-field"><span>When limit is reached</span><label class="inline-chk"><input name="autoSubmit" type="checkbox"> Auto-submit and lock the attempt</label></label>
        </div>
        <div class="row end"><button class="btn primary" type="submit"><i class="fa-solid fa-paper-plane" aria-hidden="true"></i> Create assignment</button></div>
      </form>` : emptyState('Add activities and students first', 'You need at least one activity and one class or enrolled student before assigning work.')}
    </section>
    <section class="panel-card">
      <div class="panel-card-head"><h2>Existing assignments</h2><span class="badge-soft">${assignments.length}</span></div>
      ${assignments.length ? `<div class="table-scroll"><table class="data-table">
        <thead><tr><th>Activity</th><th>Assigned to</th><th>Due</th><th>Attempts</th><th>Submissions</th><th></th></tr></thead>
        <tbody>${assignments.map((assignment) => `
          <tr>
            <td><strong>${esc(assignment.activityTitle || 'Activity')}</strong><br><span class="muted">${esc(assignment.activityType || '')}</span></td>
            <td>${esc(assignment.className || assignment.studentName || (assignment.studentId ? 'Student' : '—'))}</td>
            <td>${esc(formatDate(assignment.dueAt, 'No due date'))}</td>
            <td>${assignment.maxAttempts}</td>
            <td>${assignment.attemptCount}</td>
            <td><button class="btn small danger" data-delete-assignment="${assignment.id}"><i class="fa-solid fa-trash-can" aria-hidden="true"></i></button></td>
          </tr>`).join('')}</tbody>
      </table></div>` : '<p class="muted pad">No assignments yet.</p>'}
    </section>
  `);

  const form = $('assignmentForm');
  if (form) {
    const targetType = $('assignTargetType');
    const targetField = $('assignTargetField');
    const updateTargetField = () => {
      const studentMode = targetType.value === 'student';
      targetField.innerHTML = `<span>${studentMode ? 'Student' : 'Class'}</span>` + (studentMode
        ? `<select name="studentId">${students.length ? students.map((student) => `<option value="${student.id}">${esc(student.name)} (${esc(student.email)})</option>`).join('') : '<option value="">No students yet</option>'}</select>`
        : `<select name="classId">${classes.length ? classes.map((cls) => `<option value="${cls.id}"${cls.id === state.assignClassId ? ' selected' : ''}>${esc(cls.name)}${cls.section ? ` (${esc(cls.section)})` : ''}</option>`).join('') : '<option value="">No classes yet</option>'}</select>`);
    };
    targetType.addEventListener('change', updateTargetField);
    updateTargetField();

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      const studentMode = data.targetType === 'student';
      try {
        await api.post('/api/assignments', {
          activityId: data.activityId,
          classId: studentMode ? null : data.classId,
          studentId: studentMode ? data.studentId : null,
          dueAt: data.dueAt ? new Date(data.dueAt).toISOString() : null,
          maxAttempts: Number(data.maxAttempts),
          proctoring: {
            idleSeconds: Number(data.idleSeconds) || 180,
            maxTabSwitches: Number(data.maxTabSwitches) || 0,
            autoSubmitOnTabSwitch: !!form.querySelector('[name="autoSubmit"]').checked
          }
        });
        toast('Assignment created.', 'success');
        state.assignActivityId = null;
        state.assignClassId = null;
        renderAssignments();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  }

  $('portalMain').querySelectorAll('[data-delete-assignment]').forEach((button) => {
    button.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Delete assignment?',
        message: 'Student attempts for this assignment will also be removed.',
        confirmText: 'Delete',
        danger: true
      });
      if (!ok) return;
      try {
        await api.del(`/api/assignments/${button.getAttribute('data-delete-assignment')}`);
        toast('Assignment deleted.', 'success');
        renderAssignments();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  });
}

/* -------------------------------------------------------------------------- */
/* Instructor — submissions and flags                                         */
/* -------------------------------------------------------------------------- */

async function renderSubmissions() {
  const query = state.submissionFilter ? `?status=${encodeURIComponent(state.submissionFilter)}` : '';
  const { submissions } = await api.get(`/api/submissions${query}`);
  setMain(`
    ${pageHeader('Submissions', 'Review code, run results, proctoring events, and final scores.')}
    <section class="panel-card">
      <div class="panel-card-head">
        <h2>Student work</h2>
        <select id="submissionFilter" class="inline-select">
          <option value="">All statuses</option>
          <option value="submitted"${state.submissionFilter === 'submitted' ? ' selected' : ''}>Needs grading</option>
          <option value="graded"${state.submissionFilter === 'graded' ? ' selected' : ''}>Graded</option>
        </select>
      </div>
      ${submissions.length ? `<div class="table-scroll"><table class="data-table">
        <thead><tr><th>Student</th><th>Activity</th><th>Class</th><th>Status</th><th>Auto</th><th>Final</th><th>Flags</th><th>Submitted</th><th></th></tr></thead>
        <tbody>${submissions.map((submission) => `
          <tr class="${submission.flagged ? 'flagged-row' : ''}">
            <td><strong>${esc(submission.studentName || '')}</strong><br><span class="muted">${esc(submission.studentEmail || '')}</span></td>
            <td>${esc(submission.activityTitle || '')}</td>
            <td>${esc(submission.className || '—')}</td>
            <td>${statusBadge(submission.status)}</td>
            <td>${scoreLabel(submission.autoScore, submission.maxScore)}</td>
            <td>${scoreLabel(submission.manualScore, submission.maxScore)}</td>
            <td>${submission.flagged ? badge('Flagged', 'danger') : '—'}</td>
            <td>${esc(formatDateTime(submission.submittedAt, '—'))}</td>
            <td><button class="btn small" data-submission="${submission.id}">Review</button></td>
          </tr>`).join('')}</tbody>
      </table></div>` : '<p class="muted pad">No submissions match this filter.</p>'}
    </section>
  `);

  $('submissionFilter').addEventListener('change', (event) => {
    state.submissionFilter = event.target.value;
    renderSubmissions();
  });
  $('portalMain').querySelectorAll('[data-submission]').forEach((button) => {
    button.addEventListener('click', () => openSubmission(button.getAttribute('data-submission')));
  });
}

function submissionBody(data) {
  const s = data.submission;
  const tests = s.testResults;
  const flags = s.flags || [];
  const events = s.events || [];
  const eventCounts = events.reduce((acc, event) => {
    acc[event.type] = (acc[event.type] || 0) + 1;
    return acc;
  }, {});
  const sceneParts = Array.isArray(s.scene?.parts) ? s.scene.parts.length : 0;
  const sceneWires = Array.isArray(s.scene?.wires) ? s.scene.wires.length : 0;
  const finalScore = s.manualScore != null ? s.manualScore : s.autoScore;
  return `
    <div class="detail-grid">
      <div><span>Student</span><strong>${esc(s.studentName || '')}</strong><small>${esc(s.studentEmail || '')}</small></div>
      <div><span>Activity</span><strong>${esc(s.activity?.title || '')}</strong><small>${esc(s.activity?.type || '')}</small></div>
      <div><span>Status</span><strong>${statusBadge(s.status)}</strong><small>${esc(s.className || '—')}</small></div>
      <div><span>Automated score</span><strong>${scoreLabel(s.autoScore, s.activity?.maxScore)}</strong><small>${tests ? `${tests.results?.filter((t) => t.passed).length || 0}/${tests.results?.length || 0} tests passed` : 'No automated tests'}</small></div>
      <div><span>Final score</span><strong>${scoreLabel(finalScore, s.activity?.maxScore)}</strong><small>${s.gradedAt ? formatDateTime(s.gradedAt) : 'Not graded'}</small></div>
      <div><span>Submitted</span><strong>${esc(formatDateTime(s.submittedAt, '—'))}</strong><small>Started ${esc(formatDateTime(s.startedAt, '—'))}</small></div>
      <div><span>Circuit</span><strong>${sceneParts} parts</strong><small>${sceneWires} wire(s)</small></div>
      <div><span>Proctoring</span><strong>${flags.length} flag(s)</strong><small>${Object.entries(eventCounts).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'No events'}</small></div>
    </div>
    ${flags.length ? `<div class="callout error"><strong>Cheating flags</strong><ul class="flag-list">${flags.map((flag) => `<li><span class="severity-dot ${esc(flag.severity)}"></span><div><strong>${esc(flag.type)}</strong><p>${esc(flag.message)}</p><small>${esc(formatDateTime(flag.created_at || flag.createdAt))}</small></div></li>`).join('')}</ul></div>` : ''}
    <h3 class="section-title">Automated test results</h3>
    ${tests ? `<ul class="test-list">${(tests.results || []).map((test) => `
      <li class="test-item ${test.passed ? 'passed' : 'failed'}">
        <i class="fa-solid ${test.passed ? 'fa-circle-check' : 'fa-circle-xmark'}" aria-hidden="true"></i>
        <div><strong>${esc(test.name)}</strong><span>${esc(test.detail)}</span></div>
        <span class="badge-soft">${esc(String(test.weight))} pt</span>
      </li>`).join('')}</ul>` : '<p class="muted">No automated tests were configured.</p>'}
    ${tests?.compileError ? `<div class="callout error"><strong>Compile error</strong><pre>${esc(tests.compileError)}</pre></div>` : ''}
    <h3 class="section-title">Submitted code</h3>
    <pre class="code-block">${esc(s.code || 'No code submitted.')}</pre>
    <h3 class="section-title">Grade</h3>
    <form id="gradeForm" class="grade-form">
      <label class="field"><span>Score (0–${esc(String(s.activity?.maxScore ?? 100))})</span><input name="manualScore" type="number" min="0" max="${esc(String(s.activity?.maxScore ?? 100))}" step="0.5" value="${finalScore != null ? esc(String(finalScore)) : ''}"></label>
      <label class="field grow"><span>Feedback</span><textarea name="feedback" rows="3" placeholder="Comments for the student">${esc(s.feedback || '')}</textarea></label>
    </form>`;
}

async function openSubmission(attemptId) {
  let data;
  try {
    data = await api.get(`/api/submissions/${attemptId}`);
  } catch (error) {
    toast(error.message, 'error');
    return;
  }
  const s = data.submission;
  openModal({
    title: `${s.activity?.title || 'Submission'} — ${s.studentName || 'Student'}`,
    size: 'xl',
    body: submissionBody(data),
    actions: [
      {
        label: '<i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Save grade',
        className: 'btn primary',
        onClick: async ({ modal }) => {
          const form = modal.querySelector('#gradeForm');
          const scoreValue = form.querySelector('[name="manualScore"]').value;
          const feedback = form.querySelector('[name="feedback"]').value;
          try {
            await api.post(`/api/submissions/${attemptId}/grade`, {
              manualScore: scoreValue === '' ? null : Number(scoreValue),
              feedback
            });
            toast('Grade saved.', 'success');
            state.section = 'submissions';
            renderSection(state.section);
          } catch (error) {
            toast(error.message, 'error');
            return false;
          }
        }
      },
      {
        label: 'Close',
        className: 'btn'
      }
    ]
  });
}

async function renderFlags() {
  const resolved = state.flagFilter === 'resolved';
  const { flags } = await api.get(`/api/flags?resolved=${resolved}`);
  setMain(`
    ${pageHeader('Cheating flags', 'Review tab switches, pastes, idle periods, blurs, and late submissions.')}
    <section class="panel-card">
      <div class="panel-card-head">
        <h2>Flags</h2>
        <select id="flagFilter" class="inline-select">
          <option value="open"${!resolved ? ' selected' : ''}>Open</option>
          <option value="resolved"${resolved ? ' selected' : ''}>Resolved</option>
        </select>
      </div>
      ${flags.length ? `<div class="flag-grid">${flags.map((flag) => `
        <article class="flag-card ${esc(flag.severity)}">
          <div class="flag-head">
            <span class="severity-dot ${esc(flag.severity)}"></span>
            <div><strong>${esc(flag.type)}</strong><small>${esc(relativeTime(flag.createdAt))}</small></div>
            ${badge(flag.severity, flag.severity === 'high' ? 'danger' : flag.severity === 'medium' ? 'warn' : 'info')}
          </div>
          <p>${esc(flag.message)}</p>
          <div class="flag-meta"><span><i class="fa-solid fa-user" aria-hidden="true"></i> ${esc(flag.studentName || '')}</span><span><i class="fa-solid fa-clipboard-list" aria-hidden="true"></i> ${esc(flag.activityTitle || '')}</span></div>
          <div class="row">
            <button class="btn small" data-open-submission="${flag.attemptId}">View submission</button>
            ${!flag.resolved ? `<button class="btn small" data-resolve-flag="${flag.id}">Mark resolved</button>` : badge('Resolved', 'ok')}
          </div>
        </article>`).join('')}</div>` : emptyState(resolved ? 'No resolved flags' : 'No open flags', resolved ? 'Resolved cheating flags will appear here.' : 'No proctoring violations have been recorded.')}
    </section>
  `);

  $('flagFilter').addEventListener('change', (event) => {
    state.flagFilter = event.target.value;
    renderFlags();
  });
  $('portalMain').querySelectorAll('[data-open-submission]').forEach((button) => {
    button.addEventListener('click', () => openSubmission(button.getAttribute('data-open-submission')));
  });
  $('portalMain').querySelectorAll('[data-resolve-flag]').forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        await api.post(`/api/flags/${button.getAttribute('data-resolve-flag')}/resolve`, { resolved: true });
        toast('Flag resolved.', 'success');
        renderFlags();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  });
}

/* -------------------------------------------------------------------------- */
/* Student — overview                                                         */
/* -------------------------------------------------------------------------- */

async function renderStudentOverview() {
  const data = await api.get('/api/student/overview');
  const assignments = data.assignments || [];
  const results = data.results || [];
  const openAssignments = assignments.filter((a) => a.bestScore == null).slice(0, 4);
  const recent = results.slice(0, 5);

  setMain(`
    ${pageHeader(`Welcome, ${state.session.user.name}`, 'Practice in the playground or work on assigned activities.', '<button class="btn primary" type="button" data-playground><i class="fa-solid fa-flask" aria-hidden="true"></i> Open playground</button>')}
    <div class="stat-grid">
      ${statCard('Assigned', assignments.length, 'clipboard-list')}
      ${statCard('Completed', data.completed, 'circle-check', 'ok')}
      ${statCard('Average', data.average != null ? `${data.average}%` : '—', 'chart-line')}
      ${statCard('Open flags', data.openFlags, 'flag', data.openFlags ? 'danger' : '')}
    </div>
    <div class="split-grid">
      <section class="panel-card">
        <div class="panel-card-head"><h2><i class="fa-solid fa-clipboard-list" aria-hidden="true"></i> Up next</h2><button class="btn small" data-go="assignments">All assignments</button></div>
        ${openAssignments.length ? `<div class="mini-list">${openAssignments.map((assignment) => `
          <div class="mini-row">
            <span class="mini-main"><strong>${esc(assignment.activity.title)}</strong><small>${esc(assignment.className || 'Direct')} · due ${esc(formatDate(assignment.dueAt, 'any time'))} · ${assignment.activity.timeLimitMinutes} min</small></span>
            <button class="btn small primary" data-start-assignment="${assignment.id}">Start</button>
          </div>`).join('')}</div>` : '<p class="muted pad">No pending assignments. Try the playground.</p>'}
      </section>
      <section class="panel-card">
        <div class="panel-card-head"><h2><i class="fa-solid fa-chart-simple" aria-hidden="true"></i> Recent results</h2><button class="btn small" data-go="results">All results</button></div>
        ${recent.length ? `<div class="mini-list">${recent.map((result) => `
          <div class="mini-row">
            <span class="mini-main"><strong>${esc(result.activityTitle || 'Attempt')}</strong><small>${esc(result.status)} · ${esc(formatDate(result.submittedAt, 'not submitted'))}</small></span>
            <span class="score-chip">${scoreLabel(result.manualScore != null ? result.manualScore : result.autoScore, result.maxScore)}</span>
          </div>`).join('')}</div>` : '<p class="muted pad">No attempts yet.</p>'}
      </section>
    </div>
  `);

  $('portalMain').querySelectorAll('[data-go]').forEach((button) => {
    button.addEventListener('click', () => switchSection(button.getAttribute('data-go')));
  });
  $('portalMain').querySelectorAll('[data-playground]').forEach((button) => {
    button.addEventListener('click', openPlayground);
  });
  $('portalMain').querySelectorAll('[data-start-assignment]').forEach((button) => {
    button.addEventListener('click', () => startAssignment(button.getAttribute('data-start-assignment')));
  });
}

/* -------------------------------------------------------------------------- */
/* Student — assignments, classes, results, playground                        */
/* -------------------------------------------------------------------------- */

async function renderStudentAssignments() {
  const { assignments } = await api.get('/api/student/assignments');
  setMain(`
    ${pageHeader('Assignments', 'Start an activity, resume an attempt, or review your score.')}
    ${assignments.length ? `<div class="card-grid">${assignments.map((assignment) => {
      const activity = assignment.activity;
      const exhausted = assignment.attemptCount >= assignment.maxAttempts;
      const pastDue = assignment.dueAt && new Date(assignment.dueAt) < new Date();
      return `<article class="panel-card activity-card">
        <div class="panel-card-head"><h2>${esc(activity.title)}</h2>${badge(activity.type, activity.type === 'assessment' ? 'warn' : 'info')}</div>
        <p class="muted">${esc(activity.description || 'No description')}</p>
        <div class="meta-row">
          <span><i class="fa-solid fa-users" aria-hidden="true"></i> ${esc(assignment.className || 'Direct')}</span>
          <span><i class="fa-solid fa-user-tie" aria-hidden="true"></i> ${esc(assignment.instructorName || 'Instructor')}</span>
          <span><i class="fa-solid fa-clock" aria-hidden="true"></i> ${activity.timeLimitMinutes} min</span>
          <span><i class="fa-solid fa-star" aria-hidden="true"></i> ${activity.maxScore} pts</span>
        </div>
        <div class="meta-row">
          <span><i class="fa-solid fa-calendar" aria-hidden="true"></i> Due ${esc(formatDate(assignment.dueAt, 'any time'))}</span>
          <span><i class="fa-solid fa-rotate-right" aria-hidden="true"></i> ${assignment.attemptCount}/${assignment.maxAttempts} attempts</span>
          ${assignment.bestScore != null ? `<span><i class="fa-solid fa-award" aria-hidden="true"></i> Best ${scoreLabel(assignment.bestScore, activity.maxScore)}</span>` : ''}
        </div>
        <div class="row">
          <button class="btn primary" data-start-assignment="${assignment.id}" ${pastDue ? 'disabled' : ''}>
            <i class="fa-solid fa-play" aria-hidden="true"></i> ${pastDue ? 'Past due' : exhausted ? 'Resume / retry' : 'Start activity'}
          </button>
          <button class="btn" data-go="results"><i class="fa-solid fa-chart-simple" aria-hidden="true"></i> Results</button>
        </div>
      </article>`;
    }).join('')}</div>` : emptyState('No assignments yet', 'Your instructor has not assigned anything. You can still practice in the playground.', '<button class="btn primary" data-playground><i class="fa-solid fa-flask" aria-hidden="true"></i> Open playground</button>')}
  `);

  $('portalMain').querySelectorAll('[data-go]').forEach((button) => {
    button.addEventListener('click', () => switchSection(button.getAttribute('data-go')));
  });
  $('portalMain').querySelectorAll('[data-playground]').forEach((button) => {
    button.addEventListener('click', openPlayground);
  });
  $('portalMain').querySelectorAll('[data-start-assignment]').forEach((button) => {
    button.addEventListener('click', () => startAssignment(button.getAttribute('data-start-assignment')));
  });
}

async function renderStudentClasses() {
  const { classes } = await api.get('/api/student/classes');
  setMain(`
    ${pageHeader('My classes', 'Join a class with the code your instructor gave you.')}
    <section class="panel-card">
      <div class="panel-card-head"><h2><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Join a class</h2></div>
      <form class="inline-form" id="joinClassForm">
        <label class="field"><span>Class join code</span><input name="code" required maxlength="12" placeholder="ABC123" class="code-input-upper"></label>
        <button class="btn primary" type="submit"><i class="fa-solid fa-plus" aria-hidden="true"></i> Join class</button>
      </form>
    </section>
    ${classes.length ? `<div class="card-grid">${classes.map((cls) => `
      <article class="panel-card class-card">
        <div class="panel-card-head"><h2>${esc(cls.name)}</h2><span class="badge-soft">${esc(cls.section || 'Class')}</span></div>
        <p class="muted">Instructor: ${esc(cls.instructorName || '—')}</p>
        <div class="row"><button class="btn small danger" data-leave-class="${cls.id}">Leave class</button></div>
      </article>`).join('')}</div>` : emptyState('No classes yet', 'Ask your instructor for the class join code.')}
  `);

  $('joinClassForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const code = String(new FormData(form).get('code') || '').trim().toUpperCase();
    try {
      await api.post('/api/classes/join', { code });
      toast('Joined class.', 'success');
      renderStudentClasses();
    } catch (error) {
      toast(error.message, 'error');
    }
  });
  $('portalMain').querySelectorAll('[data-leave-class]').forEach((button) => {
    button.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Leave class?',
        message: 'You will no longer see assignments assigned to this class.',
        confirmText: 'Leave class',
        danger: true
      });
      if (!ok) return;
      try {
        await api.post(`/api/classes/${button.getAttribute('data-leave-class')}/leave`, {});
        toast('Left class.', 'success');
        renderStudentClasses();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  });
}

async function renderStudentResults() {
  const { results } = await api.get('/api/student/results');
  setMain(`
    ${pageHeader('Results', 'Scores, automated test results, and instructor feedback.')}
    ${results.length ? `<div class="table-scroll panel-card"><table class="data-table">
      <thead><tr><th>Activity</th><th>Class</th><th>Status</th><th>Auto score</th><th>Final score</th><th>Submitted</th><th></th></tr></thead>
      <tbody>${results.map((result) => {
        const finalScore = result.manualScore != null ? result.manualScore : result.autoScore;
        return `<tr class="${result.flagged ? 'flagged-row' : ''}">
          <td><strong>${esc(result.activityTitle || 'Attempt')}</strong><br><span class="muted">${esc(result.activityType || '')}</span></td>
          <td>${esc(result.className || 'Direct')}</td>
          <td>${statusBadge(result.status)}${result.flagged ? ' ' + badge('Flagged', 'danger') : ''}</td>
          <td>${scoreLabel(result.autoScore, result.maxScore)}</td>
          <td><strong>${scoreLabel(finalScore, result.maxScore)}</strong></td>
          <td>${esc(formatDateTime(result.submittedAt, '—'))}</td>
          <td>${result.status === 'in_progress'
            ? `<button class="btn small primary" data-resume="${result.assignmentId}">Resume</button>`
            : `<button class="btn small" data-result="${result.id}">Details</button>`}</td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>` : emptyState('No results yet', 'Complete an assignment to see your score here.')}
  `);

  $('portalMain').querySelectorAll('[data-result]').forEach((button) => {
    button.addEventListener('click', () => openStudentResult(button.getAttribute('data-result')));
  });
  $('portalMain').querySelectorAll('[data-resume]').forEach((button) => {
    button.addEventListener('click', () => startAssignment(button.getAttribute('data-resume')));
  });
}

async function openStudentResult(attemptId) {
  try {
    const { attempt } = await api.get(`/api/attempts/${attemptId}`);
    const finalScore = attempt.manualScore != null ? attempt.manualScore : attempt.autoScore;
    openModal({
      title: attempt.activity?.title || 'Result',
      size: 'lg',
      body: `
        <div class="result-hero">
          <div class="result-score">${finalScore != null ? esc(String(finalScore)) : '—'}<span>${attempt.activity?.maxScore != null ? ` / ${esc(String(attempt.activity.maxScore))}` : ''}</span></div>
          <div><h3>${statusBadge(attempt.status)}</h3><p>${esc(attempt.activity?.type || '')} · ${esc(formatDateTime(attempt.submittedAt, 'not submitted'))}</p></div>
        </div>
        ${attempt.feedback ? `<div class="callout"><strong>Instructor feedback</strong><p>${esc(attempt.feedback)}</p></div>` : ''}
        ${attempt.testResults?.compileError ? `<div class="callout error"><strong>Compile error</strong><pre>${esc(attempt.testResults.compileError)}</pre></div>` : ''}
        ${attempt.testResults ? `<h3 class="section-title">Automated tests</h3><ul class="test-list">${(attempt.testResults.results || []).map((test) => `
          <li class="test-item ${test.passed ? 'passed' : 'failed'}">
            <i class="fa-solid ${test.passed ? 'fa-circle-check' : 'fa-circle-xmark'}" aria-hidden="true"></i>
            <div><strong>${esc(test.name)}</strong><span>${esc(test.detail)}</span></div>
          </li>`).join('')}</ul>` : '<p class="muted">No automated test results.</p>'}
        <h3 class="section-title">Your code</h3>
        <pre class="code-block">${esc(attempt.code || 'No code submitted.')}</pre>`
    });
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function renderPlayground() {
  const saved = window.localStorage.getItem('arduino-bench-v1');
  setMain(`
    ${pageHeader('Playground', 'Practice freely with the circuit canvas, Monaco editor, and Arduino simulation.')}
    <section class="panel-card playground-hero">
      <div class="playground-art"><i class="fa-solid fa-flask" aria-hidden="true"></i></div>
      <div>
        <h2>Open the simulation playground</h2>
        <p>Place components, wire pins, write Arduino C++, and run the simulator. Your playground circuit and sketch are saved to your account.</p>
        <div class="row">
          <button class="btn primary large" data-playground><i class="fa-solid fa-play" aria-hidden="true"></i> Open playground</button>
          <button class="btn" data-go="assignments"><i class="fa-solid fa-clipboard-list" aria-hidden="true"></i> Assigned activities</button>
        </div>
        <p class="muted">${saved ? 'A saved playground circuit was found on this device.' : 'New playground will start with the default bench.'}</p>
      </div>
    </section>
    <section class="panel-card">
      <div class="panel-card-head"><h2><i class="fa-solid fa-graduation-cap" aria-hidden="true"></i> Playground tips</h2></div>
      <ul class="tips-list">
        <li>Add an <strong>Arduino Uno</strong>, <strong>LED</strong>, <strong>resistor</strong>, and wires to build a blink circuit.</li>
        <li>Use <strong>Compile</strong> to catch errors and <strong>Run</strong> to start the simulated ATmega328P.</li>
        <li>Open the Serial Monitor, Oscilloscope, and Output tools in the Workbench.</li>
        <li>Activities open in a focused proctored mode; the playground is always free practice.</li>
      </ul>
    </section>
  `);
  $('portalMain').querySelectorAll('[data-playground]').forEach((button) => {
    button.addEventListener('click', openPlayground);
  });
  $('portalMain').querySelectorAll('[data-go]').forEach((button) => {
    button.addEventListener('click', () => switchSection(button.getAttribute('data-go')));
  });
}

/* -------------------------------------------------------------------------- */
/* Workspace + activities                                                     */
/* -------------------------------------------------------------------------- */

async function loadWorkspaceModule() {
  if (!state.workspaceModule) state.workspaceModule = await import('./app.js');
  return state.workspaceModule;
}

async function openPlayground() {
  const mod = await loadWorkspaceModule();
  $('portalView').hidden = true;
  bar.show({ mode: 'Playground', subtitle: 'Free practice · changes save automatically' });
  bar.onBack(() => closeWorkspace());
  bar.setSave('Syncing…', '');
  await mod.mountWorkspace({ session: state.session, sceneScope: 'default' });
  bar.setSave('Saved (Postgres)', 'ok');
  const app = window.ArduinoBench;
  if (app) {
    // The workspace updates the status badge through its storage layer.
    setTimeout(() => bar.setSave('Autosaved', 'ok'), 1500);
  }
}

async function startAssignment(assignmentId) {
  try {
    const started = await api.post(`/api/assignments/${assignmentId}/start`, {});
    await openActivitySession(started);
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function openActivitySession(started) {
  const { attempt, activity, resumed } = started;
  const mod = await loadWorkspaceModule();
  $('portalView').hidden = true;

  const mountActivity = {
    ...activity,
    starterCode: resumed && attempt.code ? attempt.code : activity.starterCode,
    starterScene: resumed && attempt.scene ? attempt.scene : activity.starterScene
  };

  bar.show({
    mode: activity.title,
    subtitle: `${activity.type === 'assessment' ? 'Assessment' : 'Activity'} · ${activity.maxScore} points · Proctored`
  });
  bar.setTimer(null);
  bar.setSave('Saving…', '');
  await mod.mountWorkspace({
    session: state.session,
    sceneScope: `activity-${attempt.id}`,
    activity: mountActivity
  });
  if (resumed) toast('Resumed your in-progress attempt.', 'info');
  bar.setSave('Saved', 'ok');

  if (state.activitySession?.dispose) state.activitySession.dispose();
  state.activitySession = createActivitySession({
    attempt,
    activity,
    bar,
    onExit: () => closeWorkspace(true)
  });
}

async function closeWorkspace(refresh = true) {
  if (state.activitySession?.dispose) {
    state.activitySession.dispose();
    state.activitySession = null;
  }
  const mod = await loadWorkspaceModule();
  if (mod.unmountWorkspace) mod.unmountWorkspace();
  bar.hide();
  $('portalView').hidden = false;
  if (refresh) renderSection(state.section);
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied to clipboard.', 'success');
  } catch {
    toast(`Join code: ${text}`, 'info');
  }
}

/* -------------------------------------------------------------------------- */
/* Boot                                                                       */
/* -------------------------------------------------------------------------- */

export async function initPortal() {
  bindAuthModes();
  try {
    state.session = await getSession();
  } catch (error) {
    $('bootScreen')?.setAttribute('hidden', '');
    showAuth();
    toast(error.message, 'error');
    return null;
  }
  $('bootScreen')?.setAttribute('hidden', '');
  if (!state.session) {
    showAuth();
    return null;
  }
  showPortal();
  return state.session;
}
