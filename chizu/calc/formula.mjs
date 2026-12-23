// 公式語言：一套語法三種用法 —— sheet（儲存格）、field（資料庫欄位）、expr（自動化）。
//
//   const f = compile('{單價} * {數量}', { mode: 'field' });
//   evaluate(f, { field: (name) => row[name] })            → 360
//   calculate('days(event.startAt, now)', scope, { mode: 'expr' }) → { ok, value, text, error }
//
// 值的種類見 values.mjs。要存檔或交給別的模組，用 toPlain() 換成一般資料；要顯示用 toText() 或 formatText()。
import { CalcError, DateValue, ERROR_HELP, Grid, Lambda, compareValues, fromPlain, isError, readNumber, sameValue, tidy, toBool, toDate, toGrid, toNumber, toPlain, toText } from './values.mjs';
import { OUT_OF_CALENDAR, fromInstant, inCalendar, inZone, parseDate, parseISO } from './dates.mjs';
import { FormulaError } from './lexer.mjs';
import { compile, refName, refText, rewriteRefs, retarget, offsetRef } from './parser.mjs';
import { FUNCTIONS, GROUPS, REGISTRY, suggestName, typeAt } from './functions/registry.mjs';
import { attempt, broadcast } from './functions/shared.mjs';
import { modulo, power } from './functions/math.mjs';
import './functions/stats.mjs';
import './functions/probability.mjs';
import './functions/regression.mjs';
import './functions/criteria.mjs';
import './functions/database.mjs';
import './functions/logic.mjs';
import './functions/text.mjs';
import './functions/date.mjs';
import './functions/lookup.mjs';
import './functions/array.mjs';
import './functions/finance.mjs';
import './functions/convert.mjs';

export { compile, FormulaError, CalcError, DateValue, Grid, ERROR_HELP, FUNCTIONS, GROUPS, isError, toPlain, toText, fromPlain, refName, refText, rewriteRefs, retarget, offsetRef };

/**
 * 計算 compile() 的結果（或單獨的語法樹）。永遠不會丟錯：算不出來就回 CalcError 值。
 * scope：{ cell(ref), range(ref), field(name), path(str, parts), name(str), now, tz, random, functions }，用到哪個給哪個。
 */
export function evaluate(target, scope = {}) {
  const ctx = scope.isContext ? scope : new ScopeContext(scope, target.mode);
  try {
    return settle(ev(target.ast || target, ctx, null));
  } catch (e) {
    if (e instanceof CalcError) return e;
    if (e.pending) throw e; // 用到的格子還沒算好，由 graph.mjs 先去算那幾格
    const why = e instanceof RangeError ? '算式太複雜，或結果太大。' : '這個算式算不出來。';
    return Object.assign(new CalcError('#VALUE!', why), { cause: e });
  }
}

/** 一次做完編譯與計算，給畫面用：錯誤也整理成白話，不會丟出來。 */
export function calculate(src, scope = {}, { mode = 'sheet' } = {}) {
  let compiled;
  try { compiled = compile(src, { mode }); } catch (e) {
    if (!(e instanceof FormulaError)) throw e;
    return { ok: false, value: null, text: e.code, error: { code: e.code, message: e.message, pos: e.pos, end: e.end } };
  }
  const v = evaluate(compiled, scope);
  if (v instanceof CalcError) return { ok: false, value: null, text: v.code, error: { code: v.code, message: v.message } };
  return { ok: true, value: toPlain(v), text: v instanceof Grid ? toText(v.at(0, 0)) : toText(v), error: null };
}

/** 收尾：只有一格的表格當成單一值，非有限的數字變 #NUM!。 */
function settle(v) {
  if (v instanceof Grid) { if (v.rows * v.cols !== 1) return v; v = v.at(0, 0); }
  if (v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v || 0 : new CalcError('#NUM!');
  return v;
}

// ── 計算環境 ────────────────────────────────────────────────
/** 把外面給的簡單物件包成計算環境；Sheet 有自己更快的一份（graph.mjs）。 */
class ScopeContext {
  constructor(scope, mode) {
    this.scope = scope;
    this.lenient = mode === 'field' || mode === 'expr';
    this.zone = scope.tz ?? zoneOf(scope.now);
    this.functions = scope.functions ? new Map(Object.entries(scope.functions).map(([k, f]) => [k.toUpperCase(), f])) : null;
    this.here = null;
  }
  get isContext() { return true; }
  now() { return readNow(this.scope.now, this.zone); }
  random() { return (this.scope.random || Math.random)(); }
  need(kind, message) { if (typeof this.scope[kind] !== 'function') throw new CalcError('#REF!', message); return this.scope[kind]; }
  cell(ref) { return fromPlain(this.need('cell', '這裡不能用儲存格。').call(this.scope, refName(ref)), this.zone); }
  range(ref) {
    const v = this.scope.range ? this.scope.range(refName(ref)) : ref.kind === 'cell' ? [[this.cell(ref)]] : this.need('range', '這裡不能用儲存格範圍。');
    const g = toGrid(Array.isArray(v) && !Array.isArray(v[0]) ? Grid.row(v.map((x) => fromPlain(x, this.zone))) : fromPlain(v, this.zone));
    g.ref = { sheet: ref.sheet, r1: ref.r1, c1: ref.c1, r2: ref.r2, c2: ref.c2 };
    return g;
  }
  area(sheet, r1, c1, r2, c2) { return this.range({ kind: r1 === r2 && c1 === c2 ? 'cell' : 'range', sheet, r1, c1, r2, c2 }); }
  field(name) {
    const v = this.need('field', '這裡沒有欄位可以用。').call(this.scope, name);
    return v === undefined ? new CalcError('#NAME?', `沒有叫「${name}」的欄位，可能改過名字或刪掉了。`) : fromPlain(v, this.zone);
  }
  path(text, parts) { return this.scope.path ? fromPlain(this.scope.path(text, parts), this.zone) : null; }
  name(text) { return this.scope.name ? fromPlain(this.scope.name(text), this.zone) ?? undefined : undefined; }
}

/** now 自帶時差時，其他時間也換算到同一個時區，才不會差好幾個小時。 */
export function zoneOf(now) {
  if (typeof now !== 'string') return null;
  const d = parseISO(now);
  return d && d.offset !== null && !/z$/i.test(now) ? d.offset : null;
}
export function readNow(now, zone) {
  if (now === undefined || now === null) throw new CalcError('#VALUE!', '沒有提供現在的時間，算不出 TODAY 和 NOW。');
  if (now instanceof DateValue) return inZone(now, zone);
  if (typeof now === 'number' || now instanceof Date) return fromInstant(+now, zone);
  return parseDate(now, { zone }) ?? fail(`看不懂現在時間「${now}」。`);
}
const fail = (why) => { throw new CalcError('#VALUE!', why); };

const RE_STEP = /\[(?:(-?\d+)|"([^"]*)"|'([^']*)')\]|[^.[\]]+/g;
/** 'tasks.pending[0].title' → ['tasks', 'pending', 0, 'title'] */
export const parsePath = (text) => [...String(text).matchAll(RE_STEP)].map((m) => (m[1] !== undefined ? +m[1] : m[2] ?? m[3] ?? (/^\d+$/.test(m[0].trim()) ? +m[0] : m[0].trim())));

/**
 * 照路徑取值，只讀物件自己的欄位（拿不到 constructor 之類的東西），也不會回傳函式。
 * 清單可以用 length、first、last、數字；其他名稱會對每一項取值，tasks.title 就是全部的標題。
 */
export function getPath(root, path) {
  let v = root;
  for (const key of Array.isArray(path) ? path : parsePath(path)) {
    if (v === null || v === undefined) return undefined;
    v = step(v, key);
    if (typeof v === 'function') return undefined;
  }
  return v;
}
function step(v, key) {
  if (v instanceof Grid) v = toPlain(v);
  if (Array.isArray(v)) {
    if (typeof key === 'number') return v[key < 0 ? v.length + key : key];
    if (key === 'length' || key === 'count') return v.length;
    if (key === 'first') return v[0];
    if (key === 'last') return v[v.length - 1];
    return v.flatMap((x) => { const y = x === null || x === undefined ? undefined : step(x, key); return y === undefined || typeof y === 'function' ? [] : [y]; });
  }
  if (typeof v === 'string') return key === 'length' ? Array.from(v).length : undefined;
  return typeof v === 'object' && Object.prototype.hasOwnProperty.call(v, key) ? v[key] : undefined;
}
/** 自動化最常用的寫法：evaluate(f, { path: pathFrom(context), now })。 */
export const pathFrom = (context) => (text, parts) => getPath(context, parts || text);

// ── 走訪語法樹 ──────────────────────────────────────────────
function ev(node, ctx, env) {
  switch (node.t) {
    case 'num': case 'str': case 'bool': return node.v;
    case 'cell': return ctx.cell(node.ref);
    case 'bin': return binary(node, ctx, env);
    case 'call': return call(node, ctx, env);
    case 'range': return ctx.range(node.ref);
    case 'group': return ev(node.a, ctx, env);
    case 'field': return ctx.field(node.v);
    case 'path': return ctx.path(node.v, node.parts);
    case 'var': return lookup(env, node.v);
    case 'un': return unary(ev(node.a, ctx, env), node.op === '-' ? negate : positive);
    case 'pct': return unary(ev(node.a, ctx, env), (v) => tidy(toNumber(v) / 100));
    case 'not': return unary(ev(node.a, ctx, env), (v) => !toBool(v, ctx.lenient));
    case 'array': return (node.grid ??= new Grid(node.rows.map((r) => r.map((c) => ev(c, ctx, null)))));
    case 'list': return Grid.column(node.items.map((n) => settle(ev(n, ctx, env))));
    case 'let': return letIn(node, ctx, env);
    case 'get': return fromPlain(getPath(unwrapRecord(ev(node.a, ctx, env)), node.parts), ctx.zone);
    case 'invoke': return invokeLambda(node, ctx, env);
    case 'name': return named(node, ctx);
    case 'err': return new CalcError(node.v);
    case 'one': return intersect(ev(node.a, ctx, env), ctx);
    case 'spill': return ctx.spill ? ctx.spill(node.a.ref) : new CalcError('#REF!', '這裡不能用 # 取展開的範圍。');
    case 'span': return span(node, ctx, env);
    default: return null; // blank、empty
  }
}

const unwrapRecord = (v) => (v instanceof Grid && v.rows * v.cols === 1 ? v.at(0, 0) : v);
const negate = (v) => (v instanceof DateValue && (v.kind === 'time' || v.kind === 'duration') ? new DateValue(-v.serial, 'duration') : -toNumber(v));
const positive = (v) => v;
function unary(v, fn) {
  if (typeof v === 'number' || !(v instanceof Grid)) return v instanceof CalcError ? v : attempt(() => fn(v));
  return broadcast([v], (x) => (x instanceof CalcError ? x : fn(x)));
}

/** 很長的連加（A1+A2+…）會是往左傾斜的樹；用迴圈走左邊，不會把呼叫堆疊用完。 */
function binary(node, ctx, env) {
  if (node.a.t !== 'bin') return apply(node.op, ev(node.a, ctx, env), node.b, ctx, env);
  const spine = [];
  let n = node;
  while (n.t === 'bin') { spine.push(n); n = n.a; }
  let left = ev(n, ctx, env);
  for (let i = spine.length - 1; i >= 0; i--) left = apply(spine[i].op, left, spine[i].b, ctx, env);
  return left;
}

function apply(op, a, bNode, ctx, env) {
  if (op === 'and' || op === 'or') return logical(op, a, () => ev(bNode, ctx, env), ctx);
  const b = ev(bNode, ctx, env);
  if (typeof a === 'number' && typeof b === 'number') return calculateNumbers(op, a, b);
  if (a instanceof Grid || b instanceof Grid) return broadcast([a, b], (x, y) => combine(op, x, y, ctx));
  return combine(op, a, b, ctx);
}
/** 左邊已經能決定結果就不算右邊，IF 之外也能避開錯誤。 */
function logical(op, a, right, ctx) {
  if (a instanceof Grid && a.rows * a.cols !== 1 && !ctx.lenient) return broadcast([a, right()], (x, y) => (op === 'and' ? toBool(x) && toBool(y) : toBool(x) || toBool(y)));
  return attempt(() => {
    const left = toBool(a, ctx.lenient);
    return left === (op === 'or') ? left : toBool(right(), ctx.lenient);
  });
}

function combine(op, a, b, ctx) {
  if (a instanceof CalcError) return a;
  if (b instanceof CalcError) return b;
  if (typeof a === 'number' && typeof b === 'number') return calculateNumbers(op, a, b);
  return attempt(() => {
    switch (op) {
      case '&': return toText(a) + toText(b);
      case '=': return sameValue(a, b, ctx.lenient);
      case '<>': return !sameValue(a, b, ctx.lenient);
      case '<': return compareValues(a, b, ctx.lenient) < 0;
      case '>': return compareValues(a, b, ctx.lenient) > 0;
      case '<=': return compareValues(a, b, ctx.lenient) <= 0;
      case '>=': return compareValues(a, b, ctx.lenient) >= 0;
      case '+': case '-': return addValues(op, asDate(a, ctx), asDate(b, ctx));
      default: return calculateNumbers(op, toNumber(a), toNumber(b));
    }
  });
}

function calculateNumbers(op, a, b) {
  switch (op) {
    case '+': return near(a + b, a);
    case '-': return near(a - b, a);
    case '*': return check(a * b);
    case '/': return b === 0 ? new CalcError('#DIV/0!') : check(a / b);
    case '^': return attempt(() => check(power(a, b)));
    case 'mod': return attempt(() => modulo(a, b));
    case '&': return toText(a) + toText(b);
    case '=': return compareValues(a, b) === 0;
    case '<>': return compareValues(a, b) !== 0;
    case '<': return compareValues(a, b) < 0;
    case '>': return compareValues(a, b) > 0;
    case '<=': return compareValues(a, b) <= 0;
    default: return compareValues(a, b) >= 0;
  }
}
const check = (n) => (Number.isFinite(n) ? n : new CalcError('#NUM!'));
/** 兩個幾乎一樣大的數相減，剩下的只是二進位誤差，當成 0。 */
const near = (r, a) => (r !== 0 && Math.abs(r) < Math.abs(a) * 3.5e-15 ? 0 : check(r));

// ── 日期加減 ──
const asDate = (v, ctx) => (typeof v === 'string' && !readNumber(v) ? parseDate(v, { zone: ctx.zone }) ?? v : v);
const isClock = (d) => d.kind === 'time' || d.kind === 'duration';
const toMs = (days) => Math.round(days * 864e5) / 864e5; // 浮點數的天數收斂到毫秒
/** 日期 ± 天數＝日期；日期 − 日期＝天數；時刻 ± 時刻＝時數（可以超過 24 小時）。 */
function addValues(op, a, b) {
  const da = a instanceof DateValue, db = b instanceof DateValue, sign = op === '+' ? 1 : -1;
  if (!da && !db) return calculateNumbers(op, toNumber(a), toNumber(b));
  if (da && db) {
    if (isClock(a) && isClock(b)) return new DateValue(toMs(a.serial + sign * b.serial), 'duration');
    if (!isClock(a) && !isClock(b)) return op === '-' ? toMs(a.offset !== null && b.offset !== null ? a.instant - b.instant : a.serial - b.serial) : a.serial + b.serial;
    const day = isClock(a) ? b : a, clock = isClock(a) ? a : b;
    return op === '-' && day === b ? toMs(a.serial - b.serial) : onCalendar(toMs(day.serial + sign * clock.serial), 'datetime', day.offset);
  }
  const day = da ? a : b, n = toNumber(da ? b : a);
  if (db && op === '-') return toMs(n - b.serial);
  const s = toMs(day.serial + sign * n);
  if (isClock(day)) return new DateValue(s, day.kind === 'time' && s >= 0 && s < 1 ? 'time' : 'duration');
  return onCalendar(s, day.kind === 'date' && Number.isInteger(s) ? 'date' : 'datetime', day.offset);
}
const onCalendar = (serial, kind, offset) => (inCalendar(serial) ? new DateValue(serial, kind, offset) : new CalcError('#NUM!', OUT_OF_CALENDAR));

// ── 名稱、LET、LAMBDA ──
function lookup(env, name) {
  for (let e = env; e; e = e.up) if (e.names.has(name)) return e.names.get(name);
  return new CalcError('#NAME?', `「${name}」還沒有值。`);
}
function letIn(node, ctx, env) {
  let scope = env;
  node.params.forEach((name, i) => { scope = { names: new Map([[name, ev(node.values[i], ctx, scope)]]), up: scope }; });
  return ev(node.body, ctx, scope);
}
const makeLambda = (node, ctx, env) => new Lambda(node.params.length, (args) => {
  if (args.length > node.params.length) return new CalcError('#VALUE!', `這個 LAMBDA 只有 ${node.params.length} 個參數，卻給了 ${args.length} 個值。`);
  return ev(node.body, ctx, { names: new Map(node.params.map((p, i) => [p, args[i] ?? null])), up: env });
});
function invokeLambda(node, ctx, env) {
  const f = ev(node.f, ctx, env);
  return f instanceof Lambda ? f.call(node.args.map((a) => ev(a, ctx, env))) : f;
}
function named(node, ctx) {
  const v = ctx.name(node.v);
  return v === undefined ? new CalcError('#NAME?', `看不懂「${node.v}」。如果是文字，前後要加雙引號；如果是名稱，要先建立。`) : v;
}

/** @範圍：只取跟算式同一列或同一欄的那格。 */
function intersect(v, ctx) {
  if (!(v instanceof Grid)) return v;
  if (v.rows * v.cols === 1) return v.at(0, 0);
  if (!v.ref || !ctx.here) return v.at(0, 0);
  const r = v.rows === 1 ? 0 : ctx.here.row - v.ref.r1, c = v.cols === 1 ? 0 : ctx.here.col - v.ref.c1;
  return r >= 0 && c >= 0 && r < v.rows && c < v.cols ? v.at(r, c) : new CalcError('#VALUE!', '這個範圍沒有跟算式同一列或同一欄的格子。');
}
function span(node, ctx, env) {
  const box = (n) => { const v = n.t === 'cell' ? ctx.range(n.ref) : ev(n, ctx, env); if (v instanceof CalcError) throw v; if (!v?.ref) throw new CalcError('#REF!', '「:」兩邊都要是儲存格。'); return v.ref; };
  const a = box(node.a), b = box(node.b);
  return ctx.area(a.sheet, Math.min(a.r1, b.r1), Math.min(a.c1, b.c1), Math.max(a.r2, b.r2), Math.max(a.c2, b.c2));
}

// ── 呼叫函式 ────────────────────────────────────────────────
const LIFTED = 'nisbdv';
const EMPTY = new Grid([]);

function call(node, ctx, env) {
  if (node.name === 'LAMBDA') return makeLambda(node, ctx, env);
  const custom = ctx.functions?.get(node.name);
  if (custom) return attempt(() => fromPlain(custom(...node.args.map((a) => { const v = ev(a, ctx, env); if (v instanceof CalcError) throw v; return toPlain(v); })), ctx.zone));
  const def = (node.def ??= REGISTRY.get(node.name));
  if (!def) return unknown(node.name);
  if (def.lazy) return attempt(() => finish(def.fn(node.args, { ctx, run: (n) => ev(n, ctx, env) })));

  const { args: nodes } = node, args = new Array(nodes.length);
  let many = false;
  for (let i = 0; i < nodes.length; i++) {
    const type = typeAt(def, i), lifted = LIFTED.includes(type);
    let v = lifted ? ev(nodes[i], ctx, env) : reference(nodes[i], type, ctx, env);
    if (lifted && v instanceof Grid) { if (v.rows * v.cols === 1) v = v.at(0, 0); else many = true; }
    if (v instanceof CalcError && (!def.errs || type === 'g')) return v; // 範圍裡面的錯誤由函式處理，範圍本身就錯了直接回報
    args[i] = v;
  }
  if (many) return lift(def, args, ctx);
  return attempt(() => run(def, args, ctx));
}

/** g、a 型的參數要保留「這是一個範圍」：SUM(A1) 會略過文字，SUM("5") 則會換算。 */
function reference(node, type, ctx, env) {
  if (node.t === 'cell') return ctx.range(node.ref);
  if (node.t === 'group') return reference(node.a, type, ctx, env);
  if (node.t === 'empty') return type === 'g' ? undefined : null;
  const v = ev(node, ctx, env);
  if (v === null && (node.t === 'field' || node.t === 'path' || node.t === 'get')) return EMPTY; // 沒填的欄位等於空白格，平均時不能當成 0
  return type === 'g' && !(v instanceof CalcError) ? toGrid(v) : v;
}

function run(def, args, ctx) {
  for (let i = 0; i < args.length; i++) args[i] = convert(typeAt(def, i), args[i], ctx);
  return finish(def.ctx ? def.fn(ctx, ...args) : def.fn(...args));
}
function convert(type, v, ctx) {
  if (v === undefined) return v;
  switch (type) {
    case 'n': return typeof v === 'number' ? v : toNumber(v);
    case 'i': return Math.trunc(toNumber(v));
    case 's': return toText(v);
    case 'b': return toBool(v, ctx.lenient);
    case 'd': return toDate(v, ctx.zone);
    case 'g': return toGrid(v);
    default: return v;
  }
}
function finish(r) {
  if (typeof r === 'number') return Number.isFinite(r) ? r : new CalcError('#NUM!');
  return r === undefined ? null : r;
}

/** 單一值的參數拿到一整個範圍：每一格各算一次，結果會展開。 */
function lift(def, args, ctx) {
  const at = args.map((v, i) => (v instanceof Grid && LIFTED.includes(typeAt(def, i)) ? i : -1)).filter((i) => i >= 0);
  return broadcast(at.map((i) => args[i]), (...values) => {
    const one = args.slice();
    at.forEach((i, k) => { one[i] = values[k]; });
    const bad = !def.errs && values.find((v) => v instanceof CalcError);
    if (bad) return bad;
    const r = run(def, one, ctx);
    return r instanceof Grid ? r.at(0, 0) : r;
  });
}

function unknown(name) {
  const guess = suggestName(name);
  return new CalcError('#NAME?', `沒有「${name}」這個函式${guess ? `，是不是要 ${guess}？` : '。檢查一下名稱有沒有拼錯。'}`);
}

