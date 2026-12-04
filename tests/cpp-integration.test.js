import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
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
    registerLiquidCrystalHeader,
} from '../src/runtime/ArduinoLibraries.js';

function runCppTest(inoCode, { maxSteps = 5000, setupDevices = null } = {}) {
    const sampler = new WaveformSampler();
    const serialBytes = [];
    const board = new ArduinoUno({
        onPinChange(pin, v, logic) {
            sampler.recordDigitalEdge(pin, v, logic, board.totalCycles);
        },
        onSerialByte(b) {
            serialBytes.push(b);
        },
        getAnalogVoltage() {
            return 3.3;
        },
    });

    setupDevices?.(board);

    const { fullCpp, userTypes } = preprocessArduinoCpp(inoCode);

    const dbg = JSCPP.run(fullCpp, '', {
        debug: true,
        includes: {
            'Arduino.h': {
                load: (rt) => {
                    buildArduinoHeaderBindings(rt, board);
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

    for (let i = 0; i < maxSteps; i++) {
        const done = dbg.next();
        board.stepCycles(4);
        if (done !== false) break;
    }

    return { board, sampler, serialText: String.fromCharCode(...serialBytes) };
}

describe('End-to-End C++ Compilation & Library Integration', () => {
    it('1. Compiles C++ pointers, structs, classes, Serial.println, and EEPROM.update', () => {
        const { board, serialText } = runCppTest(`
      #include <EEPROM.h>
      struct SensorCfg {
        int id;
        int threshold;
      };

      class Calibrator {
      public:
        int offset;
        void apply(SensorCfg* target, int base) {
          target->threshold = base + offset;
        }
      };

      void setup() {
        Serial.begin(9600);
        SensorCfg cfg = { 7, 100 };
        SensorCfg* ptr = &cfg;
        Calibrator cal = { 10 };
        cal.apply(ptr, 200);
        EEPROM.update(0, ptr->threshold);
        int saved = EEPROM.read(0);
        Serial.println(saved);
      }
      void loop() {}
    `);

        assert.equal(board.eeprom.storage[0], 210);
        assert.equal(serialText.trim(), '210');
    });

    it('2. Drives Servo.h 50Hz PWM pulse width on Pin 9 (90 degrees -> ~1.5ms)', () => {
        const { board, sampler } = runCppTest(`
      #include <Servo.h>
      Servo s;
      void setup() {
        s.attach(9);
        s.write(90);
        delay(60);
      }
      void loop() {}
    `, { maxSteps: 20_000 });

        const metrics = sampler.measureChannel(9, board.totalCycles);
        assert.ok(Math.abs(metrics.freqHz - 50.0) < 1.5, `Expected 50Hz servo signal, got ${metrics.freqHz}`);
        assert.ok(metrics.dutyPercent > 6.5 && metrics.dutyPercent < 8.5, `Unexpected duty: ${metrics.dutyPercent}%`);
    });

    it('3. Communicates over Wire.h (I2C) and SPI.h with virtual peripherals', () => {
        let i2cCaptured = [];
        let spiCaptured = [];

        const { serialText } = runCppTest(`
      #include <Wire.h>
      #include <SPI.h>
      void setup() {
        Serial.begin(9600);
        Wire.begin();
        Wire.beginTransmission(0x3C);
        Wire.write(0xAE);
        byte err = Wire.endTransmission();

        SPI.begin();
        digitalWrite(10, LOW);
        byte resp = SPI.transfer(0x42);
        digitalWrite(10, HIGH);

        Serial.print(err);
        Serial.print(":");
        Serial.println(resp);
      }
      void loop() {}
    `, {
            setupDevices(board) {
                board.twi.attachDevice(0x3C, {
                    onWriteByte(b) { i2cCaptured.push(b); return true; },
                });
                board.spi.attachDevice(10, (b) => { spiCaptured.push(b); return 0x77; });
            },
        });

        assert.deepEqual(i2cCaptured, [0xAE]);
        assert.deepEqual(spiCaptured, [0x42]);
        assert.equal(serialText.trim(), '0:119');
    });

    it('4. Drives LiquidCrystal.h 4-bit HD44780 nibble sequence on GPIO pins', () => {
        const { board } = runCppTest(`
      #include <LiquidCrystal.h>
      LiquidCrystal lcd(12, 11, 5, 4, 3, 2);
      void setup() {
        lcd.begin(16, 2);
        lcd.setCursor(0, 1);
        lcd.print("Hi");
      }
      void loop() {}
    `);

        assert.equal(board.digitalRead(12), 1);
        assert.equal(board.digitalRead(11), 0);
    });

    it('5. Reports genuine C++ syntax/type errors cleanly', () => {
        assert.throws(() => {
            runCppTest(`
        void setup() {
          int x = "not_an_int";
        }
        void loop() {}
      `);
        });
    });
});