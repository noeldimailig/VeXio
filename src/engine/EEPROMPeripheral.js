import { EEPROM_WDT_REG as REG, EEPROM_WDT_VECTORS as VECTORS } from './EEPROMAndWDTDefs.js';

// EECR Bits
const EEPM1 = 0x20;
const EEPM0 = 0x10;
const EERIE = 0x08; // EEPROM Ready Interrupt Enable
const EEMPE = 0x04; // EEPROM Master Write Enable
const EEPE = 0x02; // EEPROM Write Enable (busy flag while programming)
const EERE = 0x01; // EEPROM Read Enable

export class EEPROMPeripheral {
    constructor(bus, interrupts, initialBytes = null, onStorageUpdate = null) {
        this.bus = bus;
        this.interrupts = interrupts;
        this.onStorageUpdate = onStorageUpdate;

        // Unprogrammed EEPROM cells default to 0xFF on real ATmega328P silicon
        this.storage = new Uint8Array(1024).fill(0xFF);
        if (initialBytes) {
            this.storage.set(initialBytes.subarray(0, 1024));
        }

        this.eempeCyclesLeft = 0;
        this.writeCyclesLeft = 0;

        this.bus.onWrite(REG.EECR, (val) => this._onWriteEECR(val));
    }

    _getAddress() {
        const raw = ((this.bus.ram[REG.EEARH] & 0x03) << 8) | this.bus.ram[REG.EEARL];
        return raw & 0x03FF; // 1024-byte address mask
    }

    _onWriteEECR(val) {
        const current = this.bus.ram[REG.EECR];

        // Hardware ignores writes to EECR while a write operation (EEPE) is in progress
        if (current & EEPE) return;

        // Step 1: Arm Master Write Enable (valid for exactly 4 CPU cycles)
        if (val & EEMPE) {
            this.eempeCyclesLeft = 4;
        }

        // Step 2: Start Erase/Write if EEPE is written while EEMPE window is still open
        if ((val & EEPE) && this.eempeCyclesLeft > 0) {
            this.eempeCyclesLeft = 0;
            const mode = (val >> 4) & 0x03; // EEPM1:0
            // 3.4ms = 54,400 cycles (Erase+Write), 1.8ms = 28,800 cycles (Erase or Write only)
            this.writeCyclesLeft = (mode === 0) ? 54400 : 28800;
            this.bus.ram[REG.EECR] = (val & ~EEMPE) | EEPE;
            return;
        }

        // Step 3: Read Operation (EERE)
        if (val & EERE) {
            const addr = this._getAddress();
            this.bus.ram[REG.EEDR] = this.storage[addr];
            // Hardware clears EERE immediately after latching EEDR
            this.bus.ram[REG.EECR] = val & ~EERE;
            return;
        }

        this.bus.ram[REG.EECR] = val & ~(EEPE | EERE);
    }

    tick(cycles) {
        // Decrement 4-cycle EEMPE arming window
        if (this.eempeCyclesLeft > 0) {
            this.eempeCyclesLeft = Math.max(0, this.eempeCyclesLeft - cycles);
            if (this.eempeCyclesLeft === 0) {
                this.bus.ram[REG.EECR] &= ~EEMPE;
            }
        }

        // Progress active EEPROM write/erase timer
        if (this.writeCyclesLeft > 0) {
            this.writeCyclesLeft -= cycles;
            if (this.writeCyclesLeft <= 0) {
                this.writeCyclesLeft = 0;
                const addr = this._getAddress();
                const mode = (this.bus.ram[REG.EECR] >> 4) & 0x03;
                const data = this.bus.ram[REG.EEDR];

                if (mode === 0) {
                    this.storage[addr] = data; // Atomic Erase + Write
                } else if (mode === 1) {
                    this.storage[addr] = 0xFF; // Erase Only
                } else if (mode === 2) {
                    this.storage[addr] &= data; // Write Only (EEPROM bits can only be cleared from 1 -> 0 without erase)
                }

                // Clear EEPE busy bit
                this.bus.ram[REG.EECR] &= ~EEPE;
                this.onStorageUpdate?.(this.storage);
            }
        }

        // Level-triggered EE_READY interrupt fires whenever EERIE=1 and EEPE=0
        const eecr = this.bus.ram[REG.EECR];
        if ((eecr & EERIE) && !(eecr & EEPE)) {
            this.interrupts.raise(VECTORS.EE_READY);
        }
    }
}