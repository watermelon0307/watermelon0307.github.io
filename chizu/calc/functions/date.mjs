import { define } from './registry.mjs';
import { DateValue, Grid, toDate, toNumber } from '../values.mjs';
import { OUT_OF_CALENDAR, daysInMonth, inCalendar, isLeap, parseDate, partsOf, serialOf } from '../dates.mjs';
import { fail, flat, need } from './shared.mjs';

const within = (serial) => { need(inCalendar(serial), OUT_OF_CALENDAR); return serial; };
const day = (d) => within(Math.floor(d.serial + 1e-9));
const date = (serial) => new DateValue(within(serial), 'date');
/** 顯示與取時分秒都以整秒為準，12:29:59.9997 就是 12:30。 */
const clock = (d) => partsOf(Math.round(d.serial * 86400) / 86400);
const ymd = (d) => partsOf(day(d));

function makeDate(y, m, d) {
  y = Math.trunc(y);
  if (y >= 0 && y < 1900) y += 1900; // Excel 的老規矩：DATE(26, …) 是 1926
  need(y >= 1 && y <= 9999, '年份要在 1 到 9999 之間。');
  return date(serialOf(y, Math.trunc(m), Math.trunc(d)));
}
function makeTime(h, m, s) {
  const secs = Math.trunc(h) * 3600 + Math.trunc(m) * 60 + Math.trunc(s);
  need(secs >= 0, '時刻不能是負的。');
  return new DateValue((secs % 86400) / 86400, 'time');
}
function readDate(v, want) {
  const d = v instanceof DateValue ? v : parseDate(String(v ?? ''));
  if (!d || (want === 'date') === (d.kind === 'time' || d.kind === 'duration')) fail('#VALUE!', want === 'date' ? '看不懂這個日期，請寫成 2026/12/24 這樣。' : '看不懂這個時刻，請寫成 15:30 這樣。');
  return d;
}

/** 加幾個月；31 號遇到小月就停在月底。 */
export function addMonths(serial, months) {
  const p = partsOf(serial), total = p.y * 12 + p.m - 1 + months, y = Math.floor(total / 12), m = total - y * 12 + 1;
  return serialOf(y, m, Math.min(p.d, daysInMonth(y, m)));
}
const monthEnd = (serial, months) => { const p = partsOf(serial); return serialOf(p.y, p.m + months + 1, 0); };

/** 兩天之間滿了幾個月。 */
function fullMonths(a, b) {
  const p = partsOf(a), q = partsOf(b);
  return (q.y - p.y) * 12 + q.m - p.m - (q.d < p.d ? 1 : 0);
}
function dateDif(start, end, unit) {
  const a = day(start), b = day(end), u = unit.trim().toUpperCase(), months = fullMonths(a, b);
  need(a <= b, '開始日期不能比結束日期晚。');
  switch (u) {
    case 'Y': return Math.floor(months / 12);
    case 'M': return months;
    case 'D': return b - a;
    case 'YM': return months % 12;
    case 'MD': return b - addMonths(a, months);
    case 'YD': return b - addMonths(a, months - months % 12);
    default: return fail('#NUM!', '單位要是 "Y" 年、"M" 月、"D" 天、"YM"、"MD" 或 "YD"。');
  }
}

/** 一年當 360 天、一個月當 30 天的算法，財務上常用。 */
function days360(start, end, european = false) {
  const p = ymd(start), q = ymd(end);
  let d1 = p.d, d2 = q.d;
  if (european) { d1 = Math.min(d1, 30); d2 = Math.min(d2, 30); } else {
    if (d1 === daysInMonth(p.y, p.m)) d1 = 30;
    if (d2 === 31 && d1 >= 30) d2 = 30;
  }
  return (q.y - p.y) * 360 + (q.m - p.m) * 30 + d2 - d1;
}
function yearFrac(start, end, basis = 0) {
  let a = start, b = end;
  if (day(a) > day(b)) [a, b] = [b, a];
  const days = day(b) - day(a), p = ymd(a), q = ymd(b);
  switch (basis) {
    case 0: return nasd360(p, q) / 360;
    case 1: return days / yearLength(day(a), day(b), p, q);
    case 2: return days / 360;
    case 3: return days / 365;
    case 4: return days360(a, b, true) / 360;
    default: return fail('#NUM!', '計算方式要是 0 到 4。');
  }
}
function nasd360(p, q) {
  const endOfFeb = (x) => x.m === 2 && x.d === daysInMonth(x.y, 2);
  let d1 = p.d, d2 = q.d;
  if (endOfFeb(p) && endOfFeb(q)) d2 = 30;
  if (endOfFeb(p)) d1 = 30;
  if (d2 === 31 && d1 >= 30) d2 = 30;
  if (d1 === 31) d1 = 30;
  return (q.y - p.y) * 360 + (q.m - p.m) * 30 + d2 - d1;
}
/** 實際天數／實際天數：不到一年看中間有沒有 2/29，超過一年取平均。 */
function yearLength(a, b, p, q) {
  const withinYear = p.y === q.y || (q.y === p.y + 1 && (q.m < p.m || (q.m === p.m && q.d <= p.d)));
  if (!withinYear) return (serialOf(q.y + 1, 1, 1) - serialOf(p.y, 1, 1)) / (q.y - p.y + 1);
  if (p.y === q.y) return isLeap(p.y) ? 366 : 365;
  const leap = isLeap(p.y) ? serialOf(p.y, 2, 29) : isLeap(q.y) ? serialOf(q.y, 2, 29) : 0;
  return leap && leap >= a && leap <= b ? 366 : 365;
}

const dow = (serial) => (((Math.floor(serial) - 2) % 7) + 7) % 7; // 0＝週一
function weekday(d, type = 1) {
  const w = dow(day(d));
  if (type === 1 || type === 17) return (w + 1) % 7 + 1;
  if (type === 2) return w + 1;
  if (type === 3) return w;
  need(type >= 11 && type <= 16, '算法要是 1、2、3 或 11 到 17。');
  return (w - (type - 11) + 7) % 7 + 1;
}
export function isoWeek(serial) {
  const thursday = Math.floor(serial) - dow(serial) + 3, y = partsOf(thursday).y;
  return Math.floor((thursday - serialOf(y, 1, 1)) / 7) + 1;
}
function weekNum(d, type = 1) {
  if (type === 21) return isoWeek(day(d));
  const first = type === 1 || type === 17 ? 6 : type === 2 ? 0 : type - 11;
  need(first >= 0 && first <= 6, '算法要是 1（週日開始）、2（週一開始）、11 到 17，或 21（ISO）。');
  const start = serialOf(ymd(d).y, 1, 1), lead = (dow(start) - first + 7) % 7;
  return Math.floor((day(d) - start + lead) / 7) + 1;
}

// ── 工作天 ──
/** 週末代號或 "0000011"（週一到週日，1 是休息）→ 七個布林。 */
function weekendOf(v = 1) {
  if (typeof v === 'string' && /^[01]{7}$/.test(v)) { need(v !== '1111111', '不能一整週都休息。', '#VALUE!'); return [...v].map((c) => c === '1'); }
  const n = Math.trunc(toNumber(v ?? 1)), off = new Array(7).fill(false);
  if (n >= 1 && n <= 7) { off[(n + 4) % 7] = off[(n + 5) % 7] = true; return off; }
  need(n >= 11 && n <= 17, '週末代號是 1 到 7、11 到 17，或像 "0000011" 這樣的七個數字。');
  off[(n - 5) % 7] = true;
  return off;
}
const holidaySet = (g) => new Set(g === undefined ? [] : flat(g instanceof Grid ? g : new Grid([[g]])).filter((v) => v !== null && v !== '').map((v) => day(toDate(v))));

function netWorkdays(start, end, weekend, holidays) {
  let a = day(start), b = day(end);
  const sign = a <= b ? 1 : -1;
  if (sign < 0) [a, b] = [b, a];
  const off = weekendOf(weekend), rest = holidaySet(holidays), weeks = Math.floor((b - a + 1) / 7);
  let n = weeks * off.filter((x) => !x).length;
  for (let s = a + weeks * 7; s <= b; s++) if (!off[dow(s)]) n++;
  for (const h of rest) if (h >= a && h <= b && !off[dow(h)]) n--;
  return n * sign || 0;
}
function workday(start, days, weekend, holidays) {
  const off = weekendOf(weekend), rest = holidaySet(holidays), step = days < 0 ? -1 : 1, perWeek = off.filter((x) => !x).length;
  let s = day(start), left = Math.abs(Math.trunc(days));
  need(left < 400000, '天數太大了。');
  if (!rest.size && left > perWeek * 2) { const weeks = Math.floor(left / perWeek) - 1; s += weeks * 7 * step; left -= weeks * perWeek; }
  while (left > 0) { s += step; if (!off[dow(s)] && !rest.has(s)) left--; }
  return date(s);
}

// ── 用單位加減（資料庫公式與自動化常用）──
const UNITS = [
  ['year', /^(y|yr|yrs|years?|年)$/i], ['quarter', /^(q|quarters?|季)$/i], ['month', /^(mo|mos|months?|個?月|个月)$/i], ['week', /^(w|wk|wks|weeks?|週|周|星期|禮拜)$/i],
  ['day', /^(d|days?|天|日)$/i], ['hour', /^(h|hr|hrs|hours?|小時|時|小时|鐘頭)$/i], ['minute', /^(m|min|mins|minutes?|分鐘?|分钟)$/i], ['second', /^(s|sec|secs|seconds?|秒鐘?)$/i]
];
const unitOf = (text) => UNITS.find(([, re]) => re.test(text.trim()))?.[0] ?? fail('#VALUE!', `看不懂單位「${text}」，可以用 年、季、月、週、天、小時、分鐘、秒。`);
const DAYS = { week: 7, day: 1, hour: 1 / 24, minute: 1 / 1440, second: 1 / 86400 };
const MONTHS = { year: 12, quarter: 3, month: 1 };

function dateAdd(d, n, unit) {
  const u = unitOf(unit);
  if (MONTHS[u]) { const whole = day(d); return new DateValue(within(addMonths(whole, Math.trunc(n) * MONTHS[u])) + (d.serial - whole), d.kind === 'time' ? 'datetime' : d.kind, d.offset); }
  const s = d.serial + n * DAYS[u];
  if (d.kind === 'date' || d.kind === 'datetime') within(s);
  return new DateValue(Math.round(s * 864e5) / 864e5, d.kind === 'date' && Number.isInteger(s) ? 'date' : d.kind === 'date' ? 'datetime' : d.kind, d.offset);
}
/** a 比 b 晚多少；年月看滿幾個，天數看日曆上的天。 */
function dateBetween(a, b, unit = 'day') {
  const u = unitOf(unit), sign = day(a) >= day(b) ? 1 : -1;
  if (MONTHS[u]) { const m = sign > 0 ? fullMonths(day(b), day(a)) : -fullMonths(day(a), day(b)); return Math.trunc(m / MONTHS[u]) || 0; }
  if (u === 'day' || u === 'week') return Math.trunc((day(a) - day(b)) / DAYS[u]) || 0;
  return Math.trunc(Math.round((instant(a, b) - instant(b, a)) * 86400) / (DAYS[u] * 86400)) || 0;
}
const instant = (d, other) => (d.offset !== null && other.offset !== null ? d.instant : d.serial);
function edge(d, unit, end) {
  const u = unitOf(unit), s = day(d), p = partsOf(s);
  switch (u) {
    case 'year': return date(end ? serialOf(p.y, 12, 31) : serialOf(p.y, 1, 1));
    case 'quarter': { const q = Math.floor((p.m - 1) / 3) * 3 + 1; return date(end ? serialOf(p.y, q + 3, 0) : serialOf(p.y, q, 1)); }
    case 'month': return date(end ? serialOf(p.y, p.m + 1, 0) : serialOf(p.y, p.m, 1));
    case 'week': return date(s - dow(s) + (end ? 6 : 0));
    default: return date(s);
  }
}
const elapsed = (part) => (a, b) => Math.round((instant(a, b) - instant(b, a)) * 86400) / part;

const D = 'DATE(2026,12,24)';
define('日期', [
  ['TODAY', '', '今天的日期', 'TODAY() = TODAY()', 'TRUE', '', (ctx) => date(day(ctx.now())), { ctx: true, volatile: true }],
  ['NOW', '', '現在的日期和時刻', 'NOW() >= TODAY()', 'TRUE', '', (ctx) => ctx.now(), { ctx: true, volatile: true }],
  ['DATE', '年, 月, 日', '組成一個日期，月和日超出範圍會自動進位', D, '2026/12/24', 'nnn', makeDate],
  ['TIME', '時, 分, 秒', '組成一個時刻', 'TIME(15, 30, 0)', '15:30', 'nnn', makeTime],
  ['DATEVALUE', '文字', '把文字變成日期，民國年也看得懂', 'DATEVALUE("民國115年12月24日")', '2026/12/24', 'v', (v) => date(day(readDate(v, 'date')))],
  ['TIMEVALUE', '文字', '把文字變成時刻', 'TIMEVALUE("下午 3:30")', '15:30', 'v', (v) => { const d = v instanceof DateValue ? v : parseDate(String(v ?? '')); if (!d || d.kind === 'date') fail('#VALUE!', '看不懂這個時刻，請寫成 15:30 這樣。'); return new DateValue(d.serial - Math.floor(d.serial), 'time'); }],
  ['YEAR', '日期', '年', `YEAR(${D})`, '2026', 'd', (d) => ymd(d).y],
  ['MONTH', '日期', '月', `MONTH(${D})`, '12', 'd', (d) => ymd(d).m],
  ['DAY', '日期', '日', `DAY(${D})`, '24', 'd', (d) => ymd(d).d],
  ['HOUR', '時刻', '時', 'HOUR(TIME(15, 30, 0))', '15', 'd', (d) => clock(d).hh],
  ['MINUTE', '時刻', '分', 'MINUTE(TIME(15, 30, 0))', '30', 'd', (d) => clock(d).mm],
  ['SECOND', '時刻', '秒', 'SECOND(TIME(15, 30, 20))', '20', 'd', (d) => clock(d).ss],
  ['QUARTER', '日期', '第幾季', `QUARTER(${D})`, '4', 'd', (d) => Math.ceil(ymd(d).m / 3)],
  ['WEEKDAY', '日期, [算法]', '星期幾。沒寫是週日 1 到週六 7；填 2 是週一 1 到週日 7', `WEEKDAY(${D}, 2)`, '4', 'di?', weekday],
  ['WEEKNUM', '日期, [算法]', '一年的第幾週。1 週日開始、2 週一開始、21 是 ISO', `WEEKNUM(${D}, 2)`, '52', 'di?', weekNum],
  ['ISOWEEKNUM', '日期', 'ISO 標準的第幾週，週一開始', `ISOWEEKNUM(${D})`, '52', 'd', (d) => isoWeek(day(d))],
  ['EDATE', '日期, 月數', '幾個月後（或負數是幾個月前）的同一天', 'EDATE(DATE(2026,1,31), 1)', '2026/2/28', 'dn', (d, n) => date(addMonths(day(d), Math.trunc(n)))],
  ['EOMONTH', '日期, 月數', '幾個月後的月底，0 是這個月底', 'EOMONTH(DATE(2026,2,10), 0)', '2026/2/28', 'dn', (d, n) => date(monthEnd(day(d), Math.trunc(n)))],
  ['DATEDIF', '開始, 結束, 單位', '相差多久。"Y" 滿幾年、"M" 滿幾個月、"D" 幾天、"YM" 不算年的月數、"MD" 不算月的天數', 'DATEDIF(DATE(2000,5,20), DATE(2026,12,24), "Y")', '26', 'dds', dateDif],
  ['DAYS', '結束, 開始', '相差幾天', `DAYS(${D}, DATE(2026,12,1))`, '23', 'dd', (a, b) => day(a) - day(b)],
  ['DAYS360', '開始, 結束, [歐式]', '一個月當 30 天算的天數', 'DAYS360(DATE(2026,1,1), DATE(2026,12,31))', '360', 'ddb?', days360],
  ['YEARFRAC', '開始, 結束, [算法]', '相差幾年，有小數', 'YEARFRAC(DATE(2026,1,1), DATE(2026,7,1))', '0.5', 'ddi?', yearFrac],
  ['NETWORKDAYS', '開始, 結束, [假日範圍]', '有幾個工作天，扣掉週六日和假日', 'NETWORKDAYS(DATE(2026,12,1), DATE(2026,12,31))', '23', 'dda?', (a, b, h) => netWorkdays(a, b, 1, h)],
  ['NETWORKDAYS.INTL', '開始, 結束, [週末], [假日範圍]', '有幾個工作天，可以自己訂哪幾天休息；"0000001" 是只休週日', 'NETWORKDAYS.INTL(DATE(2026,12,1), DATE(2026,12,31), "0000001")', '27', 'ddv?a?', netWorkdays],
  ['WORKDAY', '開始, 天數, [假日範圍]', '幾個工作天之後是哪一天', `WORKDAY(${D}, 5)`, '2026/12/31', 'dna?', (d, n, h) => workday(d, n, 1, h)],
  ['WORKDAY.INTL', '開始, 天數, [週末], [假日範圍]', '幾個工作天之後，可以自己訂哪幾天休息', `WORKDAY.INTL(${D}, 5, 11)`, '2026/12/30', 'dnv?a?', workday],
  ['DATEADD', '日期, 數量, 單位', '加上幾天、幾週、幾個月…，單位可以寫中文', `DATEADD(${D}, 2, "週")`, '2027/1/7', 'dns', dateAdd],
  ['DATEBETWEEN', '較晚的日期, 較早的日期, [單位]', '相差多少，較早的放後面', `DATEBETWEEN(${D}, DATE(2026,12,1), "週")`, '3', 'dds?', dateBetween],
  ['HOURS', '結束, 開始', '相差幾小時，有小數', 'HOURS(TIME(18,30,0), TIME(9,0,0))', '9.5', 'dd', elapsed(3600)],
  ['MINUTES', '結束, 開始', '相差幾分鐘', 'MINUTES(TIME(10,45,0), TIME(9,0,0))', '105', 'dd', elapsed(60)],
  ['STARTOF', '日期, 單位', '那一週（週一）、那個月、那一季或那一年的第一天', `STARTOF(${D}, "週")`, '2026/12/21', 'ds', (d, u) => edge(d, u, false)],
  ['ENDOF', '日期, 單位', '那一週（週日）、那個月、那一季或那一年的最後一天', `ENDOF(${D}, "月")`, '2026/12/31', 'ds', (d, u) => edge(d, u, true)],
  ['AGE', '生日, [哪一天]', '滿幾歲，沒寫就算到今天', `AGE(DATE(2000,12,25), ${D})`, '25', 'dd?', (ctx, b, on) => dateDif(b, on ?? ctx.now(), 'Y'), { ctx: true, volatile: true }]
]);
