import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer } from '../server.js';
import { createStorage, sanitizeScene } from '../src/ui/storage.js';

async function startServer() {
  const app = await createAppServer({ databaseUrl: '', pgliteDir: 'memory://' });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  return {
    ...app,
    base,
    async close() {
      app.server.closeAllConnections?.();
      await new Promise((resolve) => app.server.close(resolve));
      await app.db.close();
    }
  };
}

function cookieJar() {
  let cookie = '';
  return {
    get() {
      return cookie;
    },
    set(res) {
      const values = res.headers.getSetCookie?.() || [];
      if (values.length) cookie = values.map((value) => value.split(';')[0]).join('; ');
    }
  };
}

async function call(jar, base, path, { method = 'GET', body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      origin: base,
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(jar.get() ? { cookie: jar.get() } : {})
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  jar.set(res);
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { status: res.status, data };
}

test('malformed request paths return 400 and health is public', async () => {
  const app = await startServer();
  try {
    const bad = await fetch(`${app.base}/%ZZ`);
    assert.equal(bad.status, 400);
    assert.equal((await bad.json()).error, 'Malformed URL path');

    const health = await call(cookieJar(), app.base, '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);
  } finally {
    await app.close();
  }
});

test('authentication, roles, persistence and grading work end to end', async () => {
  const app = await startServer();
  const instructor = cookieJar();
  const student = cookieJar();
  try {
    const anonymous = await call(cookieJar(), app.base, '/api/me');
    assert.equal(anonymous.status, 401);

    const instructorSignup = await call(instructor, app.base, '/api/auth/sign-up/email', {
      method: 'POST',
      body: { email: 'teacher@example.com', password: 'password123', name: 'Teacher', role: 'instructor' }
    });
    assert.equal(instructorSignup.status, 200);

    const studentSignup = await call(student, app.base, '/api/auth/sign-up/email', {
      method: 'POST',
      body: { email: 'student@example.com', password: 'password123', name: 'Student', role: 'student' }
    });
    assert.equal(studentSignup.status, 200);

    const me = await call(instructor, app.base, '/api/me');
    assert.equal(me.status, 200);
    assert.equal(me.data.user.role, 'instructor');
    assert.equal(me.data.overview.classes, 0);

    const studentForbidden = await call(student, app.base, '/api/classes', { method: 'POST', body: { name: 'Nope' } });
    assert.equal(studentForbidden.status, 403);

    const created = await call(instructor, app.base, '/api/classes', {
      method: 'POST',
      body: { name: 'Embedded Systems 101', section: 'A' }
    });
    assert.equal(created.status, 201);
    const cls = created.data.class;
    assert.match(cls.joinCode, /^[A-Z2-9]{6}$/);

    const scenePayload = {
      parts: [{ id: 'p1', type: 'uno', x: 10, y: 20, rot: 0, props: {} }],
      wires: [{ id: 'w1', a: { p: 'p1', i: 0 }, b: { p: 'p1', i: 1 }, color: '#fff' }],
      view: { x: 1, y: 2, z: 1.5 },
      nextId: 1,
      wireCount: 1
    };
    const sceneSaved = await call(student, app.base, '/api/scene?id=default', { method: 'PUT', body: scenePayload });
    assert.equal(sceneSaved.status, 200);
    const sceneLoaded = await call(student, app.base, '/api/scene?id=default');
    assert.equal(sceneLoaded.data.scene.parts[0].id, 'p1');
    assert.equal(sceneLoaded.data.scene.wires[0].id, 'w1');

    const invalidScene = await call(student, app.base, '/api/scene?id=default', {
      method: 'PUT',
      body: { ...scenePayload, wires: 'not-an-array' }
    });
    assert.equal(invalidScene.status, 400);
    const sceneStillThere = await call(student, app.base, '/api/scene?id=default');
    assert.equal(sceneStillThere.data.scene.parts.length, 1);

    const activityCreated = await call(instructor, app.base, '/api/activities', {
      method: 'POST',
      body: {
        title: 'Blink LED',
        description: 'Blink pin 13 and print status.',
        type: 'assessment',
        starterCode: 'void setup() {\n}\nvoid loop() {\n}\n',
        timeLimitMinutes: 30,
        maxScore: 100,
        testCases: [
          { id: 't1', name: 'Compiles', type: 'compile', weight: 1 },
          { id: 't2', name: 'Serial says BLINK', type: 'serial_contains', expected: 'BLINK', weight: 2 },
          { id: 't3', name: 'Pin 13 toggles', type: 'pin_toggles', pin: 13, minCount: 2, weight: 2 },
          { id: 't4', name: 'Hidden check', type: 'code_contains', expected: 'digitalWrite', weight: 1, hidden: true }
        ]
      }
    });
    assert.equal(activityCreated.status, 201);
    const activity = activityCreated.data.activity;

    const assignmentCreated = await call(instructor, app.base, '/api/assignments', {
      method: 'POST',
      body: { activityId: activity.id, classId: cls.id, maxAttempts: 2 }
    });
    assert.equal(assignmentCreated.status, 201);
    const assignment = assignmentCreated.data.assignment;

    const joined = await call(student, app.base, '/api/classes/join', { method: 'POST', body: { code: cls.joinCode } });
    assert.equal(joined.status, 200);

    const list = await call(student, app.base, '/api/student/assignments');
    assert.equal(list.status, 200);
    assert.equal(list.data.assignments.length, 1);
    assert.equal(list.data.assignments[0].activity.testCaseCount, 4);
    assert.equal(Object.hasOwn(list.data.assignments[0].activity, 'testCases'), false);

    const started = await call(student, app.base, `/api/assignments/${assignment.id}/start`, { method: 'POST' });
    assert.equal(started.status, 200);
    assert.equal(started.data.attempt.status, 'in_progress');
    assert.ok(started.data.attempt.deadlineAt);
    assert.equal(Object.hasOwn(started.data.activity, 'testCases'), false);

    const attemptId = started.data.attempt.id;
    const events = await call(student, app.base, `/api/attempts/${attemptId}/events`, {
      method: 'POST',
      body: { events: [{ type: 'tab_hidden' }, { type: 'heartbeat' }] }
    });
    assert.equal(events.status, 200);
    assert.equal(events.data.flagged, true);

    const submitted = await call(student, app.base, `/api/attempts/${attemptId}/submit`, {
      method: 'POST',
      body: {
        code: [
          'void setup() {',
          '  Serial.begin(9600);',
          '  pinMode(13, OUTPUT);',
          '  Serial.println("BLINK");',
          '}',
          'void loop() {',
          '  digitalWrite(13, HIGH);',
          '  delay(20);',
          '  digitalWrite(13, LOW);',
          '  delay(20);',
          '}'
        ].join('\n'),
        scene: { parts: [], wires: [] }
      }
    });
    assert.equal(submitted.status, 200);
    assert.equal(submitted.data.score, 100);
    assert.equal(submitted.data.status, 'graded');
    assert.equal(submitted.data.attempt.testResults.results.find((t) => t.hidden).name, 'Hidden test');

    const resubmit = await call(student, app.base, `/api/attempts/${attemptId}/submit`, {
      method: 'POST',
      body: { code: '' }
    });
    assert.equal(resubmit.status, 409);

    const submissions = await call(instructor, app.base, '/api/submissions');
    assert.equal(submissions.status, 200);
    assert.equal(submissions.data.submissions.length, 1);
    assert.equal(submissions.data.submissions[0].status, 'graded');
    assert.equal(submissions.data.submissions[0].autoScore, 100);

    const flags = await call(instructor, app.base, '/api/flags?resolved=false');
    assert.equal(flags.status, 200);
    assert.ok(flags.data.flags.some((flag) => flag.type === 'tab_switch'));

    const graded = await call(instructor, app.base, `/api/submissions/${attemptId}/grade`, {
      method: 'POST',
      body: { manualScore: 95, feedback: 'Nice work' }
    });
    assert.equal(graded.status, 200);
    assert.equal(graded.data.submission.manualScore, 95);

    const results = await call(student, app.base, '/api/student/results');
    assert.equal(results.status, 200);
    assert.equal(results.data.results[0].manualScore, 95);
    assert.equal(results.data.results[0].testResults.results.find((t) => t.hidden).name, 'Hidden test');

    const record = await call(instructor, app.base, `/api/classes/${cls.id}/record`);
    assert.equal(record.status, 200);
    assert.equal(record.data.students[0].average, 95);

    const overview = await call(student, app.base, '/api/student/overview');
    assert.equal(overview.data.completed, 1);
    assert.equal(overview.data.average, 95);
  } finally {
    await app.close();
  }
});

test('instructor signup can be gated with an access code', async () => {
  const previous = process.env.INSTRUCTOR_SIGNUP_CODE;
  process.env.INSTRUCTOR_SIGNUP_CODE = 'TEACH-42';
  const app = await startServer();
  try {
    const missing = await call(cookieJar(), app.base, '/api/auth/sign-up/email', {
      method: 'POST',
      body: { email: 'blocked@example.com', password: 'password123', name: 'Blocked', role: 'instructor' }
    });
    assert.equal(missing.status, 400);

    const allowed = await call(cookieJar(), app.base, '/api/auth/sign-up/email', {
      method: 'POST',
      body: {
        email: 'allowed@example.com',
        password: 'password123',
        name: 'Allowed',
        role: 'instructor',
        instructorCode: 'TEACH-42'
      }
    });
    assert.equal(allowed.status, 200);

    const student = await call(cookieJar(), app.base, '/api/auth/sign-up/email', {
      method: 'POST',
      body: { email: 'plain@example.com', password: 'password123', name: 'Plain', role: 'student' }
    });
    assert.equal(student.status, 200);
  } finally {
    if (previous === undefined) delete process.env.INSTRUCTOR_SIGNUP_CODE;
    else process.env.INSTRUCTOR_SIGNUP_CODE = previous;
    await app.close();
  }
});

test('empty saved scenes remain valid when restored', () => {
  const scene = sanitizeScene({ parts: [], wires: [], nextId: 1, wireCount: 0 }, {});
  assert.ok(scene);
  assert.deepEqual(scene.parts, []);
  assert.deepEqual(scene.wires, []);
});

test('scene sanitization ignores inherited part types and safely merges props', () => {
  const props = JSON.parse('{"__proto__":{"unsafe":true}}');
  const scene = sanitizeScene({
    parts: [
      { id: 'bad', type: 'constructor' },
      { id: 'good', type: 'uno', x: 0, y: 0, props }
    ],
    wires: []
  }, { uno: { props: { led: false } } });

  assert.deepEqual(scene.parts.map((part) => part.id), ['good']);
  assert.equal(Object.getPrototypeOf(scene.parts[0].props), Object.prototype);
  assert.equal(Object.hasOwn(scene.parts[0].props, '__proto__'), true);
});

test('offline scene and sketch saves report local storage failures', async () => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousFetch = Object.getOwnPropertyDescriptor(globalThis, 'fetch');
  const statuses = [];
  const previousConsoleError = console.error;

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => null, setItem: () => { throw new Error('quota exceeded'); } }
  });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { addEventListener() {} }
  });
  globalThis.fetch = async () => {
    throw new Error('offline');
  };
  console.error = () => {};

  try {
    const storage = createStorage({}, (mode, text) => statuses.push({ mode, text }));
    storage.saveScene({ parts: [], wires: [] });
    storage.saveSketch('void setup() {}');
    await new Promise((resolve) => setTimeout(resolve, 400));

    assert.ok(statuses.some((status) => status.text === 'Save failed (local storage unavailable)'));
    assert.ok(statuses.some((status) => status.text === 'Sketch save failed (local storage unavailable)'));
  } finally {
    console.error = previousConsoleError;
    if (previousFetch) Object.defineProperty(globalThis, 'fetch', previousFetch);
    else delete globalThis.fetch;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else delete globalThis.window;
  }
});
