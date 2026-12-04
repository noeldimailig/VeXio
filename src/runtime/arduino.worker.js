import JSCPP from 'jscpp';
import { ArduinoUno } from '../engine/ArduinoUno.js';
import { WaveformSampler } from '../engine/WaveformSampler.js';
import { buildArduinoHeaderBindings } from '../runtime/ArduinoBindings.js';
import { preprocessArduinoCpp, registerUserTypesInJSCPP } from '../runtime/CppPreprocessor.js';
import {
    registerWireHeader,
    registerSPIHeader,
    registerEEPROMHeader,
    registerServoHeader,
    registerLiquidCrystalHeader,
} from '../runtime/ArduinoLibraries.js';

let board = null;
const sampler = new WaveformSampler();
let stopRequested = false;
const analogInputs = new Float32Array(6).fill(0);

// Flush batched UI telemetry at ~60 FPS instead of flooding postMessage on every pin toggle
const pendingPinUpdates = new Map();
let serialOutBuffer = [];

function flushTelemetry() {
    if (!board) return;
    const ubrr = (board.bus.read(0xC5) << 8) | board.bus.read(0xC4); // UBRR0H:L
    const ucsr0b = board.bus.read(0xC1); // UCSR0B (TXEN0 = bit 3)
    const baudRate = (ucsr0b & 0x08) ? Math.round(16_000_000 / (16 * (ubrr + 1))) : 0;

    if (pendingPinUpdates.size > 0 || serialOutBuffer.length > 0 || baudRate > 0) {
        self.postMessage({
            type: 'TELEMETRY',
            totalCycles: board.totalCycles,
            baudRate,
            pins: Object.fromEntries(pendingPinUpdates),
            serialBytes: serialOutBuffer,
            pwmMetrics: {
                3: sampler.measureChannel(3),
                5: sampler.measureChannel(5),
                6: sampler.measureChannel(6),
                9: sampler.measureChannel(9),
                10: sampler.measureChannel(10),
                11: sampler.measureChannel(11),
            },
        });
        pendingPinUpdates.clear();
        serialOutBuffer = [];
    }
}

function createBoard() {
    sampler.reset();
    board = new ArduinoUno({
        onPinChange(pin, outputVolts, logicLevel) {
            sampler.recordDigitalEdge(pin, outputVolts, logicLevel, board.totalCycles);
            pendingPinUpdates.set(pin, { outputVolts, logicLevel });
        },
        onSerialByte(byte) {
            serialOutBuffer.push(byte);
        },
        getAnalogVoltage(channel) {
            return analogInputs[channel] ?? 0;
        },
        onBoardReboot(source) {
            self.postMessage({ type: 'REBOOT', source });
            stopRequested = true;
        },
    });
}

function compileSketch(inoCode) {
    createBoard();

    const { fullCpp, userTypes } = preprocessArduinoCpp(inoCode);
    const liveCpp = fullCpp.replace(
        /int main\(\)\s*\{[\s\S]*?\}/,
        `int main() {
      setup();
      while (1) {
        loop();
        __yield_loop();
      }
      return 0;
    }`
    );

    return JSCPP.run(liveCpp, '', {
        debug: true,
        includes: {
            'Arduino.h': {
                load: (rt) => {
                    buildArduinoHeaderBindings(rt, board, () => stopRequested);
                    registerUserTypesInJSCPP(rt, userTypes);
                },
            },
            'Wire.h': { load: (rt) => registerWireHeader(rt, board) },
            'SPI.h': { load: (rt) => registerSPIHeader(rt, board) },
            'EEPROM.h': { load: (rt) => registerEEPROMHeader(rt, board) },
            'Servo.h': { load: (rt) => registerServoHeader(rt, board) },
            'LiquidCrystal.h': { load: (rt) => registerLiquidCrystalHeader(rt, board) },
        },
    });
}

function compileOnly(inoCode) {
    stopRequested = false;
    try {
        compileSketch(inoCode);
        self.postMessage({ type: 'COMPILE_SUCCESS', mode: 'compile' });
    } catch (err) {
        self.postMessage({ type: 'COMPILE_ERROR', message: err.message });
    }
}

// Execute compiled C++ stepper in time-sliced chunks so Worker stays responsive
async function runSketch(inoCode) {
    stopRequested = false;
    try {
        const debuggerInstance = compileSketch(inoCode);

        self.postMessage({ type: 'COMPILE_SUCCESS', mode: 'run' });

        let lastWallTime = performance.now();

        while (!stopRequested) {
            for (let step = 0; step < 500; step++) {
                const done = debuggerInstance.next();
                board.stepCycles(4);
                if (done !== false || stopRequested) {
                    stopRequested = true;
                    break;
                }
            }

            const now = performance.now();
            if (now - lastWallTime >= 16) {
                flushTelemetry();
                lastWallTime = now;
                await new Promise((r) => setTimeout(r, 0));
            }
        }
    } catch (err) {
        self.postMessage({ type: 'COMPILE_ERROR', message: err.message });
    } finally {
        flushTelemetry();
    }
}

// Worker Message Router (Main UI Thread <-> Emulation Worker)
self.onmessage = (e) => {
    const msg = e.data;
    switch (msg.type) {
        case 'RUN':
            stopRequested = true;
            setTimeout(() => runSketch(msg.code), 10);
            break;
        case 'COMPILE':
            stopRequested = true;
            setTimeout(() => compileOnly(msg.code), 10);
            break;
        case 'STOP':
            stopRequested = true;
            break;
        case 'EXT_PIN_VOLTAGE':
            board?.gpio.setExternalVoltage(msg.pin, msg.volts);
            break;
        case 'EXT_ANALOG_VOLTAGE':
            analogInputs[msg.channel] = msg.volts;
            if (board) sampler.recordAnalogSample(msg.channel, msg.volts, board.totalCycles);
            break;
        case 'UI_INPUTS':
            if (msg.digital) {
                for (let p = 0; p < 14; p++) {
                    board?.gpio.setExternalVoltage(p, msg.digital[p]);
                }
            }
            if (msg.analog) {
                for (let ch = 0; ch < 6; ch++) {
                    analogInputs[ch] = msg.analog[ch];
                    if (board) sampler.recordAnalogSample(ch, msg.analog[ch], board.totalCycles);
                }
            }
            break;
        case 'SERIAL_RX':
            for (const ch of msg.text) board?.usart0.receiveByteFromHost(ch.charCodeAt(0));
            break;
        case 'GET_WAVEFORM':
            self.postMessage({
                type: 'WAVEFORM_DATA',
                pin: msg.pin,
                points: sampler.getDigitalWindow(msg.pin, msg.startCycle, msg.endCycle),
                metrics: sampler.measureChannel(msg.pin),
            });
            break;
    }
};