import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { createPgConfig } from '@electric-sql/pglite/node-postgres';

const { Pool } = pg;

const DEFAULT_PGLITE_DIR = path.resolve(process.cwd(), 'data', 'pglite');

const APP_SCHEMA = `
CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  section TEXT NOT NULL DEFAULT '',
  join_code TEXT NOT NULL UNIQUE,
  instructor_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS class_members (
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, student_id)
);

CREATE TABLE IF NOT EXISTS activities (
  id TEXT PRIMARY KEY,
  instructor_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'activity',
  starter_code TEXT NOT NULL DEFAULT '',
  starter_scene JSONB,
  time_limit_minutes INTEGER NOT NULL DEFAULT 60,
  max_score INTEGER NOT NULL DEFAULT 100,
  test_cases JSONB NOT NULL DEFAULT '[]'::jsonb,
  auto_grade BOOLEAN NOT NULL DEFAULT TRUE,
  published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS assignments (
  id TEXT PRIMARY KEY,
  activity_id TEXT NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  instructor_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  class_id TEXT REFERENCES classes(id) ON DELETE CASCADE,
  student_id TEXT REFERENCES "user"(id) ON DELETE CASCADE,
  due_at TIMESTAMPTZ,
  max_attempts INTEGER NOT NULL DEFAULT 1,
  proctoring JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (class_id IS NOT NULL OR student_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'in_progress',
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deadline_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  code TEXT NOT NULL DEFAULT '',
  scene JSONB,
  auto_score REAL,
  test_results JSONB,
  manual_score REAL,
  feedback TEXT NOT NULL DEFAULT '',
  graded_at TIMESTAMPTZ,
  graded_by TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  flagged BOOLEAN NOT NULL DEFAULT FALSE,
  flag_reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  tab_switches INTEGER NOT NULL DEFAULT 0,
  blur_events INTEGER NOT NULL DEFAULT 0,
  paste_events INTEGER NOT NULL DEFAULT 0,
  focus_lost_ms BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS attempt_events (
  id BIGSERIAL PRIMARY KEY,
  attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  detail JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS flags (
  id TEXT PRIMARY KEY,
  attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  assignment_id TEXT,
  activity_id TEXT,
  student_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium',
  message TEXT NOT NULL,
  detail JSONB,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS scenes (
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  scene_id TEXT NOT NULL DEFAULT 'default',
  name TEXT NOT NULL DEFAULT 'Default Bench',
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, scene_id)
);

CREATE TABLE IF NOT EXISTS ui_prefs (
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value_json JSONB NOT NULL,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE IF NOT EXISTS installed_libs (
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  header TEXT NOT NULL,
  installed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);

CREATE INDEX IF NOT EXISTS idx_class_members_student ON class_members(student_id);
CREATE INDEX IF NOT EXISTS idx_assignments_class ON assignments(class_id);
CREATE INDEX IF NOT EXISTS idx_assignments_student ON assignments(student_id);
CREATE INDEX IF NOT EXISTS idx_attempts_student ON attempts(student_id);
CREATE INDEX IF NOT EXISTS idx_attempts_assignment ON attempts(assignment_id);
CREATE INDEX IF NOT EXISTS idx_attempts_status ON attempts(status);
CREATE INDEX IF NOT EXISTS idx_flags_student ON flags(student_id);
CREATE INDEX IF NOT EXISTS idx_flags_attempt ON flags(attempt_id);
CREATE INDEX IF NOT EXISTS idx_attempt_events_attempt ON attempt_events(attempt_id);
`;

export function createDatabase({ databaseUrl = process.env.DATABASE_URL, pgliteDir } = {}) {
  let pglite = null;
  let pool;

  if (databaseUrl) {
    pool = new Pool({
      connectionString: databaseUrl,
      max: Number(process.env.PG_POOL_MAX) || 10,
      ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined
    });
  } else {
    const dir = pgliteDir || process.env.PGLITE_DIR || DEFAULT_PGLITE_DIR;
    if (!dir.startsWith('memory://')) fs.mkdirSync(dir, { recursive: true });
    pglite = new PGlite(dir);
    pool = new Pool(createPgConfig(pglite));
  }

  pool.on('error', (err) => {
    console.error('Postgres pool error:', err.message);
  });

  let closed = false;
  return {
    pool,
    pglite,
    query: (text, params) => pool.query(text, params),
    async close() {
      if (closed) return;
      closed = true;
      await pool.end();
      if (pglite) await pglite.close();
    }
  };
}

export async function runAuthMigrations(auth) {
  const { getMigrations } = await import('better-auth/db/migration');
  const { runMigrations } = await getMigrations(auth.options);
  await runMigrations();
}

export async function initSchema(pool) {
  await pool.query(APP_SCHEMA);
}

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    image: row.image,
    createdAt: row.created_at ?? row.createdAt
  };
}

function rowToActivity(row) {
  if (!row) return null;
  return {
    id: row.id,
    instructorId: row.instructor_id,
    title: row.title,
    description: row.description,
    instructions: row.instructions,
    type: row.type,
    starterCode: row.starter_code,
    starterScene: row.starter_scene,
    timeLimitMinutes: row.time_limit_minutes,
    maxScore: row.max_score,
    testCases: row.test_cases || [],
    autoGrade: row.auto_grade,
    published: row.published,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function rowToAssignment(row) {
  if (!row) return null;
  return {
    id: row.id,
    activityId: row.activity_id,
    instructorId: row.instructor_id,
    classId: row.class_id,
    studentId: row.student_id,
    dueAt: row.due_at,
    maxAttempts: row.max_attempts,
    proctoring: row.proctoring || {},
    createdAt: row.created_at,
    className: row.class_name ?? null
  };
}

function rowToAttempt(row) {
  if (!row) return null;
  return {
    id: row.id,
    assignmentId: row.assignment_id,
    studentId: row.student_id,
    status: row.status,
    startedAt: row.started_at,
    deadlineAt: row.deadline_at,
    submittedAt: row.submitted_at,
    code: row.code,
    scene: row.scene,
    autoScore: row.auto_score,
    testResults: row.test_results,
    manualScore: row.manual_score,
    feedback: row.feedback,
    gradedAt: row.graded_at,
    gradedBy: row.graded_by,
    flagged: row.flagged,
    flagReasons: row.flag_reasons || [],
    lastActivityAt: row.last_activity_at,
    tabSwitches: row.tab_switches,
    blurEvents: row.blur_events,
    pasteEvents: row.paste_events,
    focusLostMs: Number(row.focus_lost_ms || 0),
    createdAt: row.created_at,
    studentName: row.student_name ?? null,
    studentEmail: row.student_email ?? null,
    activityTitle: row.activity_title ?? null,
    activityType: row.activity_type ?? null,
    maxScore: row.max_score ?? null,
    activityId: row.activity_id ?? null,
    classId: row.class_id ?? null,
    className: row.class_name ?? null
  };
}

function randomCode(length = 6) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

export function createRepository(pool) {
  const q = (text, params) => pool.query(text, params);

  async function getUser(userId) {
    const res = await q('SELECT id, name, email, role, image, created_at FROM "user" WHERE id = $1', [userId]);
    return mapUser(res.rows[0]);
  }

  /* ----------------------------------------------------------------------- */
  /* Simulator persistence                                                    */
  /* ----------------------------------------------------------------------- */

  async function getScene(userId, sceneId = 'default') {
    const res = await q('SELECT name, data, updated_at FROM scenes WHERE user_id = $1 AND scene_id = $2', [userId, sceneId]);
    const row = res.rows[0];
    if (!row) return null;
    return {
      ...row.data,
      id: sceneId,
      name: row.name,
      updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now()
    };
  }

  async function saveScene(userId, sceneId = 'default', data = {}) {
    if (!data || !Array.isArray(data.parts) || !Array.isArray(data.wires)) {
      throw Object.assign(new Error('Invalid scene payload: parts and wires arrays are required.'), { status: 400 });
    }
    const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'Default Bench';
    const updatedAt = new Date(Number.isFinite(data.updatedAt) ? data.updatedAt : Date.now());
    const payload = {
      parts: data.parts,
      wires: data.wires,
      view: data.view || { x: 0, y: 0, z: 1 },
      nextId: Number.isInteger(data.nextId) ? data.nextId : 0,
      wireCount: Number.isInteger(data.wireCount) ? data.wireCount : 0
    };
    await q(
      `INSERT INTO scenes (user_id, scene_id, name, data, updated_at)
       VALUES ($1, $2, $3, $4::jsonb, $5)
       ON CONFLICT (user_id, scene_id)
       DO UPDATE SET name = EXCLUDED.name, data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
      [userId, sceneId, name, JSON.stringify(payload), updatedAt]
    );
    return { updatedAt: updatedAt.getTime() };
  }

  async function getPrefs(userId, key = 'layout') {
    const res = await q('SELECT value_json FROM ui_prefs WHERE user_id = $1 AND key = $2', [userId, key]);
    return res.rows[0] ? res.rows[0].value_json : null;
  }

  async function savePrefs(userId, key = 'layout', value = {}) {
    await q(
      `INSERT INTO ui_prefs (user_id, key, value_json) VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (user_id, key) DO UPDATE SET value_json = EXCLUDED.value_json`,
      [userId, key, JSON.stringify(value)]
    );
  }

  async function getLibs(userId) {
    const res = await q('SELECT id, name, version, header, installed_at FROM installed_libs WHERE user_id = $1 ORDER BY name ASC', [userId]);
    return res.rows.map((r) => ({
      id: r.id,
      name: r.name,
      version: r.version,
      header: r.header,
      installedAt: r.installed_at ? new Date(r.installed_at).getTime() : 0
    }));
  }

  async function installLib(userId, lib) {
    if (!lib || typeof lib.id !== 'string' || typeof lib.header !== 'string') {
      throw Object.assign(new Error('Invalid library payload'), { status: 400 });
    }
    await q(
      `INSERT INTO installed_libs (user_id, id, name, version, header, installed_at)
       VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (user_id, id) DO UPDATE SET
         name = EXCLUDED.name, version = EXCLUDED.version, header = EXCLUDED.header, installed_at = now()`,
      [userId, lib.id, String(lib.name || lib.id), String(lib.version || '1.0.0'), lib.header]
    );
    return getLibs(userId);
  }

  async function uninstallLib(userId, id) {
    await q('DELETE FROM installed_libs WHERE user_id = $1 AND id = $2', [userId, id]);
    return getLibs(userId);
  }

  /* ----------------------------------------------------------------------- */
  /* Classes                                                                  */
  /* ----------------------------------------------------------------------- */

  async function createClass(instructorId, payload = {}) {
    const name = String(payload.name || '').trim();
    if (!name) throw Object.assign(new Error('Class name is required'), { status: 400 });
    let joinCode;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      joinCode = randomCode();
      const exists = await q('SELECT 1 FROM classes WHERE join_code = $1', [joinCode]);
      if (!exists.rowCount) break;
      joinCode = null;
    }
    if (!joinCode) throw Object.assign(new Error('Unable to generate a class code'), { status: 500 });
    const id = randomUUID();
    await q(
      `INSERT INTO classes (id, name, section, join_code, instructor_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, name, String(payload.section || '').trim(), joinCode, instructorId]
    );
    return getClass(instructorId, id);
  }

  async function getClass(instructorId, classId) {
    const res = await q(
      `SELECT c.*, (SELECT count(*) FROM class_members m WHERE m.class_id = c.id) AS student_count
       FROM classes c WHERE c.id = $1 AND c.instructor_id = $2`,
      [classId, instructorId]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      section: row.section,
      joinCode: row.join_code,
      instructorId: row.instructor_id,
      archived: row.archived,
      studentCount: Number(row.student_count || 0),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  async function listClasses(instructorId) {
    const res = await q(
      `SELECT c.*, (SELECT count(*) FROM class_members m WHERE m.class_id = c.id) AS student_count
       FROM classes c WHERE c.instructor_id = $1 AND c.archived = FALSE ORDER BY c.created_at DESC`,
      [instructorId]
    );
    return res.rows.map((row) => ({
      id: row.id,
      name: row.name,
      section: row.section,
      joinCode: row.join_code,
      instructorId: row.instructor_id,
      archived: row.archived,
      studentCount: Number(row.student_count || 0),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }));
  }

  async function updateClass(instructorId, classId, payload = {}) {
    const cls = await getClass(instructorId, classId);
    if (!cls) throw Object.assign(new Error('Class not found'), { status: 404 });
    await q(
      `UPDATE classes SET name = $3, section = $4, archived = $5, updated_at = now()
       WHERE id = $1 AND instructor_id = $2`,
      [classId, instructorId,
        payload.name != null ? String(payload.name).trim() || cls.name : cls.name,
        payload.section != null ? String(payload.section).trim() : cls.section,
        payload.archived != null ? !!payload.archived : cls.archived]
    );
    return getClass(instructorId, classId);
  }

  async function joinClass(studentId, joinCode) {
    const code = String(joinCode || '').trim().toUpperCase();
    if (!code) throw Object.assign(new Error('Class code is required'), { status: 400 });
    const res = await q('SELECT * FROM classes WHERE join_code = $1 AND archived = FALSE', [code]);
    const cls = res.rows[0];
    if (!cls) throw Object.assign(new Error('Class not found'), { status: 404 });
    await q(
      `INSERT INTO class_members (class_id, student_id) VALUES ($1, $2)
       ON CONFLICT (class_id, student_id) DO NOTHING`,
      [cls.id, studentId]
    );
    return { id: cls.id, name: cls.name, section: cls.section, joinCode: cls.join_code };
  }

  async function leaveClass(studentId, classId) {
    await q('DELETE FROM class_members WHERE class_id = $1 AND student_id = $2', [classId, studentId]);
  }

  async function listStudentClasses(studentId) {
    const res = await q(
      `SELECT c.id, c.name, c.section, c.join_code, c.created_at,
              u.name AS instructor_name
       FROM class_members m
       JOIN classes c ON c.id = m.class_id
       JOIN "user" u ON u.id = c.instructor_id
       WHERE m.student_id = $1 AND c.archived = FALSE
       ORDER BY c.created_at DESC`,
      [studentId]
    );
    return res.rows.map((r) => ({
      id: r.id,
      name: r.name,
      section: r.section,
      joinCode: r.join_code,
      instructorName: r.instructor_name,
      createdAt: r.created_at
    }));
  }

  async function listClassStudents(instructorId, classId) {
    const cls = await getClass(instructorId, classId);
    if (!cls) throw Object.assign(new Error('Class not found'), { status: 404 });
    const res = await q(
      `SELECT u.id, u.name, u.email, m.joined_at
       FROM class_members m JOIN "user" u ON u.id = m.student_id
       WHERE m.class_id = $1 ORDER BY u.name ASC`,
      [classId]
    );
    return res.rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      joinedAt: r.joined_at
    }));
  }

  async function removeStudentFromClass(instructorId, classId, studentId) {
    const cls = await getClass(instructorId, classId);
    if (!cls) throw Object.assign(new Error('Class not found'), { status: 404 });
    await q('DELETE FROM class_members WHERE class_id = $1 AND student_id = $2', [classId, studentId]);
    return listClassStudents(instructorId, classId);
  }

  async function listInstructorStudents(instructorId) {
    const res = await q(
      `SELECT DISTINCT u.id, u.name, u.email, c.id AS class_id, c.name AS class_name
       FROM classes c
       JOIN class_members m ON m.class_id = c.id
       JOIN "user" u ON u.id = m.student_id
       WHERE c.instructor_id = $1 AND c.archived = FALSE
       ORDER BY u.name ASC`,
      [instructorId]
    );
    const byId = new Map();
    for (const row of res.rows) {
      if (!byId.has(row.id)) {
        byId.set(row.id, { id: row.id, name: row.name, email: row.email, classes: [] });
      }
      byId.get(row.id).classes.push({ id: row.class_id, name: row.class_name });
    }
    return [...byId.values()];
  }

  async function getClassRecord(instructorId, classId) {
    const cls = await getClass(instructorId, classId);
    if (!cls) throw Object.assign(new Error('Class not found'), { status: 404 });
    const students = await listClassStudents(instructorId, classId);
    const assignments = await q(
      `SELECT a.id, a.activity_id, a.due_at, a.max_attempts,
              act.title, act.type, act.max_score
       FROM assignments a JOIN activities act ON act.id = a.activity_id
       WHERE a.class_id = $1 ORDER BY a.created_at DESC`,
      [classId]
    );
    const attempts = await q(
      `SELECT att.*, u.name AS student_name, u.email AS student_email,
              act.title AS activity_title, act.max_score, act.type AS activity_type
       FROM attempts att
       JOIN "user" u ON u.id = att.student_id
       JOIN assignments a ON a.id = att.assignment_id
       JOIN activities act ON act.id = a.activity_id
       WHERE a.class_id = $1
       ORDER BY att.started_at DESC`,
      [classId]
    );
    const attemptRows = attempts.rows.map(rowToAttempt);
    const studentRows = students.map((student) => {
      const own = attemptRows.filter((a) => a.studentId === student.id);
      const graded = own.filter((a) => a.manualScore != null || a.autoScore != null);
      const scores = graded.map((a) => {
        const score = a.manualScore != null ? a.manualScore : a.autoScore;
        const max = a.maxScore || 100;
        return max ? (score / max) * 100 : 0;
      });
      return {
        ...student,
        attempts: own.length,
        flagged: own.filter((a) => a.flagged).length,
        pending: own.filter((a) => a.status === 'submitted').length,
        average: scores.length ? Math.round((scores.reduce((s, n) => s + n, 0) / scores.length) * 10) / 10 : null
      };
    });
    return {
      class: cls,
      students: studentRows,
      assignments: assignments.rows.map((r) => ({
        id: r.id,
        activityId: r.activity_id,
        title: r.title,
        type: r.type,
        maxScore: r.max_score,
        dueAt: r.due_at,
        maxAttempts: r.max_attempts
      })),
      attempts: attemptRows
    };
  }

  /* ----------------------------------------------------------------------- */
  /* Activities                                                               */
  /* ----------------------------------------------------------------------- */

  function normalizeTestCases(testCases) {
    if (!Array.isArray(testCases)) return [];
    return testCases
      .filter((t) => t && typeof t === 'object')
      .map((t, index) => ({
        id: String(t.id || `test-${index + 1}`),
        name: String(t.name || `Test ${index + 1}`),
        description: String(t.description || ''),
        type: ['compile', 'serial_contains', 'serial_regex', 'serial_equals', 'pin_toggles', 'pin_high', 'pin_low', 'code_contains', 'code_regex'].includes(t.type)
          ? t.type
          : 'serial_contains',
        expected: t.expected != null ? String(t.expected) : '',
        pin: Number.isInteger(t.pin) ? t.pin : null,
        minCount: Number.isInteger(t.minCount) ? t.minCount : 1,
        weight: Number(t.weight) > 0 ? Number(t.weight) : 1,
        hidden: !!t.hidden
      }));
  }

  async function createActivity(instructorId, payload = {}) {
    const title = String(payload.title || '').trim();
    if (!title) throw Object.assign(new Error('Activity title is required'), { status: 400 });
    const id = randomUUID();
    await q(
      `INSERT INTO activities
        (id, instructor_id, title, description, instructions, type, starter_code, starter_scene,
         time_limit_minutes, max_score, test_cases, auto_grade, published)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11::jsonb,$12,$13)`,
      [
        id,
        instructorId,
        title,
        String(payload.description || ''),
        String(payload.instructions || ''),
        payload.type === 'assessment' ? 'assessment' : 'activity',
        String(payload.starterCode || ''),
        payload.starterScene ? JSON.stringify(payload.starterScene) : null,
        Math.max(1, Math.min(600, Number(payload.timeLimitMinutes) || 60)),
        Math.max(1, Math.min(1000, Number(payload.maxScore) || 100)),
        JSON.stringify(normalizeTestCases(payload.testCases)),
        payload.autoGrade !== false,
        payload.published !== false
      ]
    );
    return getActivity(instructorId, id);
  }

  async function getActivity(instructorId, activityId) {
    const res = await q('SELECT * FROM activities WHERE id = $1 AND instructor_id = $2', [activityId, instructorId]);
    return rowToActivity(res.rows[0]);
  }

  async function listActivities(instructorId) {
    const res = await q(
      `SELECT a.*,
              (SELECT count(*) FROM assignments x WHERE x.activity_id = a.id) AS assignment_count
       FROM activities a WHERE a.instructor_id = $1 ORDER BY a.created_at DESC`,
      [instructorId]
    );
    return res.rows.map((r) => ({
      ...rowToActivity(r),
      assignmentCount: Number(r.assignment_count || 0)
    }));
  }

  async function updateActivity(instructorId, activityId, payload = {}) {
    const current = await getActivity(instructorId, activityId);
    if (!current) throw Object.assign(new Error('Activity not found'), { status: 404 });
    const next = {
      title: payload.title != null ? String(payload.title).trim() || current.title : current.title,
      description: payload.description != null ? String(payload.description) : current.description,
      instructions: payload.instructions != null ? String(payload.instructions) : current.instructions,
      type: payload.type === 'assessment' ? 'assessment' : payload.type === 'activity' ? 'activity' : current.type,
      starterCode: payload.starterCode != null ? String(payload.starterCode) : current.starterCode,
      starterScene: payload.starterScene !== undefined ? payload.starterScene : current.starterScene,
      timeLimitMinutes: payload.timeLimitMinutes != null ? Math.max(1, Math.min(600, Number(payload.timeLimitMinutes) || current.timeLimitMinutes)) : current.timeLimitMinutes,
      maxScore: payload.maxScore != null ? Math.max(1, Math.min(1000, Number(payload.maxScore) || current.maxScore)) : current.maxScore,
      testCases: payload.testCases !== undefined ? normalizeTestCases(payload.testCases) : current.testCases,
      autoGrade: payload.autoGrade != null ? !!payload.autoGrade : current.autoGrade,
      published: payload.published != null ? !!payload.published : current.published
    };
    await q(
      `UPDATE activities SET title=$3, description=$4, instructions=$5, type=$6, starter_code=$7,
         starter_scene=$8::jsonb, time_limit_minutes=$9, max_score=$10, test_cases=$11::jsonb,
         auto_grade=$12, published=$13, updated_at=now()
       WHERE id=$1 AND instructor_id=$2`,
      [
        activityId, instructorId, next.title, next.description, next.instructions, next.type,
        next.starterCode, next.starterScene ? JSON.stringify(next.starterScene) : null,
        next.timeLimitMinutes, next.maxScore, JSON.stringify(next.testCases),
        next.autoGrade, next.published
      ]
    );
    return getActivity(instructorId, activityId);
  }

  async function deleteActivity(instructorId, activityId) {
    const res = await q('DELETE FROM activities WHERE id = $1 AND instructor_id = $2', [activityId, instructorId]);
    if (!res.rowCount) throw Object.assign(new Error('Activity not found'), { status: 404 });
  }

  /* ----------------------------------------------------------------------- */
  /* Assignments                                                              */
  /* ----------------------------------------------------------------------- */

  async function createAssignment(instructorId, payload = {}) {
    const activity = await getActivity(instructorId, payload.activityId);
    if (!activity) throw Object.assign(new Error('Activity not found'), { status: 404 });
    const classId = payload.classId ? String(payload.classId) : null;
    const studentId = payload.studentId ? String(payload.studentId) : null;
    if (!classId && !studentId) {
      throw Object.assign(new Error('Choose a class or a student to assign to'), { status: 400 });
    }
    if (classId) {
      const cls = await getClass(instructorId, classId);
      if (!cls) throw Object.assign(new Error('Class not found'), { status: 404 });
      if (studentId) {
        const member = await q('SELECT 1 FROM class_members WHERE class_id = $1 AND student_id = $2', [classId, studentId]);
        if (!member.rowCount) throw Object.assign(new Error('Student is not enrolled in this class'), { status: 400 });
      }
    }
    let dueAt = null;
    if (payload.dueAt) {
      const parsed = new Date(payload.dueAt);
      if (Number.isNaN(parsed.getTime())) throw Object.assign(new Error('Invalid due date'), { status: 400 });
      dueAt = parsed;
    }
    const id = randomUUID();
    await q(
      `INSERT INTO assignments (id, activity_id, instructor_id, class_id, student_id, due_at, max_attempts, proctoring)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
      [
        id, activity.id, instructorId, classId, studentId, dueAt,
        Math.max(1, Math.min(20, Number(payload.maxAttempts) || 1)),
        JSON.stringify(payload.proctoring && typeof payload.proctoring === 'object' ? payload.proctoring : {})
      ]
    );
    return listAssignment(instructorId, id);
  }

  async function listAssignment(instructorId, assignmentId) {
    const res = await q(
      `SELECT a.*, c.name AS class_name
       FROM assignments a LEFT JOIN classes c ON c.id = a.class_id
       WHERE a.id = $1 AND a.instructor_id = $2`,
      [assignmentId, instructorId]
    );
    return rowToAssignment(res.rows[0]);
  }

  async function listAssignments(instructorId) {
    const res = await q(
      `SELECT a.*, c.name AS class_name, act.title AS activity_title, act.type AS activity_type,
              act.max_score, u.name AS student_name,
              (SELECT count(*) FROM attempts x WHERE x.assignment_id = a.id) AS attempt_count
       FROM assignments a
       JOIN activities act ON act.id = a.activity_id
       JOIN "user" u ON u.id = a.instructor_id
       LEFT JOIN classes c ON c.id = a.class_id
       LEFT JOIN "user" s ON s.id = a.student_id
       WHERE a.instructor_id = $1
       ORDER BY a.created_at DESC`,
      [instructorId]
    );
    return res.rows.map((r) => ({
      ...rowToAssignment(r),
      activityTitle: r.activity_title,
      activityType: r.activity_type,
      maxScore: r.max_score,
      studentName: r.student_name ?? null,
      attemptCount: Number(r.attempt_count || 0)
    }));
  }

  async function deleteAssignment(instructorId, assignmentId) {
    const res = await q('DELETE FROM assignments WHERE id = $1 AND instructor_id = $2', [assignmentId, instructorId]);
    if (!res.rowCount) throw Object.assign(new Error('Assignment not found'), { status: 404 });
  }

  async function getStudentAssignments(studentId) {
    const res = await q(
      `SELECT a.*, act.title, act.description, act.instructions, act.type AS activity_type,
              act.max_score, act.time_limit_minutes, act.starter_code, act.starter_scene,
              act.test_cases, act.auto_grade, act.published,
              c.name AS class_name, u.name AS instructor_name,
              (SELECT count(*) FROM attempts x WHERE x.assignment_id = a.id AND x.student_id = $1) AS attempt_count,
              (SELECT max(x.auto_score) FROM attempts x WHERE x.assignment_id = a.id AND x.student_id = $1) AS best_auto,
              (SELECT max(x.manual_score) FROM attempts x WHERE x.assignment_id = a.id AND x.student_id = $1) AS best_manual
       FROM assignments a
       JOIN activities act ON act.id = a.activity_id
       LEFT JOIN classes c ON c.id = a.class_id
       LEFT JOIN class_members m ON m.class_id = a.class_id AND m.student_id = $1
       JOIN "user" u ON u.id = a.instructor_id
       WHERE act.published = TRUE
         AND (a.student_id = $1 OR (a.class_id IS NOT NULL AND m.student_id = $1))
       ORDER BY COALESCE(a.due_at, a.created_at) ASC`,
      [studentId]
    );
    return res.rows.map((r) => ({
      id: r.id,
      activityId: r.activity_id,
      instructorId: r.instructor_id,
      instructorName: r.instructor_name,
      classId: r.class_id,
      studentId: r.student_id,
      className: r.class_name,
      dueAt: r.due_at,
      maxAttempts: r.max_attempts,
      proctoring: r.proctoring || {},
      createdAt: r.created_at,
      activity: {
        id: r.activity_id,
        title: r.title,
        description: r.description,
        instructions: r.instructions,
        type: r.activity_type,
        maxScore: r.max_score,
        timeLimitMinutes: r.time_limit_minutes,
        starterCode: r.starter_code,
        starterScene: r.starter_scene,
        testCaseCount: Array.isArray(r.test_cases) ? r.test_cases.length : 0,
        autoGrade: r.auto_grade
      },
      attemptCount: Number(r.attempt_count || 0),
      bestScore: r.best_manual != null ? r.best_manual : r.best_auto
    }));
  }

  async function getAssignmentForStudent(studentId, assignmentId) {
    const rows = await getStudentAssignments(studentId);
    return rows.find((a) => a.id === assignmentId) || null;
  }

  /* ----------------------------------------------------------------------- */
  /* Attempts and proctoring                                                  */
  /* ----------------------------------------------------------------------- */

  async function getAttemptRow(attemptId) {
    const res = await q('SELECT * FROM attempts WHERE id = $1', [attemptId]);
    return res.rows[0] || null;
  }

  async function startAttempt(studentId, assignmentId) {
    const assignment = await getAssignmentForStudent(studentId, assignmentId);
    if (!assignment) throw Object.assign(new Error('Assignment not found'), { status: 404 });
    const now = new Date();
    if (assignment.dueAt && now > new Date(assignment.dueAt)) {
      throw Object.assign(new Error('This assignment is past its due date'), { status: 400 });
    }
    const existing = await q(
      `SELECT * FROM attempts WHERE assignment_id = $1 AND student_id = $2 AND status = 'in_progress'
       ORDER BY started_at DESC LIMIT 1`,
      [assignmentId, studentId]
    );
    if (existing.rows[0]) {
      const attempt = rowToAttempt(existing.rows[0]);
      return { attempt, activity: assignment.activity, assignment, resumed: true };
    }
    const countRes = await q('SELECT count(*)::int AS count FROM attempts WHERE assignment_id = $1 AND student_id = $2', [assignmentId, studentId]);
    if (Number(countRes.rows[0].count) >= assignment.maxAttempts) {
      throw Object.assign(new Error('No attempts remaining for this assignment'), { status: 400 });
    }
    const id = randomUUID();
    const deadline = new Date(now.getTime() + Number(assignment.activity.timeLimitMinutes || 60) * 60_000);
    await q(
      `INSERT INTO attempts (id, assignment_id, student_id, status, started_at, deadline_at, last_activity_at)
       VALUES ($1, $2, $3, 'in_progress', $4, $5, $4)`,
      [id, assignmentId, studentId, now, deadline]
    );
    await logEvent(id, 'started', { deadline: deadline.toISOString() });
    const row = await getAttemptRow(id);
    return { attempt: rowToAttempt(row), activity: assignment.activity, assignment, resumed: false };
  }

  async function getAttempt(studentId, attemptId) {
    const res = await q(
      `SELECT att.*, act.title AS activity_title, act.instructions, act.max_score, act.auto_grade,
              act.test_cases, act.type AS activity_type, act.starter_code, act.starter_scene,
              a.proctoring, a.due_at, a.max_attempts
       FROM attempts att
       JOIN assignments a ON a.id = att.assignment_id
       JOIN activities act ON act.id = a.activity_id
       WHERE att.id = $1 AND att.student_id = $2`,
      [attemptId, studentId]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      ...rowToAttempt(row),
      activity: {
        id: row.activity_id,
        title: row.activity_title,
        instructions: row.instructions,
        maxScore: row.max_score,
        testCases: row.test_cases || [],
        autoGrade: row.auto_grade,
        type: row.activity_type,
        starterCode: row.starter_code,
        starterScene: row.starter_scene
      },
      proctoring: row.proctoring || {},
      dueAt: row.due_at,
      maxAttempts: row.max_attempts
    };
  }

  async function saveAttemptProgress(studentId, attemptId, payload = {}) {
    const attempt = await getAttemptRow(attemptId);
    if (!attempt || attempt.student_id !== studentId) throw Object.assign(new Error('Attempt not found'), { status: 404 });
    if (attempt.status !== 'in_progress') throw Object.assign(new Error('Attempt is already submitted'), { status: 400 });
    await q(
      `UPDATE attempts SET code = $3, scene = $4::jsonb, last_activity_at = now()
       WHERE id = $1 AND student_id = $2 AND status = 'in_progress'`,
      [attemptId, studentId, String(payload.code || ''), payload.scene ? JSON.stringify(payload.scene) : null]
    );
    return { ok: true };
  }

  async function logEvent(attemptId, type, detail = null) {
    await q(
      'INSERT INTO attempt_events (attempt_id, type, detail) VALUES ($1, $2, $3::jsonb)',
      [attemptId, type, detail ? JSON.stringify(detail) : null]
    );
  }

  async function addFlag(attempt, type, severity, message, detail = null) {
    const id = randomUUID();
    await q(
      `INSERT INTO flags (id, attempt_id, assignment_id, activity_id, student_id, type, severity, message, detail)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`,
      [id, attempt.id, attempt.assignment_id, detail?.activityId || null, attempt.student_id, type, severity, message, detail ? JSON.stringify(detail) : null]
    );
    await q('UPDATE attempts SET flagged = TRUE WHERE id = $1', [attempt.id]);
    return id;
  }

  async function recordProctorEvents(studentId, attemptId, events = []) {
    const attempt = await getAttemptRow(attemptId);
    if (!attempt || attempt.student_id !== studentId) throw Object.assign(new Error('Attempt not found'), { status: 404 });
    if (!Array.isArray(events) || !events.length) {
      await q('UPDATE attempts SET last_activity_at = now() WHERE id = $1', [attemptId]);
      return { ok: true, flagged: attempt.flagged };
    }

    let tabSwitches = attempt.tab_switches;
    let blurEvents = attempt.blur_events;
    let pasteEvents = attempt.paste_events;
    let focusLostMs = Number(attempt.focus_lost_ms || 0);
    const log = [];

    for (const event of events) {
      const type = String(event?.type || '');
      const detail = event?.detail && typeof event.detail === 'object' ? event.detail : {};
      if (type === 'tab_hidden') {
        tabSwitches += 1;
        log.push(type);
        await addFlag(attempt, 'tab_switch', tabSwitches >= 3 ? 'high' : 'medium',
          `Student switched away from the exam tab (${tabSwitches} time${tabSwitches === 1 ? '' : 's'}).`,
          { count: tabSwitches, activityId: attempt.activity_id ?? null });
      } else if (type === 'blur') {
        blurEvents += 1;
        focusLostMs += Number(detail.durationMs) || 0;
        log.push(type);
        if (blurEvents === 1) {
          await addFlag(attempt, 'window_blur', 'low', 'Student left the exam window.', { count: blurEvents });
        }
      } else if (type === 'paste') {
        pasteEvents += 1;
        log.push(type);
        await addFlag(attempt, 'paste', pasteEvents >= 2 ? 'high' : 'medium', 'Clipboard paste detected in the code editor.', { count: pasteEvents });
      } else if (type === 'idle') {
        log.push(type);
        await addFlag(attempt, 'idle', 'medium', 'No keyboard or mouse activity for a prolonged period.', { seconds: detail.seconds ?? null });
      } else if (type === 'heartbeat' || type === 'activity') {
        log.push('heartbeat');
      } else if (type === 'submit') {
        log.push(type);
      }
    }

    await q(
      `UPDATE attempts SET tab_switches=$2, blur_events=$3, paste_events=$4, focus_lost_ms=$5,
         last_activity_at = CASE WHEN $6 THEN now() ELSE last_activity_at END
       WHERE id = $1`,
      [attemptId, tabSwitches, blurEvents, pasteEvents, focusLostMs, events.some((e) => ['heartbeat', 'activity'].includes(e?.type))]
    );
    // Avoid unbounded event logs from frequent heartbeats.
    for (const type of unique(log)) {
      await logEvent(attemptId, type, { batch: events.length });
    }
    return { ok: true, flagged: (await getAttemptRow(attemptId)).flagged };
  }

  async function sweepIdleAttempts(idleSeconds = 120) {
    const res = await q(
      `SELECT * FROM attempts
       WHERE status = 'in_progress' AND last_activity_at < now() - ($1 || ' seconds')::interval`,
      [String(idleSeconds)]
    );
    for (const row of res.rows) {
      const already = await q(
        `SELECT 1 FROM flags WHERE attempt_id = $1 AND type = 'idle' AND resolved = FALSE LIMIT 1`,
        [row.id]
      );
      if (!already.rowCount) {
        await addFlag(row, 'idle', 'medium', 'No keyboard or mouse activity for a prolonged period.', { seconds: idleSeconds });
      }
    }
    return res.rowCount;
  }

  async function submitAttempt(studentId, attemptId, payload = {}) {
    const row = await getAttemptRow(attemptId);
    if (!row || row.student_id !== studentId) throw Object.assign(new Error('Attempt not found'), { status: 404 });
    if (row.status !== 'in_progress') throw Object.assign(new Error('Attempt is already submitted'), { status: 400 });

    const deadline = row.deadline_at ? new Date(row.deadline_at) : null;
    const now = new Date();
    const late = deadline && now > deadline;
    if (late) {
      await addFlag(row, 'time_limit_exceeded', 'high', 'Attempt was submitted after the time limit.', {
        deadlineAt: deadline.toISOString(),
        submittedAt: now.toISOString()
      });
    }
    if (payload.code != null) row.code = String(payload.code);
    if (payload.scene != null) row.scene = payload.scene;
    if (payload.flagged && Array.isArray(payload.flags)) {
      for (const flag of payload.flags) {
        if (flag && flag.type) await addFlag(row, String(flag.type), flag.severity || 'medium', String(flag.message || flag.type), flag.detail || null);
      }
    }
    await q(
      `UPDATE attempts SET status = 'submitted', submitted_at = now(), code = $2, scene = $3::jsonb,
         last_activity_at = now() WHERE id = $1`,
      [attemptId, row.code, row.scene ? JSON.stringify(row.scene) : null]
    );
    return { id: attemptId, late: !!late };
  }

  async function applyGrading(attemptId, { autoScore, testResults, autoGrade = false, activityId }) {
    const row = await getAttemptRow(attemptId);
    if (!row) return null;
    const status = autoGrade ? 'graded' : 'submitted';
    await q(
      `UPDATE attempts SET auto_score = $2, test_results = $3::jsonb, status = $4,
         graded_at = CASE WHEN $4 = 'graded' THEN now() ELSE graded_at END
       WHERE id = $1`,
      [attemptId, autoScore != null ? Number(autoScore) : null, testResults ? JSON.stringify(testResults) : null, status]
    );
    if (activityId) {
      // Make sure the flag row can reference the activity for instructor filtering.
      await q('UPDATE flags SET activity_id = $2 WHERE attempt_id = $1 AND activity_id IS NULL', [attemptId, activityId]);
    }
    return getAttemptRow(attemptId);
  }

  async function gradeAttempt(instructorId, attemptId, payload = {}) {
    const res = await q(
      `SELECT att.*, a.instructor_id, act.max_score
       FROM attempts att JOIN assignments a ON a.id = att.assignment_id
       JOIN activities act ON act.id = a.activity_id
       WHERE att.id = $1`,
      [attemptId]
    );
    const row = res.rows[0];
    if (!row) throw Object.assign(new Error('Submission not found'), { status: 404 });
    if (row.instructor_id !== instructorId) throw Object.assign(new Error('Forbidden'), { status: 403 });
    const manualScore = payload.manualScore != null ? Math.max(0, Math.min(Number(row.max_score) || 100, Number(payload.manualScore))) : null;
    if (payload.manualScore != null && !Number.isFinite(manualScore)) {
      throw Object.assign(new Error('Invalid score'), { status: 400 });
    }
    await q(
      `UPDATE attempts SET manual_score = $2, feedback = $3, status = 'graded', graded_at = now(), graded_by = $4
       WHERE id = $1`,
      [attemptId, manualScore, String(payload.feedback || ''), instructorId]
    );
    return getSubmission(instructorId, attemptId);
  }

  async function getSubmission(instructorId, attemptId) {
    const res = await q(
      `SELECT att.*, u.name AS student_name, u.email AS student_email,
              act.title AS activity_title, act.type AS activity_type, act.max_score, act.instructions,
              act.test_cases, a.class_id, c.name AS class_name
       FROM attempts att
       JOIN assignments a ON a.id = att.assignment_id
       JOIN activities act ON act.id = a.activity_id
       JOIN "user" u ON u.id = att.student_id
       LEFT JOIN classes c ON c.id = a.class_id
       WHERE att.id = $1 AND a.instructor_id = $2`,
      [attemptId, instructorId]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      ...rowToAttempt(row),
      activity: {
        id: row.activity_id,
        title: row.activity_title,
        type: row.activity_type,
        maxScore: row.max_score,
        instructions: row.instructions,
        testCases: row.test_cases || []
      },
      events: (await q('SELECT type, detail, created_at FROM attempt_events WHERE attempt_id = $1 ORDER BY created_at ASC', [attemptId]))
        .rows,
      flags: (await q('SELECT * FROM flags WHERE attempt_id = $1 ORDER BY created_at DESC', [attemptId])).rows
    };
  }

  async function listSubmissions(instructorId, { status, classId, activityId, flagged } = {}) {
    const params = [instructorId];
    const where = ['a.instructor_id = $1'];
    if (status) { params.push(status); where.push(`att.status = $${params.length}`); }
    if (classId) { params.push(classId); where.push(`a.class_id = $${params.length}`); }
    if (activityId) { params.push(activityId); where.push(`a.activity_id = $${params.length}`); }
    if (flagged) where.push('att.flagged = TRUE');
    const res = await q(
      `SELECT att.*, u.name AS student_name, u.email AS student_email,
              act.title AS activity_title, act.type AS activity_type, act.max_score,
              a.class_id, c.name AS class_name
       FROM attempts att
       JOIN assignments a ON a.id = att.assignment_id
       JOIN activities act ON act.id = a.activity_id
       JOIN "user" u ON u.id = att.student_id
       LEFT JOIN classes c ON c.id = a.class_id
       WHERE ${where.join(' AND ')}
       ORDER BY att.submitted_at DESC NULLS LAST, att.started_at DESC
       LIMIT 300`,
      params
    );
    return res.rows.map((r) => ({
      ...rowToAttempt(r),
      activityTitle: r.activity_title,
      activity: {
        id: r.activity_id,
        title: r.activity_title,
        type: r.activity_type,
        maxScore: r.max_score
      }
    }));
  }

  async function listFlags(instructorId, { resolved, severity } = {}) {
    const params = [instructorId];
    const where = ['a.instructor_id = $1'];
    if (resolved != null) { params.push(!!resolved); where.push(`f.resolved = $${params.length}`); }
    if (severity) { params.push(severity); where.push(`f.severity = $${params.length}`); }
    const res = await q(
      `SELECT f.*, u.name AS student_name, u.email AS student_email,
              act.title AS activity_title, att.assignment_id, att.submitted_at
       FROM flags f
       JOIN attempts att ON att.id = f.attempt_id
       JOIN assignments a ON a.id = att.assignment_id
       JOIN activities act ON act.id = a.activity_id
       JOIN "user" u ON u.id = f.student_id
       WHERE ${where.join(' AND ')}
       ORDER BY f.created_at DESC
       LIMIT 300`,
      params
    );
    return res.rows.map((r) => ({
      id: r.id,
      attemptId: r.attempt_id,
      assignmentId: r.assignment_id,
      activityId: r.activity_id,
      activityTitle: r.activity_title,
      studentId: r.student_id,
      studentName: r.student_name,
      studentEmail: r.student_email,
      type: r.type,
      severity: r.severity,
      message: r.message,
      detail: r.detail,
      resolved: r.resolved,
      createdAt: r.created_at,
      submittedAt: r.submitted_at
    }));
  }

  async function resolveFlag(instructorId, flagId, resolved = true) {
    const res = await q(
      `UPDATE flags f SET resolved = $3
       FROM attempts att, assignments a
       WHERE f.id = $1 AND att.id = f.attempt_id AND a.id = att.assignment_id AND a.instructor_id = $2
       RETURNING f.id`,
      [flagId, instructorId, !!resolved]
    );
    if (!res.rowCount) throw Object.assign(new Error('Flag not found'), { status: 404 });
    const remaining = await q(
      `SELECT 1 FROM flags f JOIN attempts att ON att.id = f.attempt_id
       WHERE att.id = (SELECT attempt_id FROM flags WHERE id = $1) AND f.resolved = FALSE LIMIT 1`,
      [flagId]
    );
    if (!remaining.rowCount) {
      await q('UPDATE attempts SET flagged = FALSE WHERE id = (SELECT attempt_id FROM flags WHERE id = $1)', [flagId]);
    }
    return { ok: true };
  }

  async function getStudentResults(studentId) {
    const res = await q(
      `SELECT att.*, act.title AS activity_title, act.type AS activity_type, act.max_score,
              a.due_at, c.name AS class_name, u.name AS instructor_name
       FROM attempts att
       JOIN assignments a ON a.id = att.assignment_id
       JOIN activities act ON act.id = a.activity_id
       JOIN "user" u ON u.id = a.instructor_id
       LEFT JOIN classes c ON c.id = a.class_id
       WHERE att.student_id = $1
       ORDER BY att.started_at DESC`,
      [studentId]
    );
    return res.rows.map((r) => ({
      ...rowToAttempt(r),
      activityTitle: r.activity_title,
      activityType: r.activity_type,
      maxScore: r.max_score,
      dueAt: r.due_at,
      className: r.class_name,
      instructorName: r.instructor_name
    }));
  }

  async function getInstructorOverview(instructorId) {
    const [classes, activities, submissions, flags, pending] = await Promise.all([
      q('SELECT count(*)::int AS n FROM classes WHERE instructor_id = $1 AND archived = FALSE', [instructorId]),
      q('SELECT count(*)::int AS n FROM activities WHERE instructor_id = $1', [instructorId]),
      q(
        `SELECT count(*)::int AS n FROM attempts att JOIN assignments a ON a.id = att.assignment_id
         WHERE a.instructor_id = $1 AND att.status IN ('submitted','graded')`,
        [instructorId]
      ),
      q(
        `SELECT count(*)::int AS n FROM flags f JOIN attempts att ON att.id = f.attempt_id
         JOIN assignments a ON a.id = att.assignment_id WHERE a.instructor_id = $1 AND f.resolved = FALSE`,
        [instructorId]
      ),
      q(
        `SELECT count(*)::int AS n FROM attempts att JOIN assignments a ON a.id = att.assignment_id
         WHERE a.instructor_id = $1 AND att.status = 'submitted'`,
        [instructorId]
      )
    ]);
    return {
      classes: classes.rows[0].n,
      activities: activities.rows[0].n,
      submissions: submissions.rows[0].n,
      openFlags: flags.rows[0].n,
      pendingGrading: pending.rows[0].n
    };
  }

  async function getStudentOverview(studentId) {
    const [assignments, results, classes, flags] = await Promise.all([
      getStudentAssignments(studentId),
      getStudentResults(studentId),
      listStudentClasses(studentId),
      q('SELECT count(*)::int AS n FROM flags WHERE student_id = $1 AND resolved = FALSE', [studentId])
    ]);
    const completed = results.filter((r) => r.status === 'graded');
    const scores = completed.map((r) => {
      const score = r.manualScore != null ? r.manualScore : r.autoScore;
      return r.maxScore ? (score / r.maxScore) * 100 : 0;
    });
    return {
      assignments,
      results,
      classes,
      openFlags: flags.rows[0].n,
      completed: completed.length,
      average: scores.length ? Math.round((scores.reduce((s, n) => s + n, 0) / scores.length) * 10) / 10 : null
    };
  }

  return {
    getUser,
    getScene, saveScene,
    getPrefs, savePrefs,
    getLibs, installLib, uninstallLib,
    createClass, listClasses, getClass, updateClass, joinClass, leaveClass,
    listStudentClasses, listClassStudents, listInstructorStudents, removeStudentFromClass, getClassRecord,
    createActivity, listActivities, getActivity, updateActivity, deleteActivity,
    createAssignment, listAssignments, deleteAssignment,
    getStudentAssignments, getAssignmentForStudent,
    startAttempt, getAttempt, saveAttemptProgress,
    recordProctorEvents, sweepIdleAttempts, submitAttempt, applyGrading,
    gradeAttempt, getSubmission, listSubmissions, listFlags, resolveFlag,
    getStudentResults, getInstructorOverview, getStudentOverview,
    logEvent
  };
}
