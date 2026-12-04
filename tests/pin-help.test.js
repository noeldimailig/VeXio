import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pinHelp } from '../src/ui/pin-help.js';

test('Arduino digital pins explain PWM and special functions', () => {
  const pwm = pinHelp('uno', {}, { n: 'D11 (PWM)' });
  assert.equal(pwm.title, 'Digital pin 11');
  assert.match(pwm.text, /PWM/);
  assert.match(pinHelp('uno', {}, { n: 'D0 (RX)' }).text, /RX/);
  assert.match(pinHelp('uno', {}, { n: 'D13' }).text, /built-in LED/);
});

test('analog and power pins get beginner-friendly descriptions', () => {
  assert.match(pinHelp('uno', {}, { n: 'A4 (SDA)' }).text, /SDA/);
  assert.equal(pinHelp('uno', {}, { n: 'GND' }).title, 'Ground (0 V)');
  assert.match(pinHelp('uno', {}, { n: 'VIN' }).text, /7-12 V/);
});

test('breadboard rails and tie points are identified', () => {
  assert.match(pinHelp('breadboard', {}, { n: 'Top - (1)' }).title, /Ground rail/);
  assert.match(pinHelp('breadboard', {}, { n: 'b7' }).text, /top/);
  assert.match(pinHelp('breadboard', {}, { n: 'g12' }).text, /bottom/);
});

test('every part falls back to a usable description', () => {
  for (const n of ['NO', 'COM', 'IN', 'VCC', 'GND']) {
    const help = pinHelp('relay', {}, { n });
    assert.ok(help.title && help.text);
  }
  assert.equal(pinHelp('unknown', {}, { n: 'X1' }).title, 'X1');
});
