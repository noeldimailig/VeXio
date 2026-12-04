import { REG } from './ATmega328PBus.js';
import { VECTORS } from './ClockAndInterrupts.js';

// Exact Arduino Uno Pin Map (0-13 Digital, 14-19 Analog A0-A5)
const UNO_PIN_MAP = [
  { port: 'D', bit: 0 }, { port: 'D', bit: 1 }, { port: 'D', bit: 2 }, { port: 'D', bit: 3 },
  { port: 'D', bit: 4 }, { port: 'D', bit: 5 }, { port: 'D', bit: 6 }, { port: 'D', bit: 7 },
  { port: 'B', bit: 0 }, { port: 'B', bit: 1 }, { port: 'B', bit: 2 }, { port: 'B', bit: 3 },
  { port: 'B', bit: 4 }, { port: 'B', bit: 5 },
  { port: 'C', bit: 0 }, { port: 'C', bit: 1 }, { port: 'C', bit: 2 }, { port: 'C', bit: 3 },
  { port: 'C', bit: 4 }, { port: 'C', bit: 5 },
];

export class GPIOController {
  constructor(bus, interrupts, onPinVoltageChange) {
    this.bus = bus;
    this.interrupts = interrupts;
    this.onPinVoltageChange = onPinVoltageChange;

    // External voltage driven onto pins by user circuit (null = floating / High-Z)
    this.externalVoltage = new Array(20).fill(null);
    this.resolvedState = new Array(20).fill(0); // 0 = LOW, 1 = HIGH
    this.pwmOverride = new Array(20).fill(null); // Timer OCnx overrides

    this._bindPort('B', REG.PINB, REG.DDRB, REG.PORTB);
    this._bindPort('C', REG.PINC, REG.DDRC, REG.PORTC);
    this._bindPort('D', REG.PIND, REG.DDRD, REG.PORTD);
  }

  _bindPort(portName, pinAddr, ddrAddr, portAddr) {
    // Reading PINx returns actual physical logic levels on the pins
    this.bus.onRead(pinAddr, () => this._samplePortByte(portName));

    // AVR Hardware Feature: Writing 1 to PINx toggles bits in PORTx
    this.bus.onWrite(pinAddr, (val) => {
      this.bus.ram[portAddr] ^= val;
      this._recomputePort(portName);
    });

    this.bus.onWrite(ddrAddr, (val) => {
      this.bus.ram[ddrAddr] = val;
      this._recomputePort(portName);
    });

    this.bus.onWrite(portAddr, (val) => {
      this.bus.ram[portAddr] = val;
      this._recomputePort(portName);
    });
  }

  // Called by your breadboard engine when an external component drives a pin
  setExternalVoltage(arduinoPin, volts) {
    this.externalVoltage[arduinoPin] = volts;
    const { port } = UNO_PIN_MAP[arduinoPin];
    this._recomputePort(port);
  }

  // Called by Timer0/1/2 Compare Output units (COMnx bits)
  setTimerOverride(arduinoPin, levelOrNull) {
    this.pwmOverride[arduinoPin] = levelOrNull;
    const { port } = UNO_PIN_MAP[arduinoPin];
    this._recomputePort(port);
  }

  _samplePortByte(portName) {
    let byte = 0;
    for (let pin = 0; pin < 20; pin++) {
      if (UNO_PIN_MAP[pin].port === portName && this.resolvedState[pin]) {
        byte |= (1 << UNO_PIN_MAP[pin].bit);
      }
    }
    return byte;
  }

  _recomputePort(portName) {
    const ddrAddr = portName === 'B' ? REG.DDRB : portName === 'C' ? REG.DDRC : REG.DDRD;
    const portAddr = portName === 'B' ? REG.PORTB : portName === 'C' ? REG.PORTC : REG.PORTD;
    const ddr = this.bus.ram[ddrAddr];
    const port = this.bus.ram[portAddr];

    for (let pin = 0; pin < 20; pin++) {
      if (UNO_PIN_MAP[pin].port !== portName) continue;
      const bit = UNO_PIN_MAP[pin].bit;
      const isOutput = ((ddr >> bit) & 1) === 1;
      const portBit = (port >> bit) & 1;
      const extV = this.externalVoltage[pin];

      let newLogic = 0;
      let outputVolts = null; // null = High-Z input to breadboard

      if (isOutput) {
        newLogic = this.pwmOverride[pin] !== null ? this.pwmOverride[pin] : portBit;
        outputVolts = newLogic ? 5.0 : 0.0;
      } else {
        // Input mode: external circuit wins, otherwise internal pull-up if PORTx=1
        if (extV !== null) {
          newLogic = extV >= 2.5 ? 1 : 0; // ATmega328P TTL/CMOS threshold
        } else {
          newLogic = portBit ? 1 : 0;
          outputVolts = portBit ? 'PULLUP_5V' : null;
        }
      }

      const prevLogic = this.resolvedState[pin];
      if (newLogic !== prevLogic) {
        this.resolvedState[pin] = newLogic;
        this._checkPinInterrupts(pin, prevLogic, newLogic);
        this.onPinVoltageChange?.(pin, outputVolts, newLogic);
      }
    }
  }

  _checkPinInterrupts(pin, prev, curr) {
    // External Interrupts INT0 (Pin 2) & INT1 (Pin 3)
    if (pin === 2 || pin === 3) {
      const idx = pin - 2; // 0 for INT0, 1 for INT1
      const isc = (this.bus.ram[REG.EICRA] >> (idx * 2)) & 0x03;
      const triggered =
        (isc === 1) ||                     // Any logical change
        (isc === 2 && prev === 1 && curr === 0) || // Falling edge
        (isc === 3 && prev === 0 && curr === 1);   // Rising edge

      if (triggered) {
        this.bus.ram[REG.EIFR] |= (1 << idx);
        if (this.bus.ram[REG.EIMSK] & (1 << idx)) {
          this.interrupts.raise(idx === 0 ? VECTORS.INT0 : VECTORS.INT1);
        }
      }
    }

    // Pin Change Interrupts (PCINT0..23 across Ports B, C, D)
    const { port, bit } = UNO_PIN_MAP[pin];
    const bank = port === 'B' ? 0 : port === 'C' ? 1 : 2;
    const maskAddr = bank === 0 ? REG.PCMSK0 : bank === 1 ? REG.PCMSK1 : REG.PCMSK2;
    if (this.bus.ram[maskAddr] & (1 << bit)) {
      this.bus.ram[REG.PCIFR] |= (1 << bank);
      if (this.bus.ram[REG.PCICR] & (1 << bank)) {
        this.interrupts.raise(VECTORS.PCINT0 + bank);
      }
    }
  }
}