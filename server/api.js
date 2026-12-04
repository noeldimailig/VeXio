import { readJsonBody, sendJson } from './http.js';
import { getSessionUser } from './auth.js';
import { runTestCases } from './grader.js';

function publicTestResults(testResults) {
  if (!testResults || !Array.isArray(testResults.results)) return testResults;
  return {
    ...testResults,
    results: testResults.results.map((test) => {
      if (!test.hidden) return test;
      return {
        id: test.id,
        name: 'Hidden test',
        type: 'hidden',
        weight: test.weight,
        hidden: true,
        passed: test.passed,
        detail: test.passed ? 'Passed.' : 'Did not pass.'
      };
    })
  };
}

function stripActivityForStudent(activity) {
  if (!activity) return activity;
  const { testCases, ...rest } = activity;
  return { ...rest, testCaseCount: Array.isArray(testCases) ? testCases.length : 0 };
}

function parseId(pathname, pattern) {
  const match = pathname.match(pattern);
  return match ? decodeURIComponent(match[1]) : null;
}

export function createApiHandler({ auth, repo }) {
  return async function handleApi(req, res, url, pathname) {
    if (!pathname.startsWith('/api/')) return false;
    if (pathname === '/api/health') {
      sendJson(res, 200, { ok: true, database: 'postgres' });
      return true;
    }
    if (pathname === '/api/auth' || pathname.startsWith('/api/auth/')) return false;

    const session = await getSessionUser(auth, req);
    if (!session) {
      sendJson(res, 401, { error: 'Authentication required' });
      return true;
    }
    const { user } = session;
    const role = user.role === 'instructor' ? 'instructor' : 'student';

    const requireRole = (expected) => {
      if (role !== expected) {
        sendJson(res, 403, { error: `${expected === 'instructor' ? 'Instructor' : 'Student'} access required` });
        return false;
      }
      return true;
    };

    const withBody = async (fn) => {
      try {
        const body = await readJsonBody(req);
        await fn(body);
      } catch (err) {
        sendJson(res, err.status || 400, { error: err.message });
      }
    };

    try {
      /* ------------------------------- session ------------------------------ */
      if (pathname === '/api/me' && req.method === 'GET') {
        const overview = role === 'instructor'
          ? await repo.getInstructorOverview(user.id)
          : await repo.getStudentOverview(user.id);
        sendJson(res, 200, { user, overview, role });
        return true;
      }

      /* ------------------------------ simulator ----------------------------- */
      const sceneId = url.searchParams.get('id') || 'default';
      if (pathname === '/api/scene' && req.method === 'GET') {
        sendJson(res, 200, { scene: await repo.getScene(user.id, sceneId) });
        return true;
      }
      if (pathname === '/api/scene' && req.method === 'PUT') {
        await withBody(async (body) => {
          const result = await repo.saveScene(user.id, sceneId, body);
          sendJson(res, 200, { ok: true, updatedAt: result.updatedAt });
        });
        return true;
      }

      const allowedPrefs = new Set(['layout', 'sketch']);
      const prefKey = allowedPrefs.has(url.searchParams.get('key')) ? url.searchParams.get('key') : 'layout';
      if (pathname === '/api/prefs' && req.method === 'GET') {
        sendJson(res, 200, { prefs: await repo.getPrefs(user.id, prefKey) });
        return true;
      }
      if (pathname === '/api/prefs' && req.method === 'PUT') {
        await withBody(async (body) => {
          await repo.savePrefs(user.id, prefKey, body);
          sendJson(res, 200, { ok: true });
        });
        return true;
      }

      if (pathname === '/api/libs' && req.method === 'GET') {
        sendJson(res, 200, { libs: await repo.getLibs(user.id) });
        return true;
      }
      if (pathname === '/api/libs/install' && req.method === 'POST') {
        await withBody(async (body) => {
          sendJson(res, 200, { ok: true, libs: await repo.installLib(user.id, body) });
        });
        return true;
      }
      if (pathname === '/api/libs' && req.method === 'DELETE') {
        sendJson(res, 200, { ok: true, libs: await repo.uninstallLib(user.id, url.searchParams.get('id') || '') });
        return true;
      }

      /* ------------------------------ instructor ---------------------------- */
      if (pathname === '/api/instructor/overview' && req.method === 'GET') {
        if (!requireRole('instructor')) return true;
        sendJson(res, 200, await repo.getInstructorOverview(user.id));
        return true;
      }

      if (pathname === '/api/classes' && req.method === 'GET') {
        if (!requireRole('instructor')) return true;
        sendJson(res, 200, { classes: await repo.listClasses(user.id) });
        return true;
      }
      if (pathname === '/api/classes' && req.method === 'POST') {
        if (!requireRole('instructor')) return true;
        await withBody(async (body) => {
          sendJson(res, 201, { class: await repo.createClass(user.id, body) });
        });
        return true;
      }

      if (pathname === '/api/students' && req.method === 'GET') {
        if (!requireRole('instructor')) return true;
        sendJson(res, 200, { students: await repo.listInstructorStudents(user.id) });
        return true;
      }

      let id = parseId(pathname, /^\/api\/classes\/([^/]+)$/);
      if (id && req.method === 'GET') {
        if (!requireRole('instructor')) return true;
        const cls = await repo.getClass(user.id, id);
        if (!cls) return sendJson(res, 404, { error: 'Class not found' }), true;
        sendJson(res, 200, { class: cls, students: await repo.listClassStudents(user.id, id) });
        return true;
      }
      if (id && req.method === 'PATCH') {
        if (!requireRole('instructor')) return true;
        await withBody(async (body) => {
          sendJson(res, 200, { class: await repo.updateClass(user.id, id, body) });
        });
        return true;
      }

      let recordId = parseId(pathname, /^\/api\/classes\/([^/]+)\/record$/);
      if (recordId && req.method === 'GET') {
        if (!requireRole('instructor')) return true;
        sendJson(res, 200, await repo.getClassRecord(user.id, recordId));
        return true;
      }

      let studentIdToRemove = pathname.match(/^\/api\/classes\/([^/]+)\/students\/([^/]+)$/);
      if (studentIdToRemove && req.method === 'DELETE') {
        if (!requireRole('instructor')) return true;
        const students = await repo.removeStudentFromClass(
          user.id,
          decodeURIComponent(studentIdToRemove[1]),
          decodeURIComponent(studentIdToRemove[2])
        );
        sendJson(res, 200, { ok: true, students });
        return true;
      }

      if (pathname === '/api/activities' && req.method === 'GET') {
        if (!requireRole('instructor')) return true;
        sendJson(res, 200, { activities: await repo.listActivities(user.id) });
        return true;
      }
      if (pathname === '/api/activities' && req.method === 'POST') {
        if (!requireRole('instructor')) return true;
        await withBody(async (body) => {
          sendJson(res, 201, { activity: await repo.createActivity(user.id, body) });
        });
        return true;
      }

      id = parseId(pathname, /^\/api\/activities\/([^/]+)$/);
      if (id && req.method === 'GET') {
        if (!requireRole('instructor')) return true;
        const activity = await repo.getActivity(user.id, id);
        if (!activity) return sendJson(res, 404, { error: 'Activity not found' }), true;
        sendJson(res, 200, { activity });
        return true;
      }
      if (id && req.method === 'PUT') {
        if (!requireRole('instructor')) return true;
        await withBody(async (body) => {
          sendJson(res, 200, { activity: await repo.updateActivity(user.id, id, body) });
        });
        return true;
      }
      if (id && req.method === 'DELETE') {
        if (!requireRole('instructor')) return true;
        await repo.deleteActivity(user.id, id);
        sendJson(res, 200, { ok: true });
        return true;
      }

      if (pathname === '/api/assignments' && req.method === 'GET') {
        if (!requireRole('instructor')) return true;
        sendJson(res, 200, { assignments: await repo.listAssignments(user.id) });
        return true;
      }
      if (pathname === '/api/assignments' && req.method === 'POST') {
        if (!requireRole('instructor')) return true;
        await withBody(async (body) => {
          sendJson(res, 201, { assignment: await repo.createAssignment(user.id, body) });
        });
        return true;
      }
      id = parseId(pathname, /^\/api\/assignments\/([^/]+)$/);
      if (id && req.method === 'DELETE') {
        if (!requireRole('instructor')) return true;
        await repo.deleteAssignment(user.id, id);
        sendJson(res, 200, { ok: true });
        return true;
      }

      if (pathname === '/api/submissions' && req.method === 'GET') {
        if (!requireRole('instructor')) return true;
        const submissions = await repo.listSubmissions(user.id, {
          status: url.searchParams.get('status') || undefined,
          classId: url.searchParams.get('classId') || undefined,
          activityId: url.searchParams.get('activityId') || undefined,
          flagged: url.searchParams.get('flagged') === 'true'
        });
        sendJson(res, 200, { submissions: submissions.map((s) => ({ ...s, testResults: s.testResults })) });
        return true;
      }
      id = parseId(pathname, /^\/api\/submissions\/([^/]+)$/);
      if (id && req.method === 'GET') {
        if (!requireRole('instructor')) return true;
        const submission = await repo.getSubmission(user.id, id);
        if (!submission) return sendJson(res, 404, { error: 'Submission not found' }), true;
        sendJson(res, 200, { submission });
        return true;
      }
      let gradeId = parseId(pathname, /^\/api\/submissions\/([^/]+)\/grade$/);
      if (gradeId && req.method === 'POST') {
        if (!requireRole('instructor')) return true;
        await withBody(async (body) => {
          sendJson(res, 200, { submission: await repo.gradeAttempt(user.id, gradeId, body) });
        });
        return true;
      }

      if (pathname === '/api/flags' && req.method === 'GET') {
        if (!requireRole('instructor')) return true;
        const resolvedParam = url.searchParams.get('resolved');
        sendJson(res, 200, {
          flags: await repo.listFlags(user.id, {
            resolved: resolvedParam == null ? undefined : resolvedParam === 'true',
            severity: url.searchParams.get('severity') || undefined
          })
        });
        return true;
      }
      id = parseId(pathname, /^\/api\/flags\/([^/]+)\/resolve$/);
      if (id && req.method === 'POST') {
        if (!requireRole('instructor')) return true;
        await withBody(async (body) => {
          sendJson(res, 200, await repo.resolveFlag(user.id, id, body.resolved !== false));
        });
        return true;
      }

      /* -------------------------------- student ----------------------------- */
      if (pathname === '/api/student/overview' && req.method === 'GET') {
        if (!requireRole('student')) return true;
        sendJson(res, 200, await repo.getStudentOverview(user.id));
        return true;
      }

      if (pathname === '/api/student/assignments' && req.method === 'GET') {
        if (!requireRole('student')) return true;
        sendJson(res, 200, { assignments: await repo.getStudentAssignments(user.id) });
        return true;
      }

      if (pathname === '/api/student/results' && req.method === 'GET') {
        if (!requireRole('student')) return true;
        const results = await repo.getStudentResults(user.id);
        sendJson(res, 200, {
          results: results.map((r) => ({ ...r, testResults: publicTestResults(r.testResults) }))
        });
        return true;
      }

      if (pathname === '/api/student/classes' && req.method === 'GET') {
        if (!requireRole('student')) return true;
        sendJson(res, 200, { classes: await repo.listStudentClasses(user.id) });
        return true;
      }

      if (pathname === '/api/classes/join' && req.method === 'POST') {
        if (!requireRole('student')) return true;
        await withBody(async (body) => {
          sendJson(res, 200, { class: await repo.joinClass(user.id, body.code) });
        });
        return true;
      }

      id = parseId(pathname, /^\/api\/classes\/([^/]+)\/leave$/);
      if (id && req.method === 'POST') {
        if (!requireRole('student')) return true;
        await repo.leaveClass(user.id, id);
        sendJson(res, 200, { ok: true });
        return true;
      }

      id = parseId(pathname, /^\/api\/assignments\/([^/]+)\/start$/);
      if (id && req.method === 'POST') {
        if (!requireRole('student')) return true;
        const started = await repo.startAttempt(user.id, id);
        sendJson(res, 200, {
          attempt: started.attempt,
          assignment: started.assignment,
          activity: stripActivityForStudent(started.activity),
          resumed: started.resumed
        });
        return true;
      }

      id = parseId(pathname, /^\/api\/attempts\/([^/]+)$/);
      if (id && req.method === 'GET') {
        if (!requireRole('student')) return true;
        const attempt = await repo.getAttempt(user.id, id);
        if (!attempt) return sendJson(res, 404, { error: 'Attempt not found' }), true;
        sendJson(res, 200, {
          attempt: {
            ...attempt,
            testResults: publicTestResults(attempt.testResults),
            activity: stripActivityForStudent(attempt.activity)
          }
        });
        return true;
      }
      if (id && req.method === 'PUT') {
        if (!requireRole('student')) return true;
        await withBody(async (body) => {
          sendJson(res, 200, await repo.saveAttemptProgress(user.id, id, body));
        });
        return true;
      }

      let eventId = parseId(pathname, /^\/api\/attempts\/([^/]+)\/events$/);
      if (eventId && req.method === 'POST') {
        if (!requireRole('student')) return true;
        await withBody(async (body) => {
          sendJson(res, 200, await repo.recordProctorEvents(user.id, eventId, body.events || []));
        });
        return true;
      }

      let submitId = parseId(pathname, /^\/api\/attempts\/([^/]+)\/submit$/);
      if (submitId && req.method === 'POST') {
        if (!requireRole('student')) return true;
        const body = await readJsonBody(req).catch(() => ({}));
        const attempt = await repo.getAttempt(user.id, submitId);
        if (!attempt) return sendJson(res, 404, { error: 'Attempt not found' }), true;
        if (attempt.status !== 'in_progress') {
          return sendJson(res, 409, { error: 'Attempt is already submitted', attempt }), true;
        }
        const submitted = await repo.submitAttempt(user.id, submitId, {
          code: body.code != null ? body.code : attempt.code,
          scene: body.scene != null ? body.scene : attempt.scene,
          flagged: !!body.flagged,
          flags: Array.isArray(body.flags) ? body.flags : []
        });

        const finalCode = body.code != null ? String(body.code) : attempt.code;
        let graded = null;
        let testResults = null;
        if (Array.isArray(attempt.activity?.testCases) && attempt.activity.testCases.length) {
          testResults = await runTestCases({
            code: finalCode,
            testCases: attempt.activity.testCases,
            maxScore: attempt.activity.maxScore
          });
          graded = await repo.applyGrading(submitId, {
            autoScore: testResults.score,
            testResults,
            autoGrade: attempt.activity.autoGrade !== false,
            activityId: attempt.activity.id
          });
        } else {
          graded = await repo.applyGrading(submitId, {
            autoScore: null,
            testResults: null,
            autoGrade: false,
            activityId: attempt.activity?.id
          });
        }

        const refreshed = await repo.getAttempt(user.id, submitId);
        sendJson(res, 200, {
          ok: true,
          late: submitted.late,
          attempt: {
            ...refreshed,
            testResults: publicTestResults(testResults),
            activity: stripActivityForStudent(refreshed.activity)
          },
          score: testResults ? testResults.score : null,
          maxScore: attempt.activity?.maxScore ?? null,
          status: graded?.status || refreshed.status
        });
        return true;
      }

      sendJson(res, 404, { error: 'Not found' });
      return true;
    } catch (err) {
      console.error('API error:', err);
      if (!res.headersSent) {
        sendJson(res, err.status || 500, { error: err.message || 'Internal server error' });
      }
      return true;
    }
  };
}

export { publicTestResults };
