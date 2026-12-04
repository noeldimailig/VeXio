import { REG } from './ATmega328PBus.js';
import { VECTORS } from './ClockAndInterrupts.js';

// SPCR bits
const SPIE = 0x80; // SPI Interrupt Enable
const SPE  = 0x40; // SPI Enable
const DORD = 0x20; // Data Order (1 = LSB first, 0 = MSB first)
const MSTR = 0x10; // Master/Slave Select
const CPOL = 0x08; // Clock Polarity
const CPHA = 0x04; // Clock Phase

// SPSR bits
const SPIF  = 0x80; // SPI Interrupt Flag
const WCOL  = 0x40; // Write Collision Flag
const SPI2X = 0x01; // Double SPI Speed

const SPI_DIVIDERS = [4, 16, 64, 128]; // Normal speed (SPI2X = 0)

export class SPIPeripheral {
  constructor(bus, interrupts, gpio) {
    this.bus = bus;
    this.interrupts = interrupts;
    this.gpio = gpio;

    // Registered SPI slaves: { csPin, transferByte: (txByte, mode, bitOrder) => rxByte }
    this.slaves = [];
    this.transferCyclesLeft = 0;
    this.pendingRxByte = 0xFF;
    this.spsrReadWhileSet = false;

    this.bus.onRead(REG.SPSR, () => {
      const val = this.bus.ram[REG.SPSR];
      if (val & SPIF) this.spsrReadWhileSet = true;
      return val;
    });

    this.bus.onRead(REG.SPDR, () => {
      // Datasheet rule: SPIF is cleared by reading SPSR with SPIF set, followed by reading/writing SPDR
      if (this.spsrReadWhileSet) {
        this.bus.ram[REG.SPSR] &= ~(SPIF | WCOL);
        this.spsrReadWhileSet = false;
      }
      return this.bus.ram[REG.SPDR];
    });

    this.bus.onWrite(REG.SPDR, (txByte) => {
      if (this.spsrReadWhileSet) {
        this.bus.ram[REG.SPSR] &= ~(SPIF | WCOL);
        this.spsrReadWhileSet = false;
      }

      const spcr = this.bus.ram[REG.SPCR];
      if ((spcr & SPE) === 0 || (spcr & MSTR) === 0) {
        this.bus.ram[REG.SPDR] = txByte;
        return;
      }

      // Detect Write Collision (WCOL) if transfer is already in progress
      if (this.transferCyclesLeft > 0) {
        this.bus.ram[REG.SPSR] |= WCOL;
        return;
      }

      const spsr = this.bus.ram[REG.SPSR];
      const baseDiv = SPI_DIVIDERS[spcr & 0x03];
      const divider = (spsr & SPI2X) ? (baseDiv >> 1) : baseDiv;
      this.transferCyclesLeft = 8 * divider; // 8 SCK clock cycles per byte

      const mode = ((spcr & CPOL) ? 2 : 0) | ((spcr & CPHA) ? 1 : 0);
      const lsbFirst = (spcr & DORD) !== 0;

      // Find active SPI slave whose Chip Select (CS) pin is currently driven LOW (0)
      let rx = 0xFF; // Pull-up default if no slave selected
      for (const slave of this.slaves) {
        if (this.gpio.resolvedState[slave.csPin] === 0) {
          rx = slave.transferByte(txByte, mode, lsbFirst) & 0xFF;
          break;
        }
      }
      this.pendingRxByte = rx;
    });
  }

  /**
   * Attach a virtual SPI device (e.g., SD Card, MAX7219 LED Matrix, MFRC522 RFID)
   */
  attachDevice(csPin, transferByteFn) {
    this.slaves.push({ csPin, transferByte: transferByteFn });
  }

  tick(cycles) {
    if (this.transferCyclesLeft <= 0) return;
    this.transferCyclesLeft -= cycles;

    if (this.transferCyclesLeft <= 0) {
      this.transferCyclesLeft = 0;
      this.bus.ram[REG.SPDR] = this.pendingRxByte;
      this.bus.ram[REG.SPSR] |= SPIF;

      if (this.bus.ram[REG.SPCR] & SPIE) {
        this.interrupts.raise(VECTORS.SPI_STC);
      }
    }
  }
}