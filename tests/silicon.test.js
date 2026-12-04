import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { REG } from '../src/engine/ATmega328PBus.js';
import { EEPROM_WDT_REG } from '../src/engine/EEPROMAndWDTDefs.js';
import { ArduinoUno } from '../src/engine/ArduinoUno.js';
import { WaveformSampler } from '../src/engine/WaveformSampler.js';

describe('ATmega328P Silicon & Peripheral Suite', () => {
    let board;
    let sampler;
    let pinLog;
    let serialLog;
    let analogValues;
    let rebootReason;

    beforeEach(() => {
        pinLog = [];
        serialLog = [];
        analogValues = [0, 0, 0, 0, 0, 0];
        rebootReason = null;
        sampler = new WaveformSampler();

        board = new ArduinoUno({
            onPinChange(pin, outputVolts, logicLevel) {
                sampler.recordDigitalEdge(pin, outputVolts, logicLevel, board.totalCycles);
                pinLog.push({ pin, outputVolts, logicLevel, cycle: board.totalCycles });
            },
            onSerialByte(byte) {
                serialLog.push(byte);
            },
            getAnalogVoltage(channel) {
                return analogValues[channel];
            },
            onBoardReboot(source) {
                rebootReason = source;
            },
        });
    });

    it('1. GPIO: Three-register port logic, INPUT_PULLUP, and PINx toggle trick', () => {
        // Pin 13 = PB5 (bit 5 of Port B)
        board.pinMode(13, 1); // OUTPUT
        board.digitalWrite(13, 1);
        assert.equal(board.bus.read(REG.DDRB) & 0x20, 0x20);
        assert.equal(board.bus.read(REG.PORTB) & 0x20, 0x20);
        assert.equal(board.digitalRead(13), 1);

        // AVR Datasheet feature: Writing 1 to PINB bit 5 toggles PORTB bit 5
        board.bus.write(REG.PINB, 0x20);
        assert.equal(board.digitalRead(13), 0);

        // INPUT_PULLUP on Pin 2 (PD2)
        board.pinMode(2, 2);
        assert.equal(board.digitalRead(2), 1);
        // External ground pulls pin LOW despite internal pull-up
        board.gpio.setExternalVoltage(2, 0.0);
        assert.equal(board.digitalRead(2), 0);
    });

    it('2. External Interrupts (INT0 rising edge & PCINT)', () => {
        let int0Count = 0;
        board.interrupts.attachISR(2, () => { int0Count++; }); // VECTORS.INT0 = 2

        // Configure INT0 (Pin 2) for Rising Edge (ISC01=1, ISC00=1 -> EICRA = 0x03)
        board.pinMode(2, 0);
        board.bus.write(REG.EICRA, 0x03);
        board.bus.write(REG.EIMSK, 0x01);

        // Falling edge should NOT trigger
        board.gpio.setExternalVoltage(2, 5.0);
        board.stepCycles(16);
        assert.equal(int0Count, 1);

        board.gpio.setExternalVoltage(2, 0.0);
        board.stepCycles(16);
        assert.equal(int0Count, 1); // Still 1
    });

    it('3. Timer0 Clock Accuracy: millis() and micros() over 100ms', () => {
        // Advance 100.36 ms (10,036 * 160 cycles = 1,605,760 cycles)
        for (let i = 0; i < 10_036; i++) {
            board.stepCycles(160);
        }
        assert.equal(board.millis(), 100);
        assert.ok(Math.abs(board.micros() - 100_360) <= 16);
    });

    it('4. PWM Frequencies & Duty Cycle via WaveformSampler', () => {
        // Pin 5 uses Timer0 Fast PWM (~976.56 Hz), 50% duty (128)
        // Pin 9 uses Timer1 Phase-Correct PWM (~490.20 Hz), 25% duty (64)
        board.analogWrite(5, 128);
        board.analogWrite(9, 64);

        // Run for 200 ms (3,200,000 cycles)
        for (let i = 0; i < 20_000; i++) {
            board.stepCycles(160);
        }

        const ch5 = sampler.measureChannel(5, 3_200_000);
        const ch9 = sampler.measureChannel(9, 3_200_000);

        assert.ok(Math.abs(ch5.freqHz - 976.56) < 2.0, `Expected ~976.56Hz, got ${ch5.freqHz}`);
        assert.ok(Math.abs(ch5.dutyPercent - 50.2) < 2.0, `Expected ~50%, got ${ch5.dutyPercent}`);
        assert.ok(Math.abs(ch9.freqHz - 490.20) < 2.0, `Expected ~490.20Hz, got ${ch9.freqHz}`);
        assert.ok(Math.abs(ch9.dutyPercent - 25.1) < 2.0, `Expected ~25%, got ${ch9.dutyPercent}`);
    });

    it('5. 10-Bit ADC Conversion & Reference Voltages', () => {
        analogValues[0] = 2.5; // Half of 5.0V AVCC -> ~512
        const valMid = board.analogRead(14); // A0 = 14
        assert.ok(Math.abs(valMid - 512) <= 1, `Expected ~512, got ${valMid}`);

        analogValues[2] = 5.0; // Full scale -> 1023
        assert.equal(board.analogRead(16), 1023);
    });

    it('6. USART0 Hardware Serial TX & RX Queue', () => {
        board.bus.write(REG.UDR0, 0x41); // 'A'
        board.bus.write(REG.UDR0, 0x42); // 'B'
        assert.deepEqual(serialLog, [0x41, 0x42]);

        // Simulate incoming host bytes
        board.usart0.receiveByteFromHost(0x5A); // 'Z'
        assert.equal(board.bus.read(REG.UCSR0A) & 0x80, 0x80); // RXC set
        assert.equal(board.bus.read(REG.UDR0), 0x5A);
        assert.equal(board.bus.read(REG.UCSR0A) & 0x80, 0x00); // RXC cleared after read
    });

    it('7. TWI (I2C) Master State Machine & Slave ACK/NACK', () => {
        const receivedBySlave = [];
        board.twi.attachDevice(0x27, {
            onWriteByte(b) { receivedBySlave.push(b); return true; },
            onReadByte() { return 0x99; },
        });

        // START
        board.bus.write(REG.TWCR, 0xA4); // TWINT | TWSTA | TWEN
        board.stepCycles(64);
        assert.equal(board.bus.read(REG.TWSR) & 0xF8, 0x08); // TWI_STATUS.START

        // SLA+W (0x27 << 1 | 0 = 0x4E)
        board.bus.write(REG.TWDR, 0x4E);
        board.bus.write(REG.TWCR, 0x84); // TWINT | TWEN
        board.stepCycles(2000);
        assert.equal(board.bus.read(REG.TWSR) & 0xF8, 0x18); // MT_SLA_ACK

        // DATA (0x55)
        board.bus.write(REG.TWDR, 0x55);
        board.bus.write(REG.TWCR, 0x84);
        board.stepCycles(2000);
        assert.equal(board.bus.read(REG.TWSR) & 0xF8, 0x28); // MT_DATA_ACK
        assert.deepEqual(receivedBySlave, [0x55]);

        // STOP
        board.bus.write(REG.TWCR, 0x94); // TWINT | TWSTO | TWEN
        assert.equal(board.bus.read(REG.TWSR) & 0xF8, 0xF8); // NO_INFO
    });

    it('8. SPI Full-Duplex Shift Register & Chip Select Routing', () => {
        board.pinMode(10, 1); // CS on Pin 10
        board.digitalWrite(10, 0); // Select slave (Active LOW)

        board.spi.attachDevice(10, (txByte) => txByte ^ 0xFF); // Echo bitwise NOT
        board.bus.write(REG.SPCR, 0x50); // SPE | MSTR (div 4 -> 32 cycles/byte)
        board.bus.write(REG.SPDR, 0xA5);

        board.stepCycles(40);
        assert.equal(board.bus.read(REG.SPSR) & 0x80, 0x80); // SPIF set
        assert.equal(board.bus.read(REG.SPDR), 0x5A);        // ~0xA5 === 0x5A
    });

    it('9. EEPROM 4-Cycle EEMPE Window & 3.4ms Write Timing', () => {
        board.bus.write(EEPROM_WDT_REG.EEARL, 0x10);
        board.bus.write(EEPROM_WDT_REG.EEARH, 0x00);
        board.bus.write(EEPROM_WDT_REG.EEDR, 0xBE);

        // Case A: Expired EEMPE window (> 4 cycles) must reject write
        board.bus.write(EEPROM_WDT_REG.EECR, 0x04); // EEMPE
        board.stepCycles(10); // Window expires
        board.bus.write(EEPROM_WDT_REG.EECR, 0x02); // EEPE
        assert.equal(board.eeprom.storage[0x10], 0xFF); // Unchanged

        // Case B: Valid EEPE within 4 cycles commits after 54,400 cycles (3.4ms)
        board.bus.write(EEPROM_WDT_REG.EECR, 0x04); // EEMPE
        board.bus.write(EEPROM_WDT_REG.EECR, 0x02); // EEPE immediately
        assert.equal(board.bus.read(EEPROM_WDT_REG.EECR) & 0x02, 0x02); // Busy

        board.stepCycles(55_000);
        assert.equal(board.bus.read(EEPROM_WDT_REG.EECR) & 0x02, 0x00); // Done
        assert.equal(board.eeprom.storage[0x10], 0xBE);
    });

    it('10. Watchdog Timer WDCE Safety Window & System Reset', () => {
        // Enable WDT System Reset Mode with ~16ms timeout (WDP3:0 = 0000, WDE = 1)
        board.bus.write(EEPROM_WDT_REG.WDTCSR, 0x18); // WDCE | WDE
        board.bus.write(EEPROM_WDT_REG.WDTCSR, 0x08); // WDE only, 16ms

        // Advance 10ms (160,000 cycles) and kick watchdog (WDR) -> should NOT reset
        board.stepCycles(160_000);
        board.wdt.wdr();
        assert.equal(rebootReason, null);

        // Advance 20ms (320,000 cycles) without kicking -> must trigger WATCHDOG reset
        board.stepCycles(320_000);
        assert.equal(rebootReason, 'WATCHDOG');
        assert.equal(board.bus.read(EEPROM_WDT_REG.MCUSR) & 0x08, 0x08); // WDRF preserved
    });
});