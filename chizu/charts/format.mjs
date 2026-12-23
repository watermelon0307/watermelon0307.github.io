// 圖表裡的數字怎麼唸：縮寫（1.2 萬）、金額、百分比、時間長度，以及「一條軸只用一種寫法」。
// 純函式，Node 也能跑。

const BIG = [[1e12, '兆'], [1e8, '億'], [1e4, '萬']];
const DASH = '—';
const nf = new Map();

const group = (n, digits) => {
  let f = nf.get(digits);
  if (!f) nf.set(digits, f = new Intl.NumberFormat('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 }));
  return f.format(n);
};

export const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

const HALF = { '，': ',', '．': '.', '％': '%', '－': '-', '−': '-', '＋': '+', '（': '(', '）': ')', '　': ' ' };
const toHalf = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[，．％－−＋（）　]/g, (c) => HALF[c]);

// 表格與試算表貼過來的是文字：認得千分位、全形、貨幣符號、百分號、萬／億、會計的括號負數
export function toNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v !== 'string') return null;
  let s = toHalf(v).trim();
  if (!s) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(s)) { sign = -1; s = s.slice(1, -1); }
  s = s.replace(/^([+-]?)\s*(?:NT\$|US\$|HK\$|[$€£¥₩])\s*/i, '$1').replace(/,(?=\d{3}(?:\D|$))/g, '');
  const m = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*(兆|億|万|萬|千|k|m|b)?\s*(%|元|塊|円|分鐘|小時|次|個|天)?$/i.exec(s);
  if (!m) return null;
  const scale = { 兆: 1e12, 億: 1e8, 萬: 1e4, 万: 1e4, 千: 1e3, k: 1e3, m: 1e6, b: 1e9 }[(m[2] || '').toLowerCase()] || 1;
  const n = Number(m[1]) * scale * sign;
  return Number.isFinite(n) ? n : null;
}

// 沒指定位數時：整數不補零，小數留到看得出差別為止
function autoDigits(a) {
  if (Number.isInteger(a) || a >= 1000) return 0;
  if (a >= 100) return 1;
  if (a >= 1) return 2;
  if (a === 0) return 0;
  return Math.min(8, 1 - Math.floor(Math.log10(a)));
}

const signed = (v, text) => (v < 0 && /[1-9]/.test(text) ? '−' : '') + text;

export function fullNumber(v, digits) {
  if (!isNum(v)) return DASH;
  const a = Math.abs(v);
  return signed(v, group(a, digits ?? autoDigits(a)));
}

// 一萬以上改用萬／億／兆；進位後剛好滿一萬「萬」就升到「億」，不會出現「10,000 萬」
export function shortNumber(v, digits = 1) {
  if (!isNum(v)) return DASH;
  const a = Math.abs(v);
  for (const [size, name] of BIG) {
    if (a < size * 0.99995) continue;
    const n = a / size;
    return signed(v, group(n, n >= 99.95 ? 0 : digits) + ' ' + name);
  }
  return fullNumber(v);
}

export function percent(ratio, digits) {
  if (!isNum(ratio)) return DASH;
  const p = Math.abs(ratio * 100);
  if (p > 0 && p < 0.1 && digits == null) return signed(ratio, '<0.1%').replace('−<', '<');
  return signed(ratio, group(p, digits ?? (p < 10 && !Number.isInteger(p) ? 1 : 0)) + '%');
}

// 占比四捨五入後加起來要剛好 100（最大餘數法），不然讀的人會以為算錯
export function shares(values) {
  const total = values.reduce((s, v) => s + Math.max(0, v || 0), 0);
  if (!total) return values.map(() => 0);
  const raw = values.map((v) => (Math.max(0, v || 0) / total) * 100), out = raw.map(Math.floor);
  let left = 100 - out.reduce((s, v) => s + v, 0);
  raw.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
  return out;
}

export const shareText = (whole, value) => (value > 0 && whole === 0 ? '<1%' : whole + '%');

// 分鐘 → 「2 小時 5 分」；short 給軸和小標籤用（1.5 小時）
export function duration(min, short = false) {
  if (!isNum(min)) return DASH;
  const m = Math.round(Math.abs(min)), h = Math.floor(m / 60), r = m % 60;
  if (!h) return signed(min, r + ' 分');
  if (short) return signed(min, group(m / 60, h >= 10 ? 0 : 1) + ' 小時');
  return signed(min, h.toLocaleString('en-US') + ' 小時' + (r ? ' ' + r + ' 分' : ''));
}

const SYMBOL = { TWD: 'NT$', USD: 'US$', JPY: '¥', CNY: '¥', EUR: '€', GBP: '£', HKD: 'HK$', KRW: '₩' };
const money = (v, code, text) => (v < 0 ? '−' : '') + (SYMBOL[code] || code + ' ') + text.replace('−', '');

// 貨幣符號寫在前面（−NT$1,200）；其餘單位接在後面：百分號和度數緊貼，「1.2 萬元」中間不留空格，其他空一格
export function withUnit(text, unit) {
  if (!unit || text === DASH) return text;
  if (/^(?:NT\$|US\$|HK\$|[$€£¥₩])$/.test(unit)) return text.startsWith('−') ? '−' + unit + text.slice(1) : unit + text;
  if (/^[%°‰]/.test(unit)) return text + unit;
  return text + (/[萬億兆]$/.test(text) && /^[㐀-鿿]/.test(unit) ? '' : ' ') + unit;
}

/** 數字和單位分開放大小：「34 小時 20 分」的 34、20 大，字小；幣別也是小的 */
export const splitUnits = (text) => (String(text).match(/[−+-]?\d[\d.,]*%?|[^\d−+-]+|[−+-]/g) || []).map((s) => s.trim()).filter(Boolean).map((s) => ({ s, big: /\d/.test(s) }));

const decimals = (n) => { for (let d = 0; d < 6; d++) if (Math.abs(n * 10 ** d - Math.round(n * 10 ** d)) < 1e-6) return d; return 6; };

// 單位只寫在最上面那一格刻度，每格都寫會變成一排重複的字；畫軸的人從 text.unit 拿
const withUnitOf = (text, unit = '') => Object.assign(text, { unit });
const digitsFor = (ticks, size) => Math.min(6, Math.max(...ticks.map((t) => decimals(t / size)), 0));

// 整條軸挑同一個量級（全部用「萬」或全部寫滿），位數剛好夠分辨刻度
function numberAxis(ticks, unit) {
  const top = Math.max(...ticks.map(Math.abs), 0), big = BIG.find(([size]) => top >= size), size = big ? big[0] : 1, digits = digitsFor(ticks, size);
  return withUnitOf((v) => (v === 0 ? '0' : signed(v, group(Math.abs(v) / size, digits) + (big ? ' ' + big[1] : ''))), unit);
}
// 時間也一樣，整條軸只用小時或只用分鐘：湊得成半小時、或超過三小時就寫小時
function timeAxis(ticks) {
  const top = Math.max(...ticks.map(Math.abs), 0), size = top >= 60 && (top > 180 || ticks.every((t) => t % 30 === 0)) ? 60 : 1, digits = Math.min(2, digitsFor(ticks, size));
  return withUnitOf((v) => signed(v, group(Math.abs(v) / size, digits)), size === 60 ? '小時' : '分');
}

/**
 * 把 format 設定變成一組寫法。
 * format：undefined｜'number'｜'percent'（0–1 的比例）｜'duration'（分鐘）｜'money'｜{ type, digits, currency }｜(v, where) => 字串
 * 回傳 { type, value 提示與表格用, short 圖上標籤用, axis(ticks) → text(v)（text.unit 是要寫在最上面那格的單位）, unit 要另外寫出來的單位 }
 */
export function makeFormat(format, unit = '') {
  if (typeof format === 'function') return { type: 'custom', value: (v) => format(v, 'value'), short: (v) => format(v, 'short'), axis: () => withUnitOf((v) => format(v, 'axis')), unit: '' };
  const { type = 'number', digits, currency = 'TWD' } = typeof format === 'string' ? { type: format } : format || {};
  if (type === 'percent') return { type, value: (v) => percent(v, digits), short: (v) => percent(v, digits), axis: (t) => { const d = Math.max(0, ...t.map((x) => decimals(x * 100))); return withUnitOf((v) => percent(v, d)); }, unit: '' };
  if (type === 'duration') return { type, value: (v) => duration(v), short: (v) => duration(v, true), axis: timeAxis, unit: '' };
  if (type === 'money' || type === 'currency') return { type: 'money', value: (v) => (isNum(v) ? money(v, currency, fullNumber(v, digits)) : DASH), short: (v) => (isNum(v) ? money(v, currency, shortNumber(v)) : DASH), axis: (t) => numberAxis(t, SYMBOL[currency] || currency), unit: SYMBOL[currency] || currency };
  return { type: 'number', value: (v) => withUnit(fullNumber(v, digits), unit), short: (v) => (isNum(v) && digits != null && Math.abs(v) < 1e4 ? fullNumber(v, digits) : shortNumber(v)), axis: (t) => numberAxis(t, unit), unit };
}
