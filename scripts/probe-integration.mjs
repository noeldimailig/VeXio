import { createAppServer } from '../server.js';

const { server, db } = await createAppServer({ databaseUrl: '', pgliteDir: 'memory://' });
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

function jar() {
  let cookie = '';
  return {
    get() { return cookie; },
    set(res) {
      const set = res.headers.getSetCookie?.() || [];
      if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    }
  };
}

async function call(jarRef, path, { method = 'GET', body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      origin: 'http://localhost:3000',
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(jarRef.get() ? { cookie: jarRef.get() } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  jarRef.set(res);
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  if (!res.ok) console.log('HTTP', res.status, path, JSON.stringify(data).slice(0, 400));
  return { status: res.status, data };
}

const instructor = jar();
const student = jar();

console.log('signup instructor', (await call(instructor, '/api/auth/sign-up/email', {
  method: 'POST',
  body: { email: 'teacher@test.com', password: 'password123', name: 'Teacher', role: 'instructor' }
})).status);

console.log('signup student', (await call(student, '/api/auth/sign-up/email', {
  method: 'POST',
  body: { email: 'student@test.com', password: 'password123', name: 'Student', role: 'student' }
})).status);

console.log('me instructor', (await call(instructor, '/api/me')).data?.user?.role);
console.log('me student', (await call(student, '/api/me')).data?.user?.role);

const cls = await call(instructor, '/api/classes', { method: 'POST', body: { name: 'Embedded Systems 101', section: 'A' } });
console.log('class', cls.status, cls.data.class?.joinCode);

const activity = await call(instructor, '/api/activities', {
  method: 'POST',
  body: {
    title: 'Blink LED',
    description: 'Blink pin 13 and print status.',
    instructions: 'Use digitalWrite and delay.',
    type: 'assessment',
    starterCode: 'void setup() {\n}\nvoid loop() {\n}\n',
    timeLimitMinutes: 30,
    maxScore: 100,
    autoGrade: true,
    testCases: [
      { id: 't1', name: 'Compiles', type: 'compile', weight: 1 },
      { id: 't2', name: 'Serial says blink', type: 'serial_contains', expected: 'BLINK', weight: 2 },
      { id: 't3', name: 'Pin 13 toggles', type: 'pin_toggles', pin: 13, minCount: 2, weight: 2 }
    ]
  }
});
console.log('activity', activity.status, activity.data.activity?.id);

const assignment = await call(instructor, '/api/assignments', {
  method: 'POST',
  body: { activityId: activity.data.activity.id, classId: cls.data.class.id, maxAttempts: 2 }
});
console.log('assignment', assignment.status);

console.log('join class', (await call(student, '/api/classes/join', { method: 'POST', body: { code: cls.data.class.joinCode } })).status);
const assigned = await call(student, '/api/student/assignments');
console.log('student assignments', assigned.data.assignments?.length, assigned.data.assignments?.[0]?.activity?.title);

const started = await call(student, `/api/assignments/${assignment.data.assignment.id}/start`, { method: 'POST' });
console.log('started attempt', started.status, started.data.attempt?.status, started.data.attempt?.deadlineAt);

const attemptId = started.data.attempt.id;
await call(student, `/api/attempts/${attemptId}/events`, { method: 'POST', body: { events: [{ type: 'tab_hidden' }, { type: 'heartbeat' }] } });

const submitted = await call(student, `/api/attempts/${attemptId}/submit`, {
  method: 'POST',
  body: {
    code: `void setup() {\n  Serial.begin(9600);\n  pinMode(13, OUTPUT);\n  Serial.println("BLINK");\n}\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(20);\n  digitalWrite(13, LOW);\n  delay(20);\n}`,
    scene: { parts: [], wires: [] }
  }
});
console.log('submitted', submitted.status, submitted.data.score, submitted.data.status, submitted.data.attempt?.status);

const subs = await call(instructor, '/api/submissions');
console.log('submissions', subs.data.submissions?.length, subs.data.submissions?.[0]?.status, subs.data.submissions?.[0]?.autoScore);

const flags = await call(instructor, '/api/flags');
console.log('flags', flags.data.flags?.length, flags.data.flags?.[0]?.type);

const graded = await call(instructor, `/api/submissions/${attemptId}/grade`, {
  method: 'POST',
  body: { manualScore: 95, feedback: 'Nice work' }
});
console.log('graded', graded.status, graded.data.submission?.manualScore);

const results = await call(student, '/api/student/results');
console.log('results', results.data.results?.length, results.data.results?.[0]?.manualScore);

const record = await call(instructor, `/api/classes/${cls.data.class.id}/record`);
console.log('record', record.status, record.data.students?.[0]?.average);

const overview = await call(student, '/api/student/overview');
console.log('student overview', overview.data.completed, overview.data.average);

server.close();
await db.close();
