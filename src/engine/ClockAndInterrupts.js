import { REG } from './ATmega328PBus.js';

export const VECTORS = Object.freeze({
  INT0: 2, INT1: 3,
  PCINT0: 4, PCINT1: 5, PCINT2: 6,
  TIMER2_COMPA: 8, TIMER2_COMPB: 9, TIMER2_OVF: 10,
  TIMER1_CAPT: 11, TIMER1_COMPA: 12, TIMER1_COMPB: 13, TIMER1_OVF: 14,
  TIMER0_COMPA: 15, TIMER0_COMPB: 16, TIMER0_OVF: 17,
  SPI_STC: 18, USART_RX: 19, USART_UDRE: 20, USART_TX: 21,
  ADC: 22, TWI: 25,
});

export class InterruptController {
  constructor(bus) {
    this.bus = bus;
    this.handlers = new Map(); // vector -> JS ISR callback
    this.pending = new Set();  // Active interrupt vector numbers
  }

  attachISR(vector, callback) {
    this.handlers.set(vector, callback);
  }

  raise(vector) {
    this.pending.add(vector);
  }

  clear(vector) {
    this.pending.delete(vector);
  }

  // Called between instructions/ticks; executes highest-priority pending ISR
  serviceNext() {
    if ((this.bus.ram[REG.SREG] & 0x80) === 0 || this.pending.size === 0) return false;

    const highestVector = Math.min(...this.pending);
    this.pending.delete(highestVector);

    // Hardware clears Global Interrupt flag (I-bit) upon entering ISR
    this.bus.ram[REG.SREG] &= ~0x80;
    const isr = this.handlers.get(highestVector);
    if (isr) isr();
    // Hardware RETI re-enables I-bit
    this.bus.ram[REG.SREG] |= 0x80;
    return true;
  }
}