// Offline C/C++ (Arduino subset) lexer, parser, semantic checker, and cooperative VM.
import { CLASS_TO_LIB, HEADER_TO_LIB } from './libraries.js';

const TYPES = new Set([
  'void', 'int', 'long', 'short', 'byte', 'char', 'bool', 'boolean',
  'float', 'double', 'String', 'uint8_t', 'uint16_t', 'uint32_t',
  'int8_t', 'int16_t', 'int32_t', 'size_t', 'word',
  ...Object.keys(CLASS_TO_LIB)
]);
const MODIFIERS = new Set(['const', 'static', 'unsigned', 'signed', 'volatile', 'inline', 'PROGMEM']);

const BUILTIN_CONSTS = {
  HIGH: 1, LOW: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2,
  LED_BUILTIN: 13, A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19,
  true: 1, false: 0, PI: Math.PI,
  DEC: 10, HEX: 16, OCT: 8, BIN: 2
};

const BUILTIN_SIGS = {
  pinMode: [2, 2],
  digitalWrite: [2, 2],
  digitalRead: [1, 1],
  analogRead: [1, 1],
  analogWrite: [2, 2],
  pulseIn: [2, 3],
  tone: [2, 3],
  noTone: [1, 1],
  delay: [1, 1],
  delayMicroseconds: [1, 1],
  millis: [0, 0],
  micros: [0, 0],
  map: [5, 5],
  constrain: [3, 3],
  min: [2, 2],
  max: [2, 2],
  abs: [1, 1],
  sqrt: [1, 1],
  pow: [2, 2],
  sin: [1, 1],
  cos: [1, 1],
  random: [1, 2],
  randomSeed: [1, 1],
  bitRead: [2, 2],
  bitSet: [2, 2],
  bitClear: [2, 2],
  bitWrite: [3, 3],
  bit: [1, 1],
  lowByte: [1, 1],
  highByte: [1, 1],
  pgm_read_byte: [1, 1],
  pgm_read_word: [1, 1]
};

const SERIAL_SIGS = {
  begin: [1, 1],
  print: [1, 2],
  println: [0, 2],
  available: [0, 0],
  read: [0, 0],
  flush: [0, 0]
};

const STRING_SIGS = {
  length: [0, 0],
  charAt: [1, 1],
  substring: [1, 2],
  toInt: [0, 0],
  toFloat: [0, 0],
  equals: [1, 1],
  indexOf: [1, 2],
  trim: [0, 0]
};

const THREE_OPS = ['<<=', '>>='];
const MULTI_OPS = [
  '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=',
  '==', '!=', '<=', '>=', '&&', '||', '<<', '>>'
];

export function tokenize(src) {
  const s = String(src || '');
  const tokens = [];
  const errors = [];
  const includes = [];
  const macros = new Map();
  let i = 0;
  let line = 1;
  let col = 1;

  const adv = (n = 1) => {
    for (let k = 0; k < n; k++) {
      if (s[i] === '\n') { line += 1; col = 1; }
      else col += 1;
      i += 1;
    }
  };

  while (i < s.length) {
    const ch = s[i];
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      adv(1);
      continue;
    }
    if (ch === '/' && s[i + 1] === '/') {
      while (i < s.length && s[i] !== '\n') adv(1);
      continue;
    }
    if (ch === '/' && s[i + 1] === '*') {
      const sl = line, sc = col;
      adv(2);
      while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) adv(1);
      if (i >= s.length) errors.push({ line: sl, col: sc, endCol: sc + 2, message: 'Unterminated block comment', severity: 'error' });
      else adv(2);
      continue;
    }
    // Preprocessor directives (#define / #include)
    if (ch === '#') {
      const startLine = line;
      const startCol = col;
      let raw = '';
      while (i < s.length && s[i] !== '\n') { raw += s[i]; adv(1); }
      const trimmed = raw.trim();
      const inc = /^#\s*include\s*[<"]([^">]+)[>"]/.exec(trimmed);
      if (inc) {
        includes.push({ header: inc[1], line: startLine, col: startCol, endCol: col });
      }
      const def = /^#\s*define\s+([A-Za-z_]\w*)\s+(.+)$/.exec(trimmed);
      if (def) {
        const sub = tokenize(def[2]);
        const macroToks = sub.tokens.filter((t) => t.t !== 'eof');
        if (!sub.errors.length && macroToks.length) {
          macros.set(def[1], macroToks.map((t) => ({ ...t, line: startLine })));
        }
      }
      continue;
    }
    // String literal
    if (ch === '"') {
      const sl = line, sc = col;
      let val = '';
      adv(1);
      while (i < s.length && s[i] !== '"' && s[i] !== '\n') {
        if (s[i] === '\\' && i + 1 < s.length) {
          adv(1);
          const esc = { n: '\n', t: '\t', r: '\r', '\\': '\\', '"': '"' }[s[i]] ?? s[i];
          val += esc;
          adv(1);
        } else {
          val += s[i];
          adv(1);
        }
      }
      if (s[i] !== '"') errors.push({ line: sl, col: sc, endCol: col, message: 'Unterminated string literal', severity: 'error' });
      else adv(1);
      tokens.push({ t: 'str', v: val, line: sl, col: sc, endCol: col });
      continue;
    }
    // Char literal
    if (ch === "'") {
      const sl = line, sc = col;
      adv(1);
      let code = 0;
      if (s[i] === '\\' && i + 1 < s.length) {
        adv(1);
        const map = { n: 10, t: 9, r: 13, '0': 0, '\\': 92, "'": 39 };
        code = map[s[i]] ?? s.charCodeAt(i);
        adv(1);
      } else if (i < s.length && s[i] !== "'") {
        code = s.charCodeAt(i);
        adv(1);
      }
      if (s[i] !== "'") errors.push({ line: sl, col: sc, endCol: col, message: 'Unterminated char literal', severity: 'error' });
      else adv(1);
      tokens.push({ t: 'num', v: code, line: sl, col: sc, endCol: col });
      continue;
    }
    // Number literal
    if ((ch >= '0' && ch <= '9') || (ch === '.' && s[i + 1] >= '0' && s[i + 1] <= '9')) {
      const sl = line, sc = col;
      const slice = s.slice(i);
      const m = /^(?:0x[0-9a-fA-F]+|0b[01]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\.\d+)[uUlLfF]*/.exec(slice);
      const raw = m[0];
      adv(raw.length);
      const clean = raw.replace(/[uUlLfF]+$/, '');
      const val = clean.startsWith('0b') ? parseInt(clean.slice(2), 2) : Number(clean);
      tokens.push({ t: 'num', v: val, line: sl, col: sc, endCol: col });
      continue;
    }
    // Identifier / keyword / macro
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
      const sl = line, sc = col;
      let id = '';
      while (i < s.length && /[A-Za-z0-9_]/.test(s[i])) { id += s[i]; adv(1); }
      if (macros.has(id)) {
        for (const mt of macros.get(id)) tokens.push({ ...mt, line: sl, col: sc, endCol: col });
      } else {
        tokens.push({ t: 'id', v: id, line: sl, col: sc, endCol: col });
      }
      continue;
    }
    // Multi-char operators
    const three = s.slice(i, i + 3);
    if (THREE_OPS.includes(three)) {
      const sl = line, sc = col;
      adv(3);
      tokens.push({ t: 'op', v: three, line: sl, col: sc, endCol: col });
      continue;
    }
    const two = s.slice(i, i + 2);
    if (MULTI_OPS.includes(two)) {
      const sl = line, sc = col;
      adv(2);
      tokens.push({ t: 'op', v: two, line: sl, col: sc, endCol: col });
      continue;
    }
    if ('+-*/%=<>!&|^~?:'.includes(ch)) {
      const sl = line, sc = col;
      adv(1);
      tokens.push({ t: 'op', v: ch, line: sl, col: sc, endCol: col });
      continue;
    }
    if ('(){}[];,.'.includes(ch)) {
      const sl = line, sc = col;
      adv(1);
      tokens.push({ t: 'punc', v: ch, line: sl, col: sc, endCol: col });
      continue;
    }
    errors.push({ line, col, endCol: col + 1, message: `Unexpected character '${ch}'`, severity: 'error' });
    adv(1);
  }

  tokens.push({ t: 'eof', v: '', line, col, endCol: col });
  return { tokens, errors, includes };
}

export function compileArduino(src, installedHeaders = null) {
  const { tokens, errors, includes } = tokenize(src);
  const diags = [...errors];
  const includedHeaders = new Set();
  const libConsts = {};

  for (const inc of includes) {
    includedHeaders.add(inc.header);
    const lib = HEADER_TO_LIB[inc.header];
    if (lib) {
      if (installedHeaders && !installedHeaders.has(inc.header)) {
        diags.push({
          line: inc.line,
          col: inc.col,
          endCol: inc.endCol,
          message: `${inc.header}: Library not installed — install "${lib.name}" in the Libs tab`,
          severity: 'error'
        });
      }
      if (lib.consts) Object.assign(libConsts, lib.consts);
    }
  }

  let pos = 0;
  const types = new Set(TYPES);
  const structTypes = new Map();

  const peek = (offset = 0) => tokens[Math.min(pos + offset, tokens.length - 1)];
  const at = (v, offset = 0) => peek(offset).v === v;
  const next = () => tokens[Math.min(pos++, tokens.length - 1)];

  const fail = (tok, message) => {
    const err = new Error(message);
    err.diag = {
      line: tok.line,
      col: tok.col,
      endCol: tok.endCol || tok.col + 1,
      message,
      severity: 'error'
    };
    throw err;
  };

  const expect = (v, msg) => {
    const t = peek();
    if (t.v !== v) fail(t, msg || `Expected '${v}', found '${t.v || 'EOF'}'`);
    return next();
  };

  const isTypeStart = (offset = 0) => {
    const t = peek(offset);
    return t.t === 'id' && (types.has(t.v) || MODIFIERS.has(t.v));
  };

  function parseDeclType() {
    let isStatic = false;
    while (peek().t === 'id' && MODIFIERS.has(peek().v)) {
      if (next().v === 'static') isStatic = true;
    }
    const type = (peek().t === 'id' && types.has(peek().v)) ? next().v : 'int';
    while (peek().t === 'id' && MODIFIERS.has(peek().v)) {
      if (next().v === 'static') isStatic = true;
    }
    while (at('*') || at('&')) next();
    return { type, isStatic };
  }

  function parseType() { return parseDeclType().type; }

  function parseInitializer() {
    if (at('{')) {
      next();
      const items = [];
      while (!at('}') && !at('')) {
        items.push(parseInitializer());
        if (at(',')) next();
        else break;
      }
      expect('}', "Expected '}' to close initializer list");
      return { k: 'arrayInit', items };
    }
    return parseExpr();
  }

  function parseVarDecl(typeInfo) {
    const typeName = typeof typeInfo === 'string' ? typeInfo : typeInfo.type;
    const isStatic = typeof typeInfo === 'string' ? false : !!typeInfo.isStatic;
    const vars = [];
    while (true) {
      while (at('*') || at('&')) next();
      const id = peek();
      if (id.t !== 'id') fail(id, `Expected identifier after '${typeName}'`);
      next();
      const dims = [];
      let ctorArgs = null;
      while (at('[')) {
        next();
        dims.push(at(']') ? null : parseExpr());
        expect(']', "Expected ']'");
      }
      while (peek().t === 'id' && MODIFIERS.has(peek().v)) next();
      if (!dims.length && CLASS_TO_LIB[typeName] && at('(')) {
        next();
        ctorArgs = [];
        while (!at(')') && peek().t !== 'eof') {
          ctorArgs.push(parseExpr());
          if (at(',')) next();
          else break;
        }
        expect(')', "Expected ')' after constructor arguments");
      }
      let init = null;
      if (at('=')) {
        next();
        init = parseInitializer();
      }
      vars.push({
        name: id.v, type: typeName, isStatic,
        isArray: dims.length > 0, dims, sizeExpr: dims[0] || null,
        ctorArgs, init, tok: id
      });
      if (at(',')) next();
      else break;
    }
    expect(';', "Expected ';' after declaration");
    return { k: 'varDecl', vars };
  }

  function parseBlock() {
    expect('{', "Expected '{'");
    const body = [];
    while (!at('}') && peek().t !== 'eof') {
      try {
        body.push(parseStmt());
      } catch (err) {
        if (err.diag) diags.push(err.diag);
        else throw err;
        // Panic-mode recovery to next ';' or '}'
        while (peek().t !== 'eof' && !at(';') && !at('}')) next();
        if (at(';')) next();
      }
    }
    expect('}', "Expected '}'");
    return { k: 'block', body };
  }

  function parseStmt() {
    if (at('{')) return parseBlock();
    if (at(';')) { next(); return { k: 'empty' }; }
    if (at('if')) {
      next();
      expect('(', "Expected '(' after 'if'");
      const cond = parseExpr();
      expect(')', "Expected ')' after condition");
      const thenS = parseStmt();
      let elseS = null;
      if (at('else')) { next(); elseS = parseStmt(); }
      return { k: 'if', cond, thenS, elseS };
    }
    if (at('while')) {
      next();
      expect('(', "Expected '(' after 'while'");
      const cond = parseExpr();
      expect(')', "Expected ')'");
      return { k: 'while', cond, body: parseStmt() };
    }
    if (at('do')) {
      next();
      const body = parseStmt();
      expect('while', "Expected 'while' after 'do' body");
      expect('(', "Expected '('");
      const cond = parseExpr();
      expect(')', "Expected ')'");
      expect(';', "Expected ';'");
      return { k: 'doWhile', body, cond };
    }
    if (at('for')) {
      next();
      expect('(', "Expected '(' after 'for'");
      let init = null;
      if (!at(';')) {
        if (isTypeStart()) init = parseVarDecl(parseDeclType());
        else { init = { k: 'expr', expr: parseCommaExpr() }; expect(';', "Expected ';' in 'for'"); }
      } else next();
      const cond = at(';') ? null : parseExpr();
      expect(';', "Expected ';' after 'for' condition");
      const step = at(')') ? null : parseCommaExpr();
      expect(')', "Expected ')' after 'for' header");
      return { k: 'for', init, cond, step, body: parseStmt() };
    }
    if (at('switch')) {
      next();
      expect('(', "Expected '(' after 'switch'");
      const expr = parseExpr();
      expect(')', "Expected ')'");
      expect('{', "Expected '{'");
      const cases = [];
      while (!at('}') && peek().t !== 'eof') {
        if (at('case')) {
          next();
          const val = parseExpr();
          expect(':', "Expected ':' after case value");
          const stmts = [];
          while (!at('case') && !at('default') && !at('}') && peek().t !== 'eof') stmts.push(parseStmt());
          cases.push({ val, stmts });
        } else if (at('default')) {
          next();
          expect(':', "Expected ':' after default");
          const stmts = [];
          while (!at('case') && !at('default') && !at('}') && peek().t !== 'eof') stmts.push(parseStmt());
          cases.push({ val: null, stmts });
        } else fail(peek(), "Expected 'case' or 'default' inside switch");
      }
      expect('}', "Expected '}'");
      return { k: 'switch', expr, cases };
    }
    if (at('return')) {
      next();
      const expr = at(';') ? null : parseExpr();
      expect(';', "Expected ';' after return");
      return { k: 'return', expr };
    }
    if (at('break')) { next(); expect(';', "Expected ';'"); return { k: 'break' }; }
    if (at('continue')) { next(); expect(';', "Expected ';'"); return { k: 'continue' }; }
    if (isTypeStart()) return parseVarDecl(parseDeclType());
    const expr = parseExpr();
    expect(';', "Expected ';'");
    return { k: 'expr', expr };
  }

  function parseCommaExpr() {
    const exprs = [parseExpr()];
    while (at(',')) { next(); exprs.push(parseExpr()); }
    return exprs.length === 1 ? exprs[0] : { k: 'seq', exprs, tok: exprs[0].tok };
  }

  function parseExpr() { return parseAssign(); }

  function parseAssign() {
    const left = parseTernary();
    if (peek().t === 'op' && ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='].includes(peek().v)) {
      const op = next().v;
      return { k: 'assign', op, left, right: parseAssign(), tok: left.tok };
    }
    return left;
  }

  function parseTernary() {
    const cond = parseOr();
    if (at('?')) {
      next();
      const a = parseExpr();
      expect(':', "Expected ':' in ternary expression");
      const b = parseTernary();
      return { k: 'ternary', cond, a, b };
    }
    return cond;
  }

  const binLevel = (nextFn, ops) => () => {
    let node = nextFn();
    while (peek().t === 'op' && ops.includes(peek().v)) {
      const op = next().v;
      node = { k: 'bin', op, left: node, right: nextFn(), tok: node.tok };
    }
    return node;
  };

  const parseMul = binLevel(parseUnary, ['*', '/', '%']);
  const parseAdd = binLevel(parseMul, ['+', '-']);
  const parseShift = binLevel(parseAdd, ['<<', '>>']);
  const parseRel = binLevel(parseShift, ['<', '<=', '>', '>=']);
  const parseEq = binLevel(parseRel, ['==', '!=']);
  const parseBitAnd = binLevel(parseEq, ['&']);
  const parseBitXor = binLevel(parseBitAnd, ['^']);
  const parseBitOr = binLevel(parseBitXor, ['|']);
  const parseAnd = binLevel(parseBitOr, ['&&']);
  const parseOr = binLevel(parseAnd, ['||']);

  function parseUnary() {
    if (at('sizeof')) {
      const tok = next();
      if (at('(')) {
        next();
        if (isTypeStart()) {
          const t = parseType();
          expect(')', "Expected ')' after type in sizeof");
          return { k: 'sizeofType', type: t, tok };
        }
        const expr = parseExpr();
        expect(')', "Expected ')' after sizeof");
        return { k: 'sizeofExpr', expr, tok };
      }
      return { k: 'sizeofExpr', expr: parseUnary(), tok };
    }
    if (at('(') && isTypeStart(1)) {
      next();
      const castType = parseType();
      expect(')', "Expected ')' in cast");
      return { k: 'cast', type: castType, expr: parseUnary() };
    }
    if (peek().t === 'op' && ['!', '-', '+', '~', '++', '--'].includes(peek().v)) {
      const tok = next();
      return { k: 'unary', op: tok.v, expr: parseUnary(), tok };
    }
    return parsePostfix();
  }

  function parsePostfix() {
    let node = parsePrimary();
    while (true) {
      if (at('(')) {
        const tok = next();
        const args = [];
        while (!at(')') && peek().t !== 'eof') {
          args.push(parseExpr());
          if (at(',')) next();
          else break;
        }
        expect(')', "Expected ')' after arguments");
        node = { k: 'call', callee: node, args, tok: node.tok || tok };
      } else if (at('[')) {
        const tok = next();
        const index = parseExpr();
        expect(']', "Expected ']'");
        node = { k: 'index', target: node, index, tok };
      } else if (at('.')) {
        const tok = next();
        const prop = peek();
        if (prop.t !== 'id') fail(prop, "Expected member name after '.'");
        next();
        node = { k: 'member', target: node, prop: prop.v, tok: prop };
      } else if (peek().t === 'op' && (at('++') || at('--'))) {
        const op = next().v;
        node = { k: 'post', op, expr: node, tok: node.tok };
      } else {
        break;
      }
    }
    return node;
  }

  function parsePrimary() {
    const t = peek();
    if (t.t === 'num' || t.t === 'str') { next(); return { k: 'lit', v: t.v, tok: t }; }
    if (t.t === 'id') { next(); return { k: 'id', name: t.v, tok: t }; }
    if (t.v === '(') {
      next();
      const e = parseExpr();
      expect(')', "Expected ')'");
      return e;
    }
    fail(t, `Unexpected token '${t.v || 'EOF'}'`);
  }

  const globals = [];
  const functions = new Map();
  const prototypes = new Map();

  while (peek().t !== 'eof') {
    try {
      if (at('enum')) {
        next();
        if (peek().t === 'id') { types.add(next().v); }
        expect('{', "Expected '{' after enum");
        const entries = [];
        while (!at('}') && peek().t !== 'eof') {
          const id = peek();
          if (id.t !== 'id') fail(id, 'Expected enumerator name');
          next();
          let valExpr = null;
          if (at('=')) { next(); valExpr = parseExpr(); }
          entries.push({ name: id.v, valExpr, tok: id });
          if (at(',')) next();
          else break;
        }
        expect('}', "Expected '}' after enum");
        expect(';', "Expected ';' after enum");
        globals.push({ k: 'enumDecl', entries });
        continue;
      }
      if (at('struct')) {
        next();
        const sTok = peek();
        if (sTok.t !== 'id') fail(sTok, 'Expected struct name');
        next();
        expect('{', "Expected '{' after struct name");
        const fields = [];
        while (!at('}') && peek().t !== 'eof') {
          const ft = parseDeclType();
          const fdecl = parseVarDecl(ft);
          for (const fv of fdecl.vars) fields.push(fv);
        }
        expect('}', "Expected '}' after struct");
        expect(';', "Expected ';' after struct");
        types.add(sTok.v);
        structTypes.set(sTok.v, fields);
        continue;
      }
      const declType = parseDeclType();
      const retType = declType.type;
      const nameTok = peek();
      if (nameTok.t !== 'id') fail(nameTok, `Expected declaration name, found '${nameTok.v}'`);
      if (!CLASS_TO_LIB[retType] && peek(1).v === '(') {
        next(); // name
        next(); // '('
        const params = [];
        let pIdx = 0;
        while (!at(')') && peek().t !== 'eof') {
          if (peek().v === 'void' && peek(1).v === ')') { next(); break; }
          const pt = parseType();
          let pname = `_p${pIdx++}`;
          let ptok = peek();
          if (ptok.t === 'id' && !at(',') && !at(')')) {
            pname = next().v;
          }
          while (at('[')) { next(); if (!at(']')) parseExpr(); expect(']', "Expected ']'"); }
          params.push({ type: pt, name: pname, tok: ptok });
          if (at(',')) next();
          else break;
        }
        expect(')', "Expected ')'");
        if (at(';')) {
          next();
          prototypes.set(nameTok.v, { name: nameTok.v, retType, params, tok: nameTok });
        } else {
          const body = parseBlock();
          functions.set(nameTok.v, { name: nameTok.v, retType, params, body, tok: nameTok });
        }
      } else {
        globals.push(parseVarDecl(declType));
      }
    } catch (err) {
      if (err.diag) diags.push(err.diag);
      else throw err;
      while (peek().t !== 'eof' && !at(';') && !at('}')) next();
      if (at(';') || at('}')) next();
    }
  }

  // Semantic checks: entrypoints, undeclared symbols, built-in arg counts
  if (!diags.length) {
    if (!functions.has('setup')) {
      diags.push({ line: 1, col: 1, endCol: 2, message: 'Missing required void setup() function', severity: 'error' });
    }
    if (!functions.has('loop')) {
      diags.push({ line: 1, col: 1, endCol: 2, message: 'Missing required void loop() function', severity: 'error' });
    }
  }

  const globalNames = new Map();
  for (const k of Object.keys(BUILTIN_CONSTS)) globalNames.set(k, 'const');
  for (const k of Object.keys(libConsts)) globalNames.set(k, 'const');
  globalNames.set('Serial', 'Serial');
  for (const decl of globals) {
    if (decl.k === 'enumDecl') {
      for (const e of decl.entries) globalNames.set(e.name, 'int');
      continue;
    }
    for (const v of decl.vars) {
      const lib = CLASS_TO_LIB[v.type];
      if (lib && !includedHeaders.has(lib.header)) {
        diags.push({
          line: v.tok.line, col: v.tok.col, endCol: v.tok.endCol,
          message: `Add #include <${lib.header}> to use ${v.type}`, severity: 'error'
        });
      }
      globalNames.set(v.name, v.type);
    }
  }

  function checkExpr(e, scope) {
    if (!e) return;
    if (e.k === 'id') {
      if (!scope.has(e.name) && !functions.has(e.name) && !prototypes.has(e.name) && !BUILTIN_SIGS[e.name]) {
        diags.push({
          line: e.tok.line, col: e.tok.col, endCol: e.tok.endCol,
          message: `'${e.name}' was not declared in this scope`, severity: 'error'
        });
      }
      return;
    }
    if (e.k === 'call') {
      if (e.callee.k === 'member' && e.callee.target.k === 'id') {
        const targetName = e.callee.target.name;
        const prop = e.callee.prop;
        if (targetName === 'Serial') {
          const sig = SERIAL_SIGS[prop];
          if (!sig) {
            diags.push({ line: e.callee.tok.line, col: e.callee.tok.col, endCol: e.callee.tok.endCol, message: `Unknown Serial method '${prop}'`, severity: 'error' });
          } else if (e.args.length < sig[0] || e.args.length > sig[1]) {
            diags.push({ line: e.tok.line, col: e.tok.col, endCol: e.tok.endCol, message: `Serial.${prop}() expects ${sig[0]}..${sig[1]} argument(s)`, severity: 'error' });
          }
        } else {
          const tType = scope.get(targetName);
          if (tType === 'String') {
            const ssig = STRING_SIGS[prop];
            if (!ssig) {
              diags.push({ line: e.callee.tok.line, col: e.callee.tok.col, endCol: e.callee.tok.endCol, message: `String has no method '${prop}'`, severity: 'error' });
            } else if (e.args.length < ssig[0] || e.args.length > ssig[1]) {
              diags.push({ line: e.tok.line, col: e.tok.col, endCol: e.tok.endCol, message: `${targetName}.${prop}() expects ${ssig[0]}..${ssig[1]} argument(s)`, severity: 'error' });
            }
          } else {
            const lib = CLASS_TO_LIB[tType];
            if (!lib) {
              diags.push({ line: e.callee.tok.line, col: e.callee.tok.col, endCol: e.callee.tok.endCol, message: `'${targetName}' does not have method '${prop}'`, severity: 'error' });
            } else {
              const msig = lib.methods[prop];
              if (!msig) {
                diags.push({ line: e.callee.tok.line, col: e.callee.tok.col, endCol: e.callee.tok.endCol, message: `${lib.className} has no method '${prop}'`, severity: 'error' });
              } else if (e.args.length < msig.args[0] || e.args.length > msig.args[1]) {
                diags.push({ line: e.tok.line, col: e.tok.col, endCol: e.tok.endCol, message: `${targetName}.${prop}() expects ${msig.args[0]}..${msig.args[1]} argument(s)`, severity: 'error' });
              }
            }
          }
        }
      } else if (e.callee.k === 'id') {
        const fn = e.callee.name;
        const bsig = BUILTIN_SIGS[fn];
        const ufn = functions.get(fn) || prototypes.get(fn);
        if (bsig) {
          if (e.args.length < bsig[0] || e.args.length > bsig[1]) {
            diags.push({ line: e.tok.line, col: e.tok.col, endCol: e.tok.endCol, message: `${fn}() expects ${bsig[0]}..${bsig[1]} argument(s)`, severity: 'error' });
          }
        } else if (ufn) {
          if (e.args.length !== ufn.params.length) {
            diags.push({ line: e.tok.line, col: e.tok.col, endCol: e.tok.endCol, message: `${fn}() expects ${ufn.params.length} argument(s), got ${e.args.length}`, severity: 'error' });
          }
        } else {
          diags.push({ line: e.callee.tok.line, col: e.callee.tok.col, endCol: e.callee.tok.endCol, message: `'${fn}' is not declared`, severity: 'error' });
        }
      }
      for (const a of e.args) checkExpr(a, scope);
      return;
    }
    if (e.k === 'member') { checkExpr(e.target, scope); return; }
    if (e.k === 'index') { checkExpr(e.target, scope); checkExpr(e.index, scope); return; }
    if (e.k === 'assign' || e.k === 'bin') { checkExpr(e.left, scope); checkExpr(e.right, scope); return; }
    if (e.k === 'unary' || e.k === 'post' || e.k === 'cast' || e.k === 'sizeofExpr') { checkExpr(e.expr, scope); return; }
    if (e.k === 'ternary') { checkExpr(e.cond, scope); checkExpr(e.a, scope); checkExpr(e.b, scope); return; }
    if (e.k === 'seq') { for (const x of e.exprs) checkExpr(x, scope); return; }
    if (e.k === 'arrayInit') { for (const x of e.items) checkExpr(x, scope); }
  }

  function checkStmt(st, scope) {
    if (!st) return;
    if (st.k === 'block') {
      const inner = new Map(scope);
      for (const s of st.body) checkStmt(s, inner);
      return;
    }
    if (st.k === 'varDecl') {
      for (const v of st.vars) {
        if (v.init) checkExpr(v.init, scope);
        if (v.dims) for (const d of v.dims) if (d) checkExpr(d, scope);
        if (v.ctorArgs) for (const ca of v.ctorArgs) checkExpr(ca, scope);
        scope.set(v.name, v.type);
      }
      return;
    }
    if (st.k === 'expr') { checkExpr(st.expr, scope); return; }
    if (st.k === 'if') { checkExpr(st.cond, scope); checkStmt(st.thenS, scope); checkStmt(st.elseS, scope); return; }
    if (st.k === 'while' || st.k === 'doWhile') { checkExpr(st.cond, scope); checkStmt(st.body, scope); return; }
    if (st.k === 'for') {
      const inner = new Map(scope);
      checkStmt(st.init, inner);
      checkExpr(st.cond, inner);
      checkExpr(st.step, inner);
      checkStmt(st.body, inner);
      return;
    }
    if (st.k === 'switch') {
      checkExpr(st.expr, scope);
      for (const c of st.cases) {
        if (c.val) checkExpr(c.val, scope);
        for (const s of c.stmts) checkStmt(s, scope);
      }
      return;
    }
    if (st.k === 'return') checkExpr(st.expr, scope);
  }

  for (const fn of functions.values()) {
    const fnScope = new Map(globalNames);
    for (const p of fn.params) fnScope.set(p.name, p.type);
    checkStmt(fn.body, fnScope);
  }

  return {
    ok: diags.length === 0,
    diagnostics: diags,
    program: { globals, functions, libConsts, structTypes }
  };
}

const BREAK = Symbol('break');
const CONTINUE = Symbol('continue');
const RETURN = Symbol('return');
const STATIC_REF = Symbol('staticRef');

export function createArduinoVM(program, hal) {
  const globalEnv = { ...BUILTIN_CONSTS, ...(program.libConsts || {}) };
  const structTypes = program.structTypes || new Map();
  const staticBoxes = new WeakMap();
  const arrElemSizes = new WeakMap();
  const varTypeMap = new WeakMap();
  let ops = 0;
  let nextObjId = 0;
  const MAX_OPS = 2500;

  function typeSize(t) {
    if (t === 'bool' || t === 'boolean' || t === 'byte' || t === 'char' || t === 'uint8_t' || t === 'int8_t') return 1;
    if (t === 'long' || t === 'float' || t === 'double' || t === 'uint32_t' || t === 'int32_t') return 4;
    const fields = structTypes.get(t);
    if (fields) return fields.reduce((s, f) => s + typeSize(f.type), 0) || 2;
    return 2;
  }

  function padArrayDims(val, sizes, depth, elemSz) {
    if (!Array.isArray(val)) return val;
    arrElemSizes.set(val, elemSz);
    const target = sizes[depth] || val.length;
    for (let i = 0; i < val.length; i++) {
      if (Array.isArray(val[i])) padArrayDims(val[i], sizes, depth + 1, elemSz);
    }
    while (val.length < target) {
      val.push(depth + 1 < sizes.length ? allocDims(sizes, depth + 1, elemSz) : 0);
    }
    return val;
  }

  function allocDims(sizes, idx, elemSz) {
    const len = sizes[idx] || 0;
    const arr = new Array(len);
    arrElemSizes.set(arr, elemSz);
    if (idx + 1 < sizes.length) {
      for (let i = 0; i < len; i++) arr[i] = allocDims(sizes, idx + 1, elemSz);
    } else {
      arr.fill(0);
    }
    return arr;
  }

  function sizeofValue(val, fallbackSz = 2) {
    if (Array.isArray(val)) {
      const elemSz = arrElemSizes.get(val) ?? fallbackSz;
      let total = 0;
      for (const item of val) total += Array.isArray(item) ? sizeofValue(item, elemSz) : elemSz;
      return total;
    }
    if (typeof val === 'string') return val.length + 1;
    if (val && val.__struct) return typeSize(val.__struct);
    return fallbackSz;
  }

  function formatSerial(val, fmt) {
    if (fmt === undefined) return String(val);
    const f = Math.trunc(Number(fmt));
    if (typeof val === 'number' && !Number.isInteger(val) && f >= 0 && f <= 10) {
      return val.toFixed(f);
    }
    const n = Math.trunc(Number(val) || 0);
    const u = n < 0 ? (n >>> 0) : n;
    if (f === 16) return u.toString(16).toUpperCase();
    if (f === 2) return u.toString(2);
    if (f === 8) return u.toString(8);
    return String(n);
  }

  function makeScope(parent) {
    const vars = Object.create(null);
    return {
      parent,
      vars,
      define(name, val, typeName) {
        vars[name] = val;
        if (typeName) {
          let typesRec = varTypeMap.get(this);
          if (!typesRec) { typesRec = Object.create(null); varTypeMap.set(this, typesRec); }
          typesRec[name] = typeName;
        }
      },
      getType(name) {
        let cur = this;
        while (cur) {
          if (Object.prototype.hasOwnProperty.call(cur.vars, name)) {
            return varTypeMap.get(cur)?.[name];
          }
          cur = cur.parent;
        }
        return undefined;
      },
      hasOwn(name) { return Object.prototype.hasOwnProperty.call(vars, name); },
      get(name) {
        let cur = this;
        while (cur) {
          if (Object.prototype.hasOwnProperty.call(cur.vars, name)) {
            const v = cur.vars[name];
            return (v && v[STATIC_REF]) ? v.val : v;
          }
          cur = cur.parent;
        }
        return Object.prototype.hasOwnProperty.call(globalEnv, name) ? globalEnv[name] : 0;
      },
      set(name, val) {
        let cur = this;
        while (cur) {
          if (Object.prototype.hasOwnProperty.call(cur.vars, name)) {
            const curVal = cur.vars[name];
            if (curVal && curVal[STATIC_REF]) { curVal.val = val; return val; }
            cur.vars[name] = val;
            return val;
          }
          cur = cur.parent;
        }
        globalEnv[name] = val;
        return val;
      }
    };
  }

  const rootScope = makeScope(null);

  function* tickBudget() {
    ops += 1;
    if (ops >= MAX_OPS) {
      ops = 0;
      yield { type: 'yield' };
    }
  }

  function* evalLValue(node, scope) {
    if (node.k === 'id') return { get: () => scope.get(node.name), set: (v) => scope.set(node.name, v) };
    if (node.k === 'index') {
      const arr = yield* evalExpr(node.target, scope);
      const idx = Math.trunc(Number(yield* evalExpr(node.index, scope)) || 0);
      return {
        get: () => (Array.isArray(arr) ? (arr[idx] ?? 0) : 0),
        set: (v) => { if (Array.isArray(arr)) arr[idx] = v; return v; }
      };
    }
    if (node.k === 'member') {
      const obj = yield* evalExpr(node.target, scope);
      return {
        get: () => (obj && typeof obj === 'object' ? (obj[node.prop] ?? 0) : 0),
        set: (v) => { if (obj && typeof obj === 'object') obj[node.prop] = v; return v; }
      };
    }
    throw new Error('Invalid assignment target');
  }

  function* evalCall(node, scope) {
    yield* tickBudget();
    const fnName = node.callee.k === 'id' ? node.callee.name : '';
    if (fnName === 'bitSet' || fnName === 'bitClear' || fnName === 'bitWrite') {
      const lv = yield* evalLValue(node.args[0], scope);
      const bitIdx = Math.trunc(Number(yield* evalExpr(node.args[1], scope)) || 0);
      const cur = Math.trunc(Number(lv.get()) || 0);
      if (fnName === 'bitSet') return lv.set(cur | (1 << bitIdx));
      if (fnName === 'bitClear') return lv.set(cur & ~(1 << bitIdx));
      const bVal = yield* evalExpr(node.args[2], scope);
      return lv.set(bVal ? (cur | (1 << bitIdx)) : (cur & ~(1 << bitIdx)));
    }

    const args = [];
    for (const a of node.args) args.push(yield* evalExpr(a, scope));

    if (node.callee.k === 'member' && node.callee.target.k === 'id') {
      const targetName = node.callee.target.name;
      const m = node.callee.prop;
      if (targetName === 'Serial') {
        if (m === 'begin') {
          if (hal.serialBegin) hal.serialBegin(Number(args[0]) || 0);
          return 0;
        }
        if (m === 'available') return hal.serialAvailable ? hal.serialAvailable() : 0;
        if (m === 'read') return hal.serialRead ? hal.serialRead() : -1;
        if (m === 'print' || m === 'println') {
          const text = args.length ? formatSerial(args[0], args[1]) : '';
          hal.serialPrint(text, m === 'println');
          return text.length;
        }
        return 0;
      }
      const obj = scope.get(targetName);
      if (typeof obj === 'string') {
        if (m === 'length') return obj.length;
        if (m === 'charAt') return obj.charAt(Math.trunc(Number(args[0]) || 0)) || '\0';
        if (m === 'substring') return args.length > 1 ? obj.substring(Number(args[0]) || 0, Number(args[1]) || 0) : obj.substring(Number(args[0]) || 0);
        if (m === 'toInt') return parseInt(obj, 10) || 0;
        if (m === 'toFloat') return parseFloat(obj) || 0;
        if (m === 'equals') return obj === String(args[0]) ? 1 : 0;
        if (m === 'indexOf') return obj.indexOf(String(args[0]), args[1] !== undefined ? Number(args[1]) : 0);
        if (m === 'trim') return obj.trim();
        return 0;
      }
      if (obj && obj.__class && hal.libCall) {
        return hal.libCall(obj.__class, obj.id, obj.ctorArgs, m, args, obj.state);
      }
      return 0;
    }

    const name = node.callee.name;
    if (name === 'delay') { ops = 0; yield { type: 'delay', ms: Math.max(0, Number(args[0]) || 0) }; return 0; }
    if (name === 'delayMicroseconds') {
      const ms = Math.max(0, (Number(args[0]) || 0) / 1000);
      if (ms >= 1) { ops = 0; yield { type: 'delay', ms }; }
      return 0;
    }
    if (name === 'pinMode') { hal.pinMode(args[0], args[1]); return 0; }
    if (name === 'digitalWrite') { hal.digitalWrite(args[0], args[1] ? 1 : 0); return 0; }
    if (name === 'digitalRead') return hal.digitalRead(args[0]) ? 1 : 0;
    if (name === 'analogRead') return hal.analogRead(args[0]);
    if (name === 'analogWrite') { hal.analogWrite(args[0], Math.max(0, Math.min(255, Number(args[1]) || 0))); return 0; }
    if (name === 'pulseIn') return hal.pulseIn ? hal.pulseIn(args[0], args[1]) : 0;
    if (name === 'tone') { hal.tone(args[0], Number(args[1]) || 440); return 0; }
    if (name === 'noTone') { hal.noTone(args[0]); return 0; }
    if (name === 'millis') return Math.round(hal.elapsedMs());
    if (name === 'micros') return Math.round(hal.elapsedMs() * 1000);
    if (name === 'map') {
      const [x, inMin, inMax, outMin, outMax] = args.map(Number);
      return inMax === inMin ? outMin : Math.trunc(((x - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin);
    }
    if (name === 'constrain') return Math.min(Math.max(Number(args[0]), Number(args[1])), Number(args[2]));
    if (name === 'min') return Math.min(Number(args[0]), Number(args[1]));
    if (name === 'max') return Math.max(Number(args[0]), Number(args[1]));
    if (name === 'abs') return Math.abs(Number(args[0]));
    if (name === 'sqrt') return Math.sqrt(Math.max(0, Number(args[0])));
    if (name === 'pow') return Math.pow(Number(args[0]), Number(args[1]));
    if (name === 'sin') return Math.sin(Number(args[0]));
    if (name === 'cos') return Math.cos(Number(args[0]));
    if (name === 'bitRead') return (Math.trunc(Number(args[0]) || 0) >> Math.trunc(Number(args[1]) || 0)) & 1;
    if (name === 'bit') return 1 << Math.trunc(Number(args[0]) || 0);
    if (name === 'lowByte') return Math.trunc(Number(args[0]) || 0) & 0xff;
    if (name === 'highByte') return (Math.trunc(Number(args[0]) || 0) >> 8) & 0xff;
    if (name === 'pgm_read_byte' || name === 'pgm_read_word') return args[0];
    if (name === 'random') {
      const lo = args.length > 1 ? Number(args[0]) : 0;
      const hi = args.length > 1 ? Number(args[1]) : Number(args[0]);
      return Math.floor(lo + Math.random() * Math.max(1, hi - lo));
    }
    if (name === 'randomSeed') return 0;

    const fn = program.functions.get(name);
    if (!fn) throw new Error(`Unknown function '${name}'`);
    const fnScope = makeScope(rootScope);
    fn.params.forEach((p, idx) => fnScope.define(p.name, args[idx] ?? 0, p.type));
    const res = yield* execBlock(fn.body, fnScope);
    return res && res.kind === RETURN ? res.val : 0;
  }

  function* evalExpr(node, scope) {
    if (!node) return 0;
    if (node.k === 'lit') return node.v;
    if (node.k === 'id') return scope.get(node.name);
    if (node.k === 'seq') {
      let last = 0;
      for (const e of node.exprs) last = yield* evalExpr(e, scope);
      return last;
    }
    if (node.k === 'sizeofType') return typeSize(node.type);
    if (node.k === 'sizeofExpr') {
      const val = yield* evalExpr(node.expr, scope);
      const declType = node.expr.k === 'id' ? scope.getType(node.expr.name) : undefined;
      return sizeofValue(val, declType ? typeSize(declType) : 2);
    }
    if (node.k === 'arrayInit') {
      const out = [];
      for (const item of node.items) out.push(yield* evalExpr(item, scope));
      return out;
    }
    if (node.k === 'index') {
      const arr = yield* evalExpr(node.target, scope);
      const idx = Math.trunc(Number(yield* evalExpr(node.index, scope)) || 0);
      return Array.isArray(arr) ? (arr[idx] ?? 0) : 0;
    }
    if (node.k === 'member') {
      const obj = yield* evalExpr(node.target, scope);
      return (obj && typeof obj === 'object') ? (obj[node.prop] ?? 0) : 0;
    }
    if (node.k === 'cast') {
      const v = yield* evalExpr(node.expr, scope);
      if (node.type === 'int' || node.type === 'long' || node.type === 'byte' || node.type === 'uint8_t' || node.type === 'int8_t' || node.type === 'uint16_t' || node.type === 'int16_t') {
        const n = Math.trunc(Number(v) || 0);
        return (node.type === 'byte' || node.type === 'uint8_t') ? (n & 0xff) : n;
      }
      if (node.type === 'float' || node.type === 'double') return Number(v) || 0;
      if (node.type === 'String') return String(v);
      return v;
    }
    if (node.k === 'unary') {
      if (node.op === '++' || node.op === '--') {
        const lv = yield* evalLValue(node.expr, scope);
        const nv = Number(lv.get()) + (node.op === '++' ? 1 : -1);
        return lv.set(nv);
      }
      const v = yield* evalExpr(node.expr, scope);
      if (node.op === '!') return v ? 0 : 1;
      if (node.op === '-') return -Number(v);
      if (node.op === '+') return +Number(v);
      if (node.op === '~') return ~Math.trunc(Number(v));
      return v;
    }
    if (node.k === 'post') {
      const lv = yield* evalLValue(node.expr, scope);
      const old = Number(lv.get());
      lv.set(old + (node.op === '++' ? 1 : -1));
      return old;
    }
    if (node.k === 'assign') {
      const lv = yield* evalLValue(node.left, scope);
      const r = yield* evalExpr(node.right, scope);
      if (node.op === '=') return lv.set(r);
      const l = Number(lv.get());
      const rn = Number(r);
      if (node.op === '+=') return lv.set(typeof lv.get() === 'string' ? lv.get() + String(r) : l + rn);
      if (node.op === '-=') return lv.set(l - rn);
      if (node.op === '*=') return lv.set(l * rn);
      if (node.op === '/=') return lv.set(rn ? l / rn : 0);
      if (node.op === '%=') return lv.set(rn ? l % rn : 0);
      if (node.op === '&=') return lv.set(Math.trunc(l) & Math.trunc(rn));
      if (node.op === '|=') return lv.set(Math.trunc(l) | Math.trunc(rn));
      if (node.op === '^=') return lv.set(Math.trunc(l) ^ Math.trunc(rn));
      if (node.op === '<<=') return lv.set(Math.trunc(l) << Math.trunc(rn));
      if (node.op === '>>=') return lv.set(Math.trunc(l) >> Math.trunc(rn));
      return r;
    }
    if (node.k === 'ternary') {
      const c = yield* evalExpr(node.cond, scope);
      return yield* evalExpr(c ? node.a : node.b, scope);
    }
    if (node.k === 'bin') {
      if (node.op === '&&') {
        const l = yield* evalExpr(node.left, scope);
        return l ? ((yield* evalExpr(node.right, scope)) ? 1 : 0) : 0;
      }
      if (node.op === '||') {
        const l = yield* evalExpr(node.left, scope);
        return l ? 1 : ((yield* evalExpr(node.right, scope)) ? 1 : 0);
      }
      const l = yield* evalExpr(node.left, scope);
      const r = yield* evalExpr(node.right, scope);
      if (node.op === '+' && (typeof l === 'string' || typeof r === 'string')) return String(l) + String(r);
      const a = Number(l), b = Number(r);
      switch (node.op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': return b === 0 ? 0 : (Number.isInteger(a) && Number.isInteger(b) ? Math.trunc(a / b) : a / b);
        case '%': return b === 0 ? 0 : a % b;
        case '<<': return a << b;
        case '>>': return a >> b;
        case '<': return a < b ? 1 : 0;
        case '<=': return a <= b ? 1 : 0;
        case '>': return a > b ? 1 : 0;
        case '>=': return a >= b ? 1 : 0;
        case '==': return l == r ? 1 : 0;
        case '!=': return l != r ? 1 : 0;
        case '&': return Math.trunc(a) & Math.trunc(b);
        case '^': return Math.trunc(a) ^ Math.trunc(b);
        case '|': return Math.trunc(a) | Math.trunc(b);
        default: return 0;
      }
    }
    if (node.k === 'call') return yield* evalCall(node, scope);
    return 0;
  }

  function* evalStructInit(typeName, initNode, scope) {
    const fields = structTypes.get(typeName) || [];
    const obj = { __struct: typeName };
    const vals = initNode?.k === 'arrayInit' ? [] : null;
    if (vals) for (const it of initNode.items) vals.push(yield* evalExpr(it, scope));
    fields.forEach((f, idx) => {
      obj[f.name] = vals && idx < vals.length ? vals[idx] : (f.type === 'String' ? '' : 0);
    });
    return obj;
  }

  function* execVarDecl(decl, scope) {
    if (decl.k === 'enumDecl') {
      let nextVal = 0;
      for (const e of decl.entries) {
        const val = e.valExpr ? Math.trunc(Number(yield* evalExpr(e.valExpr, scope)) || 0) : nextVal;
        scope.define(e.name, val, 'int');
        nextVal = val + 1;
      }
      return;
    }
    for (const v of decl.vars) {
      if (v.isStatic && staticBoxes.has(v)) {
        scope.vars[v.name] = staticBoxes.get(v);
        continue;
      }
      const elemSz = typeSize(v.type);
      let val;
      if (CLASS_TO_LIB[v.type]) {
        const cargs = [];
        if (v.ctorArgs) for (const a of v.ctorArgs) cargs.push(yield* evalExpr(a, scope));
        nextObjId += 1;
        val = { __class: v.type, id: nextObjId, ctorArgs: cargs, state: {} };
      } else if (structTypes.has(v.type) && !v.isArray) {
        val = v.init && v.init.k !== 'arrayInit'
          ? yield* evalExpr(v.init, scope)
          : yield* evalStructInit(v.type, v.init, scope);
      } else if (v.init) {
        val = yield* evalExpr(v.init, scope);
        if (v.isArray) {
          const sizes = [];
          for (const d of (v.dims || [])) sizes.push(d ? Math.max(0, Math.trunc(Number(yield* evalExpr(d, scope)) || 0)) : 0);
          padArrayDims(val, sizes, 0, elemSz);
        }
      } else if (v.isArray) {
        const sizes = [];
        for (const d of (v.dims || [])) sizes.push(d ? Math.max(0, Math.trunc(Number(yield* evalExpr(d, scope)) || 0)) : 0);
        val = allocDims(sizes, 0, elemSz);
      } else {
        val = v.type === 'String' ? '' : 0;
      }
      if (v.isStatic) {
        const box = { [STATIC_REF]: true, val };
        staticBoxes.set(v, box);
        scope.vars[v.name] = box;
      } else {
        scope.define(v.name, val, v.type);
      }
    }
  }

  function* execBlock(block, scope) {
    const inner = makeScope(scope);
    for (const st of block.body) {
      const sig = yield* execStmt(st, inner);
      if (sig) return sig;
    }
    return null;
  }

  function* execStmt(st, scope) {
    if (!st || st.k === 'empty') return null;
    yield* tickBudget();
    if (st.k === 'block') return yield* execBlock(st, scope);
    if (st.k === 'varDecl') { yield* execVarDecl(st, scope); return null; }
    if (st.k === 'expr') { yield* evalExpr(st.expr, scope); return null; }
    if (st.k === 'break') return { kind: BREAK };
    if (st.k === 'continue') return { kind: CONTINUE };
    if (st.k === 'return') return { kind: RETURN, val: st.expr ? yield* evalExpr(st.expr, scope) : 0 };
    if (st.k === 'if') {
      const c = yield* evalExpr(st.cond, scope);
      if (c) return yield* execStmt(st.thenS, scope);
      if (st.elseS) return yield* execStmt(st.elseS, scope);
      return null;
    }
    if (st.k === 'while') {
      while (yield* evalExpr(st.cond, scope)) {
        const sig = yield* execStmt(st.body, scope);
        if (sig?.kind === BREAK) break;
        if (sig?.kind === RETURN) return sig;
      }
      return null;
    }
    if (st.k === 'doWhile') {
      do {
        const sig = yield* execStmt(st.body, scope);
        if (sig?.kind === BREAK) break;
        if (sig?.kind === RETURN) return sig;
      } while (yield* evalExpr(st.cond, scope));
      return null;
    }
    if (st.k === 'for') {
      const fScope = makeScope(scope);
      if (st.init) yield* execStmt(st.init, fScope);
      while (!st.cond || (yield* evalExpr(st.cond, fScope))) {
        const sig = yield* execStmt(st.body, fScope);
        if (sig?.kind === BREAK) break;
        if (sig?.kind === RETURN) return sig;
        if (st.step) yield* evalExpr(st.step, fScope);
      }
      return null;
    }
    if (st.k === 'switch') {
      const val = yield* evalExpr(st.expr, scope);
      let matched = false;
      for (const c of st.cases) {
        if (!matched && c.val !== null) {
          const cv = yield* evalExpr(c.val, scope);
          if (cv !== val) continue;
        }
        matched = true;
        for (const s of c.stmts) {
          const sig = yield* execStmt(s, scope);
          if (sig?.kind === BREAK) return null;
          if (sig?.kind === RETURN || sig?.kind === CONTINUE) return sig;
        }
      }
      return null;
    }
    return null;
  }

  function* runner() {
    for (const g of program.globals) yield* execVarDecl(g, rootScope);
    const setupFn = program.functions.get('setup');
    if (setupFn) yield* execBlock(setupFn.body, rootScope);
    const loopFn = program.functions.get('loop');
    while (loopFn) {
      yield* execBlock(loopFn.body, rootScope);
      ops = 0;
      yield { type: 'loopEnd' };
    }
  }

  const gen = runner();
  return {
    step() {
      const res = gen.next();
      return res.done ? { done: true } : res.value;
    }
  };
}
