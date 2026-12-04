import { REG } from './ATmega328PBus.js';
import { VECTORS } from './ClockAndInterrupts.js';

// ATmega328P Master Transmitter / Receiver Status Codes (Datasheet Tables 22-2 & 22-3)
export const TWI_STATUS = Object.freeze({
  START:           0x08,
  REP_START:       0x10,
  MT_SLA_ACK:      0x18,
  MT_SLA_NACK:     0x20,
  MT_DATA_ACK:     0x28,
  MT_DATA_NACK:    0x30,
  MR_SLA_ACK:      0x40,
  MR_SLA_NACK:     0x48,
  MR_DATA_ACK:     0x50,
  MR_DATA_NACK:    0x58,
  NO_INFO:         0xF8,
});

// TWCR Control Bits
const TWINT = 0x80; // Interrupt Flag (write 1 to clear & execute)
const TWEA  = 0x40; // Enable Acknowledge
const TWSTA = 0x20; // START Condition
const TWSTO = 0x10; // STOP Condition
const TWEN  = 0x04; // TWI Enable
const TWIE  = 0x01; // TWI Interrupt Enable

export class TWIPeripheral {
  constructor(bus, interrupts, gpio) {
    this.bus = bus;
    this.interrupts = interrupts;
    this.gpio = gpio;

    // Virtual I2C bus devices: address (0x00..0x7F) -> device implementation
    this.devices = new Map();
    this.activeDevice = null;
    this.isReadMode = false;
    this.inTransaction = false;
    this.cyclesRemaining = 0;
    this.pendingAction = null;

    // Default reset state: TWSR = 0xF8 (No relevant state), TWDR = 0xFF
    this.bus.ram[REG.TWSR] = TWI_STATUS.NO_INFO;
    this.bus.ram[REG.TWDR] = 0xFF;

    this.bus.onWrite(REG.TWCR, (val) => this._onWriteTWCR(val));
  }

  /**
   * Register a virtual I2C peripheral (e.g., PCF8574 LCD, SSD1306 OLED, MPU6050)
   * Device interface: { onStart?(isRead), onWriteByte(byte) => boolean(ack), onReadByte(sendAck) => byte, onStop?() }
   */
  attachDevice(addr7Bit, device) {
    this.devices.set(addr7Bit & 0x7F, device);
  }

  _getBitCycles() {
    // SCL freq = F_CPU / (16 + 2 * TWBR * Prescaler)
    const twbr = this.bus.ram[REG.TWBR];
    const prescaleBits = this.bus.ram[REG.TWSR] & 0x03;
    const prescaler = [1, 4, 16, 64][prescaleBits];
    const sclPeriodCycles = 16 + 2 * twbr * prescaler;
    return Math.max(9 * sclPeriodCycles, 160); // 9 SCL clocks per byte (8 data + 1 ACK)
  }

  _onWriteTWCR(val) {
    // Hardware clears TWINT when software writes 1 to it
    const clearInt = (val & TWINT) !== 0;
    this.bus.ram[REG.TWCR] = val & ~TWINT;

    if ((val & TWEN) === 0) {
      this.inTransaction = false;
      this.activeDevice = null;
      return;
    }

    if (!clearInt) return;

    // STOP condition executes immediately without setting TWINT afterwards
    if (val & TWSTO) {
      this.activeDevice?.onStop?.();
      this.activeDevice = null;
      this.inTransaction = false;
      this.bus.ram[REG.TWCR] &= ~TWSTO;
      this._setStatus(TWI_STATUS.NO_INFO, false);
      return;
    }

    // START or REPEATED START condition
    if (val & TWSTA) {
      this.pendingAction = this.inTransaction ? 'REP_START' : 'START';
      this.inTransaction = true;
      this.cyclesRemaining = 32; // ~2us start condition setup
      return;
    }

    // Data or Address byte transfer
    if (this.inTransaction) {
      this.pendingAction = (this.activeDevice === null) ? 'ADDRESS' : 'DATA';
      this.cyclesRemaining = this._getBitCycles();
    }
  }

  tick(cycles) {
    if (this.cyclesRemaining <= 0 || !this.pendingAction) return;
    this.cyclesRemaining -= cycles;
    if (this.cyclesRemaining > 0) return;

    const action = this.pendingAction;
    this.pendingAction = null;
    this.cyclesRemaining = 0;

    if (action === 'START' || action === 'REP_START') {
      // Clear TWSTA automatically like real hardware after START is transmitted
      this.bus.ram[REG.TWCR] &= ~TWSTA;
      this._setStatus(action === 'START' ? TWI_STATUS.START : TWI_STATUS.REP_START, true);
      return;
    }

    if (action === 'ADDRESS') {
      const slaByte = this.bus.ram[REG.TWDR];
      const addr7 = (slaByte >> 1) & 0x7F;
      this.isReadMode = (slaByte & 0x01) === 1;

      const dev = this.devices.get(addr7);
      if (!dev) {
        // No device at address -> NACK
        this._setStatus(this.isReadMode ? TWI_STATUS.MR_SLA_NACK : TWI_STATUS.MT_SLA_NACK, true);
        return;
      }

      this.activeDevice = dev;
      const ack = dev.onStart ? (dev.onStart(this.isReadMode) !== false) : true;
      if (this.isReadMode) {
        this._setStatus(ack ? TWI_STATUS.MR_SLA_ACK : TWI_STATUS.MR_SLA_NACK, true);
      } else {
        this._setStatus(ack ? TWI_STATUS.MT_SLA_ACK : TWI_STATUS.MT_SLA_NACK, true);
      }
      return;
    }

    if (action === 'DATA') {
      if (!this.activeDevice) {
        this._setStatus(TWI_STATUS.MT_DATA_NACK, true);
        return;
      }

      if (this.isReadMode) {
        // Master Receiver: TWEA determines whether master sends ACK or NACK after receiving byte
        const sendAck = (this.bus.ram[REG.TWCR] & TWEA) !== 0;
        const rxByte = this.activeDevice.onReadByte ? this.activeDevice.onReadByte(sendAck) : 0xFF;
        this.bus.ram[REG.TWDR] = rxByte & 0xFF;
        this._setStatus(sendAck ? TWI_STATUS.MR_DATA_ACK : TWI_STATUS.MR_DATA_NACK, true);
      } else {
        // Master Transmitter: write TWDR byte to slave
        const txByte = this.bus.ram[REG.TWDR];
        const ack = this.activeDevice.onWriteByte ? (this.activeDevice.onWriteByte(txByte) !== false) : true;
        this._setStatus(ack ? TWI_STATUS.MT_DATA_ACK : TWI_STATUS.MT_DATA_NACK, true);
      }
    }
  }

  _setStatus(statusCode, raiseInt) {
    // Preserve lower 2 prescaler bits in TWSR, update upper 5 status bits
    this.bus.ram[REG.TWSR] = (this.bus.ram[REG.TWSR] & 0x03) | (statusCode & 0xF8);
    if (raiseInt) {
      this.bus.ram[REG.TWCR] |= TWINT;
      if (this.bus.ram[REG.TWCR] & TWIE) {
        this.interrupts.raise(VECTORS.TWI);
      }
    }
  }
}