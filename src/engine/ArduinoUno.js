import { MemoryBus, REG } from './ATmega328PBus.js';
import { InterruptController, VECTORS } from './ClockAndInterrupts.js';
import { GPIOController } from './GPIOController.js';
import { Timer8Bit, Timer16Bit } from './Timers.js';
import { ADCPeripheral, USART0Peripheral } from './Peripherals.js';
import { TWIPeripheral } from './TWIPeripheral.js';
import { SPIPeripheral } from './SPIPeripheral.js';
import { EEPROMPeripheral } from './EEPROMPeripheral.js';
import { WatchdogTimer } from './WatchdogTimer.js';

export class ArduinoUno {
    constructor({
        onPinChange,
        onSerialByte,
        getAnalogVoltage,
        savedEepromBytes = null,
        onEepromSave = null,
        onBoardReboot = null,
    }) {
        this.F_CPU = 16_000_000; // 16 MHz
        this.totalCycles = 0;
        this.onBoardReboot = onBoardReboot;

        this.bus = new MemoryBus();
        this.interrupts = new InterruptController(this.bus);
        this.gpio = new GPIOController(this.bus, this.interrupts, onPinChange);

        this.timer0 = new Timer8Bit(this.bus, this.interrupts, this.gpio, {
            tccra: REG.TCCR0A, tccrb: REG.TCCR0B, tcnt: REG.TCNT0,
            ocra: REG.OCR0A, ocrb: REG.OCR0B, timsk: REG.TIMSK0, tifr: REG.TIFR0,
            pinA: 6, pinB: 5, vecA: VECTORS.TIMER0_COMPA, vecB: VECTORS.TIMER0_COMPB, vecOvf: VECTORS.TIMER0_OVF,
        });
        this.timer1 = new Timer16Bit(this.bus, this.interrupts, this.gpio);
        this.timer2 = new Timer8Bit(this.bus, this.interrupts, this.gpio, {
            tccra: REG.TCCR2A, tccrb: REG.TCCR2B, tcnt: REG.TCNT2,
            ocra: REG.OCR2A, ocrb: REG.OCR2B, timsk: REG.TIMSK2, tifr: REG.TIFR2,
            pinA: 11, pinB: 3, vecA: VECTORS.TIMER2_COMPA, vecB: VECTORS.TIMER2_COMPB, vecOvf: VECTORS.TIMER2_OVF,
            isTimer2: true,
        });

        this.adc = new ADCPeripheral(this.bus, this.interrupts, getAnalogVoltage);
        this.usart0 = new USART0Peripheral(this.bus, this.interrupts, onSerialByte);
        this.twi = new TWIPeripheral(this.bus, this.interrupts, this.gpio);
        this.spi = new SPIPeripheral(this.bus, this.interrupts, this.gpio);

        this.eeprom = new EEPROMPeripheral(
            this.bus,
            this.interrupts,
            savedEepromBytes,
            (bytes) => onEepromSave?.(bytes)
        );

        this.wdt = new WatchdogTimer(this.bus, this.interrupts, () => {
            this.hardwareReset('WATCHDOG');
        });

        // Authentic Arduino wiring.c Timer0 Overflow ISR state
        this._timer0Millis = 0;
        this._timer0Fract = 0;
        this._timer0OverflowCount = 0;

        this._bootArduinoCore();
    }

    // Exact replica of Arduino AVR Core init() in wiring.c
    _bootArduinoCore() {
        this.bus.ram[REG.SREG] |= 0x80; // sei()

        // Timer0: Fast PWM, Prescaler = 64 (16MHz / 64 / 256 = 976.5625 Hz = 1.024ms per overflow)
        this.bus.write(REG.TCCR0A, 0x03);
        this.bus.write(REG.TCCR0B, 0x03);
        this.bus.write(REG.TIMSK0, 0x01); // Enable TOIE0 overflow interrupt

        // Exact Arduino wiring.c ISR(TIMER0_OVF_vect) math (1024us = 1ms + 24us remainder)
        this.interrupts.attachISR(VECTORS.TIMER0_OVF, () => {
            let m = this._timer0Millis + 1;
            let f = this._timer0Fract + 3; // 24 >> 3 = 3
            if (f >= 125) {                // 1000 >> 3 = 125
                f -= 125;
                m += 1;
            }
            this._timer0Millis = m;
            this._timer0Fract = f;
            this._timer0OverflowCount++;
        });

        // Timer1 & Timer2: Phase-Correct PWM, Prescaler = 64 (490 Hz default PWM)
        this.bus.write(REG.TCCR1A, 0x01);
        this.bus.write(REG.TCCR1B, 0x03);
        this.bus.write(REG.TCCR2A, 0x01);
        this.bus.write(REG.TCCR2B, 0x04);

        // ADC: Prescaler = 128 (125 kHz ADC clock) + Enable ADC
        this.bus.write(REG.ADCSRA, 0x87);
    }

    // Advance hardware by N CPU clock cycles (16 cycles = 1 microsecond)
    stepCycles(cycles = 16) {
        this.totalCycles += cycles;
        this.timer0.tick(cycles);
        this.timer1.tick(cycles);
        this.timer2.tick(cycles);
        this.adc.tick(cycles);
        this.twi.tick(cycles);
        this.spi.tick(cycles);
        this.eeprom.tick(cycles);
        this.wdt.tick(cycles);
        this.interrupts.serviceNext();
    }

    // --- Standard Arduino C++ API Bindings (Built purely on the registers above) ---

    millis() {
        return this._timer0Millis;
    }

    micros() {
        // Exact wiring.c micros() formula: ((overflows << 8) + TCNT0) * (64 / 16)
        return ((this._timer0OverflowCount << 8) + this.bus.read(REG.TCNT0)) * 4;
    }

    pinMode(pin, mode) {
        const bit = pin < 8 ? pin : pin < 14 ? pin - 8 : pin - 14;
        const ddr = pin < 8 ? REG.DDRD : pin < 14 ? REG.DDRB : REG.DDRC;
        const port = pin < 8 ? REG.PORTD : pin < 14 ? REG.PORTB : REG.PORTC;

        if (mode === 1) { // OUTPUT
            this.bus.write(ddr, this.bus.read(ddr) | (1 << bit));
        } else {          // INPUT (0) or INPUT_PULLUP (2)
            this.bus.write(ddr, this.bus.read(ddr) & ~(1 << bit));
            if (mode === 2) this.bus.write(port, this.bus.read(port) | (1 << bit));
            else this.bus.write(port, this.bus.read(port) & ~(1 << bit));
        }
    }

    digitalWrite(pin, val) {
        // Real Arduino core turns off PWM on that pin before setting digital level
        this.gpio.setTimerOverride(pin, null);
        const bit = pin < 8 ? pin : pin < 14 ? pin - 8 : pin - 14;
        const port = pin < 8 ? REG.PORTD : pin < 14 ? REG.PORTB : REG.PORTC;
        this.bus.write(port, val ? (this.bus.read(port) | (1 << bit)) : (this.bus.read(port) & ~(1 << bit)));
    }

    digitalRead(pin) {
        const bit = pin < 8 ? pin : pin < 14 ? pin - 8 : pin - 14;
        const pinReg = pin < 8 ? REG.PIND : pin < 14 ? REG.PINB : REG.PINC;
        return (this.bus.read(pinReg) >> bit) & 1;
    }

    analogWrite(pin, dutyCycle) {
        this.pinMode(pin, 1);
        if (dutyCycle <= 0) return this.digitalWrite(pin, 0);
        if (dutyCycle >= 255) return this.digitalWrite(pin, 1);

        const map = {
            3: [REG.TCCR2A, 0x20, REG.OCR2B],
            5: [REG.TCCR0A, 0x20, REG.OCR0B],
            6: [REG.TCCR0A, 0x80, REG.OCR0A],
            9: [REG.TCCR1A, 0x80, REG.OCR1AL],
            10: [REG.TCCR1A, 0x20, REG.OCR1BL],
            11: [REG.TCCR2A, 0x80, REG.OCR2A],
        };
        const cfg = map[pin];
        if (!cfg) return this.digitalWrite(pin, dutyCycle >= 128 ? 1 : 0);

        this.bus.write(cfg[0], this.bus.read(cfg[0]) | cfg[1]); // Set COMnx1 non-inverting PWM
        this.bus.write(cfg[2], dutyCycle & 0xFF);
    }

    analogRead(pin) {
        const channel = pin >= 14 ? pin - 14 : pin;
        this.bus.write(REG.ADMUX, (this.bus.read(REG.ADMUX) & 0xF0) | (channel & 0x07));
        this.bus.write(REG.ADCSRA, this.bus.read(REG.ADCSRA) | 0x40); // Set ADSC start bit
        while (this.bus.read(REG.ADCSRA) & 0x40) {
            this.stepCycles(16); // Advance real 104us conversion time
        }
        return this.bus.read16(REG.ADCL, REG.ADCH);
    }

    hardwareReset(source = 'EXTERNAL') {
        const preservedMcusr = this.bus.ram[0x54];
        const preservedWdtcsr = this.bus.ram[0x60];

        this.bus.ram.fill(0);
        this.interrupts.pending.clear();

        if (source === 'WATCHDOG') {
            this.bus.ram[0x54] = preservedMcusr;
            this.bus.ram[0x60] = preservedWdtcsr;
        } else {
            this.bus.ram[0x54] = 0x02; // EXTRF (External Reset Flag)
        }

        this._timer0Millis = 0;
        this._timer0Fract = 0;
        this._timer0OverflowCount = 0;
        this._bootArduinoCore();
        this.onBoardReboot?.(source);
    }
}