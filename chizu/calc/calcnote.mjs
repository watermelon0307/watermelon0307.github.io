// 算式筆記：一行一個算式，每行各自算，寫錯的那行不影響別行。
//
//   evaluateNote('單價 = 120\n數量 = 3\n單價 * 數量')
//     → [{ line:1, kind:'value', name:'單價', value:120, display:'120', error:null }, …, { line:3, …, value:360, display:'360' }]
//
// 看得懂：變數（中文可以）、單位（120 元 * 3、5 公斤 + 300 公克、60 公里/小時 * 2.5 小時）、百分比（1200 + 5%、1200 打 8 折、
// 1200 的 5%、300 是 1200 的幾 %）、上一行 prev、上面這一段的 sum／avg、全部的 total、日期（今天 + 30 天）、
// 換單位（3 公里 換 英里）、自己訂的換算（1 美金 = 32.1 元）、標籤（午餐 120、機票：3500）、// 註解、# 標題。
import { CHINESE_DIGITS, readChinese } from './chinese.mjs';
import { DateValue, daysInMonth, parseClock, parseDate, parseISO, partsOf, serialOf } from './dates.mjs';
import { dict } from './dict.mjs';
import { CURRENCIES, UnitError, convert, findUnits } from './units.mjs';
import { Amount, NoteError, add, amountText, convertAmount, currencyUnit, divide, labelUnit, multiply, partsOfUnit, power, unitText } from './amount.mjs';
import { tidy } from './values.mjs';

/** 給畫面做小抄：[{ title, example, result }]。 */
export const NOTE_HELP = [
  { title: '變數', example: '單價 = 120\n數量 = 3\n單價 * 數量', result: '360' },
  { title: '單位', example: '120 元 * 3 個', result: '360 元' },
  { title: '單價', example: '600 元 / 5 人', result: '120 元/人' },
  { title: '百分比', example: '1200 + 5%', result: '1,260' },
  { title: '打折', example: '1200 打 85 折', result: '1,020' },
  { title: '佔幾 %', example: '300 是 1200 的幾 %', result: '25%' },
  { title: '換單位', example: '3 公里 換 英里', result: '1.864114 英里' },
  { title: '自己訂匯率', example: '1 美金 = 32.1 元\n50 美金 換 元', result: '1,605 元' },
  { title: '上一行', example: '120 * 3\nprev + 50', result: '410' },
  { title: '加總', example: '早餐 65\n午餐 120\nsum', result: '185' },
  { title: '時間', example: '3 小時 20 分 + 50 分', result: '4 小時 10 分' },
  { title: '日期', example: '2026-12-24 + 30 天', result: '2027/1/23' },
  { title: '註解', example: '120 * 3 // 三人份', result: '360' }
];

const AGGREGATES = dict({ sum: 'sum', 小計: 'sum', 合計: 'sum', 總和: 'sum', 加總: 'sum', total: 'total', 總計: 'total', 全部: 'total', avg: 'avg', average: 'avg', 平均: 'avg', prev: 'prev', ans: 'prev', 上一行: 'prev', 上面: 'prev' });
const angle = (a) => (a.units[0]?.u.kind === 'angle' ? a.n * a.units[0].u.factor * Math.PI / 180 : a.n), only = (fn) => (a) => new Amount(fn(angle(a)));
const rounding = (fn) => (a, b) => { const k = 10 ** (b ? b.n : 0), n = Math.abs(a.n) * k; return a.with(Math.sign(a.n) * fn(Number(n.toPrecision(15)), a.n < 0) / k); };
const pick = (better) => (...list) => list.reduce((a, b) => (better(add(b, a, -1).n) ? b : a));
const FUNCTIONS = dict({
  sqrt: [1, 1, (a) => { if (a.n < 0) throw new NoteError('負數不能開根號。'); return new Amount(Math.sqrt(a.n)); }], abs: [1, 1, (a) => a.with(Math.abs(a.n))], round: [1, 2, rounding((n) => Math.round(n))], floor: [1, 2, rounding((n, minus) => (minus ? Math.ceil(n) : Math.floor(n)))], ceil: [1, 2, rounding((n, minus) => (minus ? Math.floor(n) : Math.ceil(n)))],
  min: [1, 99, pick((d) => d < 0)], max: [1, 99, pick((d) => d > 0)], sum: [1, 99, (...list) => list.reduce((a, b) => add(a, b, 1))], avg: [1, 99, (...list) => { const s = list.reduce((a, b) => add(a, b, 1)); return s.with(s.n / list.length); }],
  pow: [2, 2, power], mod: [2, 2, (a, b) => { if (!b.n) throw new NoteError('除數是 0，算不出來。'); return a.with(a.n - b.n * Math.floor(a.n / b.n)); }], ln: [1, 1, only(Math.log)], log: [1, 2, (a, b) => new Amount(b ? Math.log(a.n) / Math.log(b.n) : Math.log10(a.n))], exp: [1, 1, only(Math.exp)],
  sin: [1, 1, only(Math.sin)], cos: [1, 1, only(Math.cos)], tan: [1, 1, only(Math.tan)], asin: [1, 1, only(Math.asin)], acos: [1, 1, only(Math.acos)], atan: [1, 1, only(Math.atan)]
});
const FUNCTION_NAMES = dict({ 開根號: 'sqrt', 根號: 'sqrt', 絕對值: 'abs', 四捨五入: 'round', 無條件捨去: 'floor', 無條件進位: 'ceil', 最小: 'min', 最大: 'max', average: 'avg', ...Object.fromEntries(Object.keys(FUNCTIONS).map((k) => [k, k])) });
const CONSTANTS = dict({ pi: Math.PI, π: Math.PI, 圓周率: Math.PI });
const MONEY = new Map(CURRENCIES.flatMap((c) => [[c.code.toLowerCase(), c], [c.name, c]]).concat([['元', 0], ['塊', 0], ['塊錢', 0], ['圓', 0], ['新台幣', 0], ['台幣', 0], ['ntd', 0], ['美元', 1], ['日幣', 2], ['日元', 2], ['rmb', 3], ['港元', 4], ['韓幣', 7], ['澳元', 8], ['加元', 9]].map(([k, i]) => [k, CURRENCIES[typeof i === 'number' ? i : 0]])));
const NOT_UNITS = new Set('點 號 樓 巷 弄 室 班 級 版 章 換 打 折 成 趴 的 是 佔 加 減 乘 除 到 年級 月份'.split(' '));
const WORD = /^[\p{L}\p{M}_][\p{L}\p{M}\p{N}_]*/u, LETTER = /[\p{L}\p{M}_]/u;
const MAX_LINE = 2000, MAX_DEPTH = 60;

/** 看不懂的一行（當成一般文字）。常常發生，所以不做成 Error，省下抓呼叫堆疊的時間。unknown 是還沒定義的名字：{ at, error() }。 */
class Unreadable { constructor(unknown = null, next = '') { this.unknown = unknown; this.next = next; } }
/** 變數、換算表和前面幾行的結果。 */
class Notebook {
  constructor({ now, vars, rates }, names) {
    Object.assign(this, { now: now ? parseISO(String(now)) || parseDate(String(now)) : null, names, vars: new Map(), lengths: [], rates: [], last: null, all: [], block: [], closed: false });
    for (const [k, v] of Object.entries(vars || {})) this.setVar(k, typeof v === 'number' ? new Amount(v) : v);
    for (const [code, v] of Object.entries(rates || {})) if (MONEY.has(code.toLowerCase())) this.rates.push({ a: currencyUnit(MONEY.get(code.toLowerCase())), b: currencyUnit(CURRENCIES[0]), rate: +v });
  }
  setVar(name, value) {
    const key = name.toLowerCase();
    if (!this.lengths.includes(key.length)) this.lengths = [...this.lengths, key.length].sort((a, b) => b - a);
    this.vars.set(key, value);
  }
  /** 開頭是哪個變數。最長的先比，「單價表」才不會被「單價」搶走；只試有出現過的長度，變數再多也一樣快。 */
  varAt(s) {
    const low = s.slice(0, (this.lengths[0] || 0) + 1).toLowerCase();
    for (const n of this.lengths) { const name = low.slice(0, n); if (name.length === n && this.vars.has(name) && !(/[a-z0-9_]$/.test(name) && /[a-z0-9_]/.test(low[n] || ''))) return name; }
    return null;
  }
  today(offset = 0) { if (!this.now) throw new NoteError('這裡拿不到今天的日期。'); return new DateValue(Math.floor(this.now.serial) + offset, 'date'); }
  /** 記下算好的一行。sum、avg 看「上面這一段」：到空白行或標題為止；total 看整份。加總的那一行自己不會再被加進去。 */
  add({ kind, amount, aggregate }) {
    if (kind === 'heading') this.block = [];
    if (kind === 'heading' || kind === 'blank') { this.closed = kind === 'blank'; return; }
    if (amount) this.last = amount;
    if (!(amount instanceof Amount) || amount.pct || aggregate) return;
    if (this.closed) { this.block = []; this.closed = false; }
    this.block.push(amount); this.all.push(amount);
  }
  aggregate(kind) {
    if (kind === 'prev') { if (!this.last) throw new NoteError('上面還沒有算好的結果。'); return this.last; }
    const list = kind === 'total' ? this.all : this.block;
    if (!list.length) throw new NoteError('上面還沒有可以加總的數字。');
    let sum = list[0];
    try { for (const a of list.slice(1)) sum = add(sum, a, 1, this.rates); } catch (e) { if (!(e instanceof NoteError)) throw e; throw new NoteError(`上面幾行的單位不一樣，加不起來：${e.message}`); }
    return kind === 'avg' ? sum.with(sum.n / list.length) : sum;
  }
}

// ── 讀一行 ──────────────────────────────────────────────────
class Line {
  constructor(text, book, offset = 0) { this.s = text; this.i = 0; this.book = book; this.offset = offset; this.depth = 0; this.inCall = 0; this.aggregate = false; }
  get rest() { return this.s.slice(this.i); }
  space() { while (/\s/.test(this.s[this.i] || '')) this.i++; }
  take(re) { this.space(); const m = re.exec(this.rest); if (m) this.i += m[0].length; return m; }
  see(re) { this.space(); return re.exec(this.rest); }
  get done() { this.space(); return this.i >= this.s.length; }
  fail(message, at = this.i) { return new NoteError(message, this.offset + at); }

  /** 整行：算式，後面可以再接「換 什麼單位」。 */
  whole() {
    let v = this.sum();
    for (let m; (m = this.take(/^(?:=\s*[?？]?|換算成|換成|換算|換|轉成|to(?![a-z])|in(?![a-z])|→|->|是(?=\s*[幾多]))\s*(?:幾|多少)?\s*/i));) v = this.changeTo(v, m);
    if (this.see(/^\)/)) throw this.fail('多了一個右括號。');
    if (!this.done) throw new Unreadable();
    return v;
  }
  changeTo(v, m) {
    if (this.done && /=/.test(m[0])) return v; // 「120 * 3 =」
    if (this.take(/^(?:%|％|趴|百分比)$/)) return new Amount(v.n, [], { pct: true });
    const units = this.unitExpr(true);
    if (!units) throw new Unreadable();
    if (!(v instanceof Amount)) throw this.fail('日期不能換單位。');
    const kind = units[0].u.kind, meant = DEGREE[kind];
    if (meant && v.units[0]?.u === UNIT.deg) v = new Amount(v.n, [{ u: meant, p: 1 }]); // 「25 度換華氏」的度是攝氏
    try { return convertAmount(v, units, this.book.rates, convert); } catch (e) { throw e instanceof UnitError ? new NoteError(e.message) : e; }
  }

  sum() {
    if (++this.depth > MAX_DEPTH) throw this.fail('括號太多層了，拆成幾行來寫。');
    let left = this.product();
    for (;;) {
      const at = this.i, m = this.take(/^(?:[+＋]|[-−－–](?!>)|加上|加|減掉|減去|減|漲|上漲|下跌|跌|降|plus(?![a-z])|minus(?![a-z])|到(?!\p{L})|on(?=\s)|off(?=\s))/iu);
      if (!m) break;
      const op = m[0].toLowerCase(), right = this.product();
      if (op === '到') left = this.between(left, right, at);
      else if (op === 'on' || op === 'off') { if (!left.pct) throw this.fail('前面要是百分比，例如 20% off 1200。', at); left = right.with(right.n * (1 + (op === 'on' ? 1 : -1) * left.n)); } else left = this.plus(left, right, /^(?:[+＋漲]|加|上漲|plus)/.test(op) ? 1 : -1, at);
    }
    this.depth--;
    return left;
  }
  plus(a, b, sign, at) {
    if (a instanceof Amount && b instanceof Amount) return add(a, b, sign, this.book.rates);
    if (a instanceof DateValue && b instanceof DateValue) { if (sign > 0) throw this.fail('兩個日期不能相加，要相減才會得到天數。', at); return this.between(b, a, at); }
    if (!(a instanceof DateValue)) { if (sign > 0) return this.plus(b, a, 1, at); throw this.fail('數字不能減日期。', at); }
    return shiftDate(a, b, sign);
  }
  between(a, b, at) {
    if (!(a instanceof DateValue) || !(b instanceof DateValue)) throw this.fail('「到」的兩邊都要是日期或時刻。', at);
    const clocks = a.kind === 'time' && b.kind === 'time', days = b.serial - a.serial + (clocks && b.serial < a.serial ? 1 : 0); // 22:00 到 06:00 是跨過半夜
    return Number.isInteger(days) && !clocks ? new Amount(days, [{ u: UNIT.day, p: 1 }]) : new Amount(days * 24, [{ u: UNIT.h, p: 1 }], { split: true });
  }

  product() {
    let left = this.unary();
    for (;;) {
      const at = this.i;
      if (this.take(/^(?:[*×✕·]|乘以|乘上|乘)(?!\*)/i) || this.timesX()) left = this.scale(left, this.unary(), multiply, at);
      else if (this.take(/^(?:[/÷∕]|除以)/)) left = this.scale(left, this.unary(), divide, at);
      else if (this.take(/^(?:mod(?![a-z])|取餘數|餘)/i)) left = this.scale(left, this.unary(), FUNCTIONS.mod[2], at);
      else if (this.take(/^打(?=\s*[\d.一二三四五六七八九對])/)) left = this.scale(left, this.discount(), multiply, at);
      else if (this.take(/^(?:是|佔了?|占了?)(?!\s*[幾多])/)) left = this.share(left, this.unary(), at);
      else if (this.take(/^(?:的(?!\s*(?:幾|多少|百分之[幾多]))|of(?![a-z]))/i)) left = this.scale(left, this.unary(), multiply, at);
      else if (left instanceof Amount && left.plain && (this.s[this.i] === '(' || (/[\d)]\s*$/.test(this.s.slice(0, this.i)) && this.book.varAt(this.rest) !== null))) left = this.scale(left, this.unary(), multiply, at); // 2(3+4)、2x
      else return left;
    }
  }
  /** 「3 x 4」的 x 是乘號；變數也可以叫 x，所以後面要接數字、括號或變數才算。 */
  timesX() {
    const back = this.i;
    if (!this.take(/^x(?![a-z_])\s*/i)) return false;
    if (/^[\d(.$]/.test(this.rest) || (/^-\s*[\d(]/.test(this.rest) && !this.book.vars.has('x')) || (/\s/.test(this.s[this.i - 1]) && this.book.varAt(this.rest) !== null)) return true;
    this.i = back;
    return false;
  }
  scale(a, b, fn, at) { if (!(a instanceof Amount) || !(b instanceof Amount)) throw this.fail('日期不能乘除。', at); return fn(a, b); }
  /** 「300 是 1200 的幾 %」 */
  share(a, b, at) {
    if (!this.take(/^的?\s*(?:(?:幾|多少)\s*(?:%|％|趴|成|百分比)|百分之(?:幾|多少))\s*[?？]?/)) throw new Unreadable();
    const r = this.scale(a, b, divide, at);
    if (!r.plain) throw this.fail('兩邊的單位要一樣才能算比例。', at);
    return new Amount(r.n, [], { pct: true });
  }
  discount() {
    if (this.take(/^對折/)) return new Amount(0.5, [], { pct: true });
    const at = this.i, n = this.number();
    if (n === null || !this.take(/^折/)) throw this.fail('打折要寫成「打 8 折」或「打 85 折」。', at);
    return new Amount(n < 10 ? n / 10 : n / 100, [], { pct: true });
  }

  unary() {
    const m = this.take(/^[-−－–+＋]/), v = m ? this.unary() : this.powers();
    if (!m || /[+＋]/.test(m[0])) return v;
    if (!(v instanceof Amount)) throw this.fail('日期前面不能加負號。');
    return v.with(-v.n);
  }
  powers() {
    const base = this.postfix(this.atom());
    if (!this.take(/^(?:\^|\*\*)/)) return base;
    return this.scale(base, this.unary(), power, this.i);
  }
  /** 數字或括號後面的 %、折、單位。 */
  postfix(v) {
    if (!(v instanceof Amount)) return v;
    if (v.plain && !v.pct) {
      if (this.take(/^(?:%|％|趴)/)) return new Amount(v.n / 100, [], { pct: true });
      if (this.take(/^成(?!\p{L})/u)) return new Amount(v.n / 10, [], { pct: true });
      if (this.take(/^折/)) return new Amount(v.n < 10 ? v.n / 10 : v.n / 100, [], { pct: true });
      const more = this.take(/^個?半(?=\s*(?:小時|鐘頭|月|年|[天日週]))/) ? 0.5 : 0, units = this.unitExpr(false) || this.per();
      if (units) return this.compound(new Amount(v.n + more, units));
    }
    return v;
  }
  /** 「30 萬/坪」：沒寫是什麼，只寫了每一個什麼。 */
  per() {
    const back = this.i;
    if (this.take(/^\/\s*(?=\p{L})/u) && this.book.varAt(this.rest) === null) { const u = this.oneUnit(false); if (u) return partsOfUnit(u, -1); }
    this.i = back;
    return null;
  }
  /** 「3 小時 20 分」「5 呎 8 吋」「2 斤 4 兩」：後面緊接著同一類、比較小的單位。 */
  compound(v) {
    for (;;) {
      const back = this.i, first = v.units[0].u;
      if (v.units.length > 1 || first.kind === 'temperature') return v;
      const half = this.take(/^半(?!\p{L})/u);
      if (!half && !['time', 'length', 'weight'].includes(first.kind)) return v;
      const n = half ? 0.5 : this.number(), units = half ? v.units : n !== null && this.unitExpr(false);
      if (!units || units.length > 1 || units[0].u.kind !== first.kind || !(half || units[0].u.factor < first.factor)) { this.i = back; return v; }
      v = new Amount(v.n + n * (half ? 1 : units[0].u.factor / first.factor), v.units, { split: first.kind === 'time' });
      if (half) return v;
    }
  }

  atom() {
    this.space();
    const at = this.i, c = this.s[at];
    if (c === undefined) throw this.fail('算式還沒寫完。', at);
    if (c === '(') return this.group();
    const name = this.book.varAt(this.rest);
    if (name !== null) { this.i += name.length; return this.book.vars.get(name); }
    const call = /^([\p{L}]+)\s*\(/u.exec(this.rest)?.[1];
    if (call && FUNCTION_NAMES[call.toLowerCase()]) return this.word(at); // 「四捨五入(」的四不是數字
    const sign = this.take(/^(NT\$|US\$|HK\$|\$|€|£|¥|₩|(?:NTD|TWD|USD|JPY|EUR|HKD|CNY|RMB|KRW)(?=\s*\d))/i);
    if (sign) return this.price(sign[1].toUpperCase());
    const date = this.dateOrClock();
    if (date) return date;
    if (this.take(/^百分之/)) { const n = this.number(); if (n === null) throw new Unreadable(); return new Amount(n / 100, [], { pct: true }); }
    const n = this.number();
    if (n !== null) return new Amount(n);
    return this.word(at);
  }
  group() {
    const at = this.i++, calls = this.inCall;
    this.inCall = 0;
    const v = this.sum();
    this.inCall = calls;
    if (!this.take(/^\)/)) throw this.fail('少了右括號。', at);
    return v;
  }
  price(sign) {
    const n = this.number();
    if (n === null) throw new Unreadable();
    if (/^[A-Z]{3}$/.test(sign)) return new Amount(n, [{ u: currencyUnit(MONEY.get(sign.toLowerCase())), p: 1 }]);
    const code = { 'US$': 'USD', 'HK$': 'HKD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₩': 'KRW' }[sign], unit = code ? { ...MONEY.get(code.toLowerCase()), prefix: sign } : currencyUnit(CURRENCIES[0], sign);
    this.take(/^元(?!\p{L})/u);
    return new Amount(n, [{ u: unit, p: 1 }]);
  }
  dateOrClock() {
    const word = this.take(/^(今天|明天|後天|昨天|前天|現在|today(?![a-z])|now(?![a-z]))/i);
    if (word) { const w = word[1].toLowerCase(); if (w === '現在' || w === 'now') { this.book.today(); return new DateValue(this.book.now.serial, this.book.now.kind, null); } return this.book.today({ 明天: 1, 後天: 2, 昨天: -1, 前天: -2 }[w] || 0); }
    const m = this.see(/^(\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[T ]\d{1,2}:\d{2})?|\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日|(?:上午|下午|早上|晚上|中午|凌晨)?\s*\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m(?![a-z]))?)(?![\d:])/i), v = m && (parseDate(m[1]) || parseClock(m[1]));
    if (v) this.i += m[0].length;
    return v || null;
  }
  /** 1,200、3 萬 5 千、三百二十。函式的括號裡逗號是分隔，不當千分位。 */
  number() {
    const m = this.take(this.inCall ? /^(?:\d+(?:\.\d+)?(?:e[+-]?\d+(?![a-z]))?|\.\d+)/i : /^(?:\d{1,3}(?:,\d{3})+(?!\d)(?:\.\d+)?|\d+(?:\.\d+)?(?:e[+-]?\d+(?![a-z]))?|\.\d+)/i);
    if (!m) return this.chinese();
    let n = Number(m[0].replace(/,/g, '')), total = 0, last = 0;
    for (;;) {
      const big = /^\s*([億萬千百])(?![元塊]?\p{L}*(?:瓦|卡|克|米|帕|焦))/u.exec(this.rest);
      if (!big) break;
      this.i += big[0].length;
      last = { 百: 100, 千: 1000, 萬: 1e4, 億: 1e8 }[big[1]];
      total += n * last; n = 0;
      const more = /^\s*(\d+(?:\.\d+)?)(?=\s*[億萬千百])/.exec(this.rest) || /^(\d)(?!\d)/.exec(this.rest);
      if (!more) break;
      this.i += more[0].length;
      n = Number(more[1]);
      if (/^\d$/.test(more[0]) && !/^\s*[億萬千百]/.test(this.rest)) { n *= last / 10; break; } // 「3萬5」是三萬五千
    }
    return tidy(total + n);
  }
  chinese() {
    let k = 0;
    const s = this.rest;
    while (k < s.length && (s[k] === '點' || CHINESE_DIGITS.includes(s[k])) && !(s[k] === '兩' && k && !/[十百千萬億]/.test(s[k + 1] || ''))) k++;
    if (!k && s[0] === '半' && !/^半價/.test(s)) k = 1;
    for (; k > 0; k--) { const n = readChinese(s.slice(0, k)); if (n !== null) { this.i += k; return n; } }
    return null;
  }
  word(at) {
    const m = WORD.exec(this.rest);
    if (!m) throw /^[)\]}）]/.test(this.rest) ? this.fail('多了一個右括號。', at) : new Unreadable();
    const word = m[0], low = word.toLowerCase(), call = FUNCTION_NAMES[low];
    if (call && /^\s*\(/.test(this.rest.slice(word.length))) { this.i += word.length; return this.call(call, word, at); }
    if (low in CONSTANTS) { this.i += word.length; return new Amount(CONSTANTS[low]); }
    const key = Object.keys(AGGREGATES).filter((k) => low.startsWith(k) && !(/[a-z]$/.test(k) && /[a-z0-9_]/.test(low[k.length] || ''))).sort((a, b) => b.length - a.length)[0];
    if (key) { this.i += key.length; if (AGGREGATES[key] !== 'prev') this.aggregate = true; return this.book.aggregate(AGGREGATES[key]); }
    if (this.take(/^半價/)) return new Amount(0.5, [], { pct: true });
    const unknown = /^.+?(?=除以|乘以|[乘加減打的是]|$)/u.exec(word)[0], later = this.book.names.get(unknown.toLowerCase());
    const error = () => this.fail(later ? `「${unknown}」在第 ${later} 行才出現，要移到這一行的上面。` : `還沒有「${unknown}」。先在上面寫一行「${unknown} = 數字」。`, at);
    throw new Unreadable({ at: this.offset + at, error }, this.rest.slice(unknown.length));
  }
  call(name, shown, at) {
    const [least, most, fn] = FUNCTIONS[name], args = [];
    this.take(/^\(/);
    this.inCall++;
    if (!this.take(/^\)/)) {
      do args.push(this.sum()); while (this.take(/^[,，、;；]/));
      if (!this.take(/^\)/)) throw this.fail(`「${shown}」少了右括號。`, at);
    }
    this.inCall--;
    if (args.length < least || args.length > most) throw this.fail(`「${shown}」要放 ${least === most ? least : `${least} 到 ${most}`} 個數字。`, at);
    if (args.some((a) => !(a instanceof Amount))) throw this.fail(`「${shown}」只能放數字。`, at);
    const v = fn(...args);
    if (!Number.isFinite(v.n)) throw this.fail(`「${shown}」算不出來，看看數字是不是在範圍內。`, at);
    return v;
  }

  /** 公里、公里/小時、元/人。wide：目標單位，可以是任何字。 */
  unitExpr(wide) {
    const first = this.oneUnit(wide);
    if (!first) return null;
    const list = partsOfUnit(first);
    for (;;) {
      const back = this.i;
      if (!this.take(/^\/\s*(?=[\p{L}])/u) || this.book.varAt(this.rest) !== null) { this.i = back; return list; }
      const next = this.oneUnit(true);
      if (!next) { this.i = back; return list; }
      list.push(...partsOfUnit(next, -1));
    }
  }
  oneUnit(wide) {
    this.space();
    const s = this.rest, run = /^(?:°\s?[CF]|℃|℉|[°"'µμ]?[\p{L}\p{M}]*[²³23]?(?:\/(?:100\s?km|[hs](?![a-z]))|)?)/iu.exec(s)?.[0] || '';
    for (let k = run.length; k > 0; k--) {
      const text = s.slice(0, k);
      if (/[a-z0-9]$/i.test(text) && /[a-z0-9]/i.test(s[k] || '')) continue;
      const money = MONEY.get(text.toLowerCase()), unit = money ? currencyUnit(money) : text === '度' ? UNIT.deg : findUnits(text)[0];
      if (!unit || (text === 'x' && /^\s*[\d(]/.test(s.slice(k)))) continue;
      if (k < run.length && /\p{L}/u.test(s[k]) && !this.follows(s.slice(k))) continue; // 「天氣」不是 天
      this.i += k;
      return unit;
    }
    const m = (wide ? /^[\p{L}\p{M}]{1,8}/u : /^[\p{L}\p{M}]{1,3}?(?=換|除以|乘|加|減|打|的|是|佔|占|到|$|[^\p{L}\p{M}])/u).exec(s), latin = /^[a-z]{1,14}(?![a-z0-9])/i.exec(s), word = latin?.[0] || m?.[0];
    if (!word || NOT_UNITS.has(word) || /^(?:x|to|in|on|of|off|mod|plus|minus)$/i.test(word) || this.book.varAt(s) !== null || (!latin && /^[一二三四五六七八九十百千萬億加減乘除換打的是佔占到點號樓]/.test(word))) return null;
    this.i += word.length;
    return labelUnit(word);
  }
  follows(s) { return /^(?:半(?!\p{L})|[嗎呢]|換|除以|乘|加|減|打|的|是|佔|占|到|x\s*\d|to\s|in\s)/iu.test(s) || this.book.varAt(s) !== null; }
}
const UNIT = { day: findUnits('day')[0], h: findUnits('h')[0], deg: findUnits('deg')[0] }, DEGREE = { temperature: findUnits('c')[0], energy: findUnits('kwh')[0] };

/** 日期加減一段時間；月和年照日曆走，1/31 + 1 個月是 2/28。 */
function shiftDate(d, a, sign) {
  const { u } = a.units[0] || { u: UNIT.day }, n = a.n * sign;
  if (a.units.length > 1 || (a.units.length && u.kind !== 'time')) throw new NoteError('日期只能加減時間，例如 3 天、2 週、1 個月。');
  if ((u.id === 'month' || u.id === 'year') && Number.isInteger(n) && d.kind !== 'time') {
    const p = partsOf(d.serial), k = p.y * 12 + p.m - 1 + n * (u.id === 'year' ? 12 : 1), y = Math.floor(k / 12), m = k - y * 12 + 1;
    return new DateValue(serialOf(y, m, Math.min(p.d, daysInMonth(y, m))) + d.serial % 1, d.kind);
  }
  const next = tidy(d.serial + n * u.factor / 86400);
  if (d.kind === 'time') return new DateValue(next - Math.floor(next), 'time');
  return new DateValue(next, d.kind === 'date' && Number.isInteger(next) ? 'date' : 'datetime');
}

// ── 一行一行算 ──────────────────────────────────────────────
const HALF = { '（': '(', '）': ')', '，': ',', '．': '.', '＊': '*', '／': '/', '＋': '+', '－': '-', '＝': '=', '％': '%', '：': ':', '　': ' ' };
const half = (s) => s.replace(/[（），．＊／＋－＝％：　０-９Ａ-Ｚａ-ｚ]/g, (c) => HALF[c] || String.fromCharCode(c.charCodeAt(0) - 0xFEE0)); // 一個字換一個字，位置才對得上
const HEAD = /^[^=:+*/^()%<>]*/;

/** 把一行拆成「名字」和「算式」；1 美金 = 32.1 元 這種是在訂換算。網址的 : 和時刻的 14:30 不是名字。 */
function splitName(text) {
  const head = HEAD.exec(text)[0], sign = text[head.length], rest = text.slice(head.length + 1), at = head.length + 1 + /^\s*/.exec(rest)[0].length, name = head.trim(), none = { name: null, at: 0 };
  if ((sign !== '=' && sign !== ':') || !/[\p{L}\p{M}]/u.test(name) || rest[0] === '=' || (sign === ':' && rest.startsWith('//')) || at >= text.length) return none;
  if (sign === ':' && /(?:^|[^A-Za-z\d])\d{1,2}$/.test(name) && /^\d{2}(?!\d)/.test(text.slice(at))) return none;
  return { name: name.replace(/^[-*•]\s+/, ''), at, sign };
}
function customRate(name, value, book) {
  const m = /^1\s*([\p{L}\p{M}]+)$/u.exec(name);
  if (!m || !(value instanceof Amount) || value.units.length !== 1) return false;
  const money = MONEY.get(m[1].toLowerCase()), known = findUnits(m[1])[0];
  if (money?.code === 'TWD' || (!money && known)) return false;
  book.rates.unshift({ a: money ? currencyUnit(money) : labelUnit(m[1]), b: value.units[0].u, rate: value.n });
  return true;
}

function read(text, book, offset) {
  const line = new Line(text, book, offset), value = line.whole();
  return { value, aggregate: line.aggregate };
}
/** 看起來像減法，其實是店名或電話。 */
const NOT_MATH = /^\s*(?:7-11(?!\d)|0\d{1,3}-\d{3,4}(?:-\d{3,4})?(?!\d))/;
const CJK_DATE = /^\d{1,2}\/\d{1,2}\s*(?=[\p{L}])/u;
/**
 * 「午餐 120」「12/24 聚餐 500 元（四個人）」：整行不是算式時，從左邊開始找最長的一段算式，前面當成標籤。
 * 整行都沒有數字可以算，就是一般文字。
 */
function readLoose(text, book, offset, named = false) {
  let first = null;
  if (NOT_MATH.test(text)) return null;
  const dated = CJK_DATE.exec(text);
  if (!dated || findUnits(WORD.exec(text.slice(dated[0].length))?.[0] || '').length) {
    try { return read(text, book, offset); } catch (e) { if (!(e instanceof Unreadable) && !(e instanceof NoteError)) throw e; first = e; }
  }
  const body = text.replace(/\s*\([^()]*\)\s*$/, '');
  if (body !== text && body.trim()) { const r = tryRead(body, book, offset); if (r) return r; }
  if (!/^\s*[\d(.$-]/.test(body) || dated) {
    for (const m of body.matchAll(/(?:^|[\s\p{L}:、,])(?=[\d(.$]|NT\$|-\d)/gu)) {
      const at = m.index + m[0].length;
      if (!at || /[+*/^=<>-]\s*$/.test(body.slice(0, at)) || NOT_MATH.test(body.slice(at)) || !/\p{L}/u.test(body.slice(0, at))) continue;
      const r = tryRead(body.slice(at), book, offset + at);
      if (r) return { ...r, label: body.slice(0, at).trim() };
    }
  }
  if (first instanceof NoteError) throw first;
  if (first?.unknown && ((named && !first.next.trim()) || /[+*/^(]\s*$|\s-\s+$/.test(text.slice(0, first.unknown.at - offset)))) throw first.unknown.error();
  if (first?.unknown && /^\s*(?:[+*/×÷^]|-\s|乘|除以|打)/.test(first.next)) throw first.unknown.error();
  return null;
}
function tryRead(text, book, offset) {
  try { return read(text, book, offset); } catch (e) { if (e instanceof Unreadable || e instanceof NoteError) return null; throw e; }
}

/**
 * 算一整份筆記。options：now（ISO，給「今天」用）、vars（{ 名稱: 數字 }，外面帶進來的變數）、rates（{ USD: 32.1 }，每一單位值多少台幣）。
 * 每行回 { line（從 1 開始）, kind:'value'|'text'|'heading'|'comment'|'blank'|'error', value, display, error, name?, unit?, at? }。
 * value 是數字（百分比 5% 是 0.05）或日期字串；沒有結果的行 value 是 null、display 是空字串。error 是白話說明，at 是第幾個字。
 */
export function evaluateNote(text, { now = null, vars = null, rates = null } = {}) {
  const rows = String(text ?? '').split(/\r\n?|\n/), names = new Map();
  rows.forEach((row, i) => { const { name } = splitName(half(row)); if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), i + 1); });
  const book = new Notebook({ now, vars, rates }, names);
  return rows.map((row, i) => { const r = evaluateLine(row, book); book.add(r); const { amount, aggregate, ...out } = r; return { line: i + 1, ...out }; });
}
const empty = (kind, more) => ({ kind, value: null, display: '', error: null, ...more });

function evaluateLine(row, book) {
  const full = half(row), cut = /(?:^|[^:])\/\//.exec(full), text = cut ? full.slice(0, cut.index + cut[0].length - 2) : full;
  if (!text.trim()) return empty(cut ? 'comment' : 'blank');
  if (/^\s*#/.test(text)) return empty('heading');
  if (text.length > MAX_LINE) return empty('error', { error: '這一行太長了，拆成幾行來寫。' });
  const { name, at, sign } = splitName(text), bullet = name ? 0 : /^\s*(?:[*•]\s+|-\s+(?=\D)|\d{1,2}[.)、]\s*(?=\p{L}))?/u.exec(text)[0].length, start = at || bullet;
  try {
    const hit = name ? readNamed(text, name, start, sign, book) : readLoose(text.slice(start), book, start);
    if (!hit) return empty('text');
    const { value, aggregate, label } = hit, amount = value instanceof Amount;
    if (name && !hit.rate) book.setVar(name, value); else if (label) book.setVar(label, value);
    if (amount && !Number.isFinite(value.n)) throw new NoteError('數字太大，算不出來。');
    return { kind: 'value', value: amount ? value.n : value.toISO(), display: amount ? amountText(value) : value.toString(), error: null, ...(name || label ? { name: name || label } : {}), ...(amount && value.units.length ? { unit: unitText(value.units) } : {}), amount: hit.rate ? null : value, aggregate };
  } catch (e) {
    if (!(e instanceof NoteError) && !(e instanceof UnitError)) throw e;
    return empty('error', { error: e.message, ...(typeof e.at === 'number' ? { at: e.at } : {}) });
  }
}
/** 等號右邊寫不出來時要講清楚；冒號後面是普通文字就算了（「備註：記得帶傘」）。 */
function readNamed(text, name, start, sign, book) {
  const body = text.slice(start);
  try {
    const hit = readLoose(body, book, start, sign === '=');
    if (hit) return { ...hit, label: undefined, rate: customRate(name, hit.value, book) };
  } catch (e) { if (sign === ':' && !/\d/.test(body)) return null; throw e; }
  if (sign === ':') return null;
  throw new NoteError(`等號右邊的「${body.trim().slice(0, 20)}」看不懂，要是數字或算式。`, start);
}
