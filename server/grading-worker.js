import { parentPort, workerData } from 'node:worker_threads';
import JSCPP from 'jscpp';
import { ArduinoUno } from '../src/engine/ArduinoUno.js';
import { WaveformSampler } from '../src/engine/WaveformSampler.js';
import { buildArduinoHeaderBindings } from '../src/runtime/ArduinoBindings.js';
import { preprocessArduinoCpp, registerUserTypesInJSCPP } from '../src/runtime/CppPreprocessor.js';
import {
  registerWireHeader,
  registerSPIHeader,
  registerEEPROMHeader,
  registerServoHeader,
  registerLiquidCrystalHeader
} from '../src/runtime/ArduinoLibraries.js';

const { code = '', maxCycles = 4_000_000, maxWallMs = 4_000, analogDefaults = {} } = workerData || {};
const serialBytes = [];
const pinStats = new Map();
const analogInputs = new Float32Array(6).fill(0);
for (const [channel, volts] of Object.entries(analogDefaults)) {
  const index = Number(channel);
  if (index >= 0 && index < 6 && Number.isFinite(Number(volts))) analogInputs[index] = Number(volts);
}

const startedAt = Date.now();
const sampler = new WaveformSampler();
let board = null;
let stopRequested = false;

function pinEntry(pin) {
  if (!pinStats.has(pin)) {
    pinStats.set(pin, { pin, high: 0, low: 0, toggles: 0, last: null, pwm: [] });
  }
  return pinStats.get(pin);
}

function stopNow() {
  if (stopRequested) return true;
  if (Date.now() - startedAt > maxWallMs) {
    stopRequested = true;
    return true;
  }
  if (board && board.totalCycles > maxCycles) {
    stopRequested = true;
    return true;
  }
  return false;
}

function createBoard() {
  sampler.reset();
  board = new ArduinoUno({
    onPinChange(pin, outputVolts, logicLevel) {
      sampler.recordDigitalEdge(pin, outputVolts, logicLevel, board.totalCycles);
      const entry = pinEntry(pin);
      if (logicLevel) entry.high += 1;
      else entry.low += 1;
      if (entry.last != null && entry.last !== logicLevel) entry.toggles += 1;
      entry.last = logicLevel;
    },
    onSerialByte(byte) {
      if (serialBytes.length < 200_000) serialBytes.push(byte);
    },
    getAnalogVoltage(channel) {
      return analogInputs[channel] ?? 0;
    },
    onBoardReboot() {
      stopRequested = true;
    }
  });
}

function buildProgram() {
  const { fullCpp } = preprocessArduinoCpp(code);
  return fullCpp.replace(
    /int main\(\)\s*\{[\s\S]*?\}/,
    `int main() {
      setup();
      while (1) {
        loop();
      }
      return 0;
    }`
  );
}

function run() {
  createBoard();
  const { userTypes } = preprocessArduinoCpp(code);
  const program = buildProgram();

  const debuggerInstance = JSCPP.run(program, '', {
    debug: true,
    includes: {
      'Arduino.h': {
        load: (rt) => {
          buildArduinoHeaderBindings(rt, board, stopNow);
          registerUserTypesInJSCPP(rt, userTypes);
        }
      },
      'Wire.h': { load: (rt) => registerWireHeader(rt, board) },
      'SPI.h': { load: (rt) => registerSPIHeader(rt, board) },
      'EEPROM.h': { load: (rt) => registerEEPROMHeader(rt, board) },
      'Servo.h': { load: (rt) => registerServoHeader(rt, board) },
      'LiquidCrystal.h': { load: (rt) => registerLiquidCrystalHeader(rt, board) }
    }
  });

  let steps = 0;
  while (!stopRequested && steps < 2_000_000) {
    const done = debuggerInstance.next();
    board.stepCycles(4);
    steps += 1;
    if (done !== false || stopNow()) break;
  }

  const pwmMetrics = {};
  for (const pin of [3, 5, 6, 9, 10, 11]) {
    pwmMetrics[pin] = sampler.measureChannel(pin);
  }

  return {
    ok: true,
    serial: String.fromCharCode(...serialBytes),
    pins: Object.fromEntries(pinStats),
    pwmMetrics,
    cycles: board.totalCycles,
    millis: board.millis(),
    wallMs: Date.now() - startedAt,
    timedOut: stopRequested
  };
}

try {
  const result = run();
  parentPort.postMessage({ type: 'RESULT', result });
} catch (error) {
  parentPort.postMessage({
    type: 'RESULT',
    result: {
      ok: false,
      compileError: error && error.message ? error.message : String(error),
      serial: '',
      pins: {},
      pwmMetrics: {},
      cycles: 0,
      wallMs: Date.now() - startedAt
    }
  });
}
