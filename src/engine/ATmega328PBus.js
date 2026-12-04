// ATmega328P Register Addresses (Datasheet Section 36 - Register Summary)
export const REG = Object.freeze({
  // GPIO Ports
  PINB: 0x23, DDRB: 0x24, PORTB: 0x25,
  PINC: 0x26, DDRC: 0x27, PORTC: 0x28,
  PIND: 0x29, DDRD: 0x2A, PORTD: 0x2B,

  // External & Pin Change Interrupts
  EIFR: 0x3C, EIMSK: 0x3D, EICRA: 0x69,
  PCIFR: 0x3B, PCICR: 0x68, PCMSK0: 0x6B, PCMSK1: 0x6C, PCMSK2: 0x6D,

  // Timer/Counter 0 (8-bit: millis, micros, PWM Pins 5 & 6)
  TIFR0: 0x35, TCCR0A: 0x44, TCCR0B: 0x45, TCNT0: 0x46, OCR0A: 0x47, OCR0B: 0x48, TIMSK0: 0x6E,

  // Timer/Counter 1 (16-bit: Servo, PWM Pins 9 & 10)
  TIFR1: 0x36, TCCR1A: 0x80, TCCR1B: 0x81, TCCR1C: 0x82,
  TCNT1L: 0x84, TCNT1H: 0x85, ICR1L: 0x86, ICR1H: 0x87,
  OCR1AL: 0x88, OCR1AH: 0x89, OCR1BL: 0x8A, OCR1BH: 0x8B, TIMSK1: 0x6F,

  // Timer/Counter 2 (8-bit: tone(), PWM Pins 3 & 11)
  TIFR2: 0x37, TCCR2A: 0xB0, TCCR2B: 0xB1, TCNT2: 0xB2, OCR2A: 0xB3, OCR2B: 0xB4, TIMSK2: 0x70,

  // ADC (10-bit Analog-to-Digital Converter: Pins A0-A5)
  ADCL: 0x78, ADCH: 0x79, ADCSRA: 0x7A, ADCSRB: 0x7B, ADMUX: 0x7C, DIDR0: 0x7E,

  // USART0 (Hardware Serial: Pins 0 & 1)
  UCSR0A: 0xC0, UCSR0B: 0xC1, UCSR0C: 0xC2, UBRR0L: 0xC4, UBRR0H: 0xC5, UDR0: 0xC6,

  // SPI (Pins 10, 11, 12, 13)
  SPCR: 0x4C, SPSR: 0x4D, SPDR: 0x4E,

  // TWI / I2C (Pins A4/SDA, A5/SCL)
  TWBR: 0xB8, TWSR: 0xB9, TWAR: 0xBA, TWDR: 0xBB, TWCR: 0xBC,

  // CPU Status Register (Bit 7 = Global Interrupt Enable 'I')
  SREG: 0x5F,
  
});

export class MemoryBus {
  constructor() {
    this.ram = new Uint8Array(0x0900); // 2304 bytes total
    this.readHooks = new Map();
    this.writeHooks = new Map();
    this.temp16 = 0; // ATmega328P 16-bit timer shared TEMP register
  }

  onRead(addr, fn) { this.readHooks.set(addr, fn); }
  onWrite(addr, fn) { this.writeHooks.set(addr, fn); }

  read(addr) {
    const hook = this.readHooks.get(addr);
    if (hook) return hook(addr) & 0xFF;
    return this.ram[addr];
  }

  write(addr, val) {
    val &= 0xFF;
    const hook = this.writeHooks.get(addr);
    if (hook) {
      hook(val, addr);
    } else {
      this.ram[addr] = val;
    }
  }

  // Exact AVR 16-bit atomic read/write sequencing (Low byte latches High byte)
  read16(lowAddr, highAddr) {
    const low = this.read(lowAddr);
    const high = this.read(highAddr);
    return (high << 8) | low;
  }

  write16(lowAddr, highAddr, val) {
    this.write(highAddr, (val >> 8) & 0xFF);
    this.write(lowAddr, val & 0xFF);
  }
}