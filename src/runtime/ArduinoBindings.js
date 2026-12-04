import { REG } from '../engine/ATmega328PBus.js';
import { VECTORS } from '../engine/ClockAndInterrupts.js';

/**
 * Registers the standard Arduino.h C++ API, constants, macros, and Serial object
 * into a JSCPP runtime instance backed by our 1-to-1 ATmega328P board model.
 *
 * @param {object} rt - JSCPP runtime instance
 * @param {import('../engine/ArduinoUno.js').ArduinoUno} board - ATmega328P board instance
 * @param {() => boolean} [shouldStop] - Optional cancellation predicate for long delay() loops
 */
export function buildArduinoHeaderBindings(rt, board, shouldStop = () => false) {
    // ---------------------------------------------------------------------------
    // 1. Standard Arduino Constants & Pin Aliases
    // ---------------------------------------------------------------------------
    const ulongType = rt.primitiveType('unsigned int') || rt.longTypeLiteral;
    const ucharType = rt.primitiveType('unsigned char') || rt.charTypeLiteral;
    const intConst = (name, value) => {
        rt.defVar(name, rt.intTypeLiteral, rt.val(rt.intTypeLiteral, value));
    };

    intConst('HIGH', 1);
    intConst('LOW', 0);

    intConst('INPUT', 0);
    intConst('OUTPUT', 1);
    intConst('INPUT_PULLUP', 2);

    intConst('LED_BUILTIN', 13);

    // Analog pin aliases (A0 = 14 .. A5 = 19)
    for (let i = 0; i < 6; i++) {
        intConst(`A${i}`, 14 + i);
    }

    // Interrupt trigger modes (EICRA ISC01:0 / ISC11:0 values)
    intConst('CHANGE', 1);
    intConst('FALLING', 2);
    intConst('RISING', 3);

    // Analog reference modes (ADMUX REFS1:0 values)
    intConst('DEFAULT', 1);  // AVCC (5.0V)
    intConst('INTERNAL', 3); // Internal 1.1V bandgap
    intConst('EXTERNAL', 0); // AREF pin

    // ---------------------------------------------------------------------------
    // 2. Digital & Analog I/O Functions
    // ---------------------------------------------------------------------------
    rt.regFunc((rt, _this, pin, mode) => {
        board.pinMode(pin.v, mode.v);
        board.stepCycles(32);
    }, 'global', 'pinMode', [rt.intTypeLiteral, rt.intTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, pin, val) => {
        board.digitalWrite(pin.v, val.v);
        board.stepCycles(48); // ~3 us real AVR digitalWrite() overhead
    }, 'global', 'digitalWrite', [rt.intTypeLiteral, rt.intTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, pin) => {
        board.stepCycles(48);
        return rt.val(rt.intTypeLiteral, board.digitalRead(pin.v));
    }, 'global', 'digitalRead', [rt.intTypeLiteral], rt.intTypeLiteral);

    rt.regFunc((rt, _this, pin, val) => {
        board.analogWrite(pin.v, val.v);
        board.stepCycles(64);
    }, 'global', 'analogWrite', [rt.intTypeLiteral, rt.intTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, pin) => {
        const result = board.analogRead(pin.v); // Advances real 104 us ADC conversion
        return rt.val(rt.intTypeLiteral, result);
    }, 'global', 'analogRead', [rt.intTypeLiteral], rt.intTypeLiteral);

    rt.regFunc((rt, _this, mode) => {
        const admux = board.bus.read(REG.ADMUX) & 0x3F;
        board.bus.write(REG.ADMUX, admux | ((mode.v & 0x03) << 6));
    }, 'global', 'analogReference', [rt.intTypeLiteral], rt.voidTypeLiteral);

    // ---------------------------------------------------------------------------
    // 3. Timekeeping & Delay Functions (16 MHz Cycle-Accurate)
    // ---------------------------------------------------------------------------
    rt.regFunc(
        (rt) => rt.val(ulongType, board.millis()),
        'global',
        'millis',
        [],
        ulongType
    );

    rt.regFunc(
        (rt) => rt.val(ulongType, board.micros()),
        'global',
        'micros',
        [],
        ulongType
    );

    rt.regFunc((rt, _this, ms) => {
        const targetCycles = board.totalCycles + ms.v * 16_000;
        while (board.totalCycles < targetCycles && !shouldStop()) {
            board.stepCycles(160); // Advance in 10 us steps so Timer0/PWM/ISR stay alive
        }
    }, 'global', 'delay', [ulongType], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, us) => {
        board.stepCycles(us.v * 16);
    }, 'global', 'delayMicroseconds', [ulongType], rt.voidTypeLiteral);

    // Cooperative loop yield hook called between loop() iterations
    rt.regFunc(() => {
        board.stepCycles(16);
    }, 'global', '__yield_loop', [], rt.voidTypeLiteral);

    // ---------------------------------------------------------------------------
    // 4. External Interrupts (attachInterrupt, detachInterrupt, sei/cli)
    // ---------------------------------------------------------------------------
    rt.regFunc(
        (rt, _this, pin) => rt.val(rt.intTypeLiteral, pin.v === 2 ? 0 : pin.v === 3 ? 1 : -1),
        'global',
        'digitalPinToInterrupt',
        [rt.intTypeLiteral],
        rt.intTypeLiteral
    );

    rt.regFunc((rt, _this, intNum, isrFn, mode) => {
        const idx = intNum.v;
        if (idx !== 0 && idx !== 1) return;

        // Set sense control bits in EICRA
        const shift = idx * 2;
        const eicra = board.bus.read(REG.EICRA) & ~(0x03 << shift);
        board.bus.write(REG.EICRA, eicra | ((mode.v & 0x03) << shift));

        // Attach JSCPP C++ function pointer as hardware ISR callback
        const vector = idx === 0 ? VECTORS.INT0 : VECTORS.INT1;
        board.interrupts.attachISR(vector, () => {
            if (isrFn?.v?.target) {
                isrFn.v.target(rt, null, []);
            }
        });

        // Enable INT0 or INT1 in EIMSK
        board.bus.write(REG.EIMSK, board.bus.read(REG.EIMSK) | (1 << idx));
    }, 'global', 'attachInterrupt', [rt.intTypeLiteral, '?', rt.intTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, intNum) => {
        const idx = intNum.v;
        if (idx !== 0 && idx !== 1) return;
        board.bus.write(REG.EIMSK, board.bus.read(REG.EIMSK) & ~(1 << idx));
        board.interrupts.attachISR(idx === 0 ? VECTORS.INT0 : VECTORS.INT1, null);
    }, 'global', 'detachInterrupt', [rt.intTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc(() => {
        board.bus.ram[REG.SREG] |= 0x80; // sei()
    }, 'global', 'interrupts', [], rt.voidTypeLiteral);

    rt.regFunc(() => {
        board.bus.ram[REG.SREG] &= ~0x80; // cli()
    }, 'global', 'noInterrupts', [], rt.voidTypeLiteral);

    // ---------------------------------------------------------------------------
    // 5. Tone Generation (Timer2 CTC Toggle) & Pulse Measurement
    // ---------------------------------------------------------------------------
    let activeTonePin = -1;

    rt.regFunc((rt, _this, pin, freqHz, durationMs = { v: 0 }) => {
        const p = pin.v;
        const f = Math.max(31, freqHz.v);
        board.pinMode(p, 1);
        activeTonePin = p;

        // Configure Timer2 CTC mode toggling at 2 * freqHz
        const halfPeriodCycles = Math.round(16_000_000 / (2 * f));
        let elapsed = 0;
        const maxCycles = durationMs.v > 0 ? durationMs.v * 16_000 : Infinity;

        board.interrupts.attachISR(VECTORS.TIMER2_COMPA, () => {
            if (activeTonePin !== p) return;
            board.digitalWrite(p, board.digitalRead(p) ? 0 : 1);
            elapsed += halfPeriodCycles;
            if (elapsed >= maxCycles) {
                board.digitalWrite(p, 0);
                activeTonePin = -1;
                board.bus.write(REG.TIMSK2, board.bus.read(REG.TIMSK2) & ~0x02);
            }
        });

        // Pick Timer2 prescaler so OCR2A fits in 8 bits (0..255)
        const prescalers = [
            { cs: 1, div: 1 }, { cs: 2, div: 8 }, { cs: 3, div: 32 },
            { cs: 4, div: 64 }, { cs: 5, div: 128 }, { cs: 6, div: 256 }, { cs: 7, div: 1024 },
        ];
        const chosen = prescalers.find((x) => Math.round(halfPeriodCycles / x.div) <= 255) || prescalers[6];
        const ocr2a = Math.min(255, Math.max(1, Math.round(halfPeriodCycles / chosen.div) - 1));

        board.bus.write(REG.TCCR2A, 0x02); // CTC mode (WGM21 = 1)
        board.bus.write(REG.TCCR2B, chosen.cs);
        board.bus.write(REG.OCR2A, ocr2a);
        board.bus.write(REG.TIMSK2, 0x02); // Enable OCIE2A interrupt
    }, 'global', 'tone', ['?'], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, pin) => {
        if (activeTonePin === pin.v) {
            activeTonePin = -1;
            board.bus.write(REG.TIMSK2, board.bus.read(REG.TIMSK2) & ~0x02);
            board.digitalWrite(pin.v, 0);
        }
    }, 'global', 'noTone', [rt.intTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, pin, state, timeoutUs = { v: 1_000_000 }) => {
        const p = pin.v;
        const target = state.v ? 1 : 0;
        const maxCycles = timeoutUs.v * 16;
        const startWait = board.totalCycles;

        // 1. Wait for any previous pulse to end
        while (board.digitalRead(p) === target && !shouldStop()) {
            if (board.totalCycles - startWait > maxCycles) return rt.val(ulongType, 0);
            board.stepCycles(16);
        }
        // 2. Wait for pulse to start
        while (board.digitalRead(p) !== target && !shouldStop()) {
            if (board.totalCycles - startWait > maxCycles) return rt.val(ulongType, 0);
            board.stepCycles(16);
        }
        // 3. Measure pulse width
        const pulseStart = board.totalCycles;
        while (board.digitalRead(p) === target && !shouldStop()) {
            if (board.totalCycles - startWait > maxCycles) return rt.val(ulongType, 0);
            board.stepCycles(16);
        }
        return rt.val(ulongType, Math.round((board.totalCycles - pulseStart) / 16));
    }, 'global', 'pulseIn', ['?'], ulongType);

    // ---------------------------------------------------------------------------
    // 6. Math, Random & Bit Manipulation Helpers
    // ---------------------------------------------------------------------------
    rt.regFunc(
        (rt, _this, x, inMin, inMax, outMin, outMax) =>
            rt.val(rt.longTypeLiteral, Math.trunc(((x.v - inMin.v) * (outMax.v - outMin.v)) / (inMax.v - inMin.v) + outMin.v)),
        'global',
        'map',
        [rt.longTypeLiteral, rt.longTypeLiteral, rt.longTypeLiteral, rt.longTypeLiteral, rt.longTypeLiteral],
        rt.longTypeLiteral
    );

    rt.regFunc(
        (rt, _this, x, a, b) => rt.val(rt.longTypeLiteral, Math.min(Math.max(x.v, a.v), b.v)),
        'global',
        'constrain',
        [rt.longTypeLiteral, rt.longTypeLiteral, rt.longTypeLiteral],
        rt.longTypeLiteral
    );

    rt.regFunc((rt, _this, max) => rt.val(rt.longTypeLiteral, Math.floor(Math.random() * max.v)),
        'global', 'random', [rt.longTypeLiteral], rt.longTypeLiteral);

    rt.regFunc((rt, _this, min, max) => rt.val(rt.longTypeLiteral, Math.floor(Math.random() * (max.v - min.v)) + min.v),
        'global', 'random', [rt.longTypeLiteral, rt.longTypeLiteral], rt.longTypeLiteral);

    rt.regFunc(() => { }, 'global', 'randomSeed', [ulongType], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, val, bit) => rt.val(rt.intTypeLiteral, (val.v >> bit.v) & 1),
        'global', 'bitRead', [ulongType, rt.intTypeLiteral], rt.intTypeLiteral);

    rt.regFunc((rt, _this, val, bit) => rt.val(ulongType, val.v | (1 << bit.v)),
        'global', 'bitSet', [ulongType, rt.intTypeLiteral], ulongType);

    rt.regFunc((rt, _this, val, bit) => rt.val(ulongType, val.v & ~(1 << bit.v)),
        'global', 'bitClear', [ulongType, rt.intTypeLiteral], ulongType);

    // ---------------------------------------------------------------------------
    // 7. HardwareSerial (Serial.begin / print / println / write / available / read)
    // ---------------------------------------------------------------------------
    const serialClass = rt.newClass('HardwareSerial', []);

    const transmitString = (str) => {
        for (let i = 0; i < str.length; i++) {
            board.bus.write(REG.UDR0, str.charCodeAt(i) & 0xFF);
            board.stepCycles(160);
        }
    };

    const formatArg = (arg) => {
        if (!arg) return '';
        if (arg.t?.ptrType) return rt.getStringFromCharArray(arg);
        if (arg.t?.name === 'char') return String.fromCharCode(arg.v);
        if (arg.t?.name === 'float' || arg.t?.name === 'double') return Number(arg.v).toFixed(2);
        return String(arg.v);
    };

    rt.regFunc((rt, _this, baud) => {
        const ubrr = Math.max(0, Math.round(16_000_000 / (16 * baud.v)) - 1);
        board.bus.write(REG.UBRR0H, (ubrr >> 8) & 0xFF);
        board.bus.write(REG.UBRR0L, ubrr & 0xFF);
        board.bus.write(REG.UCSR0B, 0x18); // Enable RXEN0 + TXEN0
    }, serialClass, 'begin', [rt.longTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, byteVal) => {
        board.bus.write(REG.UDR0, byteVal.v & 0xFF);
        board.stepCycles(160);
        return rt.val(rt.intTypeLiteral, 1);
    }, serialClass, 'write', [rt.intTypeLiteral], rt.intTypeLiteral);

    rt.regFunc((rt, _this, arg, baseOrDecimals) => {
        let text;
        if (baseOrDecimals !== undefined && typeof arg.v === 'number') {
            if (arg.t?.name === 'float' || arg.t?.name === 'double') {
                text = Number(arg.v).toFixed(baseOrDecimals.v);
            } else {
                text = Math.trunc(arg.v).toString(baseOrDecimals.v).toUpperCase();
            }
        } else {
            text = formatArg(arg);
        }
        transmitString(text);
        return rt.val(rt.intTypeLiteral, text.length);
    }, serialClass, 'print', ['?'], rt.intTypeLiteral);

    rt.regFunc((rt, _this, arg, baseOrDecimals) => {
        let text = '';
        if (arg !== undefined) {
            if (baseOrDecimals !== undefined && typeof arg.v === 'number') {
                if (arg.t?.name === 'float' || arg.t?.name === 'double') {
                    text = Number(arg.v).toFixed(baseOrDecimals.v);
                } else {
                    text = Math.trunc(arg.v).toString(baseOrDecimals.v).toUpperCase();
                }
            } else {
                text = formatArg(arg);
            }
        }
        transmitString(`${text}\r\n`);
        return rt.val(rt.intTypeLiteral, text.length + 2);
    }, serialClass, 'println', ['?'], rt.intTypeLiteral);

    rt.regFunc(
        (rt) => rt.val(rt.intTypeLiteral, board.usart0.rxQueue.length),
        serialClass,
        'available',
        [],
        rt.intTypeLiteral
    );

    rt.regFunc(
        (rt) => rt.val(rt.intTypeLiteral, board.usart0.rxQueue.length ? board.bus.read(REG.UDR0) : -1),
        serialClass,
        'read',
        [],
        rt.intTypeLiteral
    );

    rt.regFunc(
        (rt) => rt.val(rt.intTypeLiteral, board.usart0.rxQueue.length ? board.usart0.rxQueue[0] : -1),
        serialClass,
        'peek',
        [],
        rt.intTypeLiteral
    );

    rt.regFunc(() => { }, serialClass, 'flush', [], rt.voidTypeLiteral);

    rt.defVar('Serial', serialClass, rt.val(serialClass, { members: {} }));
}