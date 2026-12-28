// 公式文法 → 語法樹。三種用法（sheet／field／expr）共用同一份；語法錯誤一律講出位置與怎麼改。
import { MAX_COLS, MAX_ROWS, cellName, colIndex, colName, quoteSheet, rangeName } from './refs.mjs';
import { dict } from './dict.mjs';
import { FormulaError, tokenize } from './lexer.mjs';
import { findFunction, suggestName, cleanName } from './functions/registry.mjs';

const POWER = { or: 1, and: 2, '=': 4, '<>': 4, '<': 4, '>': 4, '<=': 4, '>=': 4, '&': 5, '+': 6, '-': 6, '*': 7, '/': 7, mod: 7, '^': 8 };
const NOT_POWER = 3;
const MAX_DEPTH = 100, MAX_LENGTH = 16384;
const CONSTANTS = dict({ true: true, false: false });

/**
 * 公式 → { src, mode, ast, deps:{ cells, ranges, fields, paths }, refs, functions, volatile, dynamic, warnings }。
 * 前面的等號可有可無。語法錯誤丟 FormulaError。
 */
export function compile(src, { mode = 'sheet' } = {}) {
  return new Parser(String(src), mode).run();
}

// 讀入整張表時，同欄往往只差參照的列號。只在這次載入沿用上一份
// 已驗證的語法樹，且每個位置都符合才使用。不同位數、名稱、範圍變動等
// 仍由完整解析器判讀。排序、插列會改寫參照，所以不共用可變物件。
const simpleNodes = new Set(['num', 'str', 'bool', 'blank', 'empty', 'err', 'bin', 'un', 'not', 'group', 'one', 'pct', 'call', 'cell', 'range']);

function rowPattern(code, row) {
  if (!code.refs.length || code.refs.length > 32 || code.src.length > 512 || code.warnings.length ||
      code.names.length || code.fields.length || code.paths.length || code.dynamic) return null;
  const { src, refs } = code, parts = [];
  let at = 0;
  for (const ref of refs) {
    if (ref.kind !== 'cell' || ref.abs[0] || ref.sheet != null) continue;
    const digits = String(ref.r1 + 1), from = ref.to - digits.length;
    if (from < at || src.slice(from, ref.to) !== digits) return null;
    parts.push({ at, literal: src.slice(at, from), from, to: ref.to, delta: ref.r1 - row });
    at = ref.to;
  }
  // LAMBDA 也是 call，但有自己的 params 和 body，不能只複製 args。
  const valid = (node) => !node.body && simpleNodes.has(node.t) && (!node.a || valid(node.a)) &&
    (!node.b || valid(node.b)) && (!node.args || node.args.every(valid));
  if (!parts.length || !valid(code.ast)) return null;
  const tail = src.slice(at);
  return (raw, index) => {
    if (code.src !== src || raw.length !== src.length || !raw.endsWith(tail)) return;
    for (const p of parts) {
      const r = index + p.delta;
      if (r < 0 || r >= MAX_ROWS || !raw.startsWith(p.literal, p.at) || raw.slice(p.from, p.to) !== String(r + 1)) return;
    }
    const moved = refs.map((r) => {
      const nr = r.kind === 'cell' && !r.abs[0] && r.sheet == null ? index - row : 0;
      return { ...r, r1: r.r1 + nr, r2: r.r2 + nr, abs: r.abs.slice() };
    });
    const copy = (node) => {
      if (node.ref) return { t: node.t, ref: moved[refs.indexOf(node.ref)] };
      const out = { ...node };
      if (node.a) out.a = copy(node.a);
      if (node.b) out.b = copy(node.b);
      if (node.args) out.args = node.args.map(copy);
      return out;
    };
    return {
      src: raw, mode: 'sheet', ast: copy(code.ast), refs: moved, functions: code.functions.slice(), names: [],
      fields: [], paths: [], volatile: code.volatile, dynamic: false, warnings: [],
      get deps() { return depsOf(this); }
    };
  };
}

export function columnCompiler() {
  const byColumn = new Map();
  return (raw, cell) => {
    const pattern = byColumn.get(cell.col);
    const hit = pattern?.(raw, cell.row);
    if (hit) return hit;
    const code = compile(raw);
    // 很寬的表也只在這次載入保留有限的範本。
    if (pattern || byColumn.size < 512) {
      const next = rowPattern(code, cell.row);
      if (next) byColumn.set(cell.col, next);
      else if (pattern) byColumn.delete(cell.col);
    }
    return code;
  };
}

class Parser {
  constructor(src, mode) {
    this.src = src; this.mode = mode; this.sheet = mode === 'sheet';
    this.i = 0; this.depth = 0; this.bound = []; this.refs = []; this.warnings = [];
    this.fields = new Set(); this.paths = new Set(); this.functions = new Set(); this.names = new Set();
    this.volatile = false; this.dynamic = false;
  }

  run() {
    if (this.src.length > MAX_LENGTH) throw new FormulaError(`算式太長了（最多 ${MAX_LENGTH} 個字）。`, { src: this.src, fix: '把一部分拆到別的格子。' });
    this.tokens = tokenize(this.src, { mode: this.mode });
    if (this.at('=')) this.i++;
    if (this.tok.t === 'end') this.fail(this.tok, '算式是空的。', this.sheet ? '在等號後面輸入算式，例如 =SUM(A1:A3)。' : '輸入算式再試一次。');
    const ast = this.expr(0);
    if (this.tok.t !== 'end') this.leftover();
    return {
      src: this.src, mode: this.mode, ast, refs: this.refs, functions: [...this.functions], names: [...this.names],
      fields: [...this.fields], paths: [...this.paths], volatile: this.volatile, dynamic: this.dynamic, warnings: this.warnings,
      get deps() { return depsOf(this); } // 要用才算：試算表只看 refs，一萬格可以省不少時間
    };
  }

  get tok() { return this.tokens[this.i]; }
  at(v) { const t = this.tok; return t.t === 'op' && t.v === v; }
  take(v) { if (!this.at(v)) return false; this.i++; return true; }
  text(t) { const s = this.src.slice(t.from, t.to); return s.length > 14 ? s.slice(0, 14) + '…' : s; }
  fail(t, what, fix = '') { throw new FormulaError(what, { pos: t.from, end: Math.max(t.to, t.from + 1), fix, src: this.src }); }

  /** 接在運算元後面的是哪個運算子；word 版的 and／or 也算。 */
  infix() {
    const t = this.tok;
    if (t.t === 'id') { const w = t.v.toLowerCase(); return w === 'and' || w === 'or' ? w : null; }
    if (t.t !== 'op') return null;
    if (t.v === '**') this.fail(t, '看不懂「**」。', '次方請用 ^，例如 2^3。');
    return POWER[t.v] ? t.v : null;
  }

  expr(minPower) {
    if (++this.depth > MAX_DEPTH) this.fail(this.tok, '括號套太多層了。', '把一部分拆到別的格子。');
    let left = this.unary();
    for (;;) {
      let op = this.infix();
      if (!op && this.at('%')) { op = 'mod'; } // 走到這裡的 % 後面還接著東西，是取餘數
      if (!op || POWER[op] <= minPower) break;
      const at = this.tok;
      this.i++;
      const right = this.operand(at, () => this.expr(POWER[op]));
      left = { t: 'bin', op, a: left, b: right };
    }
    this.depth--;
    return left;
  }

  operand(op, read) {
    const t = this.tok;
    if (t.t === 'end') this.fail(op, `「${this.text(op)}」後面少了東西。`, `補上數字${this.sheet ? '或儲存格' : '或欄位'}，不需要的話把「${this.text(op)}」刪掉。`);
    if (t.t === 'op' && ')],;'.includes(t.v)) this.fail(op, `「${this.text(op)}」後面少了東西。`, `在「${this.text(t)}」前面補上，或把「${this.text(op)}」刪掉。`);
    return read();
  }

  unary() {
    const t = this.tok;
    if (t.t === 'op' && (t.v === '-' || t.v === '+')) { this.i++; return { t: 'un', op: t.v, a: this.operand(t, () => this.unary()) }; }
    if (t.t === 'op' && t.v === '!') { this.i++; return { t: 'not', a: this.operand(t, () => this.unary()) }; }
    if (t.t === 'op' && t.v === '@' && this.sheet) { this.i++; return { t: 'one', a: this.operand(t, () => this.unary()) }; }
    if (t.t === 'id' && t.v.toLowerCase() === 'not' && !this.callsNext()) { this.i++; return { t: 'not', a: this.operand(t, () => this.expr(NOT_POWER)) }; }
    return this.postfix(this.primary());
  }

  callsNext() { const n = this.tokens[this.i + 1]; return n.t === 'op' && n.v === '(' ; }

  postfix(node) {
    for (;;) {
      if (this.at('%') && !this.startsOperand(this.tokens[this.i + 1])) { this.i++; node = { t: 'pct', a: node }; } else if (this.sheet && this.at(':')) node = this.joinRange(node);
      else if (this.sheet && this.at('#') && (node.t === 'cell' || node.t === 'err')) { this.i++; if (node.t === 'err') continue; node = { t: 'spill', a: node }; this.dynamic = true; } else if (this.at('(') && node.t === 'call' && node.name === 'LAMBDA') node = { t: 'invoke', f: node, args: this.args('LAMBDA', this.tok) };
      else return node;
    }
  }

  /** 5% 後面如果直接接數字、欄位或括號，那個 % 是取餘數（10 % 3）。 */
  startsOperand(t) {
    if (t.t === 'id') return !/^(and|or)$/i.test(t.v);
    return t.t === 'op' ? t.v === '(' || t.v === '[' || (this.sheet && t.v === '{') : t.t !== 'end' && t.t !== 'bad';
  }

  primary() {
    const t = this.tok;
    switch (t.t) {
      case 'num': case 'str': this.i++; return { t: t.t, v: t.v };
      case 'err': this.i++; return { t: 'err', v: t.v };
      case 'cell': this.i++; return this.cell(t);
      case 'cols': this.i++; return this.area(t, { r1: 0, c1: Math.min(t.c1, t.c2), r2: MAX_ROWS - 1, c2: Math.max(t.c1, t.c2) }, 'cols', t.abs);
      case 'rows': this.i++; return this.area(t, { r1: Math.min(t.r1, t.r2), c1: 0, r2: Math.max(t.r1, t.r2), c2: MAX_COLS - 1 }, 'rows', t.abs);
      case 'field': this.i++; return this.field(t.v);
      case 'id': return this.name();
      case 'bad': return this.fail(t, t.what, t.fix);
      case 'op':
        if (t.v === '(') return this.group();
        if (t.v === '{') return this.array();
        if (t.v === '[' && !this.sheet) return this.list();
        break;
      default:
    }
    return this.missing();
  }

  group() {
    const open = this.tok;
    this.i++;
    if (this.at(')')) this.fail(open, '括號裡面是空的。', '在括號裡填上算式，或把這組括號刪掉。');
    const node = this.expr(0);
    if (!this.take(')')) this.unclosed(open, '這個左括號');
    return node.t === 'bin' || node.t === 'un' ? node : { t: 'group', a: node };
  }

  unclosed(open, what) {
    if (this.tok.t === 'bad') this.fail(this.tok, this.tok.what, this.tok.fix);
    if (this.tok.t === 'end') this.fail(open, `${what}沒有關起來。`, '在最後面補上右括號 )。');
    this.leftover();
  }

  args(name, open) {
    this.i++;
    const list = [];
    if (this.take(')')) return list;
    for (;;) {
      if (this.at(',') || this.at(';') || this.at(')')) list.push({ t: 'empty' });
      else list.push(this.expr(0));
      if (this.take(')')) return list;
      if (!this.take(',') && !this.take(';')) this.unclosed(open, `${name}( 的左括號`);
    }
  }

  name() {
    const t = this.tok, word = this.dotted();
    if (this.at('(')) return this.call(word, t);
    const low = word.toLowerCase(), parts = this.path(word);
    if (this.bound.some((set) => set.has(parts[0].toLowerCase()))) {
      const node = { t: 'var', v: parts[0].toLowerCase() };
      return parts.length > 1 ? { t: 'get', a: node, parts: parts.slice(1) } : node;
    }
    if (parts.length === 1) {
      if (low in CONSTANTS) return { t: 'bool', v: CONSTANTS[low] };
      if (low === 'null' || low === 'blank') return { t: 'blank' };
      if (!this.sheet && (low === 'now' || low === 'today')) return this.call(low, t, []);
    }
    if (this.sheet) { this.names.add(word); return { t: 'name', v: word, from: t.from, to: t.to }; }
    if (this.mode === 'field') this.fail(t, `看不懂「${this.text(t)}」。`, `如果是欄位，加上大括號 {${this.text(t)}}；如果是文字，加上雙引號 "${this.text(t)}"。`);
    const path = pathText(parts);
    this.paths.add(path);
    return { t: 'path', v: path, parts };
  }

  /** expr 模式的函式名也可能有點（STDEV.S），先一起讀進來，後面不是括號再退回去當路徑。 */
  dotted() {
    const start = this.i;
    let word = this.tok.v;
    this.i++;
    if (this.sheet) return word;
    let j = this.i;
    while (this.isDot(j) && this.tokens[j + 1].t === 'id') { word += '.' + this.tokens[j + 1].v; j += 2; }
    if (j > this.i && this.tokens[j].t === 'op' && this.tokens[j].v === '(' && findFunction(word)) { this.i = j; return word; }
    return this.tokens[start].v;
  }
  isDot(i) { return this.tokens[i].t === 'op' && this.tokens[i].v === '.'; }

  /** tasks.pending[0].title、steps["步驟 1"].output */
  path(first) {
    const parts = [first];
    if (this.sheet) return parts;
    for (;;) {
      if (this.isDot(this.i)) {
        const dot = this.tok, next = this.tokens[this.i + 1];
        if (next.t !== 'id' && next.t !== 'num') this.fail(dot, `「${this.text(dot)}」後面少了名稱。`, '例如 trigger.title。');
        this.i += 2; parts.push(next.v);
      } else if (this.at('[') && this.tokens[this.i + 1].t !== 'end' && ['num', 'str'].includes(this.tokens[this.i + 1].t)) {
        const open = this.tok, key = this.tokens[this.i + 1];
        this.i += 2;
        if (!this.take(']')) this.unclosed(open, '這個左中括號');
        parts.push(key.v);
      } else return parts;
    }
  }

  field(name) {
    if (this.mode === 'expr') { this.paths.add(name); return { t: 'path', v: name, parts: name.split('.').map((s) => s.trim()) }; }
    this.fields.add(name);
    return { t: 'field', v: name };
  }

  call(word, t, given) {
    const name = cleanName(word), def = findFunction(name);
    if (!given && name === 'PROP') return this.prop(t);
    const open = this.tok;
    if (!given && (name === 'LET' || name === 'LAMBDA')) return this.scoped(name, open, t);
    const args = given || this.args(name, open);
    if (def) this.checkArgs(def, args, { from: t.from, to: open.from });
    else { const guess = suggestName(name); this.warnings.push({ pos: t.from, end: open.from, message: `沒有「${word}」這個函式${guess ? `，是不是要 ${guess}？` : '，檢查一下名稱。'}` }); }
    this.functions.add(def ? def.name : name);
    if (def?.volatile) this.volatile = true;
    if (def?.dynamic) this.dynamic = this.volatile = true;
    return { t: 'call', name: def ? def.name : name, args, from: t.from, to: this.tokens[this.i - 1].to };
  }

  checkArgs(def, args, span) {
    const sample = `寫法：${def.name}(${def.args})。`;
    if (args.length < def.min) this.fail(span, `${def.name} 至少要 ${def.min} 個參數，現在只有 ${args.length} 個。`, sample);
    if (args.length > def.max) this.fail(span, def.max ? `${def.name} 最多 ${def.max} 個參數，現在有 ${args.length} 個。` : `${def.name} 的括號裡不用放東西。`, sample);
  }

  prop(t) {
    this.i++;
    const key = this.tok;
    if (key.t !== 'str') this.fail(key.t === 'end' ? t : key, 'prop() 裡面要直接寫欄位名稱。', '例如 prop("單價")。');
    this.i++;
    if (!this.take(')')) this.unclosed(t, 'prop( 的左括號');
    this.fields.add(key.v);
    return { t: 'field', v: key.v };
  }

  /** LET(名稱, 值, …, 算式) 與 LAMBDA(參數, …, 算式)：名稱只在裡面有效。 */
  scoped(name, open, t) {
    this.i++;
    const names = new Set(), params = [], values = [];
    this.bound.push(names);
    let body = null;
    while (!body) {
      const id = this.tok, next = this.tokens[this.i + 1];
      const isName = next.t === 'op' && (next.v === ',' || next.v === ';') && (id.t === 'id' || id.t === 'cell');
      if (!isName) { body = this.expr(0); break; }
      if (id.t === 'cell') this.fail(id, `「${this.text(id)}」長得像儲存格，不能當名稱。`, '換一個名稱，例如 單價 或 x_1。');
      this.i += 2;
      if (name === 'LET') {
        const value = this.expr(0); // 先算值再讓名稱生效，LET(x, x+1, …) 才不會指到自己
        if (!this.take(',') && !this.take(';')) this.fail(id, `LET 最後少了要計算的算式。`, '寫法：LET(名稱, 值, 算式)。');
        values.push(value);
      }
      params.push(id.v.toLowerCase()); names.add(id.v.toLowerCase());
    }
    if (!this.take(')')) this.unclosed(open, `${name}( 的左括號`);
    this.bound.pop();
    if (name === 'LET' && !params.length) this.fail(t, 'LET 至少要有一組名稱和值。', '寫法：LET(名稱, 值, 算式)。');
    this.functions.add(name);
    return name === 'LET' ? { t: 'let', params, values, body } : { t: 'call', name: 'LAMBDA', params, body, args: [] };
  }

  /** 試算表的陣列常數 {1,2;3,4}：逗號換欄、分號換列，只能放固定的值。 */
  array() {
    const open = this.tok, rows = [[]];
    this.i++;
    if (!this.sheet) return this.missing();
    for (;;) {
      rows[rows.length - 1].push(this.constant());
      if (this.take('}')) break;
      if (this.take(',')) continue;
      if (this.take(';')) { rows.push([]); continue; }
      if (this.tok.t === 'end') this.fail(open, '這個左大括號沒有關起來。', '在最後面補上 }。');
      this.fail(this.tok, `大括號裡看不懂「${this.text(this.tok)}」。`, '陣列裡只能放數字、文字、TRUE 或 FALSE，用逗號分開。');
    }
    if (rows.some((r) => r.length !== rows[0].length)) this.fail(open, '陣列每一列的個數不一樣。', '每個分號之間的個數要相同，例如 {1,2;3,4}。');
    return { t: 'array', rows };
  }
  constant() {
    const sign = this.at('-') ? -1 : 1, t0 = this.tok;
    if (this.at('-') || this.at('+')) this.i++;
    const t = this.tok;
    this.i++;
    if (t.t === 'num') { const pct = this.take('%'); return { t: 'num', v: sign * t.v / (pct ? 100 : 1) }; }
    if (t.t === 'str' || t.t === 'err') return { t: t.t, v: t.v };
    if (t.t === 'id' && t.v.toLowerCase() in CONSTANTS) return { t: 'bool', v: CONSTANTS[t.v.toLowerCase()] };
    return this.fail(t.t === 'end' ? t0 : t, '大括號裡只能放固定的值。', '儲存格或算式請用 VSTACK、HSTACK 組合，例如 HSTACK(A1, B1)。');
  }

  /** 欄位公式與自動化的清單 [a, b, c]。 */
  list() {
    const open = this.tok, items = [];
    this.i++;
    while (!this.take(']')) {
      items.push(this.expr(0));
      if (this.take(',') || this.take(';') || this.at(']')) continue;
      this.unclosed(open, '這個左中括號');
    }
    return { t: 'list', items };
  }

  // ── 參照 ──
  cell(t) {
    const r = { kind: 'cell', sheet: t.sheet, r1: t.row, c1: t.col, r2: t.row, c2: t.col, abs: [t.absRow, t.absCol, t.absRow, t.absCol], from: t.from, to: t.to };
    this.refs.push(r);
    return { t: 'cell', ref: r };
  }
  area(t, box, kind, abs) {
    const r = { kind, sheet: t.sheet, ...box, abs, from: t.from, to: t.to };
    this.refs.push(r);
    return { t: 'range', ref: r };
  }

  /** A1:B3 是兩個儲存格記號接起來的；A2:A 是一路到底；A1:INDEX(…) 要等算的時候才知道範圍。 */
  joinRange(left) {
    const colon = this.tok, right = this.tokens[this.i + 1];
    if (left.t === 'err') { this.i++; this.operand(colon, () => this.primary()); return left; } // 一端被刪掉的範圍（#REF!:A3）整個就是 #REF!
    if (right.t === 'err') { this.i += 2; return { t: 'err', v: right.v }; }
    if (left.t !== 'cell' && left.t !== 'call') this.fail(colon, '「:」只能放在兩個儲存格中間。', '例如 A1:B3。');
    this.i++;
    if (left.t === 'cell' && right.t === 'cell') { this.i++; return this.closeRange(left.ref, right, right.row, right.col, [right.absRow, right.absCol]); }
    if (left.t === 'cell' && right.t === 'id' && /^[a-z]{1,3}$/i.test(right.v) && colIndex(right.v) < MAX_COLS) { this.i++; return this.closeRange(left.ref, right, MAX_ROWS - 1, colIndex(right.v), [false, false]); }
    if (left.t === 'cell' && right.t === 'num' && Number.isInteger(right.v) && right.v >= 1 && right.v <= MAX_ROWS) { this.i++; return this.closeRange(left.ref, right, right.v - 1, MAX_COLS - 1, [false, false]); }
    if (right.t === 'id' && this.callsNext()) { const b = this.name(); this.dynamic = this.volatile = true; return { t: 'span', a: left, b }; }
    if (left.t === 'call' && right.t === 'cell') { this.i++; this.dynamic = this.volatile = true; return { t: 'span', a: left, b: this.cell(right) }; }
    return this.fail(colon, '「:」後面少了儲存格。', '例如 A1:B3。');
  }
  closeRange(first, last, row, col, abs) {
    if (last.sheet && last.sheet !== first.sheet) this.fail(last, '範圍的兩端要在同一張工作表。', '一次只能選一張工作表的範圍。');
    this.refs.pop();
    const flipR = row < first.r1, flipC = col < first.c1, [ar, ac] = first.abs;
    const box = { r1: Math.min(first.r1, row), c1: Math.min(first.c1, col), r2: Math.max(first.r1, row), c2: Math.max(first.c1, col) };
    return this.area({ sheet: first.sheet, from: first.from, to: last.to }, box, 'range', [flipR ? abs[0] : ar, flipC ? abs[1] : ac, flipR ? ar : abs[0], flipC ? ac : abs[1]]);
  }

  // ── 講清楚哪裡寫錯 ──
  missing() {
    const t = this.tok, prev = this.tokens[this.i - 1], thing = this.sheet ? '數字或儲存格' : '數字或欄位';
    if (t.t === 'end') this.fail(prev || t, `「${prev ? this.text(prev) : ''}」後面少了東西。`, `補上${thing}。`);
    if (t.v === '?') this.fail(t, '這裡不支援 ? : 的寫法。', '改用 IF(條件, 成立時, 不成立時)。');
    if (t.v === ')') this.fail(t, '右括號前面少了東西。', `補上${thing}，或把多的符號刪掉。`);
    if (t.v === ',' || t.v === ';') this.fail(t, '逗號前面少了東西。', `補上${thing}，或把這個逗號刪掉。`);
    if (prev && prev.t === 'op' && prev.v !== '=' && prev.v !== '(') this.fail(t, `「${this.text(prev)}」和「${this.text(t)}」連在一起了。`, `中間補上${thing}，或刪掉其中一個。`);
    if (t.v === '{') this.fail(t, '這裡不能用大括號。');
    if (t.v === '[') this.fail(t, '試算表的算式不用中括號。', '範圍請寫成 A1:B3。');
    return this.fail(t, `「${this.text(t)}」前面少了東西。`, `補上${thing}，或把「${this.text(t)}」刪掉。`);
  }

  leftover() {
    const t = this.tok, prev = this.tokens[this.i - 1];
    if (t.t === 'bad') this.fail(t, t.what, t.fix);
    if (t.t === 'op') {
      if (t.v === ')') this.fail(t, '多了一個右括號。', '把它刪掉，或在前面補上左括號。');
      if (t.v === ',' && prev.t === 'num' && /^\d{3}$/.test(this.src.slice(t.to, t.to + 3)) && !/\d/.test(this.src[t.to + 3] || '')) this.fail(t, '算式裡的數字不能加千分位逗號。', `直接寫 ${this.text(prev)}${this.src.slice(t.to, t.to + 3)}。`);
      if (t.v === ',' || t.v === ';') this.fail(t, '多了一個逗號。', '逗號只用在函式的括號裡，分開每個參數。');
      if (t.v === '?') this.fail(t, '這裡不支援 ? : 的寫法。', '改用 IF(條件, 成立時, 不成立時)。');
      if (t.v === '.') this.fail(t, '多了一個點。', '把它刪掉。');
      if (t.v === ':') this.fail(t, '「:」只能放在兩個儲存格中間。', '例如 A1:B3。');
      if (t.v === '}' || t.v === ']') this.fail(t, `多了一個「${this.text(t)}」。`, '把它刪掉。');
    }
    if (prev.t === 'num' && t.t === 'id' && prev.to === t.from) this.fail(t, `數字後面不能直接接「${this.text(t)}」。`, `想顯示單位可以寫 ${this.text(prev)} & "${this.text(t)}"。`);
    if (prev.t === 'str' && prev.to === t.from) this.fail(t, '文字裡面好像有引號。', '文字裡的一個雙引號要連打兩個，例如 "他說""好""了"。');
    return this.fail(t, `「${this.text(prev)}」和「${this.text(t)}」中間少了運算符號。`, '中間加上 + - * /，要把文字接起來就用 &。');
  }
}

function depsOf({ refs, fields, paths }) {
  const cells = new Set(), ranges = new Set();
  for (const r of refs) (r.kind === 'cell' ? cells : ranges).add(refName(r));
  return { cells: [...cells], ranges: [...ranges], fields: [...fields], paths: [...paths] };
}

export const refName = (r) => (r.sheet ? quoteSheet(r.sheet) + '!' : '') + rangeName(r);

const RE_KEY = /^[\p{L}_][\p{L}\p{N}_]*$/u;
/** 路徑的標準寫法：tasks.pending[0].title、steps["步驟 1"].output */
export const pathText = (parts) => parts.map((p, i) => (i === 0 ? p : typeof p === 'number' ? `[${p}]` : RE_KEY.test(p) ? '.' + p : `["${p}"]`)).join('');

/** 參照 → 公式裡的寫法（含 $ 與工作表名稱）；r 是 null 就是 #REF!。 */
export function refText(r) {
  if (!r) return '#REF!';
  const head = r.sheet ? quoteSheet(r.sheet) + '!' : '', [ar1, ac1, ar2, ac2] = r.abs;
  const corner = (row, col, ar, ac) => cellName(row, col).replace(/^([A-Z]+)(\d+)$/, (_, c, n) => (ac ? '$' : '') + c + (ar ? '$' : '') + n);
  const part = (flag, text) => (flag ? '$' : '') + text;
  if (r.kind === 'cell') return head + corner(r.r1, r.c1, ar1, ac1);
  if (r.kind === 'cols') { const [a, b] = rangeName(r).split(':'); return `${head}${part(ac1, a)}:${part(ac2, b)}`; }
  if (r.kind === 'rows') return `${head}${part(ar1, r.r1 + 1)}:${part(ar2, r.r2 + 1)}`;
  const end = r.r2 === MAX_ROWS - 1 ? part(ac2, colName(r.c2)) : r.c2 === MAX_COLS - 1 ? part(ar2, r.r2 + 1) : corner(r.r2, r.c2, ar2, ac2);
  return `${head}${corner(r.r1, r.c1, ar1, ac1)}:${end}`;
}

/** 把公式裡的每個參照換掉，其他字元（空白、大小寫）原封不動。change(ref) 回新的 ref、同一個 ref 或 null（變 #REF!）。 */
export function rewriteRefs(compiled, change) {
  let out = '', last = 0;
  for (const r of [...compiled.refs].sort((a, b) => a.from - b.from)) {
    const next = change(r);
    if (next === r) continue;
    out += compiled.src.slice(last, r.from) + refText(next);
    last = r.to;
  }
  return out + compiled.src.slice(last);
}

/**
 * 插入刪除列、改工作表名稱時用：直接改原本的語法樹，不用重新解析。
 * 有參照消失（變 #REF!）才重新編譯，所以回傳值要接住。
 */
export function retarget(compiled, change) {
  const next = compiled.refs.map(change);
  if (next.every((r, i) => r === compiled.refs[i])) return compiled;
  if (next.includes(null)) return compile(rewriteRefs(compiled, (r) => next[compiled.refs.indexOf(r)]), { mode: compiled.mode });
  let out = '', last = 0;
  compiled.refs.forEach((r, i) => {
    out += compiled.src.slice(last, r.from);
    last = r.to;
    const from = out.length;
    out += next[i] === r ? compiled.src.slice(r.from, r.to) : refText(next[i]);
    Object.assign(r, next[i], { from, to: out.length });
  });
  compiled.src = out + compiled.src.slice(last);
  return compiled;
}

/** 相對參照照複製的方向移動 dr 列、dc 欄；有 $ 的不動。超出表格就變 #REF!。 */
export function offsetRef(r, dr, dc) {
  const [ar1, ac1, ar2, ac2] = r.abs, moveRows = r.kind !== 'cols', moveCols = r.kind !== 'rows';
  const r1 = r.r1 + (moveRows && !ar1 ? dr : 0), r2 = r.r2 + (moveRows && !ar2 && r.r2 < MAX_ROWS - 1 ? dr : 0);
  const c1 = r.c1 + (moveCols && !ac1 ? dc : 0), c2 = r.c2 + (moveCols && !ac2 && r.c2 < MAX_COLS - 1 ? dc : 0);
  if (r1 < 0 || c1 < 0 || r2 < 0 || c2 < 0 || r2 >= MAX_ROWS || c2 >= MAX_COLS || r1 >= MAX_ROWS || c1 >= MAX_COLS) return null;
  if (r1 === r.r1 && r2 === r.r2 && c1 === r.c1 && c2 === r.c2) return r;
  // 只有一端固定時往回填會跨過另一端，例如 A$2:A3 往上兩格要變成 A1:A$2
  const abs = [r1 > r2 ? ar2 : ar1, c1 > c2 ? ac2 : ac1, r1 > r2 ? ar1 : ar2, c1 > c2 ? ac1 : ac2];
  return { ...r, r1: Math.min(r1, r2), r2: Math.max(r1, r2), c1: Math.min(c1, c2), c2: Math.max(c1, c2), abs };
}
