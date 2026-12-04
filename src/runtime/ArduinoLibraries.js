// TWI Register Addresses & Bits
const TWBR = 0xB8, TWSR = 0xB9, TWDR = 0xBB, TWCR = 0xBC;
const TWINT = 0x80, TWEA = 0x40, TWSTA = 0x20, TWSTO = 0x10, TWEN = 0x04;

function waitForTWINT(board) {
    let guard = 0;
    while ((board.bus.read(TWCR) & TWINT) === 0 && guard++ < 5000) {
        board.stepCycles(16);
    }
}

export function registerWireHeader(rt, board) {
    const wireClass = rt.newClass('TwoWire', []);
    let txAddress = 0;
    let txBuffer = [];
    let rxBuffer = [];
    let rxIndex = 0;

    rt.regFunc(() => {
        // Enable TWI + 100kHz default SCL (TWBR = 72 @ 16MHz)
        board.bus.write(TWSR, 0x00);
        board.bus.write(TWBR, 72);
        board.bus.write(TWCR, TWEN | TWEA);
    }, wireClass, 'begin', [], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, clockHz) => {
        const twbr = Math.max(0, Math.floor((16_000_000 / clockHz.v - 16) / 2));
        board.bus.write(TWBR, twbr);
    }, wireClass, 'setClock', [rt.longTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, addr) => {
        txAddress = addr.v & 0x7F;
        txBuffer = [];
    }, wireClass, 'beginTransmission', [rt.intTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, byteVal) => {
        if (txBuffer.length < 32) txBuffer.push(byteVal.v & 0xFF);
        return rt.val(rt.intTypeLiteral, 1);
    }, wireClass, 'write', [rt.intTypeLiteral], rt.intTypeLiteral);

    rt.regFunc((rt, _this, sendStop = { v: 1 }) => {
        // 1. Transmit START
        board.bus.write(TWCR, TWINT | TWSTA | TWEN);
        waitForTWINT(board);

        // 2. Transmit SLA+W
        board.bus.write(TWDR, (txAddress << 1) | 0);
        board.bus.write(TWCR, TWINT | TWEN);
        waitForTWINT(board);
        if ((board.bus.read(TWSR) & 0xF8) !== 0x18) { // MT_SLA_ACK
            board.bus.write(TWCR, TWINT | TWSTO | TWEN);
            return rt.val(rt.intTypeLiteral, 2); // Error 2: NACK on address
        }

        // 3. Transmit Data Bytes
        for (const b of txBuffer) {
            board.bus.write(TWDR, b);
            board.bus.write(TWCR, TWINT | TWEN);
            waitForTWINT(board);
            if ((board.bus.read(TWSR) & 0xF8) !== 0x28) { // MT_DATA_ACK
                board.bus.write(TWCR, TWINT | TWSTO | TWEN);
                return rt.val(rt.intTypeLiteral, 3); // Error 3: NACK on data
            }
        }

        // 4. Transmit STOP (or hold bus for repeated start)
        if (sendStop.v) {
            board.bus.write(TWCR, TWINT | TWSTO | TWEN);
        }
        return rt.val(rt.intTypeLiteral, 0); // 0 = Success
    }, wireClass, 'endTransmission', ['?'], rt.intTypeLiteral);

    rt.regFunc((rt, _this, addr, quantity) => {
        const count = Math.min(32, quantity.v);
        rxBuffer = [];
        rxIndex = 0;

        // 1. START + SLA+R
        board.bus.write(TWCR, TWINT | TWSTA | TWEN);
        waitForTWINT(board);
        board.bus.write(TWDR, ((addr.v & 0x7F) << 1) | 1);
        board.bus.write(TWCR, TWINT | TWEN);
        waitForTWINT(board);

        if ((board.bus.read(TWSR) & 0xF8) !== 0x40) { // MR_SLA_ACK
            board.bus.write(TWCR, TWINT | TWSTO | TWEN);
            return rt.val(rt.intTypeLiteral, 0);
        }

        // 2. Clock in N bytes (ACK all except final byte which gets NACK)
        for (let i = 0; i < count; i++) {
            const isLast = i === count - 1;
            board.bus.write(TWCR, TWINT | TWEN | (isLast ? 0 : TWEA));
            waitForTWINT(board);
            rxBuffer.push(board.bus.read(TWDR));
        }

        board.bus.write(TWCR, TWINT | TWSTO | TWEN);
        return rt.val(rt.intTypeLiteral, rxBuffer.length);
    }, wireClass, 'requestFrom', [rt.intTypeLiteral, rt.intTypeLiteral], rt.intTypeLiteral);

    rt.regFunc((rt) => rt.val(rt.intTypeLiteral, rxBuffer.length - rxIndex),
        wireClass, 'available', [], rt.intTypeLiteral);

    rt.regFunc((rt) => rt.val(rt.intTypeLiteral, rxIndex < rxBuffer.length ? rxBuffer[rxIndex++] : -1),
        wireClass, 'read', [], rt.intTypeLiteral);

    rt.defVar('Wire', wireClass, rt.val(wireClass, { members: {} }));
}

const SPCR = 0x4C, SPSR = 0x4D, SPDR = 0x4E;
const SPE = 0x40, MSTR = 0x10, SPIF = 0x80, DORD = 0x20;

export function registerSPIHeader(rt, board) {
    const spiClass = rt.newClass('SPIClass', []);

    rt.defVar('MSBFIRST', rt.intTypeLiteral, rt.val(rt.intTypeLiteral, 1));
    rt.defVar('LSBFIRST', rt.intTypeLiteral, rt.val(rt.intTypeLiteral, 0));
    rt.defVar('SPI_MODE0', rt.intTypeLiteral, rt.val(rt.intTypeLiteral, 0x00));
    rt.defVar('SPI_MODE1', rt.intTypeLiteral, rt.val(rt.intTypeLiteral, 0x04));
    rt.defVar('SPI_MODE2', rt.intTypeLiteral, rt.val(rt.intTypeLiteral, 0x08));
    rt.defVar('SPI_MODE3', rt.intTypeLiteral, rt.val(rt.intTypeLiteral, 0x0C));

    rt.regFunc(() => {
        board.pinMode(10, 1); // SS
        board.pinMode(11, 1); // MOSI
        board.pinMode(12, 0); // MISO
        board.pinMode(13, 1); // SCK
        board.bus.write(SPCR, SPE | MSTR); // Enable SPI Master @ F_CPU/4 (4 MHz)
    }, spiClass, 'begin', [], rt.voidTypeLiteral);

    rt.regFunc(() => {
        board.bus.write(SPCR, board.bus.read(SPCR) & ~SPE);
    }, spiClass, 'end', [], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, bitOrder) => {
        const spcr = board.bus.read(SPCR);
        board.bus.write(SPCR, bitOrder.v === 0 ? (spcr | DORD) : (spcr & ~DORD));
    }, spiClass, 'setBitOrder', [rt.intTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, mode) => {
        const spcr = board.bus.read(SPCR) & ~0x0C;
        board.bus.write(SPCR, spcr | (mode.v & 0x0C));
    }, spiClass, 'setDataMode', [rt.intTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, txVal) => {
        board.bus.write(SPDR, txVal.v & 0xFF);
        let guard = 0;
        while ((board.bus.read(SPSR) & SPIF) === 0 && guard++ < 2000) {
            board.stepCycles(4);
        }
        return rt.val(rt.charTypeLiteral, board.bus.read(SPDR));
    }, spiClass, 'transfer', [rt.intTypeLiteral], rt.charTypeLiteral);

    rt.defVar('SPI', spiClass, rt.val(spiClass, { members: {} }));
}

const EECR = 0x3F, EEDR = 0x40, EEARL = 0x41, EEARH = 0x42;
const EEMPE = 0x04, EEPE = 0x02, EERE = 0x01;

function eepromReadByte(board, addr) {
    while (board.bus.read(EECR) & EEPE) board.stepCycles(16);
    board.bus.write(EEARH, (addr >> 8) & 0x03);
    board.bus.write(EEARL, addr & 0xFF);
    board.bus.write(EECR, EERE);
    return board.bus.read(EEDR);
}

function eepromWriteByte(board, addr, val) {
    while (board.bus.read(EECR) & EEPE) board.stepCycles(16);
    board.bus.write(EEARH, (addr >> 8) & 0x03);
    board.bus.write(EEARL, addr & 0xFF);
    board.bus.write(EEDR, val & 0xFF);
    board.bus.write(EECR, EEMPE); // Step 1: Arm EEMPE (4-cycle window)
    board.bus.write(EECR, EEPE);  // Step 2: Trigger write within window
    while (board.bus.read(EECR) & EEPE) {
        board.stepCycles(160); // Advance real 3.4ms programming time
    }
}

export function registerEEPROMHeader(rt, board) {
    const eepromClass = rt.newClass('EEPROMClass', []);
    const uint8Type = rt.primitiveType('unsigned char');

    rt.regFunc(
        (rt, _this, idx) => rt.val(uint8Type, eepromReadByte(board, idx.v)),
        eepromClass,
        'read',
        [rt.intTypeLiteral],
        uint8Type
    );

    rt.regFunc((rt, _this, idx, val) => {
        eepromWriteByte(board, idx.v, val.v);
    }, eepromClass, 'write', [rt.intTypeLiteral, rt.intTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, idx, val) => {
        if (eepromReadByte(board, idx.v) !== (val.v & 0xFF)) {
            eepromWriteByte(board, idx.v, val.v);
        }
    }, eepromClass, 'update', [rt.intTypeLiteral, rt.intTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc((rt) => rt.val(rt.intTypeLiteral, 1024),
        eepromClass, 'length', [], rt.intTypeLiteral);

    rt.defVar('EEPROM', eepromClass, rt.val(eepromClass, { members: {} }));
}

const TCCR1A = 0x80, TCCR1B = 0x81, OCR1AL = 0x88, OCR1AH = 0x89, TIMSK1 = 0x6F;
const VECTOR_TIMER1_COMPA = 12;

export function registerServoHeader(rt, board) {
    const servos = []; // { pin, pulseTicks, minUs, maxUs, active }
    let timerInitialized = false;
    let currentChannel = -1;
    let accumulatedTicks = 0;

    function ensureServoTimer() {
        if (timerInitialized) return;
        timerInitialized = true;

        // Configure Timer1: CTC Mode (WGM12=1), Prescaler=8 (2 MHz = 0.5 us per tick)
        board.bus.write(TCCR1A, 0x00);
        board.bus.write(TCCR1B, 0x0A);
        board.bus.write16(OCR1AL, OCR1AH, 40000); // 20,000 us frame
        board.bus.write(TIMSK1, 0x02);           // Enable OCIE1A interrupt

        board.interrupts.attachISR(VECTOR_TIMER1_COMPA, () => {
            // Finish previous channel pulse
            if (currentChannel >= 0 && currentChannel < servos.length && servos[currentChannel].active) {
                board.digitalWrite(servos[currentChannel].pin, 0);
            }

            currentChannel++;
            if (currentChannel < servos.length) {
                const s = servos[currentChannel];
                if (s.active) board.digitalWrite(s.pin, 1);
                accumulatedTicks += s.pulseTicks;
                board.bus.write16(OCR1AL, OCR1AH, s.pulseTicks);
            } else {
                // Wait remainder of 20ms (40,000 ticks) frame before restarting at channel 0
                const remainder = Math.max(2000, 40000 - accumulatedTicks);
                accumulatedTicks = 0;
                currentChannel = -1;
                board.bus.write16(OCR1AL, OCR1AH, remainder);
            }
        });
    }

    const servoClass = rt.newClass('Servo', [
        { name: '_idx', type: rt.intTypeLiteral, initialize: (rt) => rt.val(rt.intTypeLiteral, -1) },
    ]);

    rt.regFunc((rt, _this, pin, minUs = { v: 544 }, maxUs = { v: 2400 }) => {
        ensureServoTimer();
        board.pinMode(pin.v, 1);
        const idx = servos.length;
        servos.push({ pin: pin.v, pulseTicks: 3000, minUs: minUs.v, maxUs: maxUs.v, active: true }); // 1500us default (90 deg)
        _this.v.members._idx.v = idx;
        return rt.val(rt.intTypeLiteral, idx);
    }, servoClass, 'attach', ['?'], rt.intTypeLiteral);

    rt.regFunc((rt, _this, val) => {
        const s = servos[_this.v.members._idx.v];
        if (!s) return;
        // Standard Arduino Servo behavior: values < 544 are treated as degrees (0..180), >= 544 as microseconds
        let us = val.v;
        if (us < 544) {
            const deg = Math.max(0, Math.min(180, us));
            us = s.minUs + ((deg / 180) * (s.maxUs - s.minUs));
        }
        s.pulseTicks = Math.round(us * 2); // 0.5us per Timer1 tick
    }, servoClass, 'write', [rt.intTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, us) => {
        const s = servos[_this.v.members._idx.v];
        if (s) s.pulseTicks = Math.round(us.v * 2);
    }, servoClass, 'writeMicroseconds', [rt.intTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc((rt, _this) => {
        const s = servos[_this.v.members._idx.v];
        if (s) s.active = false;
    }, servoClass, 'detach', [], rt.voidTypeLiteral);
}

export function registerLiquidCrystalHeader(rt, board) {
    const lcdConfigs = [];

    function pulseEnable(cfg) {
        board.digitalWrite(cfg.en, 0);
        board.stepCycles(16);
        board.digitalWrite(cfg.en, 1);
        board.stepCycles(16); // >450ns enable pulse width
        board.digitalWrite(cfg.en, 0);
        board.stepCycles(640); // >37us command execution time
    }

    function write4Bits(cfg, nibble) {
        for (let i = 0; i < 4; i++) {
            board.digitalWrite(cfg.d[i], (nibble >> i) & 1);
        }
        pulseEnable(cfg);
    }

    function sendByte(cfg, value, isData) {
        board.digitalWrite(cfg.rs, isData ? 1 : 0);
        write4Bits(cfg, value >> 4);
        write4Bits(cfg, value & 0x0F);
    }

    const lcdClass = rt.newClass('LiquidCrystal', [
        { name: '_id', type: rt.intTypeLiteral, initialize: (rt) => rt.val(rt.intTypeLiteral, -1) },
    ]);

    // Global factory function: LiquidCrystal lcd = LiquidCrystal(rs, en, d4, d5, d6, d7);
    rt.regFunc((rt, _this, rs, en, d4, d5, d6, d7) => {
        const id = lcdConfigs.length;
        lcdConfigs.push({ rs: rs.v, en: en.v, d: [d4.v, d5.v, d6.v, d7.v] });
        return rt.val(lcdClass, { members: { _id: rt.val(rt.intTypeLiteral, id) } });
    }, 'global', 'LiquidCrystal', [
        rt.intTypeLiteral, rt.intTypeLiteral, rt.intTypeLiteral,
        rt.intTypeLiteral, rt.intTypeLiteral, rt.intTypeLiteral,
    ], lcdClass);

    rt.regFunc((rt, _this, cols, rows) => {
        const cfg = lcdConfigs[_this.v.members._id.v];
        if (!cfg) return;
        [cfg.rs, cfg.en, ...cfg.d].forEach((p) => board.pinMode(p, 1));
        // Standard HD44780 4-bit initialization sequence
        write4Bits(cfg, 0x03);
        write4Bits(cfg, 0x03);
        write4Bits(cfg, 0x03);
        write4Bits(cfg, 0x02);
        sendByte(cfg, rows.v > 1 ? 0x28 : 0x20, false); // Function set: 4-bit, 2-line
        sendByte(cfg, 0x0C, false); // Display ON, Cursor OFF
        sendByte(cfg, 0x01, false); // Clear display
        sendByte(cfg, 0x06, false); // Entry mode: increment cursor
    }, lcdClass, 'begin', [rt.intTypeLiteral, rt.intTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc((rt, _this) => {
        const cfg = lcdConfigs[_this.v.members._id.v];
        if (cfg) sendByte(cfg, 0x01, false);
    }, lcdClass, 'clear', [], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, col, row) => {
        const cfg = lcdConfigs[_this.v.members._id.v];
        if (!cfg) return;
        const rowOffsets = [0x00, 0x40, 0x14, 0x54];
        sendByte(cfg, 0x80 | (col.v + (rowOffsets[row.v] ?? 0)), false);
    }, lcdClass, 'setCursor', [rt.intTypeLiteral, rt.intTypeLiteral], rt.voidTypeLiteral);

    rt.regFunc((rt, _this, arg) => {
        const cfg = lcdConfigs[_this.v.members._id.v];
        if (!cfg) return;
        const text = arg?.t?.ptrType ? rt.getStringFromCharArray(arg) : String(arg?.v ?? '');
        for (let i = 0; i < text.length; i++) {
            sendByte(cfg, text.charCodeAt(i), true);
        }
    }, lcdClass, 'print', ['?'], rt.voidTypeLiteral);
}