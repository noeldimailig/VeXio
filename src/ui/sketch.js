export const DEFAULT_SKETCH = `void setup() {
  Serial.begin(9600);
  pinMode(13, OUTPUT);
  Serial.println("Arduino Bench ready");
}

void loop() {
  digitalWrite(13, HIGH);
  Serial.println("LED ON");
  delay(500);
  digitalWrite(13, LOW);
  Serial.println("LED OFF");
  delay(500);
}`;

export const SKETCH_PRESETS = {
  blink: {
    name: 'Blink (Pin 13)',
    code: DEFAULT_SKETCH
  },
  pot: {
    name: 'Potentiometer + PWM (~9)',
    code: `void setup() {
  Serial.begin(9600);
  pinMode(9, OUTPUT);
}

void loop() {
  int val = analogRead(A0);
  int pwm = map(val, 0, 1023, 0, 255);
  analogWrite(9, pwm);
  Serial.print("A0 = ");
  Serial.print(val);
  Serial.print("  PWM = ");
  Serial.println(pwm);
  delay(200);
}`
  },
  pwmFade: {
    name: 'PWM Fade (~9)',
    code: `int brightness = 0;
int step = 25;

void setup() {
  pinMode(9, OUTPUT);
}

void loop() {
  analogWrite(9, brightness);
  brightness += step;
  if (brightness <= 0 || brightness >= 255) {
    step = -step;
  }
  delay(80);
}`
  },
  rgbMix: {
    name: 'RGB PWM Mix (~9, ~10, ~11)',
    code: `void setup() {
  pinMode(9, OUTPUT);
  pinMode(10, OUTPUT);
  pinMode(11, OUTPUT);
}

void loop() {
  analogWrite(9, 255); analogWrite(10, 80); analogWrite(11, 0);
  delay(500);
  analogWrite(9, 0); analogWrite(10, 200); analogWrite(11, 255);
  delay(500);
}`
  },
  buttonIn: {
    name: 'Button Digital In (D2 -> D13)',
    code: `void setup() {
  Serial.begin(9600);
  pinMode(2, INPUT);
  pinMode(13, OUTPUT);
}

void loop() {
  int pressed = digitalRead(2);
  digitalWrite(13, pressed);
  Serial.println(pressed ? "PRESSED" : "RELEASED");
  delay(150);
}`
  },
  sonarRaw: {
    name: 'HC-SR04 pulseIn (Trig 7, Echo 6)',
    code: `void setup() {
  Serial.begin(9600);
  pinMode(7, OUTPUT);
  pinMode(6, INPUT);
}

void loop() {
  digitalWrite(7, LOW);
  delayMicroseconds(2);
  digitalWrite(7, HIGH);
  delayMicroseconds(10);
  digitalWrite(7, LOW);
  long us = pulseIn(6, HIGH);
  int cm = us / 58;
  Serial.print("Distance: ");
  Serial.print(cm);
  Serial.println(" cm");
  delay(300);
}`
  },
  buzzer: {
    name: 'Buzzer Tone (Pin 8)',
    code: `void setup() {
  Serial.begin(9600);
}

void loop() {
  tone(8, 440);
  Serial.println("Beep 440Hz");
  delay(400);
  noTone(8);
  delay(400);
}`
  },
  sevenSeg2d: {
    name: '7-Segment Counter (2D Array)',
    code: `const int segmentPins[7] = {2, 3, 4, 5, 8, 9, 10};
const byte digits[10][7] = {
  {1, 1, 1, 1, 1, 1, 0},
  {0, 1, 1, 0, 0, 0, 0},
  {1, 1, 0, 1, 1, 0, 1},
  {1, 1, 1, 1, 0, 0, 1},
  {0, 1, 1, 0, 0, 1, 1},
  {1, 0, 1, 1, 0, 1, 1},
  {1, 0, 1, 1, 1, 1, 1},
  {1, 1, 1, 0, 0, 0, 0},
  {1, 1, 1, 1, 1, 1, 1},
  {1, 1, 1, 1, 0, 1, 1}
};

void displayDigit(int num);

void setup() {
  for (int i = 0; i < (int)(sizeof(segmentPins) / sizeof(segmentPins[0])); i++) {
    pinMode(segmentPins[i], OUTPUT);
  }
}

void loop() {
  for (int num = 0; num <= 9; num++) {
    displayDigit(num);
    delay(600);
  }
}

void displayDigit(int num) {
  for (int i = 0; i < 7; i++) {
    digitalWrite(segmentPins[i], digits[num][i]);
  }
}`
  }
};

function stripComments(src) {
  return String(src || '')
    .split('\n')
    .map((line) => {
      const idx = line.indexOf('//');
      return idx >= 0 ? line.slice(0, idx) : line;
    })
    .join('\n');
}

// Minimal sketch "runner": echoes string/number literals passed to Serial.print/println.
export function serialOutput(src) {
  const lines = [];
  let buffer = '';
  const code = stripComments(src);
  const re = /Serial\.(print|println)\s*\(\s*(?:"([^"]*)"|'([^']*)'|(-?\d+(?:\.\d+)?))?\s*\)/g;
  let m;
  while ((m = re.exec(code))) {
    const text = m[2] ?? m[3] ?? m[4] ?? '';
    if (m[1] === 'println') {
      lines.push(buffer + text);
      buffer = '';
    } else {
      buffer += text;
    }
  }
  if (buffer) lines.push(buffer);
  return lines;
}

function extractBody(code, fnName) {
  const re = new RegExp(`void\\s+${fnName}\\s*\\([^)]*\\)\\s*\\{`);
  const m = re.exec(code);
  if (!m) return '';
  let depth = 1;
  let i = m.index + m[0].length;
  const start = i;
  while (i < code.length && depth > 0) {
    if (code[i] === '{') depth += 1;
    else if (code[i] === '}') depth -= 1;
    i += 1;
  }
  return depth === 0 ? code.slice(start, i - 1) : code.slice(start);
}

function parsePin(tok) {
  const s = String(tok || '').trim();
  if (/^A[0-5]$/i.test(s)) return 14 + Number(s.slice(1));
  if (/^LED_BUILTIN$/i.test(s)) return 13;
  return Number(s);
}

export function compileSketch(src) {
  const code = stripComments(src);
  const setupSrc = extractBody(code, 'setup');
  const loopSrc = extractBody(code, 'loop');
  const stmtsOf = (body) =>
    body
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);

  return {
    setup: stmtsOf(setupSrc || (!loopSrc ? code : '')),
    loop: stmtsOf(loopSrc)
  };
}

export function evalExpr(expr, env) {
  const s = String(expr || '').trim();
  if (!s) return '';
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  if (/^HIGH$/i.test(s)) return 1;
  if (/^LOW$/i.test(s)) return 0;
  if (/^-?\d+(?:\.\d+)?$/.test(s)) return Number(s);
  if (Object.prototype.hasOwnProperty.call(env.vars, s)) return env.vars[s];
  const ar = /^analogRead\s*\(\s*([^)]+)\s*\)$/.exec(s);
  if (ar) return env.analogRead(parsePin(ar[1]));
  const dr = /^digitalRead\s*\(\s*([^)]+)\s*\)$/.exec(s);
  if (dr) return env.digitalRead(parsePin(dr[1]));
  if (/^millis\s*\(\s*\)$/.test(s)) return Math.round(env.elapsedMs());
  const math = /^([A-Za-z_]\w*|-?\d+(?:\.\d+)?)\s*([+\-*/])\s*([A-Za-z_]\w*|-?\d+(?:\.\d+)?)$/.exec(s);
  if (math) {
    const a = Number(evalExpr(math[1], env));
    const b = Number(evalExpr(math[3], env));
    if (math[2] === '+') return a + b;
    if (math[2] === '-') return a - b;
    if (math[2] === '*') return a * b;
    if (math[2] === '/') return b !== 0 ? Math.trunc(a / b) : 0;
  }
  return s;
}

// Builds electrical nets across wires and breadboard strips so UNO pins drive wired parts.
// export function buildNets(parts, wires, defs) {
//   const parent = new Map();
//   const find = (k) => {
//     if (!parent.has(k)) parent.set(k, k);
//     let r = k;
//     while (parent.get(r) !== r) r = parent.get(r);
//     while (parent.get(k) !== r) {
//       const nxt = parent.get(k);
//       parent.set(k, r);
//       k = nxt;
//     }
//     return r;
//   };
//   const union = (a, b) => {
//     const ra = find(a);
//     const rb = find(b);
//     if (ra !== rb) parent.set(ra, rb);
//   };

//   for (const p of parts) {
//     const def = defs[p.type];
//     if (!def) continue;
//     const stripFirst = new Map();
//     def.pins.forEach((pn, i) => {
//       const key = `${p.id}:${i}`;
//       find(key);
//       if (def.isBoard && pn.net) {
//         if (!stripFirst.has(pn.net)) stripFirst.set(pn.net, key);
//         else union(stripFirst.get(pn.net), key);
//       }
//     });
//   }

//   for (const w of wires) {
//     union(`${w.a.p}:${w.a.i}`, `${w.b.p}:${w.b.i}`);
//   }

//   // Pass-through for 2-pin resistors so UNO -> resistor -> LED forms a circuit.
//   for (const p of parts) {
//     if (p.type === 'resistor') union(`${p.id}:0`, `${p.id}:1`);
//   }

//   const groups = new Map();
//   for (const k of parent.keys()) {
//     const root = find(k);
//     if (!groups.has(root)) groups.set(root, []);
//     groups.get(root).push(k);
//   }
//   return { find, groups };
// }

// Builds electrical nets across wires, snapped breadboard sockets, and breadboard strips.
export function buildNets(parts, wires, defs) {
  const parent = new Map();
  const find = (k) => {
    if (!parent.has(k)) parent.set(k, k);
    let r = k;
    while (parent.get(r) !== r) r = parent.get(r);
    while (parent.get(k) !== r) {
      const nxt = parent.get(k);
      parent.set(k, r);
      k = nxt;
    }
    return r;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  // Helper matching geometry.js pinInfo + holeKey(x, y)
  const holeMap = new Map();
  const holeKey = (x, y) => `${Math.round(x * 50)},${Math.round(y * 50)}`;
  const pinWorldPos = (p, def, pn) => {
    const cx = def.w / 2;
    const cy = def.h / 2;
    const rad = ((p.rot || 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rx = (pn.x - cx) * cos - (pn.y - cy) * sin;
    const ry = (pn.x - cx) * sin + (pn.y - cy) * cos;
    return { x: p.x + cx + rx, y: p.y + cy + ry };
  };

  // 1. Register all pins, group breadboard strips, and index breadboard socket coordinates
  for (const p of parts) {
    const def = defs[p.type];
    if (!def) continue;
    const stripFirst = new Map();
    def.pins.forEach((pn, i) => {
      const key = `${p.id}:${i}`;
      find(key);
      if (def.isBoard) {
        if (pn.net) {
          if (!stripFirst.has(pn.net)) stripFirst.set(pn.net, key);
          else union(stripFirst.get(pn.net), key);
        }
        const pos = pinWorldPos(p, def, pn);
        holeMap.set(holeKey(pos.x, pos.y), key);
      }
    });
  }

  // 2. Connect non-board component pins that are snapped onto breadboard holes
  for (const p of parts) {
    const def = defs[p.type];
    if (!def || def.isBoard) continue;
    def.pins.forEach((pn, i) => {
      const pos = pinWorldPos(p, def, pn);
      const boardSocketKey = holeMap.get(holeKey(pos.x, pos.y));
      if (boardSocketKey) {
        union(`${p.id}:${i}`, boardSocketKey);
      }
    });
  }

  // 3. Connect explicit wires
  for (const w of wires) {
    union(`${w.a.p}:${w.a.i}`, `${w.b.p}:${w.b.i}`);
  }

  // 4. Pass-through for 2-pin resistors so UNO -> resistor -> LED forms a circuit
  for (const p of parts) {
    if (p.type === 'resistor') union(`${p.id}:0`, `${p.id}:1`);
  }

  // 5. A slide switch connects COM to NO when closed, or COM to NC when open.
  for (const p of parts) {
    if (p.type !== 'switch') continue;
    union(`${p.id}:0`, p.props?.closed ? `${p.id}:1` : `${p.id}:2`);
  }

  // 6. A three-position slider connects COM to L, R, or neither in the middle.
  for (const p of parts) {
    if (p.type !== 'switch3') continue;
    if (p.props?.pos === 'left') union(`${p.id}:0`, `${p.id}:1`);
    else if (p.props?.pos === 'right') union(`${p.id}:0`, `${p.id}:2`);
  }

  const groups = new Map();
  for (const k of parent.keys()) {
    const root = find(k);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(k);
  }
  return { find, groups };
}

export function unoPinNumber(pinName) {
  const mD = /^D(\d+)\b/.exec(pinName);
  if (mD) return Number(mD[1]);
  const mA = /^A(\d+)\b/.exec(pinName);
  if (mA) return 14 + Number(mA[1]);
  return null;
}

export function stepStatement(stmt, env) {
  let m;
  if ((m = /^(?:int|float|long|bool)\s+([A-Za-z_]\w*)\s*=\s*(.+)$/.exec(stmt))) {
    env.vars[m[1]] = evalExpr(m[2], env);
    return 0;
  }
  if ((m = /^([A-Za-z_]\w*)\s*=\s*(.+)$/.exec(stmt))) {
    env.vars[m[1]] = evalExpr(m[2], env);
    return 0;
  }
  if ((m = /^Serial\.begin\s*\(/.exec(stmt))) return 0;
  if ((m = /^Serial\.(print|println)\s*\((.*)\)$/.exec(stmt))) {
    const val = m[2].trim() ? String(evalExpr(m[2], env)) : '';
    env.serialPrint(val, m[1] === 'println');
    return 0;
  }
  if ((m = /^pinMode\s*\(\s*([^,]+),\s*([^)]+)\)$/.exec(stmt))) {
    env.pinMode(parsePin(m[1]), m[2].trim());
    return 0;
  }
  if ((m = /^digitalWrite\s*\(\s*([^,]+),\s*([^)]+)\)$/.exec(stmt))) {
    env.digitalWrite(parsePin(m[1]), Number(evalExpr(m[2], env)) ? 1 : 0);
    return 0;
  }
  if ((m = /^analogWrite\s*\(\s*([^,]+),\s*([^)]+)\)$/.exec(stmt))) {
    env.analogWrite(parsePin(m[1]), Number(evalExpr(m[2], env)) || 0);
    return 0;
  }
  if ((m = /^tone\s*\(\s*([^,]+),\s*([^,)]+)/.exec(stmt))) {
    env.tone(parsePin(m[1]), Number(evalExpr(m[2], env)) || 440);
    return 0;
  }
  if ((m = /^noTone\s*\(\s*([^)]+)\)$/.exec(stmt))) {
    env.noTone(parsePin(m[1]));
    return 0;
  }
  if ((m = /^delay\s*\(\s*(.+)\)$/.exec(stmt))) {
    return Math.max(10, Math.min(5000, Number(evalExpr(m[1], env)) || 0));
  }
  return 0;
}
