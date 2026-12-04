import { REG } from './ATmega328PBus.js';
import { VECTORS } from './ClockAndInterrupts.js';

export class ADCPeripheral {
  constructor(bus, interrupts, getAnalogVoltage) {
    this.bus = bus;
    this.interrupts = interrupts;
    this.getAnalogVoltage = getAnalogVoltage; // (channel 0..5) => 0.0..5.0V
    this.conversionCyclesLeft = 0;

    bus.onWrite(REG.ADCSRA, (val) => {
      // Bit 6 (ADSC) starts a 13-ADC-clock conversion (~104 microseconds)
      if ((val & 0x80) && (val & 0x40) && this.conversionCyclesLeft === 0) {
        const prescaleBits = val & 0x07;
        const adcPrescaler = prescaleBits === 0 ? 2 : (1 << prescaleBits);
        this.conversionCyclesLeft = 13 * adcPrescaler;
      }
      this.bus.ram[REG.ADCSRA] = val;
    });
  }

  tick(cycles) {
    if (this.conversionCyclesLeft <= 0) return;
    this.conversionCyclesLeft -= cycles;

    if (this.conversionCyclesLeft <= 0) {
      this.conversionCyclesLeft = 0;
      const admux = this.bus.ram[REG.ADMUX];
      const channel = admux & 0x0F; // 0..5 for A0..A5
      const refs = (admux >> 6) & 0x03; // 1 = AVCC (5.0V), 3 = Internal 1.1V
      const vRef = refs === 3 ? 1.1 : 5.0;

      const volts = Math.max(0, Math.min(vRef, this.getAnalogVoltage(channel) ?? 0));
      const adc10Bit = Math.round((volts / vRef) * 1023);

      this.bus.ram[REG.ADCL] = adc10Bit & 0xFF;
      this.bus.ram[REG.ADCH] = (adc10Bit >> 8) & 0x03;

      // Clear ADSC (bit 6), set ADIF (bit 4)
      this.bus.ram[REG.ADCSRA] = (this.bus.ram[REG.ADCSRA] & ~0x40) | 0x10;
      if (this.bus.ram[REG.ADCSRA] & 0x08) {
        this.interrupts.raise(VECTORS.ADC);
      }
    }
  }
}

export class USART0Peripheral {
  constructor(bus, interrupts, onSerialByteOut) {
    this.bus = bus;
    this.interrupts = interrupts;
    this.onSerialByteOut = onSerialByteOut;
    this.rxQueue = [];

    // UDR0 (Data Register Empty) is initially ready
    bus.ram[REG.UCSR0A] = 0x20;

    bus.onWrite(REG.UDR0, (byte) => {
      this.onSerialByteOut?.(byte);
      this.bus.ram[REG.UCSR0A] |= 0x60; // TXC + UDRE
      if (this.bus.ram[REG.UCSR0B] & 0x20) this.interrupts.raise(VECTORS.USART_UDRE);
    });

    bus.onRead(REG.UDR0, () => {
      const byte = this.rxQueue.shift() ?? 0;
      if (this.rxQueue.length === 0) this.bus.ram[REG.UCSR0A] &= ~0x80; // Clear RXC
      return byte;
    });
  }

  // Called when user types into your Serial Monitor UI
  receiveByteFromHost(byte) {
    this.rxQueue.push(byte & 0xFF);
    this.bus.ram[REG.UCSR0A] |= 0x80; // Set RXC (Receive Complete)
    if (this.bus.ram[REG.UCSR0B] & 0x80) this.interrupts.raise(VECTORS.USART_RX);
  }
}