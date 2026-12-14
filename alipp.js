// ali++ interpreter: tokenizer -> parser (AST) -> tree-walking evaluator.
// Works in the browser (window.AliPP) and in Node (module.exports).
(function (root) {
  'use strict';

  // ── Errors ────────────────────────────────────────────────────────────
  class AliError extends Error {
    constructor(kind, message, line) {
      super(message);
      this.kind = kind;   // 'Sözdizimi' | 'Çalışma zamanı'
      this.line = line;
    }
    toString() {
      return this.kind + ' hatası' + (this.line ? ' (satır ' + this.line + ')' : '') + ': ' + this.message;
    }
  }
  const syntaxError = (msg, line) => new AliError('Sözdizimi', msg, line);
  const runtimeError = (msg, line) => new AliError('Çalışma zamanı', msg, line);

  // ── Tokenizer ─────────────────────────────────────────────────────────
  const KEYWORDS = new Set([
    'eğer', 'değilse', 'için', 'iken', 'süre', 'fonksiyon', 'dön', 've', 'veya', 'değil',
    'doğru', 'yanlış', 'boş', 'kır', 'devam',
  ]);
  const TYPES = new Set([
    'metin', 'tam_sayı', 'ondalık', 'mantıksal', 'boolean', 'dizi', 'nesne', 'değişken',
  ]);
  const OPERATORS = [
    '++', '--', '+=', '-=', '*=', '/=', '%=', '==', '!=', '<=', '>=', '&&', '||',
    '≤', '≥', '≠', '+', '-', '*', '/', '%', '<', '>', '=', '!',
    '(', ')', '{', '}', '[', ']', ',', ';', ':',
  ];
  const OP_ALIASES = { '≤': '<=', '≥': '>=', '≠': '!=', '&&': 've', '||': 'veya', '!': 'değil' };
  const ID_START = /[\p{L}_]/u;
  const ID_PART = /[\p{L}\p{N}_]/u;

  function tokenize(src) {
    const tokens = [];
    let i = 0, line = 1;
    const push = (t, v) => tokens.push({ t, v, line });

    while (i < src.length) {
      const c = src[i];
      if (c === '\n') { line++; i++; continue; }
      if (/\s/.test(c)) { i++; continue; }

      if (c === '/' && src[i + 1] === '/') {
        while (i < src.length && src[i] !== '\n') i++;
        continue;
      }
      if (c === '/' && src[i + 1] === '*') {
        const start = line;
        i += 2;
        while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) {
          if (src[i] === '\n') line++;
          i++;
        }
        if (i >= src.length) throw syntaxError('Kapatılmamış /* yorum */', start);
        i += 2;
        continue;
      }

      if (/[0-9]/.test(c)) {
        let j = i;
        while (j < src.length && /[0-9]/.test(src[j])) j++;
        let isFloat = false;
        if (src[j] === '.' && /[0-9]/.test(src[j + 1] || '')) {
          isFloat = true;
          j++;
          while (j < src.length && /[0-9]/.test(src[j])) j++;
        }
        push('num', Number(src.slice(i, j)));
        tokens[tokens.length - 1].isFloat = isFloat;
        i = j;
        continue;
      }

      if (c === '"' || c === "'") {
        const start = line;
        let j = i + 1, s = '';
        while (j < src.length && src[j] !== c) {
          if (src[j] === '\n') throw syntaxError('Kapatılmamış metin (tırnak eksik)', start);
          if (src[j] === '\\' && j + 1 < src.length) {
            const e = src[j + 1];
            s += e === 'n' ? '\n' : e === 't' ? '\t' : e;
            j += 2;
          } else {
            s += src[j++];
          }
        }
        if (j >= src.length) throw syntaxError('Kapatılmamış metin (tırnak eksik)', start);
        push('str', s);
        i = j + 1;
        continue;
      }

      if (ID_START.test(c)) {
        let j = i;
        while (j < src.length && ID_PART.test(src[j])) j++;
        const word = src.slice(i, j);
        push(KEYWORDS.has(word) ? 'kw' : 'id', word);
        i = j;
        continue;
      }

      const op = OPERATORS.find(o => src.startsWith(o, i));
      if (op) {
        const v = OP_ALIASES[op] || op;
        push(v === 've' || v === 'veya' || v === 'değil' ? 'kw' : 'op', v);
        i += op.length;
        continue;
      }
      throw syntaxError('Beklenmeyen karakter "' + c + '"', line);
    }
    push('eof', null);
    return tokens;
  }

  // ── Parser ────────────────────────────────────────────────────────────
  function parse(src) {
    const toks = tokenize(src);
    let p = 0;
    const peek = (k = 0) => toks[Math.min(p + k, toks.length - 1)];
    const at = (t, v) => peek().t === t && (v === undefined || peek().v === v);
    const atOp = v => at('op', v);
    const atKw = v => at('kw', v);
    const next = () => toks[p++];
    const describe = tok => tok.t === 'eof' ? 'dosya sonu' : tok.t === 'str' ? '"' + tok.v + '"' : String(tok.v);
    function expectOp(v) {
      if (!atOp(v)) throw syntaxError('"' + v + '" bekleniyordu, "' + describe(peek()) + '" bulundu', peek().line);
      return next();
    }
    function expectId(what) {
      if (!at('id')) throw syntaxError(what + ' bekleniyordu, "' + describe(peek()) + '" bulundu', peek().line);
      return next();
    }

    // "tam_sayı x", "tam_sayı[] x"
    function atTypedName() {
      if (!at('id') || !TYPES.has(peek().v)) return false;
      if (peek(1).t === 'id') return true;
      return peek(1).t === 'op' && peek(1).v === '[' && peek(2).t === 'op' && peek(2).v === ']' && peek(3).t === 'id';
    }
    function parseType() {
      let type = next().v;
      if (atOp('[')) { next(); expectOp(']'); type += '[]'; }
      return type;
    }

    function parseProgram() {
      const body = [];
      while (!at('eof')) {
        const s = parseStatement();
        if (s) body.push(s);
      }
      return { k: 'Block', body, line: 1 };
    }

    function parseBlock() {
      const open = expectOp('{');
      const body = [];
      while (!atOp('}')) {
        if (at('eof')) throw syntaxError('"{" kapatılmamış, "}" eksik', open.line);
        const s = parseStatement();
        if (s) body.push(s);
      }
      next();
      return { k: 'Block', body, line: open.line };
    }

    function parseDecl() {
      const line = peek().line;
      const type = parseType();
      const name = expectId('Değişken adı').v;
      let init = null;
      if (atOp('=')) { next(); init = parseExpr(); }
      return { k: 'Decl', type, name, init, line };
    }

    function parseStatement() {
      const tok = peek();
      if (atOp(';')) { next(); return null; }
      if (atOp('{')) return parseBlock();
      if (atTypedName()) return parseDecl();

      if (tok.t === 'kw') {
        switch (tok.v) {
          case 'fonksiyon': {
            next();
            const name = expectId('Fonksiyon adı').v;
            expectOp('(');
            const params = [];
            while (!atOp(')')) {
              if (atTypedName()) parseType();
              params.push(expectId('Parametre adı').v);
              if (!atOp(')')) expectOp(',');
            }
            next();
            return { k: 'Func', name, params, body: parseBlock(), line: tok.line };
          }
          case 'dön': {
            next();
            let value = null;
            if (!atOp('}') && !atOp(';') && !at('eof') && peek().line === tok.line) value = parseExpr();
            return { k: 'Return', value, line: tok.line };
          }
          case 'eğer': {
            next();
            expectOp('(');
            const cond = parseExpr();
            expectOp(')');
            const then = parseBlock();
            let otherwise = null;
            if (atKw('değilse')) {
              next();
              otherwise = atKw('eğer') ? parseStatement() : parseBlock();
            }
            return { k: 'If', cond, then, otherwise, line: tok.line };
          }
          case 'iken':
          case 'süre': {
            next();
            expectOp('(');
            const cond = parseExpr();
            expectOp(')');
            return { k: 'While', cond, body: parseBlock(), line: tok.line };
          }
          case 'için': {
            next();
            expectOp('(');
            // için (tam_sayı s : dizi)
            let save = p;
            if (atTypedName() || at('id')) {
              if (atTypedName()) parseType();
              if (at('id') && peek(1).t === 'op' && peek(1).v === ':') {
                const name = next().v;
                next();
                const iter = parseExpr();
                expectOp(')');
                return { k: 'ForEach', name, iter, body: parseBlock(), line: tok.line };
              }
            }
            p = save;
            const init = atOp(';') ? null : atTypedName() ? parseDecl() : { k: 'ExprStmt', expr: parseExpr(), line: tok.line };
            expectOp(';');
            const cond = atOp(';') ? null : parseExpr();
            expectOp(';');
            const update = atOp(')') ? null : parseExpr();
            expectOp(')');
            return { k: 'For', init, cond, update, body: parseBlock(), line: tok.line };
          }
          case 'kır': next(); return { k: 'Break', line: tok.line };
          case 'devam': next(); return { k: 'Continue', line: tok.line };
        }
      }
      if (tok.t === 'id' && tok.v === 'break') { next(); return { k: 'Break', line: tok.line }; }
      return { k: 'ExprStmt', expr: parseExpr(), line: tok.line };
    }

    // ── Expressions (lowest to highest precedence) ──
    function parseExpr() { return parseAssign(); }

    function parseAssign() {
      const left = parseOr();
      if (at('op') && ['=', '+=', '-=', '*=', '/=', '%='].includes(peek().v)) {
        const opTok = next();
        if (left.k !== 'Var' && left.k !== 'Index') throw syntaxError('Atamanın sol tarafı bir değişken olmalı', opTok.line);
        return { k: 'Assign', op: opTok.v, target: left, value: parseAssign(), line: opTok.line };
      }
      return left;
    }
    function binaryLevel(nextLevel, ops) {
      return function () {
        let left = nextLevel();
        while ((at('op') || at('kw')) && ops.includes(peek().v)) {
          const opTok = next();
          left = { k: 'Bin', op: opTok.v, left, right: nextLevel(), line: opTok.line };
        }
        return left;
      };
    }
    const parseMul = binaryLevel(parseUnary, ['*', '/', '%']);
    const parseAdd = binaryLevel(parseMul, ['+', '-']);
    const parseCmp = binaryLevel(parseAdd, ['<', '>', '<=', '>=']);
    const parseEq = binaryLevel(parseCmp, ['==', '!=']);
    const parseAnd = binaryLevel(parseEq, ['ve']);
    const parseOr = binaryLevel(parseAnd, ['veya']);

    function parseUnary() {
      const tok = peek();
      if (atOp('-') || atKw('değil')) {
        next();
        return { k: 'Unary', op: tok.v, arg: parseUnary(), line: tok.line };
      }
      if (atOp('+')) { next(); return parseUnary(); }
      if (atOp('++') || atOp('--')) {
        next();
        const target = parseUnary();
        if (target.k !== 'Var' && target.k !== 'Index') throw syntaxError(tok.v + ' bir değişkene uygulanmalı', tok.line);
        return { k: 'Update', op: tok.v, prefix: true, target, line: tok.line };
      }
      return parsePostfix();
    }

    function parsePostfix() {
      let expr = parsePrimary();
      for (;;) {
        const tok = peek();
        // A call or index must start on the same line, so a new statement
        // that begins with "(" or "[" is not glued onto the previous line.
        if (atOp('(') && tok.line === toks[p - 1].line) {
          next();
          const args = [];
          while (!atOp(')')) {
            args.push(parseExpr());
            if (!atOp(')')) expectOp(',');
          }
          next();
          expr = { k: 'Call', callee: expr, args, line: tok.line };
        } else if (atOp('[') && tok.line === toks[p - 1].line) {
          next();
          const index = parseExpr();
          expectOp(']');
          expr = { k: 'Index', obj: expr, index, line: tok.line };
        } else if ((atOp('++') || atOp('--')) && tok.line === toks[p - 1].line) {
          if (expr.k !== 'Var' && expr.k !== 'Index') throw syntaxError(tok.v + ' bir değişkene uygulanmalı', tok.line);
          next();
          expr = { k: 'Update', op: tok.v, prefix: false, target: expr, line: tok.line };
        } else {
          return expr;
        }
      }
    }

    function parsePrimary() {
      const tok = next();
      switch (tok.t) {
        case 'num': return { k: 'Lit', value: tok.v, isFloat: tok.isFloat, line: tok.line };
        case 'str': return { k: 'Lit', value: tok.v, line: tok.line };
        case 'id': return { k: 'Var', name: tok.v, line: tok.line };
        case 'kw':
          if (tok.v === 'doğru') return { k: 'Lit', value: true, line: tok.line };
          if (tok.v === 'yanlış') return { k: 'Lit', value: false, line: tok.line };
          if (tok.v === 'boş') return { k: 'Lit', value: null, line: tok.line };
          break;
        case 'op':
          if (tok.v === '(') {
            const e = parseExpr();
            expectOp(')');
            return e;
          }
          if (tok.v === '[') {
            const items = [];
            while (!atOp(']')) {
              items.push(parseExpr());
              if (!atOp(']')) expectOp(',');
            }
            next();
            return { k: 'Array', items, line: tok.line };
          }
      }
      throw syntaxError('Beklenmeyen "' + describe(tok) + '"', tok.line);
    }

    return parseProgram();
  }

  // ── Values ────────────────────────────────────────────────────────────
  function typeName(v) {
    if (v === null || v === undefined) return 'boş';
    if (typeof v === 'string') return 'metin';
    if (typeof v === 'boolean') return 'mantıksal';
    if (typeof v === 'number') return Number.isInteger(v) ? 'tam_sayı' : 'ondalık';
    if (Array.isArray(v)) return 'dizi';
    if (v.kind === 'fn' || v.kind === 'builtin') return 'fonksiyon';
    return 'nesne';
  }

  function toStr(v) {
    if (v === null || v === undefined) return 'boş';
    if (v === true) return 'doğru';
    if (v === false) return 'yanlış';
    if (typeof v === 'number') {
      if (Number.isInteger(v)) return String(v);
      return String(Math.round(v * 1e10) / 1e10);
    }
    if (Array.isArray(v)) return '[' + v.map(x => typeof x === 'string' ? '"' + x + '"' : toStr(x)).join(', ') + ']';
    if (v.kind === 'fn') return '<fonksiyon ' + v.name + '>';
    if (v.kind === 'builtin') return '<yerleşik ' + v.name + '>';
    return String(v);
  }

  function checkType(type, v, name, line) {
    if (v === null) return;
    const base = type.endsWith('[]') ? 'dizi' : type;
    const ok = {
      'tam_sayı': () => typeof v === 'number' && Number.isInteger(v),
      'ondalık': () => typeof v === 'number',
      'metin': () => typeof v === 'string',
      'mantıksal': () => typeof v === 'boolean',
      'boolean': () => typeof v === 'boolean',
      'dizi': () => Array.isArray(v),
    }[base];
    if (ok && !ok()) {
      throw runtimeError('"' + name + '" ' + type + ' türünde, ona ' + typeName(v) + ' (' + toStr(v) + ') atanamaz', line);
    }
  }

  class Env {
    constructor(parent) { this.parent = parent; this.vars = new Map(); }
    lookup(name) {
      for (let e = this; e; e = e.parent) if (e.vars.has(name)) return e.vars.get(name);
      return undefined;
    }
    define(name, type, value, line) {
      if (this.vars.has(name) && this.vars.get(name).type !== 'fonksiyon') {
        throw runtimeError('"' + name + '" bu kapsamda zaten tanımlı', line);
      }
      this.vars.set(name, { type, value });
    }
  }

  class ReturnSignal { constructor(value) { this.value = value; } }
  const BREAK = { signal: 'break' };
  const CONTINUE = { signal: 'continue' };

  // ── Interpreter ───────────────────────────────────────────────────────
  function run(src, opts) {
    opts = opts || {};
    const print = opts.print || (s => console.log(s));
    const input = opts.input || (() => '');
    const maxSteps = opts.maxSteps || 2000000;
    const maxDepth = opts.maxDepth || 400;
    let steps = 0, depth = 0;

    const ast = parse(src);
    const globals = new Env(null);

    const builtins = {
      yazdır: (args) => { print(args.map(toStr).join(' ')); return null; },
      oku: (args) => { const r = input(args.length ? toStr(args[0]) : ''); return r === null || r === undefined ? '' : String(r); },
      uzunluk: (args, line) => {
        const v = args[0];
        if (typeof v === 'string' || Array.isArray(v)) return v.length;
        throw runtimeError('uzunluk() bir metin ya da dizi bekler, ' + typeName(v) + ' verildi', line);
      },
      ekle: (args, line) => {
        if (!Array.isArray(args[0])) throw runtimeError('ekle() ilk argüman olarak dizi bekler', line);
        args[0].push(args[1]);
        return args[0];
      },
      çıkar: (args, line) => {
        if (!Array.isArray(args[0])) throw runtimeError('çıkar() bir dizi bekler', line);
        return args[0].length ? args[0].pop() : null;
      },
      tipBul: (args) => typeName(args[0]),
      metne: (args) => toStr(args[0]),
      sayıya: (args, line) => {
        const n = Number(args[0]);
        if (args[0] === '' || Number.isNaN(n)) throw runtimeError('"' + toStr(args[0]) + '" sayıya dönüştürülemez', line);
        return n;
      },
      tam_sayıya: (args, line) => Math.trunc(builtins.sayıya(args, line)),
      karekök: (args) => Math.sqrt(args[0]),
      mutlak: (args) => Math.abs(args[0]),
      yuvarla: (args) => Math.round(args[0]),
      üs: (args) => Math.pow(args[0], args[1]),
      rastgele: (args) => args.length >= 2
        ? args[0] + Math.floor(Math.random() * (args[1] - args[0] + 1))
        : Math.random(),
    };
    for (const name of Object.keys(builtins)) {
      globals.vars.set(name, { type: 'fonksiyon', value: { kind: 'builtin', name, fn: builtins[name] } });
    }

    function tick(line) {
      if (++steps > maxSteps) throw runtimeError('Adım sınırı aşıldı: sonsuz döngü olabilir', line);
    }

    function execBlock(block, env) {
      // Hoist functions so they can be called before their definition.
      for (const s of block.body) {
        if (s.k === 'Func') env.vars.set(s.name, { type: 'fonksiyon', value: { kind: 'fn', name: s.name, params: s.params, body: s.body, closure: env } });
      }
      for (const s of block.body) exec(s, env);
    }

    function exec(s, env) {
      tick(s.line);
      switch (s.k) {
        case 'Block': return execBlock(s, new Env(env));
        case 'Func': return; // hoisted
        case 'Decl': {
          let v = s.init ? evaluate(s.init, env) : defaultValue(s.type);
          if (s.type === 'ondalık' && typeof v === 'number') v = Number(v);
          checkType(s.type, v, s.name, s.line);
          env.define(s.name, s.type, v, s.line);
          return;
        }
        case 'ExprStmt': evaluate(s.expr, env); return;
        case 'Return': throw new ReturnSignal(s.value ? evaluate(s.value, env) : null);
        case 'Break': throw BREAK;
        case 'Continue': throw CONTINUE;
        case 'If':
          if (truthy(evaluate(s.cond, env))) exec(s.then, env);
          else if (s.otherwise) exec(s.otherwise, env);
          return;
        case 'While':
          while (truthy(evaluate(s.cond, env))) {
            tick(s.line);
            if (loopBody(s.body, env) === BREAK) break;
          }
          return;
        case 'For': {
          const loopEnv = new Env(env);
          if (s.init) exec(s.init, loopEnv);
          while (!s.cond || truthy(evaluate(s.cond, loopEnv))) {
            tick(s.line);
            if (loopBody(s.body, loopEnv) === BREAK) break;
            if (s.update) evaluate(s.update, loopEnv);
          }
          return;
        }
        case 'ForEach': {
          const it = evaluate(s.iter, env);
          const items = typeof it === 'string' ? Array.from(it) : it;
          if (!Array.isArray(items)) throw runtimeError('"için ( : )" bir dizi ya da metin bekler, ' + typeName(it) + ' verildi', s.line);
          for (const item of items.slice()) {
            tick(s.line);
            const loopEnv = new Env(env);
            loopEnv.vars.set(s.name, { type: 'değişken', value: item });
            if (loopBody(s.body, loopEnv) === BREAK) break;
          }
          return;
        }
      }
      throw runtimeError('Bilinmeyen deyim', s.line);
    }

    function loopBody(body, env) {
      try {
        exec(body, env);
      } catch (e) {
        if (e === BREAK) return BREAK;
        if (e === CONTINUE) return CONTINUE;
        throw e;
      }
      return null;
    }

    function defaultValue(type) {
      if (type.endsWith('[]') || type === 'dizi') return [];
      return { 'tam_sayı': 0, 'ondalık': 0, 'metin': '', 'mantıksal': false, 'boolean': false }[type] ?? null;
    }

    function truthy(v) {
      return !(v === false || v === null || v === undefined || v === 0 || v === '');
    }

    function evaluate(e, env) {
      switch (e.k) {
        case 'Lit': return e.value;
        case 'Array': return e.items.map(x => evaluate(x, env));
        case 'Var': {
          const slot = env.lookup(e.name);
          if (!slot) throw runtimeError('"' + e.name + '" tanımlı değil', e.line);
          return slot.value;
        }
        case 'Index': {
          const obj = evaluate(e.obj, env);
          const idx = evaluate(e.index, env);
          checkIndex(obj, idx, e.line);
          return typeof obj === 'string' ? obj[idx] : obj[idx];
        }
        case 'Unary': {
          const v = evaluate(e.arg, env);
          if (e.op === 'değil') return !truthy(v);
          if (typeof v !== 'number') throw runtimeError('"-" bir sayı bekler, ' + typeName(v) + ' verildi', e.line);
          return -v;
        }
        case 'Bin': return binary(e, env);
        case 'Assign': {
          let v = evaluate(e.value, env);
          if (e.op !== '=') v = applyOp(e.op[0], read(e.target, env), v, e.line);
          write(e.target, v, env);
          return v;
        }
        case 'Update': {
          const old = read(e.target, env);
          if (typeof old !== 'number') throw runtimeError(e.op + ' bir sayı bekler', e.line);
          const nv = e.op === '++' ? old + 1 : old - 1;
          write(e.target, nv, env);
          return e.prefix ? nv : old;
        }
        case 'Call': return call(e, env);
      }
      throw runtimeError('Bilinmeyen ifade', e.line);
    }

    function checkIndex(obj, idx, line) {
      if (!Array.isArray(obj) && typeof obj !== 'string') throw runtimeError('Yalnızca dizi ve metin indekslenebilir, ' + typeName(obj) + ' verildi', line);
      if (!Number.isInteger(idx)) throw runtimeError('İndeks tam sayı olmalı', line);
      if (idx < 0 || idx >= obj.length) throw runtimeError('İndeks sınır dışında: ' + idx + ' (uzunluk ' + obj.length + ')', line);
    }

    function read(target, env) { return evaluate(target, env); }

    function write(target, v, env) {
      if (target.k === 'Var') {
        const slot = env.lookup(target.name);
        if (!slot) throw runtimeError('"' + target.name + '" tanımlı değil; önce türüyle tanımlayın (ör. tam_sayı ' + target.name + ' = ...)', target.line);
        if (slot.type === 'fonksiyon') throw runtimeError('"' + target.name + '" bir fonksiyon, değer atanamaz', target.line);
        checkType(slot.type, v, target.name, target.line);
        slot.value = v;
        return;
      }
      const obj = evaluate(target.obj, env);
      const idx = evaluate(target.index, env);
      if (typeof obj === 'string') throw runtimeError('Metinler değiştirilemez', target.line);
      checkIndex(obj, idx, target.line);
      obj[idx] = v;
    }

    function binary(e, env) {
      if (e.op === 've') return truthy(evaluate(e.left, env)) ? truthy(evaluate(e.right, env)) : false;
      if (e.op === 'veya') return truthy(evaluate(e.left, env)) ? true : truthy(evaluate(e.right, env));
      return applyOp(e.op, evaluate(e.left, env), evaluate(e.right, env), e.line);
    }

    function applyOp(op, a, b, line) {
      switch (op) {
        case '+':
          if (typeof a === 'string' || typeof b === 'string') return toStr(a) + toStr(b);
          if (Array.isArray(a) && Array.isArray(b)) return a.concat(b);
          numbers(op, a, b, line);
          return a + b;
        case '-': numbers(op, a, b, line); return a - b;
        case '*':
          if (typeof a === 'string' && Number.isInteger(b)) return a.repeat(Math.max(0, b));
          numbers(op, a, b, line); return a * b;
        case '/':
          numbers(op, a, b, line);
          if (b === 0) throw runtimeError('Sıfıra bölme', line);
          return a / b;
        case '%':
          numbers(op, a, b, line);
          if (b === 0) throw runtimeError('Sıfıra göre mod alma', line);
          return a % b;
        case '==': return equals(a, b);
        case '!=': return !equals(a, b);
        case '<': case '>': case '<=': case '>=': {
          const bothNum = typeof a === 'number' && typeof b === 'number';
          const bothStr = typeof a === 'string' && typeof b === 'string';
          if (!bothNum && !bothStr) throw runtimeError('"' + op + '" iki sayı ya da iki metin bekler, ' + typeName(a) + ' ve ' + typeName(b) + ' verildi', line);
          if (bothStr) { const c = a.localeCompare(b, 'tr'); return op === '<' ? c < 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : c >= 0; }
          return op === '<' ? a < b : op === '>' ? a > b : op === '<=' ? a <= b : a >= b;
        }
      }
      throw runtimeError('Bilinmeyen işlem "' + op + '"', line);
    }

    function numbers(op, a, b, line) {
      if (typeof a !== 'number' || typeof b !== 'number') {
        throw runtimeError('"' + op + '" iki sayı bekler, ' + typeName(a) + ' ve ' + typeName(b) + ' verildi', line);
      }
    }

    function equals(a, b) {
      if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => equals(x, b[i]));
      return a === b;
    }

    function call(e, env) {
      const fn = evaluate(e.callee, env);
      const args = e.args.map(a => evaluate(a, env));
      if (!fn || (fn.kind !== 'fn' && fn.kind !== 'builtin')) {
        const name = e.callee.k === 'Var' ? '"' + e.callee.name + '"' : 'Bu değer';
        throw runtimeError(name + ' bir fonksiyon değil', e.line);
      }
      if (fn.kind === 'builtin') return fn.fn(args, e.line);
      if (args.length !== fn.params.length) {
        throw runtimeError(fn.name + '() ' + fn.params.length + ' argüman bekler, ' + args.length + ' verildi', e.line);
      }
      if (++depth > maxDepth) throw runtimeError('Çok derin özyineleme (' + maxDepth + ' çağrı): durma koşulu eksik olabilir', e.line);
      const local = new Env(fn.closure);
      fn.params.forEach((name, i) => local.vars.set(name, { type: 'değişken', value: args[i] }));
      try {
        execBlock(fn.body, local);
        return null;
      } catch (sig) {
        if (sig instanceof ReturnSignal) return sig.value;
        if (sig === BREAK || sig === CONTINUE) throw runtimeError('"kır"/"devam" döngü dışında kullanılamaz', e.line);
        throw sig;
      } finally {
        depth--;
      }
    }

    try {
      execBlock(ast, globals);
    } catch (e) {
      if (e instanceof ReturnSignal) { /* top-level dön ends the program */ }
      else if (e === BREAK || e === CONTINUE) throw runtimeError('"kır"/"devam" döngü dışında kullanılamaz');
      else if (e instanceof RangeError) throw runtimeError('Çok derin özyineleme');
      else throw e;
    }

    const vars = [], functions = [];
    for (const [name, slot] of globals.vars) {
      if (slot.value && slot.value.kind === 'builtin') continue;
      if (slot.type === 'fonksiyon') functions.push(name);
      else vars.push({ name, type: slot.type, value: toStr(slot.value) });
    }
    return { vars, functions, steps };
  }

  const AliPP = { tokenize, parse, run, toStr, AliError };
  if (typeof module !== 'undefined' && module.exports) module.exports = AliPP;
  else root.AliPP = AliPP;
})(typeof window !== 'undefined' ? window : globalThis);
