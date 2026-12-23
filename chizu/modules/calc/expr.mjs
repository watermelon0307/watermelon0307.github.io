// 一般計算器的算式：照按鍵的寫法讀（×÷−、省略乘號、200+10% 是加一成、少右括號自動補）。
// 公式筆記用 calc/calcnote.mjs；這裡只管「按鍵盤算數字」，畫面與指令面板共用。純函式，不碰畫面。
//
//   calculate('200+10%') → { ok:true, value:220, text:'220' }
//   calculate('12+')     → { ok:false, pending:true }          還沒打完，畫面先不顯示錯誤
//   calculate('5÷0')     → { ok:false, error:'不能除以 0' }
import { tidy } from '../../calc/values.mjs';

class ExprError extends Error {}
class Pending extends Error {}
const stop = (message) => { throw new ExprError(message); };

const FUNCTIONS = {
  sin: 'angle', cos: 'angle', tan: 'angle', asin: 'inverse', acos: 'inverse', atan: 'inverse',
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, exp: Math.exp, abs: Math.abs,
  ln: (x) => (x > 0 ? Math.log(x) : stop('ln 只能放大於 0 的數')),
  log: (x) => (x > 0 ? Math.log10(x) : stop('log 只能放大於 0 的數')),
  sqrt: (x) => (x >= 0 ? Math.sqrt(x) : stop('負數不能開根號')),
  cbrt: Math.cbrt
};
const NAMES = Object.keys(FUNCTIONS).sort((a, b) => b.length - a.length);
const SAME = { '−': '-', '–': '-', '—': '-', '×': '*', 'x': '*', 'X': '*', '·': '*', '÷': '/', '（': '(', '）': ')', '，': ',', '＋': '+', '％': '%', '！': '!', '．': '.', '。': '.' };

// ── 拆成一個一個的記號 ──
function tokenize(source) {
  const text = source.normalize('NFKC').replace(/[−–—×xX·÷（），＋％！．。]/g, (c) => SAME[c] || c), out = [];
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    if (/^[\s,=]/.test(rest)) { i++; continue; }
    const number = /^(?:\d[\d,]*\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(rest);
    if (number) {
      i += number[0].length;
      if (/^\.\d/.test(text.slice(i))) stop('小數點多了一個');
      out.push({ t: 'num', raw: number[0].replace(/,/g, '') }); continue;
    }
    const name = NAMES.find((n) => rest.toLowerCase().startsWith(n));
    if (name) { out.push({ t: 'fn', name }); i += name.length; continue; }
    const word = /^(?:ans|mod|pi|π|e|√|∛|\*\*)/i.exec(rest);
    if (word) { out.push(readWord(word[0].toLowerCase())); i += word[0].length; continue; }
    if ('+-*/^!%()'.includes(rest[0])) { out.push({ t: rest[0] }); i++; continue; }
    stop(`看不懂「${rest[0]}」`);
  }
  return out;
}
function readWord(word) {
  if (word === 'mod' || word === 'ans') return { t: word };
  if (word === '**') return { t: '^' };
  if (word === '√') return { t: 'fn', name: 'sqrt' };
  if (word === '∛') return { t: 'fn', name: 'cbrt' };
  return { t: 'const', value: word === 'e' ? Math.E : Math.PI };
}

// ── 讀成樹 ──
class Parser {
  constructor(tokens) { this.tokens = tokens; this.i = 0; }
  peek() { return this.tokens[this.i]?.t; }
  take(...types) { return types.includes(this.peek()) ? this.tokens[this.i++] : null; }
  sum() {
    let left = this.product();
    for (let op = this.take('+', '-'); op; op = this.take('+', '-')) {
      const right = this.product();
      left = { t: right.t === '%' ? 'byPercent' : op.t, sign: op.t === '-' ? -1 : 1, a: left, b: right };
    }
    return left;
  }
  product() {
    let left = this.signed();
    for (;;) {
      const op = this.take('*', '/', 'mod');
      if (op) left = { t: op.t, a: left, b: this.signed() };
      else if (['num', 'fn', 'const', '(', 'ans'].includes(this.peek())) left = { t: '*', a: left, b: this.power() };   // 2π、3(4+5)
      else return left;
    }
  }
  signed() { const op = this.take('-', '+'); return op ? (op.t === '-' ? { t: 'neg', a: this.signed() } : this.signed()) : this.power(); }
  power() { const base = this.postfix(); return this.take('^') ? { t: '^', a: base, b: this.signed() } : base; }
  postfix() {
    let node = this.primary();
    for (let op = this.take('!', '%'); op; op = this.take('!', '%')) node = { t: op.t, a: node };
    return node;
  }
  primary() {
    const token = this.tokens[this.i++];
    if (!token) throw new Pending();
    if (token.t === 'num') return { t: 'num', raw: token.raw, value: Number(token.raw) };
    if (token.t === 'const' || token.t === 'ans') return token;
    if (token.t === 'fn') return { t: 'fn', name: token.name, a: this.peek() === '(' ? this.primary() : this.signed() };
    if (token.t === '(') { const inside = this.sum(); if (!this.take(')') && this.i < this.tokens.length) stop('括號裡有看不懂的地方'); return inside; }
    if (token.t === ')') stop('多了一個右括號');
    return stop(`「${SHOW[token.t] || token.t}」前面少了數字`);
  }
}
const SHOW = { '*': '×', '/': '÷', '-': '−' };

// ── 算 ──
function factorial(n) {
  if (n < 0 || !Number.isInteger(n)) stop('階乘只能用在 0 以上的整數');
  if (n > 170) stop('數字太大，算不出來');
  let out = 1; for (let i = 2; i <= n; i++) out *= i;
  return out;
}
function angleOf(name, x, { degrees }) {
  const k = degrees ? Math.PI / 180 : 1;
  if (name[0] === 'a') {
    const y = Math[name](x); if (Number.isNaN(y)) stop('只能放 −1 到 1 之間的數');
    return y / k;
  }
  if (name === 'tan' && Math.abs(Math.cos(x * k)) < 1e-15) stop('這個角度沒有 tan 值');
  const y = Math[name](x * k);
  return Math.abs(y) < 1e-15 ? 0 : y;                                              // sin 180° 會算成 1e-16
}
function valueOf(node, opts) {
  const a = () => valueOf(node.a, opts), b = () => valueOf(node.b, opts);
  switch (node.t) {
    case 'num': case 'const': return node.value;
    case 'ans': return opts.ans ?? stop('還沒有上一個答案');
    case 'neg': return -a();
    case '+': return tidy(a() + b());
    case '-': return tidy(a() - b());
    case '*': return tidy(a() * b());
    case '/': { const d = b(); return d === 0 ? stop('不能除以 0') : a() / d; }
    case 'mod': { const d = b(), n = a(); return d === 0 ? stop('不能除以 0') : tidy(n - d * Math.floor(n / d)); }
    case '%': return a() / 100;
    case 'byPercent': { const base = a(); return tidy(base + node.sign * base * b()); }                              // 200+10% 是 200 的一成，不是 0.1
    case '!': return factorial(a());
    case '^': { const x = a(), y = b(), r = x ** y; return Number.isNaN(r) ? stop('負數不能開這種次方') : r; }
    default: { const fn = FUNCTIONS[node.name], x = a(); return typeof fn === 'string' ? angleOf(node.name, x, opts) : fn(x); }
  }
}
// 全是整數的加減乘次方：超過 15 位也要一位不差
function exact(node) {
  if (node.t === 'num') return /^\d+$/.test(node.raw) ? BigInt(node.raw) : null;
  if (node.t === 'neg') { const a = exact(node.a); return a === null ? null : -a; }
  if (node.t === '!') { const n = exact(node.a); if (n === null || n < 0n || n > 170n) return null; let out = 1n; for (let i = 2n; i <= n; i++) out *= i; return out; }
  if (!['+', '-', '*', '^'].includes(node.t)) return null;
  const a = exact(node.a), b = a === null ? null : exact(node.b); if (b === null) return null;
  if (node.t === '^') return b < 0n || b > 200n ? null : a ** b;
  return node.t === '+' ? a + b : node.t === '-' ? a - b : a * b;
}

const group = (digits) => digits.replace(/\B(?=(\d{3})+$)/g, ',');
/** 給人看的數字：千分位、最多 12 位有效數字，太大太小改用 10 的次方。 */
export function showNumber(n) {
  if (typeof n === 'bigint') { const s = String(n < 0n ? -n : n); return s.length <= 21 ? (n < 0n ? '−' : '') + group(s) : showNumber(Number(n)); }
  if (!Number.isFinite(n)) return '數字太大';
  const size = Math.abs(n);
  if (size && (size >= 1e15 || size < 1e-9)) { const [m, e] = n.toExponential(9).split('e'); return `${Number(m)}×10^${Number(e)}`.replace('-', '−'); }
  const [int, frac] = String(Number(size.toPrecision(12))).split('.');
  const small = String(Number(size.toPrecision(12))).includes('e') ? size.toFixed(18).replace(/0+$/, '') : null;
  return (n < 0 ? '−' : '') + (small || group(int) + (frac ? '.' + frac : ''));
}

/** 算一條算式。ans＝上一個答案，degrees＝三角函數用度。 */
export function calculate(source, { ans = null, degrees = true } = {}) {
  const text = String(source ?? '').trim();
  if (!text) return { ok: false, pending: true };
  try {
    const parser = new Parser(tokenize(text)), tree = parser.sum();
    if (parser.i < parser.tokens.length) stop(parser.peek() === ')' ? '多了一個右括號' : '算式裡有看不懂的地方');
    const value = valueOf(tree, { ans, degrees }), big = Math.abs(value) > Number.MAX_SAFE_INTEGER ? exact(tree) : null;
    if (!Number.isFinite(value)) return { ok: false, error: '數字太大，算不出來' };
    return { ok: true, value: big === null ? tidy(value) : value, text: showNumber(big ?? value), raw: big === null ? String(tidy(value)) : String(big), plain: tree.t === 'num' };
  } catch (e) {
    if (e instanceof Pending) return { ok: false, pending: true };
    if (e instanceof ExprError) return { ok: false, error: e.message };
    throw e;
  }
}
/** 像不像一條算式（指令面板用）：要有數字和至少一個運算，日期、電話、單純的數字都不算。 */
export function looksLikeSum(text) {
  const s = String(text).trim();
  if (s.length < 3 || s.length > 200 || !/\d/.test(s)) return false;
  if (/^\d{4}[-/]\d{1,2}([-/]\d{1,2})?$/.test(s) || /^0\d[\d-]{6,}$/.test(s) || /^\d{1,2}\/\d{1,2}$/.test(s)) return false;
  return /[+\-−*×/÷^%!√(]|sqrt|sin|cos|tan|ln|log/i.test(s.slice(1)) && !/[\u3400-\u9fff]/.test(s) && calculate(s).ok && !calculate(s).plain;
}
/** 按鍵的寫法 → 好讀的寫法：* 變 ×、/ 變 ÷。 */
export const pretty = (s) => String(s).replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−').replace(/(\d)([+−×÷])/g, '$1 $2').replace(/([+×÷])(?=[\d(√π])/g, '$1 ').replace(/([\d)%!]\s?−)(?=[\d(√π])/g, '$1 ');
