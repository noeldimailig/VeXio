import { Worker } from 'node:worker_threads';

const WORKER_URL = new URL('./grading-worker.js', import.meta.url);

function safeRegex(pattern) {
  try {
    return new RegExp(pattern, 'm');
  } catch {
    return null;
  }
}

function serialLines(serial) {
  return String(serial || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export function evaluateSketch({ code, maxCycles = 4_000_000, maxWallMs = 4_000, timeoutMs = 8_000 } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const worker = new Worker(WORKER_URL, {
      workerData: { code, maxCycles, maxWallMs },
      resourceLimits: { maxOldGenerationSizeMb: 256, maxYoungGenerationSizeMb: 64 }
    });

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate().catch(() => {});
      resolve(result);
    };

    const timer = setTimeout(() => {
      finish({
        ok: false,
        compileError: 'Simulation timed out before the sketch could be evaluated.',
        serial: '',
        pins: {},
        pwmMetrics: {},
        timedOut: true
      });
    }, timeoutMs);

    worker.on('message', (message) => {
      if (message && message.type === 'RESULT') finish(message.result);
    });
    worker.on('error', (error) => {
      finish({
        ok: false,
        compileError: error?.message || String(error),
        serial: '',
        pins: {},
        pwmMetrics: {},
        timedOut: false
      });
    });
    worker.on('exit', () => {
      finish({
        ok: false,
        compileError: 'The simulation worker exited unexpectedly.',
        serial: '',
        pins: {},
        pwmMetrics: {},
        timedOut: false
      });
    });
  });
}

export async function runTestCases({ code, testCases = [], maxScore = 100, timeoutMs } = {}) {
  const tests = Array.isArray(testCases) ? testCases.slice(0, 40) : [];
  const needsSimulation = tests.some((t) => t.type !== 'code_contains' && t.type !== 'code_regex');
  let simulation = { ok: true, serial: '', pins: {}, pwmMetrics: {}, compileError: null };

  if (needsSimulation) {
    simulation = await evaluateSketch({ code: String(code || ''), timeoutMs });
  }

  const results = tests.map((test) => {
    const type = test.type || 'serial_contains';
    const expected = String(test.expected ?? '');
    let passed = false;
    let detail = '';

    switch (type) {
      case 'compile':
        passed = !!simulation.ok && !simulation.compileError;
        detail = passed ? 'Sketch compiled and ran.' : (simulation.compileError || 'Sketch failed to compile.');
        break;
      case 'serial_contains':
        passed = String(simulation.serial || '').includes(expected);
        detail = passed ? `Serial output contained "${expected}".` : `Serial output did not contain "${expected}".`;
        break;
      case 'serial_regex': {
        const re = safeRegex(expected);
        passed = !!re && re.test(String(simulation.serial || ''));
        detail = passed ? `Serial output matched /${expected}/.` : `Serial output did not match /${expected}/.`;
        break;
      }
      case 'serial_equals': {
        const lines = serialLines(simulation.serial);
        passed = lines.some((line) => line === expected.trim());
        detail = passed ? `Serial output included the exact line "${expected}".` : `Serial output did not include the exact line "${expected}".`;
        break;
      }
      case 'pin_toggles': {
        const stats = simulation.pins?.[test.pin];
        const min = Math.max(1, Number(test.minCount) || 1);
        passed = !!stats && stats.toggles >= min;
        detail = `Pin ${test.pin} toggled ${stats?.toggles ?? 0} time(s); expected at least ${min}.`;
        break;
      }
      case 'pin_high': {
        const stats = simulation.pins?.[test.pin];
        passed = !!stats && stats.high > 0;
        detail = `Pin ${test.pin} went HIGH ${stats?.high ?? 0} time(s).`;
        break;
      }
      case 'pin_low': {
        const stats = simulation.pins?.[test.pin];
        passed = !!stats && stats.low > 0;
        detail = `Pin ${test.pin} went LOW ${stats?.low ?? 0} time(s).`;
        break;
      }
      case 'code_contains':
        passed = String(code || '').includes(expected);
        detail = passed ? `Source contained "${expected}".` : `Source did not contain "${expected}".`;
        break;
      case 'code_regex': {
        const re = safeRegex(expected);
        passed = !!re && re.test(String(code || ''));
        detail = passed ? `Source matched /${expected}/.` : `Source did not match /${expected}/.`;
        break;
      }
      default:
        detail = `Unknown test type "${type}".`;
    }

    return {
      id: test.id,
      name: test.name,
      type,
      weight: Number(test.weight) > 0 ? Number(test.weight) : 1,
      hidden: !!test.hidden,
      passed,
      detail
    };
  });

  const totalWeight = results.reduce((sum, r) => sum + r.weight, 0);
  const passedWeight = results.reduce((sum, r) => sum + (r.passed ? r.weight : 0), 0);
  const ratio = totalWeight ? passedWeight / totalWeight : 0;
  const score = Math.round(Number(maxScore) * ratio * 100) / 100;

  return {
    passed: results.length > 0 && results.every((r) => r.passed),
    score,
    maxScore: Number(maxScore),
    results,
    compileError: simulation.compileError || null,
    timedOut: !!simulation.timedOut,
    serialPreview: String(simulation.serial || '').slice(0, 4000),
    cycles: simulation.cycles || 0
  };
}
