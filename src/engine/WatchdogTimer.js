import { EEPROM_WDT_REG as REG, EEPROM_WDT_VECTORS as VECTORS } from './EEPROMAndWDTDefs.js';

// WDTCSR Bits
const WDIF = 0x80; // Watchdog Interrupt Flag
const WDIE = 0x40; // Watchdog Interrupt Enable
const WDP3 = 0x20; // Prescaler Bit 3
const WDCE = 0x10; // Watchdog Change Enable
const WDE = 0x08; // Watchdog System Reset Enable

// MCUSR Bit
const WDRF = 0x08; // Watchdog Reset Flag

// Prescaler table in 128 kHz oscillator cycles (2048 to 1,048,576 ticks)
const WDT_PRESCALER_TICKS = [
    2048,    // 0000: ~16 ms
    4096,    // 0001: ~32 ms
    8192,    // 0010: ~64 ms
    16384,   // 0011: ~0.125 s
    32768,   // 0100: ~0.25 s
    65536,   // 0101: ~0.5 s
    131072,  // 0110: ~1.0 s
    262144,  // 0111: ~2.0 s
    524288,  // 1000: ~4.0 s
    1048576, // 1001: ~8.0 s
];

export class WatchdogTimer {
    constructor(bus, interrupts, onSystemReset) {
        this.bus = bus;
        this.interrupts = interrupts;
        this.onSystemReset = onSystemReset;

        this.cpuCycleAccumulator = 0; // 125 CPU cycles (16MHz) = 1 WDT tick (128kHz)
        this.wdtTicks = 0;
        this.wdceCyclesLeft = 0;

        // Power-on reset flag (PORF = 0x01)
        this.bus.ram[REG.MCUSR] = 0x01;

        this.bus.onWrite(REG.WDTCSR, (val) => this._onWriteWDTCSR(val));
    }

    // Executed by AVR `WDR` instruction or Arduino `wdt_reset()`
    wdr() {
        this.wdtTicks = 0;
        this.cpuCycleAccumulator = 0;
    }

    _getTargetTicks() {
        const wdtcsr = this.bus.ram[REG.WDTCSR];
        const wdp = ((wdtcsr & WDP3) >> 2) | (wdtcsr & 0x07);
        return WDT_PRESCALER_TICKS[wdp] ?? 1048576;
    }

    _onWriteWDTCSR(val) {
        let current = this.bus.ram[REG.WDTCSR];

        // Writing 1 to WDIF clears the interrupt flag
        if (val & WDIF) {
            current &= ~WDIF;
        }

        // Step 1: Arm WDCE timed sequence (valid for 4 CPU cycles)
        if ((val & WDCE) && (val & WDE)) {
            this.wdceCyclesLeft = 4;
            this.bus.ram[REG.WDTCSR] = (current & ~WDIF) | WDCE | WDE;
            return;
        }

        // Step 2: Apply prescaler & WDE changes only if within 4-cycle WDCE window
        let nextWDE = current & WDE;
        let nextPrescaler = current & (WDP3 | 0x07);

        if (this.wdceCyclesLeft > 0) {
            nextWDE = val & WDE;
            nextPrescaler = val & (WDP3 | 0x07);
            this.wdceCyclesLeft = 0;
        } else if (val & WDE) {
            // WDE can always be set (1) without WDCE, only clearing requires WDCE
            nextWDE = WDE;
        }

        // Datasheet safety override: if MCUSR.WDRF is 1, WDE is forced to 1
        if (this.bus.ram[REG.MCUSR] & WDRF) {
            nextWDE = WDE;
        }

        const nextWDIE = val & WDIE;
        this.bus.ram[REG.WDTCSR] = (current & WDIF) | nextWDIE | nextWDE | nextPrescaler;
    }

    tick(cycles) {
        if (this.wdceCyclesLeft > 0) {
            this.wdceCyclesLeft = Math.max(0, this.wdceCyclesLeft - cycles);
            if (this.wdceCyclesLeft === 0) {
                this.bus.ram[REG.WDTCSR] &= ~WDCE;
            }
        }

        const wdtcsr = this.bus.ram[REG.WDTCSR];
        const isEnabled = (wdtcsr & (WDE | WDIE)) !== 0;
        if (!isEnabled) {
            this.wdtTicks = 0;
            return;
        }

        // Convert 16 MHz CPU cycles to 128 kHz WDT oscillator ticks (16,000,000 / 128,000 = 125)
        this.cpuCycleAccumulator += cycles;
        const newTicks = Math.floor(this.cpuCycleAccumulator / 125);
        if (newTicks === 0) return;

        this.cpuCycleAccumulator %= 125;
        this.wdtTicks += newTicks;

        if (this.wdtTicks >= this._getTargetTicks()) {
            this.wdtTicks = 0;
            const wdie = (wdtcsr & WDIE) !== 0;
            const wde = (wdtcsr & WDE) !== 0;

            if (wdie) {
                // Interrupt Mode or Interrupt+Reset Mode:
                // Hardware sets WDIF and automatically clears WDIE so next timeout resets if WDE=1
                this.bus.ram[REG.WDTCSR] = (wdtcsr | WDIF) & ~WDIE;
                this.interrupts.raise(VECTORS.WDT);
            } else if (wde) {
                // System Reset Mode: Set WDRF in MCUSR, force WDE=1, and reboot sketch
                this.bus.ram[REG.MCUSR] |= WDRF;
                this.bus.ram[REG.WDTCSR] |= WDE;
                this.onSystemReset?.();
            }
        }
    }
}