// 數字格式碼（#,##0.00、0%、yyyy/m/d、[Red]…）。儲存格顯示、TEXT 函式、XLSX 匯入匯出都用這一份。
import { DateValue, CalcError, Grid, tidy, toText } from './values.mjs';
import { partsOf, dateOrTime, inCalendar } from './dates.mjs';
import { chineseNumeral } from './chinese.mjs';
import { PALETTE } from './styles.mjs';

const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const WEEK_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_ZH = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** 顏色名稱 → 調色盤的第幾色。 */
const COLORS = { black: 1, white: 2, red: 3, green: 4, blue: 5, yellow: 6, magenta: 7, cyan: 8, 黑: 1, 白: 2, 紅: 3, 綠: 4, 藍: 5, 黃: 6, 洋紅: 7, 青: 8 };

/** 給格式選單用的常用格式。 */
export const NUMBER_FORMATS = [
  { id: 'general', name: '自動', code: '' },
  { id: 'text', name: '純文字', code: '@' },
  { id: 'integer', name: '整數', code: '0' },
  { id: 'decimal', name: '兩位小數', code: '0.00' },
  { id: 'thousands', name: '千分位', code: '#,##0' },
  { id: 'thousands2', name: '千分位兩位小數', code: '#,##0.00' },
  { id: 'percent', name: '百分比', code: '0%' },
  { id: 'percent2', name: '百分比兩位小數', code: '0.00%' },
  { id: 'twd', name: '新台幣', code: '"NT$"#,##0;[Red]-"NT$"#,##0' },
  { id: 'usd', name: '美元', code: '"$"#,##0.00;[Red]-"$"#,##0.00' },
  { id: 'accounting', name: '會計', code: '#,##0;[Red](#,##0);"-"' },
  { id: 'scientific', name: '科學記號', code: '0.00E+00' },
  { id: 'fraction', name: '分數', code: '# ?/?' },
  { id: 'date', name: '日期', code: 'yyyy/m/d' },
  { id: 'dateLong', name: '日期（中文）', code: 'yyyy"年"m"月"d"日"' },
  { id: 'dateWeek', name: '日期與星期', code: 'yyyy/m/d aaa' },
  { id: 'dateRoc', name: '民國日期', code: '"民國"e"年"m"月"d"日"' },
  { id: 'time', name: '時刻', code: 'h:mm' },
  { id: 'datetime', name: '日期與時刻', code: 'yyyy/m/d h:mm' },
  { id: 'duration', name: '累計時數', code: '[h]:mm' },
  { id: 'chineseUpper', name: '國字大寫金額', code: '[DBNum2]General"元整"' }
];

// ── 讀格式碼 ────────────────────────────────────────────────
const CACHE = new Map();
/** 格式碼 → 最多四段：正數；負數；零；文字。 */
export function parseFormat(code) {
  let f = CACHE.get(code);
  if (!f) {
    f = splitSections(code).map(readSection);
    if (CACHE.size > 400) CACHE.clear();
    CACHE.set(code, f);
  }
  return f;
}

function splitSections(code) {
  const out = [''];
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (ch === ';') { out.push(''); continue; }
    let end = i;
    if (ch === '"') { end = code.indexOf('"', i + 1); if (end < 0) end = code.length - 1; } else if (ch === '[') { const e = code.indexOf(']', i); if (e > 0) end = e; } else if (ch === '\\' || ch === '_' || ch === '*') end = Math.min(i + 1, code.length - 1);
    out[out.length - 1] += code.slice(i, end + 1);
    i = end;
  }
  return out.slice(0, 4);
}

const RE_TOKEN = /"([^"]*)"?|\\([\s\S])|_[\s\S]|\*[\s\S]|\[([^\]]*)\]|(General|G\/通用格式|G\/標準|通用格式)|(AM\/PM|A\/P|上午\/下午)|(y+|m+|d+|h+|s+|e+(?![+-])|g+|aaaa?|b+)|(E[+-])|([0#?])|([\s\S])/gi;

/** 一段格式 → 記號陣列與用途（number / date / text / general）。 */
function readSection(src) {
  const sec = { tokens: [], color: '', cond: null, chinese: 0, english: false, kind: 'number' };
  let digits = false, date = false, text = false, general = false;
  for (const m of src.matchAll(RE_TOKEN)) {
    const [all, quoted, escaped, bracket, gen, half, unit, exp, digit, other] = m;
    if (quoted !== undefined) sec.tokens.push({ t: 'lit', v: quoted });
    else if (escaped !== undefined) sec.tokens.push({ t: 'lit', v: escaped });
    else if (bracket !== undefined) { if (readBracket(bracket, sec)) date = true; } else if (gen) { general = true; sec.tokens.push({ t: 'general' }); } else if (half) { date = true; sec.tokens.push({ t: 'half', v: half }); } else if (unit) { date = true; sec.tokens.push({ t: 'date', v: unit.toLowerCase() }); } else if (exp) sec.tokens.push({ t: 'exp', v: exp }); else if (digit) { digits = true; sec.tokens.push({ t: 'digit', v: digit }); } else if (all[0] === '_') sec.tokens.push({ t: 'lit', v: ' ' });
    else if (all[0] === '*' && all.length > 1) continue; // 用重複字元填滿欄寬：文字輸出沒有欄寬，省略
    else if (other === '@') { text = true; sec.tokens.push({ t: 'text' }); } else sec.tokens.push({ t: '.,%/'.includes(other) ? other : 'lit', v: other });
  }
  if (!sec.tokens.length && src.trim()) { general = true; sec.tokens.push({ t: 'general' }); } // 只寫 [紅色] 或 [DBNum1]：數字照自動格式
  sec.kind = date ? 'date' : general ? 'general' : digits ? 'number' : text ? 'text' : 'literal';
  if (sec.kind === 'date') resolveMinutes(sec.tokens);
  if (sec.kind === 'number') measure(sec);
  return sec;
}

/** 回傳 true 代表這是 [h] 這種累計時間。 */
function readBracket(body, sec) {
  const cond = /^(<=|>=|<>|<|>|=)\s*(-?[\d.]+(?:e[+-]?\d+)?)$/i.exec(body);
  if (cond) { sec.cond = { op: cond[1], n: Number(cond[2]) }; return false; }
  if (/^(h+|m+|s+)$/i.test(body)) { sec.tokens.push({ t: 'elapsed', v: body.toLowerCase() }); return true; }
  const color = PALETTE[(COLORS[body.toLowerCase().replace(/色$/, '')] || +/^(?:color|色彩)\s*(\d+)$/i.exec(body)?.[1]) + 7];
  if (color) { sec.color = '#' + color; return false; }
  const db = /^DBNum([123])$/i.exec(body);
  if (db) { sec.chinese = +db[1]; return false; }
  if (body[0] === '$') {
    const [symbol, locale = ''] = body.slice(1).split(/-(?=[^-]*$)/);
    if (symbol) sec.tokens.push({ t: 'lit', v: symbol });
    if (/^(?:0*409|0*809|en\b.*)$/i.test(locale)) sec.english = true;
  }
  return false;
}

/** m 接在小時後面或秒前面就是分鐘，不是月份。 */
function resolveMinutes(tokens) {
  const units = tokens.filter((t) => t.t === 'date' || t.t === 'elapsed');
  units.forEach((t, i) => {
    if (t.t !== 'date' || !/^m{1,2}$/.test(t.v)) return;
    const prev = units[i - 1]?.v[0], next = units[i + 1]?.v[0];
    if (prev === 'h' || next === 's') t.v = t.v === 'm' ? 'min' : 'min2';
  });
  for (let i = 0; i < tokens.length - 1; i++) {
    if (tokens[i].t !== '.' || tokens[i + 1].t !== 'digit') continue;
    let n = 0;
    while (tokens[i + 1 + n]?.t === 'digit') n++;
    tokens.splice(i, n + 1, { t: 'fraction', n });
  }
}

/** 先數好位數、百分號、千分位，套用時就不用重算。 */
function measure(sec) {
  const { tokens } = sec, dot = tokens.findIndex((t) => t.t === '.'), exp = tokens.findIndex((t) => t.t === 'exp');
  sec.percent = tokens.filter((t) => t.t === '%').length;
  sec.slash = tokens.findIndex((t) => t.t === '/');
  if (sec.slash > 0 && tokens.some((t, i) => i < sec.slash && t.t === 'digit') && tokens.slice(sec.slash).some((t) => t.t === 'digit' || (t.t === 'lit' && /\d/.test(t.v)))) sec.isFraction = true;
  let last = -1, group = false, scale = 0;
  tokens.forEach((t, i) => { if (t.t === 'digit' && (exp < 0 || i < exp)) last = i; });
  tokens.forEach((t, i) => {
    if (t.t !== ',') return;
    const nextDigit = tokens.slice(i + 1).some((x) => x.t === 'digit'), prevDigit = tokens.slice(0, i).some((x) => x.t === 'digit');
    if (i > last && prevDigit) scale++; else if (prevDigit && nextDigit) group = true;
    t.t = prevDigit ? 'skip' : 'lit';
  });
  const end = exp < 0 ? tokens.length : exp;
  sec.scale = scale; sec.group = group; sec.exp = exp; sec.dot = dot;
  sec.intTokens = tokens.slice(0, dot < 0 ? end : dot);
  sec.fracTokens = dot < 0 ? [] : tokens.slice(dot + 1, end);
  sec.decimals = sec.fracTokens.filter((t) => t.t === 'digit').length;
}

// ── 套用 ────────────────────────────────────────────────────
/** 任何值 → { text, color }；color 是格式碼指定的顏色（#RRGGBB），沒有就是空字串。code 空白就是自動格式。 */
export function formatValue(value, code = '') {
  const v = value instanceof Grid ? value.at(0, 0) : value;
  if (v === null || v === undefined) return { text: '', color: '' };
  if (v instanceof CalcError) return { text: v.code, color: '' };
  if (typeof v === 'boolean') return { text: v ? 'TRUE' : 'FALSE', color: '' };
  if (!code || /^(general|g\/通用格式)$/i.test(code)) return { text: autoText(v), color: '' };
  const sections = parseFormat(code);
  if (typeof v !== 'number' && !(v instanceof DateValue)) {
    const sec = sections[3] || sections.find((s) => s.kind === 'text');
    return sec ? { text: sec.tokens.map((t) => (t.t === 'text' ? toText(v) : t.v ?? '')).join(''), color: sec.color } : { text: toText(v), color: '' };
  }
  const n = +v, { sec, abs } = pickSection(sections, n);
  if (!sec) return { text: autoText(v), color: '' };
  if (sec.kind === 'text') return { text: sec.tokens.map((t) => (t.t === 'text' ? autoText(v) : t.v ?? '')).join(''), color: sec.color };
  return { text: applySection(sec, abs ? Math.abs(n) : n), color: sec.color };
}

/** 任何值 → 文字。 */
export const formatText = (value, code) => formatValue(value, code).text;

const autoText = (v) => (typeof v === 'number' ? formatGeneral(v) : toText(v));

/** 自動格式：整數完整顯示，小數最多 11 個字，跟 Excel 的「通用格式」一樣好讀。 */
export function formatGeneral(n) {
  if (!Number.isFinite(n)) return '#NUM!';
  const a = Math.abs(n);
  if (Number.isInteger(n)) return a < 1e15 ? String(n) : shortScientific(n);
  if (a >= 1e11 || a < 1e-9) return a >= 1e11 && a < 1e15 ? String(Math.round(n)) : shortScientific(n);
  if (a < 1e-4) return shortScientific(n, 1e-9);
  const room = a >= 1 ? 10 - String(Math.trunc(a)).length : 9;
  return trimZeros(tidy(n).toFixed(Math.max(0, room)));
}
const trimZeros = (s) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s);
function shortScientific(n) {
  const [m, e] = n.toExponential(5).split('e');
  return `${trimZeros(m)}E${e[0]}${e.slice(1).padStart(2, '0')}`;
}

const TEST = { '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b, '=': (a, b) => a === b, '<>': (a, b) => a !== b };

/** 依正負零與自訂條件挑一段；有專門給負數的段落就不再補負號。 */
function pickSection(all, n) {
  const list = all.length > 1 && all[all.length - 1].kind === 'text' && all.length < 4 ? all.slice(0, -1) : all.slice(0, 3);
  if (list.some((s) => s.cond)) {
    const hit = list.find((s) => s.cond && TEST[s.cond.op](n, s.cond.n)) || list.find((s, i) => !s.cond && (i > 0 || list.length === 1 || !list[1]?.cond)) || list[list.length - 1];
    const onlyNegative = hit.cond ? /^</.test(hit.cond.op) && hit.cond.n <= 0 : list.indexOf(hit) > 0 && list.length > 1;
    return { sec: hit, abs: n < 0 && onlyNegative };
  }
  if (list.length === 1) return { sec: list[0], abs: false };
  if (n < 0) return { sec: list[1], abs: true };
  return { sec: n === 0 && list[2] ? list[2] : list[0], abs: false };
}

function applySection(sec, n) {
  if (sec.kind === 'date') return inCalendar(n) || sec.tokens.some((t) => t.t === 'elapsed') ? applyDate(sec, n) : (n < 0 ? '-' : '') + formatGeneral(Math.abs(n)); // 大到不是日期的數字，照數字顯示
  if (sec.kind === 'literal') return (n < 0 ? '-' : '') + sec.tokens.map((t) => t.v ?? '').join('');
  const sign = n < 0 ? '-' : '', a = Math.abs(n);
  if (sec.kind === 'general') {
    const s = sec.chinese ? chineseNumeral(tidy(a), sec.chinese) : formatGeneral(a);
    return sign + sec.tokens.map((t) => (t.t === 'general' ? s : t.v ?? '')).join('');
  }
  if (sec.isFraction) return sign + applyFraction(sec, a);
  if (sec.exp >= 0) return sign + applyExponent(sec, a);
  let x = tidy(a * 100 ** sec.percent) / 1000 ** sec.scale;
  if (sec.chinese) x = Number(fixed(x, sec.decimals));
  const [int, frac = ''] = fixed(x, sec.decimals).split('.');
  const zero = /^0*$/.test(int + frac);
  const body = fillInteger(sec.intTokens, int, sec.group) + (sec.dot < 0 ? '' : '.' + fillFraction(sec.fracTokens, frac));
  return (zero ? '' : sign) + (sec.chinese ? chineseDigits(body, sec.chinese) : body);
}

/** 依小數位數四捨五入成字串；先收斂到 15 位，1.005 取兩位才會是 1.01。 */
export function fixed(x, d) {
  if (x >= 1e21) return BigInt(Math.round(x)).toString() + (d ? '.' + '0'.repeat(d) : '');
  if (d > 15) return x.toFixed(Math.min(d, 100));
  const [m, e = '0'] = String(tidy(x)).split('e'), up = Math.round(Number(`${m}e${+e + d}`));
  if (up >= 1e21) return tidy(x).toFixed(d);
  const s = String(up).padStart(d + 1, '0');
  return d ? `${s.slice(0, -d)}.${s.slice(-d)}` : s;
}

/** 由右往左把整數位填進 0 # ?，中間夾的文字留在原位（電話、統編那種格式）。 */
function fillInteger(tokens, digits, group) {
  let rest = digits.replace(/^0+/, ''), out = '', count = 0;
  const firstDigit = tokens.findIndex((t) => t.t === 'digit');
  const put = (ch) => { if (group && count && count % 3 === 0 && ch !== ' ') out = ',' + out; out = ch + out; count++; };
  for (let i = tokens.length - 1; i >= 0; i--) {
    const t = tokens[i];
    if (t.t !== 'digit') { if (t.t !== 'skip') out = (t.v ?? '') + out; continue; }
    if (rest) { put(rest.slice(-1)); rest = rest.slice(0, -1); } else if (t.v === '0') put('0'); else if (t.v === '?') put(' ');
    if (i === firstDigit) while (rest) { put(rest.slice(-1)); rest = rest.slice(0, -1); }
  }
  return out;
}

function fillFraction(tokens, digits) {
  const kept = digits.replace(/0+$/, '').length;
  let i = 0, out = '';
  for (const t of tokens) {
    if (t.t !== 'digit') { if (t.t !== 'skip') out += t.v ?? ''; continue; }
    out += i < kept || t.v === '0' ? digits[i] ?? '0' : t.v === '?' ? ' ' : '';
    i++;
  }
  return out;
}

function applyExponent(sec, a) {
  const intDigits = sec.intTokens.filter((t) => t.t === 'digit').length || 1, after = sec.tokens.slice(sec.exp + 1);
  let e = a === 0 ? 0 : Math.floor(Math.log10(a) + 1e-12);
  if (intDigits > 1) e = Math.floor(e / intDigits) * intDigits; // ##0.0E+0 是工程記號，指數要是 3 的倍數
  let s = fixed(tidy(a / 10 ** e), sec.decimals);
  if (s.split('.')[0].length > intDigits) { e += intDigits; s = fixed(tidy(a / 10 ** e), sec.decimals); }
  const [int, frac = ''] = s.split('.'), width = after.filter((t) => t.t === 'digit').length;
  const mark = sec.tokens[sec.exp].v[1], sign = e < 0 ? '-' : mark === '+' ? '+' : '';
  const tail = after.filter((t) => t.t === 'lit' || t.t === '%').map((t) => t.v).join('');
  return `${fillInteger(sec.intTokens, int, false)}${sec.dot < 0 ? '' : '.' + fillFraction(sec.fracTokens, frac)}E${sign}${String(Math.abs(e)).padStart(width, '0')}${tail}`;
}

/** 分數：# ?/?、# ??/??、# ?/8。沒有整數位就用假分數。 */
function applyFraction(sec, a) {
  const before = sec.tokens.slice(0, sec.slash), after = sec.tokens.slice(sec.slash + 1);
  const gap = before.map((t) => t.t).lastIndexOf('lit'), hasWhole = gap > 0 && before.slice(0, gap).some((t) => t.t === 'digit');
  const fixedDen = Number(after.map((t) => (t.t === 'lit' || t.t === 'digit' ? t.v : '')).join('').match(/\d+/)?.[0] || 0);
  const width = after.filter((t) => t.t === 'digit').length, value = a * 100 ** sec.percent;
  let whole = hasWhole ? Math.floor(value + 1e-12) : 0;
  let [num, den] = fixedDen ? [Math.round((value - whole) * fixedDen), fixedDen] : nearestFraction(value - whole, 10 ** width - 1);
  if (hasWhole && num === den) { whole += 1; num = 0; }
  const numWidth = before.slice(gap + 1).filter((t) => t.t === 'digit').length, blank = num === 0 && hasWhole;
  const top = blank ? ' '.repeat(numWidth) : String(num).padStart(numWidth, ' '), bottom = blank ? ' '.repeat(fixedDen ? String(den).length : width) : String(den).padEnd(fixedDen ? 0 : width, ' ');
  const head = hasWhole ? fillInteger(before.slice(0, gap), String(whole), sec.group) || (blank ? '0' : '') : '';
  return `${head}${hasWhole ? ' ' : ''}${top}${blank ? ' ' : '/'}${bottom}`;
}

/** 連分數展開找最接近的分數，分母不超過 max。 */
function nearestFraction(x, max) {
  let [h0, h1, k0, k1, y] = [0, 1, 1, 0, x];
  for (let i = 0; i < 40; i++) {
    const q = Math.floor(y + 1e-10), h2 = q * h1 + h0, k2 = q * k1 + k0;
    if (k2 > max) {
      const step = Math.floor((max - k0) / k1), h = step * h1 + h0, k = step * k1 + k0;
      return Math.abs(h / k - x) < Math.abs(h1 / k1 - x) ? [h, k] : [h1, k1];
    }
    [h0, h1, k0, k1] = [h1, h2, k1, k2];
    if (Math.abs(y - q) < 1e-10 || Math.abs(h1 / k1 - x) < 1e-12) break;
    y = 1 / (y - q);
  }
  return [h1, k1];
}

const chineseDigits = (s, type) => s.replace(/\d+/g, (d) => chineseNumeral(Number(d), type === 1 ? 3 : 4, d.length));

function applyDate(sec, serial) {
  const half = sec.tokens.some((t) => t.t === 'half'), frac = sec.tokens.find((t) => t.t === 'fraction');
  const unit = frac ? 10 ** Math.min(frac.n, 3) : 1;
  serial = Math.round(serial * 86400 * unit) / unit / 86400; // 12:29:59.997 要顯示成 12:30
  const p = partsOf(serial);
  const cn = (n, s = String(n)) => (sec.chinese ? chineseNumeral(n, sec.chinese) : s);
  return sec.tokens.map((t) => {
    if (t.t === 'half') return halfDay(t.v, p.hh);
    if (t.t === 'elapsed') return elapsed(t.v, serial);
    if (t.t === 'fraction') return '.' + String(p.ms).padStart(3, '0').padEnd(t.n, '0').slice(0, t.n);
    if (t.t !== 'date') return t.v ?? '';
    return datePart(t.v, p, half, cn, sec);
  }).join('');
}

const pad2 = (n) => String(n).padStart(2, '0');
function datePart(unit, p, half, cn, sec) {
  const h = half ? p.hh % 12 || 12 : p.hh, roc = p.y - 1911;
  switch (unit) {
    case 'yy': case 'y': return sec.chinese ? chineseNumeral(p.y % 100, 3, 2) : pad2(p.y % 100);
    case 'e': return cn(roc > 0 ? roc : 1 - roc);
    case 'ee': return pad2(roc > 0 ? roc : 1 - roc);
    case 'g': case 'gg': return roc > 0 ? '民國' : '民國前';
    case 'ggg': return roc > 0 ? '中華民國' : '民國前';
    case 'm': return cn(p.m);
    case 'mm': return pad2(p.m);
    case 'mmm': return sec.english ? MONTH_EN[p.m - 1].slice(0, 3) : `${p.m}月`;
    case 'mmmm': return sec.english ? MONTH_EN[p.m - 1] : `${MONTH_ZH[p.m - 1]}月`;
    case 'mmmmm': return sec.english ? MONTH_EN[p.m - 1][0] : MONTH_ZH[p.m - 1];
    case 'd': return cn(p.d);
    case 'dd': return pad2(p.d);
    case 'ddd': return sec.english ? WEEK_EN[p.dow].slice(0, 3) : `週${WEEK[p.dow]}`;
    case 'aaa': return `週${WEEK[p.dow]}`;
    case 'aaaa': return `星期${WEEK[p.dow]}`;
    case 'h': return cn(h);
    case 'hh': return pad2(h);
    case 'min': return cn(p.mm);
    case 'min2': return pad2(p.mm);
    case 's': return cn(p.ss);
    case 'ss': return pad2(p.ss);
    default:
      if (unit[0] === 'y') return sec.chinese ? chineseNumeral(p.y, 3) : String(p.y).padStart(4, '0');
      if (unit[0] === 'd') return sec.english ? WEEK_EN[p.dow] : `星期${WEEK[p.dow]}`;
      return unit;
  }
}
function halfDay(mark, hh) {
  if (mark === '上午/下午') return hh < 12 ? '上午' : '下午';
  if (/^A\/P$/i.test(mark)) return hh < 12 ? mark[0] : mark[2];
  return hh < 12 ? 'AM' : 'PM';
}
function elapsed(unit, serial) {
  const secs = Math.round(Math.abs(serial) * 86400), n = Math.floor(secs / { h: 3600, m: 60, s: 1 }[unit[0]]);
  return (serial < 0 ? '-' : '') + String(n).padStart(unit.length, '0');
}

/** 這個格式碼是不是日期（XLSX 用數字存日期，要靠格式判斷）。 */
export function isDateFormat(code) {
  if (!code || /^general$/i.test(code)) return false;
  return parseFormat(code)[0].kind === 'date';
}

/** 依格式決定數字要當成哪一種日期。 */
export function dateForFormat(serial, code) {
  const tokens = parseFormat(code)[0].tokens;
  if (tokens.some((t) => t.t === 'elapsed')) return new DateValue(serial, 'duration');
  if (!tokens.some((t) => t.t === 'date' && /^(y|e|g|d|a|m{1,5}$)/.test(t.v))) return new DateValue(serial, serial >= 0 && serial < 1 ? 'time' : 'duration');
  return dateOrTime(serial);
}
