import JSCPP from 'jscpp';
import { ArduinoUno } from '../engine/ArduinoUno.js';
import { WaveformSampler } from '../engine/WaveformSampler.js';
import { buildArduinoHeaderBindings } from './ArduinoBindings.js';
import { preprocessArduinoCpp, registerUserTypesInJSCPP } from './CppPreprocessor.js';
import {
    registerWireHeader,
    registerSPIHeader,
    registerEEPROMHeader,
    registerServoHeader,
    registerLiquidCrystalHeader,
} from './ArduinoLibraries.js';

let board = null;
const sampler = new WaveformSampler();
let stopRequested = false;
const analogInputs = new Float32Array(6).fill(0);

// Flush batched UI telemetry at ~60 FPS instead of flooding postMessage on every pin toggle
const pendingPinUpdates = new Map();
let serialOutBuffer = [];

function flushTelemetry() {
    if (!board) return;
    if (pendingPinUpdates.size > 0 || serialOutBuffer.length > 0) {
        self.postMessage({
            type: 'TELEMETRY',
            totalCycles: board.totalCycles,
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

// Execute compiled C++ stepper in time-sliced chunks so Worker stays responsive
async function runSketch(inoCode) {
    createBoard();
    stopRequested = false;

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

    try {
        const debuggerInstance = JSCPP.run(liveCpp, '', {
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

        self.postMessage({ type: 'COMPILE_SUCCESS' });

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