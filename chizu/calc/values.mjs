// 公式的值與型別換算。值只有這幾種：數字、文字、布林、空白（null）、DateValue、CalcError，好幾格的結果是 Grid。
import { DateValue, parseDate } from './dates.mjs';

export { DateValue };

export const ERROR_HELP = {
  '#DIV/0!': '除以 0 了，或除數是空白。先確認分母有數字，也可以用 IFERROR(算式, "") 讓它顯示空白。',
  '#REF!': '用到的儲存格不見了，可能是那一列、那一欄或整張工作表被刪掉了。重新選一次要用的格子。',
  '#NAME?': '有看不懂的名稱。檢查函式名稱有沒有拼錯；要當成文字的話，前後加上雙引號。',
  '#VALUE!': '資料類型不對，例如拿文字去做加減。確認用到的格子裡是數字。',
  '#N/A': '找不到符合的資料。確認要找的東西在表格裡，或用 IFNA(算式, "沒有") 換成別的字。',
  '#NUM!': '數字超出能計算的範圍，例如負數開根號，或結果大到裝不下。',
  '#CIRC!': '循環參照：這一格的算式繞了一圈又用到自己。改掉其中一格就會恢復。',
  '#SPILL!': '結果有好幾格，但旁邊放不下（已經有內容、有合併儲存格，或超出表格）。清空旁邊的格子就會展開。',
  '#CALC!': '算出來是空的，例如 FILTER 沒有符合的資料。可以在最後多加一個「沒有資料時要顯示什麼」。',
  '#NULL!': '兩個範圍沒有重疊的地方。',
  '#ERROR!': '算式的寫法有誤，點進去看是哪裡要改。'
};
export const ERROR_CODES = Object.keys(ERROR_HELP);

/** 錯誤值。why 是這一次的具體原因，沒有就用該代碼的通用說明。 */
export class CalcError {
  constructor(code, why = '') { this.code = code; this.why = why; }
  get message() { return this.why || ERROR_HELP[this.code] || '算不出來'; }
  toString() { return this.code; }
  toJSON() { return this.code; }
}
export const isError = (v) => v instanceof CalcError;
const bad = (why) => new CalcError('#VALUE!', why);

/** 好幾格的值，data 是一列一列的二維陣列。範圍參照的版本（RangeGrid）在 graph.mjs。 */
export class Grid {
  constructor(data) { this.data = data; this.rows = data.length; this.cols = data.length ? data[0].length : 0; this.ref = null; }
  at(r, c) { const v = this.data[r]?.[c]; return v === undefined ? null : v; }
  each(fn) { for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) fn(this.at(r, c), r, c); }
  /** 彙總用：只走數字和日期；遇到錯誤值直接往外丟，跟 Excel 一樣整個算式變成那個錯誤。 */
  eachNumber(fn) { this.each((v) => { if (typeof v === 'number' || v instanceof DateValue) fn(v); else if (v instanceof CalcError) throw v; }); }
  static make(rows, cols, fn) {
    const data = new Array(rows);
    for (let r = 0; r < rows; r++) { const line = (data[r] = new Array(cols)); for (let c = 0; c < cols; c++) line[c] = fn(r, c); }
    return new Grid(data);
  }
  static column(list) { return new Grid(list.map((v) => [v])); }
  static row(list) { return new Grid([list]); }
}
export const flat = (g) => { const out = []; g.each((v) => out.push(v)); return out; };
export const toGrid = (v) => (v instanceof Grid ? v : new Grid([[v ?? null]]));
/** 一格的 Grid 當成單一值用；真的有好幾格時取左上角。 */
export const single = (v) => (v instanceof Grid ? (v.rows && v.cols ? v.at(0, 0) : null) : v);

/** LAMBDA 產生的函式值。 */
export class Lambda { constructor(arity, call) { this.arity = arity; this.call = call; } toString() { return '函式'; } }

export const isDate = (v) => v instanceof DateValue;
export const isNumeric = (v) => typeof v === 'number' || v instanceof DateValue;
export const isBlank = (v) => v === null || v === undefined || v === '';
const clip = (s) => (s.length > 20 ? s.slice(0, 20) + '…' : s);

// ── 文字 ↔ 數字 ─────────────────────────────────────────────
const RE_PLAIN = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;
const RE_MONEY = /^(\()?\s*([-+])?\s*(NT\$|US\$|HK\$|[$¥￥€£₩])?\s*([-+])?\s*(\d{1,3}(?:,\d{3})+(?:\.\d*)?|\d+\.?\d*|\.\d+)\s*(元|%)?\s*(\))?$/i;

const RE_FULL = /[\uFF01-\uFF5E\u3000]/;
/** 全形的英數與符號換成半形；字數不變，所以位置也不變。 */
export const halfWidth = (s) => (RE_FULL.test(s) ? s.replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\u3000/g, ' ') : s);

/** 看得懂的數字文字 → { n, percent, grouped, currency, decimals }；不是數字回 null。 */
export function readNumber(text) {
  const s = halfWidth(text).trim();
  if (RE_PLAIN.test(s)) return { n: Number(s), percent: false, grouped: false, currency: '', decimals: decimalsOf(s) };
  const m = RE_MONEY.exec(s);
  if (!m || !m[1] !== !m[7] || (m[2] && m[4])) return null;
  const digits = m[5].replace(/,/g, ''), percent = m[6] === '%';
  let n = Number(digits);
  if (m[2] === '-' || m[4] === '-' || m[1]) n = -n;
  if (percent) n = tidy(n / 100);
  return { n, percent, grouped: m[5].includes(','), currency: m[3] || (m[6] === '元' ? '元' : ''), decimals: decimalsOf(digits) };
}
const decimalsOf = (s) => { const i = s.indexOf('.'); return i < 0 || /e/i.test(s) ? 0 : s.length - i - 1; };

/** 去掉二進位小數的尾巴（0.1+0.2 → 0.3），只留 15 位有效數字。 */
export const tidy = (n) => (Number.isFinite(n) && !Number.isInteger(n) ? Number(n.toPrecision(15)) : n);

export function toNumber(v) {
  if (typeof v === 'number') return v;
  if (v === null || v === undefined) return 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v instanceof DateValue) return v.serial;
  if (typeof v === 'string') {
    const n = readNumber(v);
    if (n) return n.n;
    const d = parseDate(v);
    if (d) return d.serial;
    throw bad(v.trim() ? `「${clip(v)}」不是數字，不能拿來計算。` : '這裡是空的文字，不是數字。');
  }
  if (v instanceof CalcError) throw v;
  if (v instanceof Grid) return toNumber(single(v));
  throw bad('這個值不是數字，不能拿來計算。');
}

/** 數字變成文字時最多 15 位有效數字；很大很小的才用科學記號。 */
export function numberToText(n) {
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return String(n);
  if (!Number.isFinite(n)) return '#NUM!';
  const s = String(Number(n.toPrecision(15))), a = Math.abs(n);
  if (a < 1e20 && a >= 1e-9) return s.includes('e') ? plainDecimal(s) : a >= 1e15 ? scientific(s) : s;
  return scientific(s);
}
function plainDecimal(s) {
  const [m, e] = s.split('e'), sign = m[0] === '-' ? '-' : '', [i, f = ''] = m.replace('-', '').split('.');
  return `${sign}0.${'0'.repeat(-e - 1)}${i}${f}`;
}
function scientific(s) {
  const [m, e] = Number(s).toExponential().split('e');
  return `${m}E${e[0]}${e.slice(1).padStart(2, '0')}`;
}

export function toText(v) {
  if (typeof v === 'string') return v;
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return numberToText(v);
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (v instanceof CalcError) throw v;
  if (v instanceof Grid) return toText(single(v));
  if (v instanceof DateValue || v instanceof Lambda) return String(v);
  return recordText(v);
}
/** 自動化裡會拿到整個物件（待辦、筆記…），變成文字時用它的標題最自然。 */
const recordText = (o) => { const t = o.title ?? o.name ?? o.label ?? o.text; return typeof t === 'string' ? t : JSON.stringify(o); };

/** lenient（資料庫公式與自動化）：有內容就算成立；試算表照 Excel，文字不能當條件。 */
export function toBool(v, lenient = false) {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (v === null || v === undefined) return false;
  if (v instanceof CalcError) throw v;
  if (v instanceof DateValue) return v.serial !== 0;
  if (v instanceof Grid) return lenient && v.rows * v.cols !== 1 ? v.rows > 0 : toBool(single(v), lenient);
  if (typeof v === 'string') {
    const t = v.trim().toLowerCase();
    if (t === 'true') return true;
    if (t === 'false') return false;
    if (lenient) return t !== '';
    throw bad(`條件要是 TRUE 或 FALSE，不能是文字「${clip(v)}」。可以寫成 A1="${clip(v)}" 這樣比較。`);
  }
  return true;
}

/** 日期參數：DateValue、序號、或看得懂的日期文字都可以。 */
export function toDate(v, zone = null) {
  if (v instanceof DateValue) return v;
  if (typeof v === 'number') return new DateValue(v, Number.isInteger(v) ? 'date' : v < 1 && v > 0 ? 'time' : 'datetime');
  if (v === null || v === undefined) return new DateValue(0, 'date');
  if (v instanceof CalcError) throw v;
  if (v instanceof Grid) return toDate(single(v), zone);
  if (typeof v === 'string') {
    const d = parseDate(v, { zone });
    if (d) return d;
    const n = readNumber(v);
    if (n) return toDate(n.n);
    throw bad(v.trim() ? `「${clip(v)}」不是看得懂的日期，請寫成 2026/12/24 這樣。` : '這裡沒有日期。');
  }
  throw bad('這裡需要日期。');
}

// ── 比較 ────────────────────────────────────────────────────
const rank = (v) => (typeof v === 'number' || v instanceof DateValue ? 1 : typeof v === 'string' ? 2 : typeof v === 'boolean' ? 3 : 4);
const blankLike = (v) => (typeof v === 'string' ? '' : typeof v === 'boolean' ? false : 0);

/** 兩個小數只差在第 16 位以後，就當成一樣（0.1+0.2 = 0.3 要成立）。 */
export function compareNumbers(a, b) {
  if (a === b) return 0;
  const diff = a - b;
  if (Math.abs(diff) <= 1e-14 * Math.max(Math.abs(a), Math.abs(b)) && Number(a.toPrecision(15)) === Number(b.toPrecision(15))) return 0;
  return diff < 0 ? -1 : 1;
}

let collator = null, natural = null;
/** 公式裡的文字大小：不分大小寫，中文照筆畫。 */
export function compareText(a, b) {
  if (a === b) return 0;
  collator ??= new Intl.Collator('zh-Hant-TW', { sensitivity: 'accent' });
  return Math.sign(collator.compare(a, b));
}
/** 給人看的排序：第 2 週排在第 10 週前面。 */
export function compareNatural(a, b) {
  natural ??= new Intl.Collator('zh-Hant-TW', { sensitivity: 'accent', numeric: true });
  return Math.sign(natural.compare(a, b));
}

/** 讓兩邊能放在一起比：空白跟著另一邊、日期文字當日期；lenient 時 "3" 可以和 3 比。 */
function align(a, b, lenient) {
  a ??= b === null || b === undefined ? 0 : blankLike(b);
  b ??= blankLike(a);
  if (a instanceof DateValue && typeof b === 'string') b = parseDate(b, { zone: a.offset }) ?? b;
  else if (b instanceof DateValue && typeof a === 'string') a = parseDate(a, { zone: b.offset }) ?? a;
  if (lenient) {
    if (typeof a === 'number' && typeof b === 'string') b = readNumber(b)?.n ?? b;
    else if (typeof b === 'number' && typeof a === 'string') a = readNumber(a)?.n ?? a;
  }
  return [a, b];
}
const timeline = (a, b) => (a instanceof DateValue && b instanceof DateValue && a.offset !== null && b.offset !== null ? [a.instant, b.instant] : [+a, +b]);

export function compareValues(a, b, lenient = false) {
  if (typeof a === 'number' && typeof b === 'number') return compareNumbers(a, b);
  [a, b] = align(a, b, lenient);
  const ra = rank(a), rb = rank(b);
  if (ra !== rb) return ra < rb ? -1 : 1;
  if (ra === 1) return compareNumbers(...timeline(a, b));
  if (ra === 2) return compareText(a, b);
  return a === b ? 0 : ra === 3 ? (a ? 1 : -1) : compareText(toText(a), toText(b));
}

export function sameValue(a, b, lenient = false) {
  if (typeof a === 'string' && typeof b === 'string') return a === b || a.toLowerCase() === b.toLowerCase();
  return compareValues(a, b, lenient) === 0;
}

// ── 進出引擎 ────────────────────────────────────────────────
/** 外面的資料（JSON、物件欄位）→ 引擎的值：ISO 日期字串變日期、陣列變一直欄的 Grid。 */
export function fromPlain(v, zone = null) {
  if (v === undefined || v === null) return null;
  if (typeof v === 'string') return (v.length >= 10 && v.length <= 35 && v[4] === '-' && parseDate(v, { zone })) || v;
  if (typeof v !== 'object') return typeof v === 'bigint' ? Number(v) : v;
  if (v instanceof Grid || v instanceof DateValue || v instanceof CalcError || v instanceof Lambda) return v;
  if (v instanceof Date) return parseDate(v.toISOString(), { zone });
  if (!Array.isArray(v)) return v;
  if (v.length && v.every((x) => Array.isArray(x))) {
    const cols = Math.max(...v.map((x) => x.length));
    return Grid.make(v.length, cols, (r, c) => fromPlain(v[r][c], zone));
  }
  return Grid.column(v.map((x) => (Array.isArray(x) ? x : fromPlain(x, zone))));
}

/** 引擎的值 → 可以存檔的資料：日期變 ISO 字串、一直欄或一橫列變陣列、錯誤變代碼字串。 */
export function toPlain(v) {
  if (v === undefined || v === null) return null;
  if (v instanceof DateValue) return v.toISO();
  if (v instanceof CalcError) return v.code;
  if (v instanceof Lambda) return null;
  if (!(v instanceof Grid)) return typeof v === 'number' ? tidy(v) : v;
  if (v.cols === 1 || v.rows === 1) return flat(v).map(toPlain);
  return Array.from({ length: v.rows }, (_, r) => Array.from({ length: v.cols }, (_, c) => toPlain(v.at(r, c))));
}
