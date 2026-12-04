// Offline Monaco Editor wrapper configured strictly for C/C++ with Arduino IntelliSense.
import { LIBRARY_CATALOG, CLASS_TO_LIB } from './libraries.js';
import { resolvedTheme } from './theme.js';

const CPP_DOCS = {
  pinMode: { sig: 'void pinMode(uint8_t pin, uint8_t mode)', doc: 'Configures the specified pin as INPUT, OUTPUT, or INPUT_PULLUP.' },
  digitalWrite: { sig: 'void digitalWrite(uint8_t pin, uint8_t val)', doc: 'Write HIGH (5V) or LOW (0V) to a digital pin.' },
  digitalRead: { sig: 'int digitalRead(uint8_t pin)', doc: 'Reads the value from a digital pin, either HIGH or LOW.' },
  analogRead: { sig: 'int analogRead(uint8_t pin)', doc: 'Reads the voltage on an analog pin (A0..A5), returning 0..1023.' },
  analogWrite: { sig: 'void analogWrite(uint8_t pin, int val)', doc: 'Writes a PWM wave (0..255 duty cycle) to a PWM-capable pin.' },
  pulseIn: { sig: 'unsigned long pulseIn(uint8_t pin, uint8_t value)', doc: 'Reads a pulse duration in microseconds (e.g. HC-SR04 Echo pin).' },
  tone: { sig: 'void tone(uint8_t pin, unsigned int frequency)', doc: 'Generates a square wave of the specified frequency on a pin.' },
  noTone: { sig: 'void noTone(uint8_t pin)', doc: 'Stops the generation of a square wave triggered by tone().' },
  delay: { sig: 'void delay(unsigned long ms)', doc: 'Pauses the program for the specified number of milliseconds.' },
  delayMicroseconds: { sig: 'void delayMicroseconds(unsigned int us)', doc: 'Pauses the program for the specified number of microseconds.' },
  millis: { sig: 'unsigned long millis()', doc: 'Returns milliseconds elapsed since the Arduino sketch started.' },
  micros: { sig: 'unsigned long micros()', doc: 'Returns microseconds elapsed since the Arduino sketch started.' },
  map: { sig: 'long map(long x, long in_min, long in_max, long out_min, long out_max)', doc: 'Re-maps a number from one range to another.' },
  constrain: { sig: 'T constrain(T x, T a, T b)', doc: 'Constrains a number to be within [a, b].' },
  setup: { sig: 'void setup()', doc: 'Runs once when the sketch starts.' },
  loop: { sig: 'void loop()', doc: 'Runs repeatedly after setup() completes.' },
  Serial: { sig: 'HardwareSerial Serial', doc: 'Serial port for communication with the Serial Monitor.' },
  begin: { sig: 'void Serial.begin(long baud)', doc: 'Sets the data rate in bits per second for serial data transmission.' },
  print: { sig: 'size_t Serial.print(val)', doc: 'Prints data to the serial port as ASCII text.' },
  println: { sig: 'size_t Serial.println(val)', doc: 'Prints data to the serial port followed by a newline.' },
  available: { sig: 'int Serial.available()', doc: 'Returns the number of bytes available to read from the serial buffer.' },
  read: { sig: 'int Serial.read()', doc: 'Reads incoming serial data one byte at a time, or -1 if none.' },
  bitRead: { sig: 'int bitRead(x, n)', doc: 'Reads bit n of numeric variable x (0 or 1).' },
  bitSet: { sig: 'void bitSet(x, n)', doc: 'Sets (writes 1 to) bit n of numeric variable x.' },
  bitClear: { sig: 'void bitClear(x, n)', doc: 'Clears (writes 0 to) bit n of numeric variable x.' },
  bitWrite: { sig: 'void bitWrite(x, n, b)', doc: 'Writes bit b (0 or 1) to bit n of numeric variable x.' },
  bit: { sig: 'unsigned long bit(n)', doc: 'Computes the value of the specified bit (1 << n).' },
  lowByte: { sig: 'byte lowByte(x)', doc: 'Extracts the low-order byte (bits 0..7) of a value.' },
  highByte: { sig: 'byte highByte(x)', doc: 'Extracts the second lowest byte of a value.' },
  sizeof: { sig: 'size_t sizeof(x)', doc: 'Returns the size in bytes of a variable, array, or type.' }
};
for (const lib of LIBRARY_CATALOG) {
  CPP_DOCS[lib.className] = { sig: `class ${lib.className} (#include <${lib.header}>)`, doc: lib.desc };
  for (const [m, info] of Object.entries(lib.methods)) {
    if (!CPP_DOCS[m]) CPP_DOCS[m] = { sig: info.sig, doc: info.doc };
  }
}

const ARDUINO_SNIPPETS = [
  ['pinMode', 'pinMode(${1:13}, ${2:OUTPUT});', 'Configure pin mode'],
  ['digitalWrite', 'digitalWrite(${1:13}, ${2:HIGH});', 'Write HIGH or LOW to digital pin'],
  ['digitalRead', 'digitalRead(${1:2})', 'Read digital pin state'],
  ['analogRead', 'analogRead(${1:A0})', 'Read analog input (0..1023)'],
  ['analogWrite', 'analogWrite(${1:9}, ${2:128});', 'Write PWM duty cycle (0..255)'],
  ['pulseIn', 'pulseIn(${1:6}, ${2:HIGH})', 'Measure pulse width in microseconds'],
  ['tone', 'tone(${1:8}, ${2:440});', 'Play square wave tone'],
  ['noTone', 'noTone(${1:8});', 'Stop tone'],
  ['delay', 'delay(${1:500});', 'Pause execution (ms)'],
  ['delayMicroseconds', 'delayMicroseconds(${1:100});', 'Pause execution (us)'],
  ['millis', 'millis()', 'Elapsed milliseconds'],
  ['micros', 'micros()', 'Elapsed microseconds'],
  ['map', 'map(${1:val}, ${2:0}, ${3:1023}, ${4:0}, ${5:255})', 'Map value across ranges'],
  ['constrain', 'constrain(${1:val}, ${2:0}, ${3:255})', 'Clamp value to range'],
  ['min', 'min(${1:a}, ${2:b})', 'Minimum of two values'],
  ['max', 'max(${1:a}, ${2:b})', 'Maximum of two values'],
  ['abs', 'abs(${1:x})', 'Absolute value'],
  ['random', 'random(${1:0}, ${2:100})', 'Pseudo-random integer'],
  ['bitRead', 'bitRead(${1:x}, ${2:bit})', 'Read bit n of x'],
  ['bitSet', 'bitSet(${1:x}, ${2:bit});', 'Set bit n of x'],
  ['bitClear', 'bitClear(${1:x}, ${2:bit});', 'Clear bit n of x'],
  ['bitWrite', 'bitWrite(${1:x}, ${2:bit}, ${3:1});', 'Write bit n of x'],
  ['sizeof', 'sizeof(${1:arr})', 'Size in bytes']
];

const ARDUINO_CONSTS = [
  'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'LED_BUILTIN',
  'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'Serial', 'true', 'false',
  'HEX', 'BIN', 'OCT', 'DEC', 'PI'
];

const CPP_KEYWORDS = [
  'void', 'int', 'long', 'short', 'byte', 'char', 'bool', 'boolean',
  'float', 'double', 'String', 'uint8_t', 'uint16_t', 'uint32_t',
  'int8_t', 'int16_t', 'int32_t', 'size_t', 'word',
  'unsigned', 'signed', 'const', 'static', 'volatile', 'PROGMEM', 'enum', 'struct',
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue', 'return'
];

const SERIAL_MEMBERS = [
  ['begin', 'begin(${1:9600});', 'Initialize serial baud rate'],
  ['print', 'print(${1:"hello"});', 'Print without newline'],
  ['println', 'println(${1:"hello"});', 'Print with newline'],
  ['available', 'available()', 'Bytes available to read'],
  ['read', 'read()', 'Read next byte']
];

let monacoLoadPromise = null;
let cppConfigured = false;
let activeInstalledHeaders = () => new Set();

function loadMonacoAmd() {
  if (window.monaco) return Promise.resolve(window.monaco);
  if (monacoLoadPromise) return monacoLoadPromise;
  monacoLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/vendor/monaco/loader.js';
    script.async = true;
    script.onload = () => {
      if (!window.require) {
        reject(new Error('Monaco AMD loader missing'));
        return;
      }
      window.require.config({ paths: { vs: '/vendor/monaco' } });
      window.require(['vs/editor/editor.main'], () => {
        if (window.monaco) resolve(window.monaco);
        else reject(new Error('Monaco failed to initialize'));
      }, reject);
    };
    script.onerror = () => reject(new Error('Failed to load Monaco loader'));
    document.head.appendChild(script);
  });
  return monacoLoadPromise;
}

function extractUserSymbols(src) {
  const syms = new Set();
  const fnRe = /\b(?:void|int|long|short|byte|char|bool|boolean|float|double|String|uint8_t|uint16_t|uint32_t|int8_t|int16_t|int32_t|size_t|word|struct|enum)\s+([A-Za-z_]\w*)\s*(?:\(|=|;|\[|\{)/g;
  const defRe = /^#\s*define\s+([A-Za-z_]\w*)/gm;
  let m;
  while ((m = fnRe.exec(src))) syms.add(m[1]);
  while ((m = defRe.exec(src))) syms.add(m[1]);
  return [...syms];
}

function extractObjVars(src) {
  const map = new Map();
  const names = Object.keys(CLASS_TO_LIB).join('|');
  const re = new RegExp(`\\b(${names})\\s+([A-Za-z_]\\w*)`, 'g');
  let m;
  while ((m = re.exec(src))) map.set(m[2], m[1]);
  return map;
}

function configureCppOnly(monaco) {
  if (cppConfigured) return;
  cppConfigured = true;

  monaco.editor.defineTheme('embedsim-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: '3cb6f4', fontStyle: 'bold' },
      { token: 'number', foreground: 'fbbf24' },
      { token: 'string', foreground: '4ade80' },
      { token: 'comment', foreground: '64748b', fontStyle: 'italic' }
    ],
    colors: {
      'editor.background': '#050913',
      'editor.foreground': '#dce6f6',
      'editorLineNumber.foreground': '#475569',
      'editorLineNumber.activeForeground': '#3cb6f4',
      'editor.lineHighlightBackground': '#0b1222',
      'editorCursor.foreground': '#3cb6f4',
      'editor.selectionBackground': '#1e3a5f'
    }
  });

  monaco.languages.registerCompletionItemProvider('cpp', {
    triggerCharacters: ['.'],
    provideCompletionItems(model, position) {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn
      };
      const linePrefix = model.getValueInRange({
        startLineNumber: position.lineNumber,
        startColumn: 1,
        endLineNumber: position.lineNumber,
        endColumn: position.column
      });

      const installed = activeInstalledHeaders();
      const src = model.getValue();

      const memberMatch = /([A-Za-z_]\w*)\.\w*$/.exec(linePrefix);
      if (memberMatch) {
        const target = memberMatch[1];
        if (target === 'Serial') {
          return {
            suggestions: SERIAL_MEMBERS.map(([label, insertText, detail]) => ({
              label,
              kind: monaco.languages.CompletionItemKind.Method,
              insertText,
              insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              detail,
              range
            }))
          };
        }
        const clsName = extractObjVars(src).get(target);
        const lib = clsName ? CLASS_TO_LIB[clsName] : null;
        if (lib && installed.has(lib.header)) {
          return {
            suggestions: Object.entries(lib.methods).map(([label, info]) => ({
              label,
              kind: monaco.languages.CompletionItemKind.Method,
              insertText: info.snippet,
              insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              detail: info.sig,
              range
            }))
          };
        }
      }

      if (/^#\s*include\s*[<"][^">]*$/.test(linePrefix)) {
        return {
          suggestions: LIBRARY_CATALOG.filter((l) => installed.has(l.header)).map((l) => ({
            label: l.header,
            kind: monaco.languages.CompletionItemKind.File,
            insertText: l.header,
            detail: `${l.name} (${l.version})`,
            range
          }))
        };
      }

      const libItems = [];
      for (const lib of LIBRARY_CATALOG) {
        if (!installed.has(lib.header)) continue;
        libItems.push({
          label: lib.className,
          kind: monaco.languages.CompletionItemKind.Class,
          insertText: lib.className,
          detail: `${lib.name} (${lib.header})`,
          range
        });
        if (lib.consts) {
          for (const k of Object.keys(lib.consts)) {
            libItems.push({
              label: k,
              kind: monaco.languages.CompletionItemKind.Constant,
              insertText: k,
              detail: lib.name,
              range
            });
          }
        }
      }

      const suggestions = [
        ...libItems,
        ...ARDUINO_SNIPPETS.map(([label, insertText, detail]) => ({
          label,
          kind: monaco.languages.CompletionItemKind.Function,
          insertText,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          detail,
          range
        })),
        ...ARDUINO_CONSTS.map((label) => ({
          label,
          kind: monaco.languages.CompletionItemKind.Constant,
          insertText: label,
          detail: 'Arduino constant',
          range
        })),
        ...CPP_KEYWORDS.map((label) => ({
          label,
          kind: monaco.languages.CompletionItemKind.Keyword,
          insertText: label,
          range
        })),
        ...extractUserSymbols(src).map((label) => ({
          label,
          kind: monaco.languages.CompletionItemKind.Variable,
          insertText: label,
          detail: 'Sketch symbol',
          range
        }))
      ];
      return { suggestions };
    }
  });

  monaco.languages.registerHoverProvider('cpp', {
    provideHover(model, position) {
      const w = model.getWordAtPosition(position);
      if (!w) return null;
      const info = CPP_DOCS[w.word];
      if (!info) return null;
      return {
        range: new monaco.Range(position.lineNumber, w.startColumn, position.lineNumber, w.endColumn),
        contents: [
          { value: `\`\`\`cpp\n${info.sig}\n\`\`\`` },
          { value: info.doc }
        ]
      };
    }
  });
}

export async function createCppEditor(container, { initialValue = '', onChange, onRun, getInstalledHeaders }) {
  if (getInstalledHeaders) activeInstalledHeaders = getInstalledHeaders;
  let value = initialValue;
  let editor = null;
  let monacoRef = null;
  let pendingMarkers = [];

  // Immediate fallback textarea while Monaco loads (or if offline bundle missing)
  const fallback = document.createElement('textarea');
  fallback.className = 'sketch-fallback';
  fallback.spellcheck = false;
  fallback.value = initialValue;
  fallback.setAttribute('aria-label', 'C/C++ Sketch Editor');
  fallback.addEventListener('input', () => {
    value = fallback.value;
    if (onChange) onChange(value);
  });
  container.appendChild(fallback);

  const api = {
    getValue: () => (editor ? editor.getValue() : value),
    setValue(next) {
      value = String(next ?? '');
      if (editor) {
        if (editor.getValue() !== value) editor.setValue(value);
      } else {
        fallback.value = value;
      }
    },
    setMarkers(diags = []) {
      pendingMarkers = diags;
      if (!editor || !monacoRef) return;
      const model = editor.getModel();
      if (!model) return;
      monacoRef.editor.setModelMarkers(
        model,
        'arduino-cpp',
        diags.map((d) => ({
          startLineNumber: d.line || 1,
          startColumn: d.col || 1,
          endLineNumber: d.line || 1,
          endColumn: Math.max((d.col || 1) + 1, d.endCol || (d.col || 1) + 1),
          message: d.message,
          severity: monacoRef.MarkerSeverity.Error
        }))
      );
    },
    layout() {
      if (editor) editor.layout();
    },
    setReadOnly(readOnly) {
      fallback.readOnly = !!readOnly;
      if (editor) editor.updateOptions({ readOnly: !!readOnly });
    },
    isMonaco: () => !!editor
  };

  try {
    const monaco = await loadMonacoAmd();
    monacoRef = monaco;
    configureCppOnly(monaco);
    fallback.remove();
    editor = monaco.editor.create(container, {
      value,
      language: 'cpp',
      theme: resolvedTheme() === 'light' ? 'vs' : 'embedsim-dark',
      automaticLayout: true,
      allowOverflow: false,
      fixedOverflowWidgets: false,
      hover: { enabled: true, above: false },
      minimap: { enabled: false },
      fontSize: 12.5,
      fontFamily: 'JetBrains Mono, ui-monospace, SFMono-Regular, Consolas, monospace',
      lineNumbersMinChars: 3,
      scrollBeyondLastLine: false,
      tabSize: 2,
      suggestOnTriggerCharacters: true,
      quickSuggestions: { other: true, comments: false, strings: false },
      parameterHints: { enabled: true },
      padding: { top: 8, bottom: 8 }
    });

    const applyTheme = () => monaco.editor.setTheme(resolvedTheme() === 'light' ? 'vs' : 'embedsim-dark');
    window.addEventListener('arduino-bench:theme', applyTheme);

    editor.onDidChangeModelContent(() => {
      value = editor.getValue();
      if (onChange) onChange(value);
    });
    if (onRun) {
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, onRun);
    }
    if (pendingMarkers.length) api.setMarkers(pendingMarkers);
  } catch {
    /* Fallback textarea remains active if Monaco assets are unavailable */
  }

  return api;
}
