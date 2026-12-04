import { REG } from './ATmega328PBus.js';
import { VECTORS } from './ClockAndInterrupts.js';

const PRESCALER_T0_T1 = [0, 1, 8, 64, 256, 1024, 0, 0];
const PRESCALER_T2    = [0, 1, 8, 32, 64, 128, 256, 1024];

export class Timer8Bit {
  constructor(bus, interrupts, gpio, cfg) {
    this.bus = bus;
    this.interrupts = interrupts;
    this.gpio = gpio;
    this.cfg = cfg; // { tccra, tccrb, tcnt, ocra, ocrb, timsk, tifr, pinA, pinB, vecA, vecB, vecOvf, isTimer2 }
    this.prescalerCounter = 0;
    this.direction = 1; // +1 counting up, -1 counting down (Phase-Correct PWM)
  }

  tick(cycles) {
    const cs = this.bus.ram[this.cfg.tccrb] & 0x07;
    const prescaler = (this.cfg.isTimer2 ? PRESCALER_T2 : PRESCALER_T0_T1)[cs];
    if (prescaler === 0) return; // Timer stopped

    this.prescalerCounter += cycles;
    const ticks = Math.floor(this.prescalerCounter / prescaler);
    if (ticks === 0) return;
    this.prescalerCounter %= prescaler;

    const wgm = ((this.bus.ram[this.cfg.tccrb] & 0x08) >> 1) | (this.bus.ram[this.cfg.tccra] & 0x03);
    const ocra = this.bus.ram[this.cfg.ocra];
    const ocrb = this.bus.ram[this.cfg.ocrb];
    let tcnt = this.bus.ram[this.cfg.tcnt];

    for (let i = 0; i < ticks; i++) {
      // Compare Match A & B
      if (tcnt === ocra) {
        this.bus.ram[this.cfg.tifr] |= 0x02;
        if (this.bus.ram[this.cfg.timsk] & 0x02) this.interrupts.raise(this.cfg.vecA);
        this._updatePWMOutput('A', wgm, false);
      }
      if (tcnt === ocrb) {
        this.bus.ram[this.cfg.tifr] |= 0x04;
        if (this.bus.ram[this.cfg.timsk] & 0x04) this.interrupts.raise(this.cfg.vecB);
        this._updatePWMOutput('B', wgm, false);
      }

      // Advance counter according to Waveform Generation Mode (WGM)
      if (wgm === 2) { // CTC Mode
        tcnt = (tcnt >= ocra) ? 0 : tcnt + 1;
      } else if (wgm === 1 || wgm === 5) { // Phase-Correct PWM
        const top = (wgm === 5) ? ocra : 0xFF;
        tcnt += this.direction;
        if (tcnt >= top) { tcnt = top; this.direction = -1; }
        else if (tcnt <= 0) {
          tcnt = 0; this.direction = 1;
          this.bus.ram[this.cfg.tifr] |= 0x01;
          if (this.bus.ram[this.cfg.timsk] & 0x01) this.interrupts.raise(this.cfg.vecOvf);
        }
      } else { // Normal (0) or Fast PWM (3, 7)
        const top = (wgm === 7) ? ocra : 0xFF;
        if (tcnt >= top) {
          tcnt = 0;
          this.bus.ram[this.cfg.tifr] |= 0x01;
          if (this.bus.ram[this.cfg.timsk] & 0x01) this.interrupts.raise(this.cfg.vecOvf);
          this._updatePWMOutput('A', wgm, true);
          this._updatePWMOutput('B', wgm, true);
        } else {
          tcnt++;
        }
      }
    }

    this.bus.ram[this.cfg.tcnt] = tcnt;
  }

  _updatePWMOutput(channel, wgm, atBottom) {
    const tccra = this.bus.ram[this.cfg.tccra];
    const com = channel === 'A' ? ((tccra >> 6) & 0x03) : ((tccra >> 4) & 0x03);
    const pin = channel === 'A' ? this.cfg.pinA : this.cfg.pinB;

    if (com === 0) {
      this.gpio.setTimerOverride(pin, null); // Normal port operation
      return;
    }

    // Fast PWM (wgm 3 or 7)
    if (wgm === 3 || wgm === 7) {
      if (com === 2) this.gpio.setTimerOverride(pin, atBottom ? 1 : 0); // Non-inverting
      if (com === 3) this.gpio.setTimerOverride(pin, atBottom ? 0 : 1); // Inverting
    } else if (wgm === 1 || wgm === 5) { // Phase-Correct PWM
      if (com === 2) this.gpio.setTimerOverride(pin, this.direction === 1 ? 0 : 1);
      if (com === 3) this.gpio.setTimerOverride(pin, this.direction === 1 ? 1 : 0);
    } else if (!atBottom && com === 1) { // CTC Toggle (used by tone())
      const current = this.gpio.resolvedState[pin];
      this.gpio.setTimerOverride(pin, current ? 0 : 1);
    }
  }
}

export class Timer16Bit {
  constructor(bus, interrupts, gpio) {
    this.bus = bus;
    this.interrupts = interrupts;
    this.gpio = gpio;
    this.prescalerCounter = 0;
    this.tcnt = 0;
    this.direction = 1;

    bus.onRead(REG.TCNT1L, () => { bus.temp16 = (this.tcnt >> 8) & 0xFF; return this.tcnt & 0xFF; });
    bus.onRead(REG.TCNT1H, () => bus.temp16);
    bus.onWrite(REG.TCNT1H, (v) => { bus.temp16 = v; });
    bus.onWrite(REG.TCNT1L, (v) => { this.tcnt = (bus.temp16 << 8) | v; });
  }

  tick(cycles) {
    const cs = this.bus.ram[REG.TCCR1B] & 0x07;
    const prescaler = PRESCALER_T0_T1[cs];
    if (prescaler === 0) return;

    this.prescalerCounter += cycles;
    const ticks = Math.floor(this.prescalerCounter / prescaler);
    if (ticks === 0) return;
    this.prescalerCounter %= prescaler;

    const wgm = ((this.bus.ram[REG.TCCR1B] & 0x18) >> 1) | (this.bus.ram[REG.TCCR1A] & 0x03);
    const ocr1a = (this.bus.ram[REG.OCR1AH] << 8) | this.bus.ram[REG.OCR1AL];
    const ocr1b = (this.bus.ram[REG.OCR1BH] << 8) | this.bus.ram[REG.OCR1BL];
    const icr1 = (this.bus.ram[REG.ICR1H] << 8) | this.bus.ram[REG.ICR1L];

    for (let i = 0; i < ticks; i++) {
      if (this.tcnt === ocr1a) {
        this.bus.ram[REG.TIFR1] |= 0x02;
        if (this.bus.ram[REG.TIMSK1] & 0x02) this.interrupts.raise(VECTORS.TIMER1_COMPA);
        this._updatePWMOutput('A', wgm, false);
      }
      if (this.tcnt === ocr1b) {
        this.bus.ram[REG.TIFR1] |= 0x04;
        if (this.bus.ram[REG.TIMSK1] & 0x04) this.interrupts.raise(VECTORS.TIMER1_COMPB);
        this._updatePWMOutput('B', wgm, false);
      }

      // Phase-Correct PWM modes (WGM 1, 2, 3, 10, 11)
      if (wgm === 1 || wgm === 2 || wgm === 3 || wgm === 10 || wgm === 11) {
        const top = wgm === 1 ? 0x00FF : wgm === 2 ? 0x01FF : wgm === 3 ? 0x03FF : wgm === 10 ? icr1 : ocr1a;
        this.tcnt += this.direction;
        if (this.tcnt >= top) { this.tcnt = top; this.direction = -1; }
        else if (this.tcnt <= 0) {
          this.tcnt = 0;
          this.direction = 1;
          this.bus.ram[REG.TIFR1] |= 0x01;
          if (this.bus.ram[REG.TIMSK1] & 0x01) this.interrupts.raise(VECTORS.TIMER1_OVF);
        }
      } else {
        const top = (wgm === 4 || wgm === 12) ? ocr1a : (wgm === 14) ? icr1 : (wgm === 5) ? 0x00FF : 0xFFFF;
        if (this.tcnt >= top) {
          this.tcnt = 0;
          this.bus.ram[REG.TIFR1] |= 0x01;
          if (this.bus.ram[REG.TIMSK1] & 0x01) this.interrupts.raise(VECTORS.TIMER1_OVF);
          this._updatePWMOutput('A', wgm, true);
          this._updatePWMOutput('B', wgm, true);
        } else {
          this.tcnt++;
        }
      }
    }
  }

  _updatePWMOutput(channel, wgm, atBottom) {
    const tccra = this.bus.ram[REG.TCCR1A];
    const com = channel === 'A' ? ((tccra >> 6) & 0x03) : ((tccra >> 4) & 0x03);
    const pin = channel === 'A' ? 9 : 10;

    if (com === 0) {
      this.gpio.setTimerOverride(pin, null);
      return;
    }
    if (wgm === 1 || wgm === 2 || wgm === 3 || wgm === 10 || wgm === 11) {
      if (com === 2) this.gpio.setTimerOverride(pin, this.direction === 1 ? 0 : 1);
      if (com === 3) this.gpio.setTimerOverride(pin, this.direction === 1 ? 1 : 0);
    } else {
      if (com === 2) this.gpio.setTimerOverride(pin, atBottom ? 1 : 0);
      if (com === 3) this.gpio.setTimerOverride(pin, atBottom ? 0 : 1);
    }
  }
}