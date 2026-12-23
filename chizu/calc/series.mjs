// 往下拉、往右拉的自動填滿：看前面幾格猜出規律。
// 數字等差、日期照天／月／年、星期與月份、「第1週」「A-001」「第一章」這種文字裡的編號，其他就重複。
import { DateValue, tidy } from './values.mjs';
import { daysInMonth, partsOf, serialOf } from './dates.mjs';
import { chineseNumeral, readChinese, CHINESE_DIGITS } from './chinese.mjs';

const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const WEEK = ['一', '二', '三', '四', '五', '六', '日'], NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
const WEEK_EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** 會繞回開頭的清單。 */
const CYCLES = [
  ...['週', '周', '星期', '禮拜'].map((p) => WEEK.map((d) => p + d)), ['週一', '週二', '週三', '週四', '週五', '週六', '週天'],
  range(12, (i) => `${i + 1}月`), NUM.map((n) => `${n}月`), range(4, (i) => `第${NUM[i]}季`), range(4, (i) => `第${i + 1}季`), range(4, (i) => `Q${i + 1}`),
  WEEK_EN, WEEK_EN.map((d) => d.slice(0, 3)), MONTH_EN, MONTH_EN.map((m) => m.slice(0, 3)),
  [...'甲乙丙丁戊己庚辛壬癸'], [...'子丑寅卯辰巳午未申酉戌亥'], ['春', '夏', '秋', '冬'], ['早上', '中午', '下午', '晚上'], ['上午', '下午']
];
const mod = (n, m) => ((n % m) + m) % m;

/** 全部都在同一份清單、而且間隔固定，就照清單走。 */
function cycleOf(texts) {
  for (const list of CYCLES) {
    const at = texts.map((t) => list.findIndex((x) => x.toLowerCase() === t.trim().toLowerCase()));
    if (at.includes(-1)) continue;
    const step = at.length > 1 ? mod(at[1] - at[0], list.length) : 1;
    if (at.every((v, i) => i === 0 || mod(v - at[i - 1], list.length) === step)) return (k) => list[mod(at[0] + step * k, list.length)];
  }
  return null;
}

const RE_QUARTER = /^(.*?)(\d{4})(\s*[-/ ]?\s*Q|年第)([1-4])(季?)$/i, RE_DIGITS = /^(.*?)(\d+)(\D*)$/s;
const RE_CHINESE = new RegExp(`^(.*?第)([${CHINESE_DIGITS}]+)(.*)$`, 's');
/** 文字裡的編號：最後一段數字往上加，前面補的零照留。回傳 { 骨架, 值, 組回去 }。 */
function numbered(text) {
  const q = RE_QUARTER.exec(text);
  if (q) return { shape: `${q[1]}|${q[3]}|${q[5]}`, n: +q[2] * 4 + +q[4] - 1, make: (n) => `${q[1]}${Math.floor(n / 4)}${q[3]}${mod(n, 4) + 1}${q[5]}` };
  const c = RE_CHINESE.exec(text), v = c && readChinese(c[2]);
  if (c && v !== null) return { shape: `${c[1]}|${c[3]}`, n: v, make: (n) => (n < 0 ? null : c[1] + chineseNumeral(n, 1) + c[3]) };
  const d = RE_DIGITS.exec(text);
  if (d && d[2].length < 16) return { shape: `${d[1]}|${d[3]}`, n: +d[2], make: (n) => (n < 0 ? null : d[1] + String(n).padStart(d[2][0] === '0' ? d[2].length : 0, '0') + d[3]) };
  return null;
}
function numberedSeries(texts) {
  const parts = texts.map(numbered);
  if (parts.some((p) => !p) || parts.some((p) => p.shape !== parts[0].shape)) return null;
  const step = parts.length > 1 ? parts[1].n - parts[0].n : 1;
  if (!step || !parts.every((p, i) => i === 0 || p.n - parts[i - 1].n === step)) return null;
  return (k) => parts[0].make(parts[0].n + step * k) ?? texts[mod(k, texts.length)];
}

/** 等差就照公差；不規則的數字照趨勢線，跟 Excel 一樣。只有一個數字就重複。 */
function numberSeries(list) {
  if (list.length === 1) return () => list[0];
  const step = tidy(list[1] - list[0]);
  if (list.every((v, i) => i === 0 || Math.abs(v - list[i - 1] - step) <= 1e-9 * Math.max(1, Math.abs(v)))) return (k) => tidy(list[0] + step * k);
  const n = list.length, mx = (n - 1) / 2, my = list.reduce((a, b) => a + b, 0) / n;
  const slope = list.reduce((s, y, i) => s + (i - mx) * (y - my), 0) / list.reduce((s, _, i) => s + (i - mx) ** 2, 0);
  return (k) => tidy(my + slope * (k - mx));
}

/** 日期：每月同一天（或都是月底）就照月走，其他照天數；時刻照時間差，只有一個時刻就每次加一小時。 */
function dateSeries(list) {
  const [first] = list, like = (serial) => new DateValue(serial, first.kind === 'time' && (serial < 0 || serial >= 1) ? 'time' : first.kind, first.offset);
  if (first.kind === 'time' || first.kind === 'duration') {
    const step = list.length > 1 ? list[1].serial - list[0].serial : 1 / 24;
    return (k) => like(first.kind === 'time' ? mod(Math.round((first.serial + step * k) * 86400), 86400) / 86400 : first.serial + step * k);
  }
  if (list.length === 1) return (k) => like(first.serial + k);
  const p = list.map((d) => partsOf(d.serial)), months = p.map((x) => x.y * 12 + x.m - 1), clock = first.serial - Math.floor(first.serial);
  const jump = months[1] - months[0], ends = p.every((x) => x.d === daysInMonth(x.y, x.m)), sameDay = ends || p.every((x) => x.d === p[0].d || (x.d === daysInMonth(x.y, x.m) && x.d < p[0].d));
  if (jump && sameDay && months.every((m, i) => i === 0 || m - months[i - 1] === jump)) {
    return (k) => { const m = months[0] + jump * k, y = Math.floor(m / 12), mo = mod(m, 12) + 1, last = daysInMonth(y, mo); return like(serialOf(y, mo, ends ? last : Math.min(p[0].d, last)) + clock); };
  }
  const step = numberSeries(list.map((d) => d.serial));
  return (k) => like(first.kind === 'date' ? Math.round(step(k)) : step(k));
}

const kindOf = (v) => (v === null || v === undefined ? 'blank' : typeof v === 'number' ? 'number' : v instanceof DateValue ? 'date' : typeof v === 'string' ? 'text' : 'other');
function seriesOf(kind, values) {
  if (kind === 'number') return numberSeries(values);
  if (kind === 'date') return values.every((v) => v.kind === values[0].kind) ? dateSeries(values) : null;
  if (kind === 'text') return cycleOf(values) || numberedSeries(values);
  return null;
}

/**
 * 依照前面的值推出規律 → (k) => 值，k 從 0 開始（0 到 n-1 就是原本那幾格，負數是往回填）。
 * 不同種類的內容混在一起時，各自照自己的規律走，例如「週一, 1」往下拉會是「週二, 2」。
 */
export function detectSeries(values) {
  const n = values.length, groups = [];
  values.forEach((v, i) => { const kind = kindOf(v), last = groups[groups.length - 1]; if (last && last.kind === kind) last.items.push(v); else groups.push({ kind, start: i, items: [v] }); });
  const plans = groups.map((g) => ({ ...g, next: seriesOf(g.kind, g.items) }));
  return (k) => {
    const i = mod(k, n), turn = Math.floor(k / n), g = plans.find((x) => i >= x.start && i < x.start + x.items.length), inner = i - g.start;
    return g.next ? g.next(turn * g.items.length + inner) : g.items[inner];
  };
}
