// 重複規則本身：整理欄位、推算是哪幾天、換成中文說明、和 RFC 5545 的 RRULE 互轉。
// 這裡只處理「哪一天」，時刻與時區在 recur.mjs。欄位照 DEV.md，另外多三個從別家行事曆匯入才會用到的：
//   byWeekdayNth: [{ weekday: 1, n: 1 }, { weekday: 3, n: 3 }]   第一個週一＋第三個週三（byWeekday＋bySetPos 寫不出來的組合）
//   weekStart: 7                                                  一週從哪天算起（預設 1；只影響「隔幾週」又選了好幾天）
import { dayNum, dayStr, toDay, fromDay, daysInMonth, isLeapYear, weekdayOf, weekdayName, WEEKDAY_NAMES } from './day.mjs';
import { toLunar, fromLunar, lunarMonthName, lunarDayName } from './lunar.mjs';
import { toMs, toISO, zone, isoToZoned, homeTz } from './tz.mjs';

const FREQS = ['daily', 'weekly', 'monthly', 'yearly', 'lunar-yearly'];
// 沒有結束日的規則最多往後找到這天，免得「2 月 30 日」這種永遠不會發生的規則跑不完
export const HORIZON = dayNum('2200-12-31');

const list = (v) => (Array.isArray(v) ? v : v === null || v === undefined ? [] : [v]);
// 正數由小到大，負數（倒數）放後面
const byOrder = (a, b) => (a < 0) - (b < 0) || a - b;
const ints = (v, min, max) => [...new Set(list(v).map(Number))].filter((n) => Number.isInteger(n) && n !== 0 && n >= min && n <= max).sort(byOrder);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * 把規則整理成固定的樣子：丟掉超出範圍的數字、補上 interval／until／count。看不懂的 freq 回 null（＝不重複）。
 * until 可以是日期或 ISO 時刻；給時刻時以 tz 的當地日期為準。
 */
export function normalizeRule(rule, tz) {
  if (!rule || !FREQS.includes(rule.freq)) return null;
  const out = { freq: rule.freq, interval: Math.max(1, Math.floor(+rule.interval) || 1) };
  const put = (key, values) => { if (values.length) out[key] = values; };
  put('byWeekday', ints(rule.byWeekday, 1, 7));
  put('byWeekdayNth', list(rule.byWeekdayNth).map((x) => ({ weekday: +x?.weekday, n: +x?.n })).filter((x) => ints(x.weekday, 1, 7).length && ints(x.n, -53, 53).length));
  put('byMonthDay', ints(rule.byMonthDay, -31, 31));
  put('bySetPos', ints(rule.bySetPos, -366, 366));
  put('byMonth', ints(rule.byMonth, 1, 12));
  if (rule.freq === 'lunar-yearly' && rule.lunar) {
    const [month] = ints(rule.lunar.month, 1, 12), [day] = ints(rule.lunar.day, 1, 30);
    if (month && day) out.lunar = { month, day, leap: !!rule.lunar.leap };
  }
  const [weekStart] = ints(rule.weekStart, 1, 7);
  if (weekStart > 1) out.weekStart = weekStart;
  out.until = isoToZoned(rule.until, tz)?.date ?? null;
  out.count = Math.floor(+rule.count) >= 1 ? Math.floor(+rule.count) : null;
  return out;
}

// ── 推算日期 ─────────────────────────────────────────────

// 第 n 個（負數從後面數）星期幾：pos 是在這段期間的第幾天（1 起），total 是這段期間共幾天
const isNth = (rule, n, pos, total) => rule.byWeekdayNth?.some((x) => x.weekday === weekdayOf(n) && (x.n > 0 ? Math.ceil(pos / 7) === x.n : Math.ceil((total - pos + 1) / 7) === -x.n));
const weekdayOk = (rule, n, pos, total) => (!rule.byWeekday && !rule.byWeekdayNth) || rule.byWeekday?.includes(weekdayOf(n)) || !!isNth(rule, n, pos, total);

function monthDays(rule, y, m) {
  if (rule.byMonth && !rule.byMonth.includes(m)) return [];
  const total = daysInMonth(y, m), first = toDay(y, m, 1), out = [];
  if (rule.byMonthDay) {
    const days = [...new Set(rule.byMonthDay.map((d) => (d > 0 ? d : total + d + 1)))].filter((d) => d >= 1 && d <= total).sort((a, b) => a - b);
    for (const d of days) if (weekdayOk(rule, first + d - 1, d, total)) out.push(first + d - 1);
  } else for (let d = 1; d <= total; d++) if (weekdayOk(rule, first + d - 1, d, total)) out.push(first + d - 1);
  return out;
}

function yearDays(rule, y) {
  // 沒指定月份的「第 n 個週幾」是整年裡的第 n 個
  if (!rule.byMonth && !rule.byMonthDay) {
    const total = isLeapYear(y) ? 366 : 365, first = toDay(y, 1, 1), out = [];
    for (let i = 1; i <= total; i++) if (weekdayOk(rule, first + i - 1, i, total)) out.push(first + i - 1);
    return out;
  }
  const out = [];
  for (let m = 1; m <= 12; m++) out.push(...monthDays(rule, y, m));
  return out;
}

/** 某農曆年的這一天是第幾日；小月沒有三十就過廿九，那年沒有這個閏月就過平常那個月（民間過生日、忌日的慣例）。 */
function lunarDayOf(year, { month, day, leap }) {
  const hit = (isLeap) => fromLunar({ year, month, day, leap: isLeap }) ?? (day === 30 ? fromLunar({ year, month, day: 29, leap: isLeap }) : null);
  return dayNum((leap && hit(true)) || hit(false));
}

// 不同週期共用同一套走法：index(天)＝落在第幾期、begin(k)＝第 k 期最早可能的一天、days(k)＝第 k 期有哪些天
const PERIODS = {
  daily: (r, start) => {
    const plain = !r.byWeekday && !r.byMonth && !r.byMonthDay;
    const ok = (n) => { const { m, d, y } = fromDay(n); return (!r.byMonth || r.byMonth.includes(m)) && (!r.byWeekday || r.byWeekday.includes(weekdayOf(n))) && (!r.byMonthDay || r.byMonthDay.includes(d) || r.byMonthDay.includes(d - daysInMonth(y, m) - 1)); };
    return { index: (n) => Math.floor((n - start) / r.interval), begin: (k) => start + k * r.interval, days: (k) => { const n = start + k * r.interval; return plain || ok(n) ? [n] : []; } };
  },
  weekly: (r, start) => {
    const first = start - ((weekdayOf(start) - (r.weekStart ?? 1) + 7) % 7), step = 7 * r.interval, daily = PERIODS.daily({ ...r, interval: 1 }, first);
    // 最常見的「每週幾」先把一週裡的位置算好，不必每天檢查
    const slots = !r.byMonth && !r.byMonthDay ? [0, 1, 2, 3, 4, 5, 6].filter((i) => r.byWeekday.includes(weekdayOf(first + i))) : null;
    return {
      index: (n) => Math.floor((n - first) / step), begin: (k) => first + k * step,
      days: (k) => { const a = first + k * step; return slots ? slots.map((i) => a + i) : [0, 1, 2, 3, 4, 5, 6].flatMap((i) => daily.days(k * step + i)); }
    };
  },
  monthly: (r, start) => {
    const { y, m } = fromDay(start), base = y * 12 + m - 1, at = (k) => { const i = base + k * r.interval; return [Math.floor(i / 12), (i % 12) + 1]; };
    return { index: (n) => { const d = fromDay(n); return Math.floor((d.y * 12 + d.m - 1 - base) / r.interval); }, begin: (k) => toDay(...at(k), 1), days: (k) => monthDays(r, ...at(k)) };
  },
  yearly: (r, start) => {
    const { y } = fromDay(start);
    return { index: (n) => Math.floor((fromDay(n).y - y) / r.interval), begin: (k) => toDay(y + k * r.interval, 1, 1), days: (k) => yearDays(r, y + k * r.interval) };
  },
  'lunar-yearly': (r, start) => {
    const yearOf = (n) => toLunar(dayStr(n))?.year ?? fromDay(n).y - 1, y = yearOf(start);
    return { index: (n) => Math.floor((yearOf(n) - y) / r.interval), begin: (k) => toDay(y + k * r.interval, 1, 1), days: (k) => { const n = lunarDayOf(y + k * r.interval, r.lunar); return Number.isNaN(n) ? [] : [n]; } };
  }
};

// 沒寫明哪一天時，跟著開始日：每週＝同星期、每月＝同一號、每年＝同月同日
function fillFromStart(rule, start) {
  const r = { ...rule }, { m, d } = fromDay(start);
  if (r.freq === 'lunar-yearly') {
    if (!r.lunar) { const l = toLunar(dayStr(start)); r.lunar = l ? { month: l.month, day: l.day, leap: l.leap } : { month: 1, day: 1, leap: false }; }
    delete r.bySetPos;
    return r;
  }
  if (r.byWeekday || r.byWeekdayNth || r.byMonthDay) {
    // 「第 n 個週幾」只有每月、每年才有意義
    if (r.byWeekdayNth && (r.freq === 'daily' || r.freq === 'weekly')) { r.byWeekday = ints([...(r.byWeekday ?? []), ...r.byWeekdayNth.map((x) => x.weekday)], 1, 7); delete r.byWeekdayNth; }
    if (r.freq === 'weekly' && !r.byWeekday) r.byWeekday = [1, 2, 3, 4, 5, 6, 7];
    return r;
  }
  if (r.freq === 'weekly') r.byWeekday = [weekdayOf(start)];
  if (r.freq === 'monthly') r.byMonthDay = [d];
  if (r.freq === 'yearly') { r.byMonth ??= [m]; r.byMonthDay = [d]; }
  return r;
}

const pick = (days, positions) => [...new Set(positions.map((p) => days[p > 0 ? p - 1 : days.length + p]))].filter((n) => n !== undefined).sort((a, b) => a - b);

/** 規則＋開始日 → 可以重複使用的推算器。規則無效回 null。 */
export function compile(rule, start, tz) {
  const clean = normalizeRule(rule, tz);
  if (!clean) return null;
  const r = fillFromStart(clean, start);
  return { rule: r, start, until: r.until ? dayNum(r.until) : Infinity, count: r.count ?? Infinity, ...PERIODS[r.freq](r, start) };
}

/**
 * 依序走過 from～to（日數，含頭尾）之間的每一次，visit(日數, 第幾次) 回 false 就停。
 * 有次數限制時得從頭數；沒有的話直接跳到 from 附近，日程開始很多年了也一樣快。
 */
export function walk(c, from, to, visit) {
  const end = Math.min(to, c.until, HORIZON), pos = c.rule.bySetPos;
  let k = c.count === Infinity ? Math.max(0, c.index(from)) : 0, seen = 0;
  for (; c.begin(k) <= end; k++) {
    const days = c.days(k);
    for (const n of pos ? pick(days, pos) : days) {
      if (n < c.start) continue;
      if (n > end || ++seen > c.count) return;
      if (n >= from && visit(n, seen) === false) return;
    }
  }
}

/** 規則產生的日期清單：ruleDates({ freq:'weekly', byWeekday:[3] }, { start:'2026-12-23', limit:5 })。to 沒給時一定要有 limit 或規則自己會結束。 */
export function ruleDates(rule, { start, from = start, to, limit = 1000 } = {}) {
  const s = dayNum(start), c = Number.isNaN(s) ? null : compile(rule, s), out = [];
  if (c) walk(c, dayNum(from), to ? dayNum(to) : HORIZON, (n) => out.push(dayStr(n)) < limit);
  return out;
}

/** 最後一次是哪天；沒有結束的規則回 null。 */
export function lastDate(rule, start, tz) {
  const c = compile(rule, dayNum(start), tz);
  if (!c || (c.until === Infinity && c.count === Infinity)) return null;
  let last = null;
  walk(c, c.count === Infinity ? Math.max(c.start, Math.min(c.until, HORIZON) - 366 * 9 * c.rule.interval) : c.start, HORIZON, (n) => { last = n; });
  return last === null ? null : dayStr(last);
}

// ── 中文說明 ─────────────────────────────────────────────

const NUMERALS = ['', '一', '二', '三', '四', '五'];
const ordinal = (n, unit) => (n === -1 ? '最後一' : (n < 0 ? '倒數' : '') + '第' + (NUMERALS[Math.abs(n)] ?? ` ${Math.abs(n)} `)) + unit;
const join = (parts) => (parts.length <= 1 ? parts[0] ?? '' : parts.slice(0, -1).join('、') + '和' + parts[parts.length - 1]);
const WORKDAYS = [1, 2, 3, 4, 5], WEEKEND = [6, 7], ALL_WEEK = [1, 2, 3, 4, 5, 6, 7];
const weekdaysText = (days) => (same(days, WORKDAYS) ? '平日' : same(days, WEEKEND) ? '週末' : same(days, ALL_WEEK) ? '每天' : '週' + days.map((d) => WEEKDAY_NAMES[d - 1]).join('、'));

// 「28、29、30、31 號裡的最後一個」＝31 號，沒有就當月最後一天；RFC 5545 表達這件事的標準寫法
function clampedDay(rule) {
  const d = rule.byMonthDay;
  return d && d[0] === 28 && d.length > 1 && d.every((x, i) => x === 28 + i) && same(rule.bySetPos ?? [], [-1]) && !rule.byWeekday && !rule.byWeekdayNth ? d[d.length - 1] : 0;
}

function weekdayPosText(rule) {
  if (rule.byWeekdayNth) return join([...(rule.byWeekday ?? []).map((w) => '每個' + weekdayName(w)), ...rule.byWeekdayNth.map((x) => ordinal(x.n, '個') + weekdayName(x.weekday))]);
  const days = rule.byWeekday, pos = rule.bySetPos;
  if (!pos) return '的每個' + (same(days, ALL_WEEK) ? '日子' : weekdaysText(days));
  if (same(days, ALL_WEEK)) return join(pos.map((p) => ordinal(p, '天')));
  const what = same(days, WORKDAYS) ? '平日' : days.map((d) => weekdayName(d)).join('或');
  return join(pos.map((p) => ordinal(p, '個'))) + what;
}

function monthDayText(rule) {
  const clamp = clampedDay(rule);
  if (clamp) return ` ${clamp} 號（沒有 ${clamp} 號的月份改成最後一天）`;
  const plus = rule.byMonthDay.filter((d) => d > 0), minus = rule.byMonthDay.filter((d) => d < 0), parts = [];
  if (plus.length > 2) parts.push(` ${plus.join('、')} 號`); else parts.push(...plus.map((d) => ` ${d} 號`));
  parts.push(...minus.map((d) => (d === -1 ? '最後一天' : `倒數第 ${-d} 天`)));
  let text = join(parts);
  if (rule.byWeekday || rule.byWeekdayNth) text += '又剛好是' + (rule.byWeekdayNth ? weekdayPosText(rule) : weekdaysText(rule.byWeekday));
  else if (rule.bySetPos) text += `裡的${join(rule.bySetPos.map((p) => ordinal(p, '個')))}`;
  else if (plus.length === 1 && !minus.length && plus[0] > 28 && !(rule.byMonth && rule.byMonth.every((m) => daysInMonth(2024, m) >= plus[0]))) text += `（沒有 ${plus[0]} 號的月份跳過）`;
  return text;
}

const monthsText = (months) => ` ${months.join('、')} 月`;

function yearlyText(rule, prefix) {
  const { byMonth: months, byMonthDay: days } = rule;
  if (!months && !days) return prefix + (rule.byWeekday || rule.byWeekdayNth ? weekdayPosText(rule) : '');
  if (days && months && clampedDay(rule) === 29 && same(months, [2])) return `${prefix} 2 月 29 日（平年改成 2 月 28 日）`;
  if (days && months && !rule.byWeekday && !rule.byWeekdayNth && !rule.bySetPos) {
    if (days.every((d) => d > 0) && months.length * days.length <= 4) {
      const leapOnly = same(months, [2]) && same(days, [29]) ? '（只有閏年）' : '';
      return prefix + ' ' + months.flatMap((m) => days.map((d) => `${m} 月 ${d} 日`)).join('、') + leapOnly;
    }
  }
  const head = months ? prefix + monthsText(months) : prefix + '每個月';
  const tail = days ? monthDayText({ ...rule, byMonth: null }) : weekdayPosText(rule);
  return head + (tail.startsWith('的') || (months?.length ?? 2) === 1 ? '' : '的') + tail;
}

function lunarRuleText(rule, prefix) {
  if (!rule.lunar) return prefix + '同一個農曆日子';
  const { month, day, leap } = rule.lunar;
  if (month === 12 && day === 30 && !leap) return prefix + '除夕';
  const name = lunarMonthName(month, leap) + lunarDayName(day);
  const note = leap ? `（沒有${lunarMonthName(month, true)}的年份過${lunarMonthName(month)}）` : day === 30 ? '（小月改成廿九）' : '';
  return prefix + '農曆' + name + note;
}

function baseText(r) {
  const n = r.interval;
  if (r.freq === 'daily') {
    const every = n === 1 ? '每天' : `每 ${n} 天`;
    if (n === 1 && r.byWeekday && !r.byMonth && !r.byMonthDay) return baseText({ ...r, freq: 'weekly' });
    const limits = [r.byMonth && monthsText(r.byMonth), r.byMonthDay && monthDayText({ ...r, byMonth: null, byWeekday: null, bySetPos: null }), r.byWeekday && weekdaysText(r.byWeekday)].filter(Boolean);
    return every + (limits.length ? `（只在${limits.join('、').replace(/、 /g, '、')}）` : '');
  }
  if (r.freq === 'weekly') {
    const limit = r.byMonth ? `（只在${monthsText(r.byMonth)}）` : '';
    if (!r.byWeekday) return (n === 1 ? '每週' : n === 2 ? '隔週' : `每 ${n} 週`) + limit;
    const names = weekdaysText(r.byWeekday), group = !names.startsWith('週') || names === '週末';
    if (n === 1) return (names === '每天' ? '每天' : group ? '每個' + names : '每' + names) + limit;
    if (n === 2) return (group ? '隔週的' + names : '隔' + names) + limit;
    return `每 ${n} 週的${names}` + limit;
  }
  if (r.freq === 'monthly') {
    const prefix = r.byMonth && n === 1 ? '每年' + monthsText(r.byMonth) + '的' : n === 1 ? '每月' : `每 ${n} 個月的`;
    const limit = r.byMonth && n > 1 ? `（只在${monthsText(r.byMonth)}）` : '';
    if (r.byMonthDay) return prefix + monthDayText(r) + limit;
    if (r.byWeekday || r.byWeekdayNth) {
      if (n === 1 && !r.byMonth && !r.bySetPos && !r.byWeekdayNth) return baseText({ ...r, freq: 'weekly' });
      return (prefix + weekdayPosText(r)).replace('的的', '的') + limit;
    }
    return (n === 1 && !r.byMonth ? '每月' : prefix.replace(/的$/, '')) + limit;
  }
  const prefix = n === 1 ? '每年' : `每 ${n} 年的`;
  if (r.freq === 'lunar-yearly') return lunarRuleText(r, prefix);
  return yearlyText(r, prefix).replace(/的$/, '');
}

/**
 * 規則的中文說明：'每週三'、'每個平日'、'隔週二'、'每月第二個週三'、'每年農曆八月十五，共 5 次'。
 * start（開始日或 ISO）有給時，沒寫明的部分會照開始日補上（每週 → 每週四）。null 回 '不重複'。
 */
export function describe(rule, start) {
  const clean = normalizeRule(rule);
  if (!clean) return '不重複';
  const day = dayNum(typeof start === 'object' ? start?.start : start), r = Number.isNaN(day) ? clean : fillFromStart(clean, day);
  let text = baseText(r);
  if (r.until) { const { y, m, d } = fromDay(dayNum(r.until)); text += `，直到 ${y} 年 ${m} 月 ${d} 日`; }
  if (r.count) text += `，共 ${r.count} 次`;
  return text;
}

/** 開始日決定後，選單上可以直接選的重複方式：[{ label, rule }]。 */
export function rulePresets(date) {
  const n = dayNum(date);
  if (Number.isNaN(n)) return [];
  const { y, m, d } = fromDay(n), w = weekdayOf(n), total = daysInMonth(y, m), nth = Math.ceil(d / 7), lunar = toLunar(date), rules = [
    { freq: 'daily' }, { freq: 'weekly', byWeekday: [w] }, { freq: 'weekly', interval: 2, byWeekday: [w] }, { freq: 'weekly', byWeekday: w > 5 ? WEEKEND : WORKDAYS }
  ];
  if (d < 29) rules.push({ freq: 'monthly', byMonthDay: [d] }); else rules.push(clampRule({ freq: 'monthly', byMonthDay: [d] }));
  if (d === total) rules.push({ freq: 'monthly', byMonthDay: [-1] });
  if (nth < 5) rules.push({ freq: 'monthly', byWeekday: [w], bySetPos: [nth] });
  if (d + 7 > total) rules.push({ freq: 'monthly', byWeekday: [w], bySetPos: [-1] });
  rules.push(m === 2 && d === 29 ? clampRule({ freq: 'yearly', byMonth: [2], byMonthDay: [29] }) : { freq: 'yearly', byMonth: [m], byMonthDay: [d] });
  if (lunar) rules.push({ freq: 'lunar-yearly', lunar: { month: lunar.month, day: lunar.day, leap: lunar.leap } });
  return rules.map((r) => { const rule = normalizeRule(r); return { label: describe(rule), rule }; });
}

/** 「每月 31 號」預設會跳過小月（和其他行事曆一樣）；要改成「沒有就當月最後一天」時用這個轉一次。2 月 29 日同理。 */
export function clampRule(rule) {
  const r = normalizeRule(rule), d = r?.byMonthDay?.[0];
  if (!r || r.byMonthDay?.length !== 1 || d < 29 || r.byWeekday || r.byWeekdayNth || r.bySetPos) return r;
  return { ...r, byMonthDay: [28, 29, 30, 31].filter((x) => x <= d), bySetPos: [-1] };
}

// ── RRULE 文字 ───────────────────────────────────────────

const RR_DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const compact = (date) => date.replace(/-/g, '');
const withTz = (event) => (event?.startAt ? { ...event, timezone: homeTz(event) } : event ?? {});

// 全天用日期；有時刻的規定要寫 UTC，取當地當天的最後一秒，任何時刻的那一次都包得進來
function untilText(rule, { timezone, allDay } = {}) {
  if (allDay || !timezone) return compact(rule.until);
  const ms = zone(timezone).toMs(dayNum(rule.until) + 1, 0) - 1000;
  return toISO(ms, 'UTC').slice(0, 19).replace(/[-:]/g, '') + 'Z';
}

function byDayText(rule) {
  const { byWeekday: days, bySetPos: pos, freq } = rule, nths = (rule.byWeekdayNth ?? []).map((x) => x.n + RR_DAYS[x.weekday - 1]);
  // 「第二個週三」寫成 2WE：各家都認得，BYSETPOS 則不一定
  const short = days?.length === 1 && pos && !rule.byMonthDay && !nths.length && (freq === 'monthly' || (freq === 'yearly' && (rule.byMonth?.length ?? 1) === 1));
  if (short) return { byday: pos.map((p) => p + RR_DAYS[days[0] - 1]).join(','), setpos: null };
  return { byday: [...(days ?? []).map((d) => RR_DAYS[d - 1]), ...nths].join(','), setpos: pos };
}

/**
 * 規則 → RRULE 內容（不含「RRULE:」）。ctx＝事件本身（要 startAt、timezone、allDay），有 until 又有時刻時才能換成正確的 UTC。
 * 農曆用 RFC 7529 的寫法：RSCALE=CHINESE;FREQ=YEARLY;BYMONTH=8;BYMONTHDAY=15;SKIP=BACKWARD。
 */
export function toRRule(rule, event = {}) {
  const ctx = withTz(event), r = normalizeRule(rule, ctx.timezone);
  if (!r) return '';
  const parts = [], add = (k, v) => { if (v !== null && v !== undefined && v !== '') parts.push(k + '=' + v); };
  if (r.freq === 'lunar-yearly') {
    const l = r.lunar ?? toLunar(isoToZoned(ctx.startAt, ctx.timezone)?.date);
    add('RSCALE', 'CHINESE'); add('FREQ', 'YEARLY'); add('INTERVAL', r.interval > 1 ? r.interval : null);
    if (l) { add('BYMONTH', l.month + (l.leap ? 'L' : '')); add('BYMONTHDAY', l.day); }
    add('SKIP', 'BACKWARD');
  } else {
    const { byday, setpos } = byDayText(r);
    add('FREQ', r.freq.toUpperCase()); add('INTERVAL', r.interval > 1 ? r.interval : null);
    add('BYMONTH', r.byMonth?.join(',')); add('BYMONTHDAY', r.byMonthDay?.join(',')); add('BYDAY', byday); add('BYSETPOS', setpos?.join(','));
    if (r.weekStart) add('WKST', RR_DAYS[r.weekStart - 1]);
  }
  // 標準不准同時有次數與結束日：兩個都有時留先結束的那個
  let { until, count } = r;
  if (until && count) {
    const start = isoToZoned(ctx.startAt, ctx.timezone)?.date, end = start && lastDate({ ...r, until: null }, start);
    if (end && end <= until) until = null; else count = null;
  }
  if (until) add('UNTIL', untilText(r, ctx)); else add('COUNT', count);
  return parts.join(';');
}

const RR_IGNORED = new Set(['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'WKST', 'BYDAY', 'BYMONTHDAY', 'BYMONTH', 'BYSETPOS', 'RSCALE', 'SKIP']);

// UNTIL 是時刻時，那天的那一次如果晚於它就不算，換成日期時要退一天
function untilDate(value, { startAt, timezone, allDay } = {}) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value);
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (Number.isNaN(dayNum(date))) return null;
  if (!m[4] || allDay || !timezone) return date;
  const z = zone(timezone), local = z.local(m[7] ? toMs(`${date}T${m[4]}:${m[5]}:${m[6] ?? '00'}Z`) : z.toMs(dayNum(date), +m[4] * 60 + +m[5]) + +(m[6] ?? 0) * 1000);
  const start = z.local(toMs(startAt, timezone));
  return dayStr(local.day - (local.min * 60 + local.sec < start.min * 60 + start.sec ? 1 : 0));
}

function parseByDay(text, rule, notes) {
  const plain = [], nth = [];
  for (const token of text.split(',')) {
    const m = /^([+-]?\d{1,2})?(MO|TU|WE|TH|FR|SA|SU)$/.exec(token.trim());
    if (!m) { notes.push(`看不懂的星期「${token}」`); continue; }
    const weekday = RR_DAYS.indexOf(m[2]) + 1;
    if (+m[1] && (rule.freq === 'monthly' || rule.freq === 'yearly')) nth.push({ weekday, n: +m[1] }); else plain.push(weekday);
  }
  // 能用「星期＋第幾個」表達就用，編輯畫面看得懂；湊不出來的組合才用 byWeekdayNth
  const oneWeekday = nth.length > 0 && !plain.length && nth.every((x) => x.weekday === nth[0].weekday);
  const oneScope = rule.freq === 'monthly' || (rule.byMonth?.length ?? 1) === 1;
  if (oneWeekday && oneScope && !rule.bySetPos && !rule.byMonthDay) { rule.byWeekday = [nth[0].weekday]; rule.bySetPos = nth.map((x) => x.n); return; }
  if (plain.length) rule.byWeekday = plain;
  if (nth.length) rule.byWeekdayNth = nth;
}

/**
 * RRULE 文字 → { rule, notes }。算不出來的規則 rule 為 null，notes 用白話說明原因；ctx 同 toRRule。
 */
export function parseRRule(text, event = {}) {
  const ctx = withTz(event), map = new Map(), notes = [];
  for (const part of String(text ?? '').trim().replace(/^RRULE[^:]*:/i, '').split(';')) { const i = part.indexOf('='); if (i > 0) map.set(part.slice(0, i).trim().toUpperCase(), part.slice(i + 1).trim().toUpperCase()); }
  const get = (k) => map.get(k), nums = (k) => (get(k) ?? '').split(',').filter(Boolean).map(Number);
  const freq = get('FREQ')?.toLowerCase(), scale = get('RSCALE') ?? 'GREGORIAN';
  const odd = [...map.keys()].filter((k) => !RR_IGNORED.has(k) && !k.startsWith('X-'));
  if (!['daily', 'weekly', 'monthly', 'yearly'].includes(freq)) return { rule: null, notes: [freq ? `不支援每小時、每分鐘這種重複（${get('FREQ')}）` : '沒有寫多久重複一次'] };
  // BYHOUR 之類只要跟開始時刻一樣就沒有影響；BYWEEKNO、BYYEARDAY 會改變日期，硬算會錯
  const start = isoToZoned(ctx.startAt, ctx.timezone), time = start?.time?.split(':').map(Number) ?? [];
  const harmless = { BYHOUR: time[0], BYMINUTE: time[1], BYSECOND: 0 };
  const blocked = odd.filter((k) => !(k in harmless) || nums(k).length !== 1 || nums(k)[0] !== harmless[k]);
  if (blocked.length) return { rule: null, notes: [`用到還不會算的條件（${blocked.join('、')}）`] };

  const base = { interval: +get('INTERVAL') || 1, until: get('UNTIL') ? untilDate(get('UNTIL'), ctx) : null, count: +get('COUNT') || null };
  if (get('UNTIL') && !base.until) notes.push(`結束日「${get('UNTIL')}」看不懂，當成沒有結束`);
  if (scale === 'CHINESE') {
    if (freq !== 'yearly') return { rule: null, notes: ['農曆只支援每年重複'] };
    const l = toLunar(start?.date), month = /^(\d{1,2})(L?)$/.exec(get('BYMONTH') ?? ''), day = nums('BYMONTHDAY')[0];
    const lunar = { month: month ? +month[1] : l?.month, day: day ?? l?.day, leap: month ? month[2] === 'L' : !!l?.leap };
    return lunar.month && lunar.day > 0 ? { rule: normalizeRule({ freq: 'lunar-yearly', lunar, ...base }), notes } : { rule: null, notes: ['農曆日期看不懂'] };
  }
  if (scale !== 'GREGORIAN') return { rule: null, notes: [`不支援的曆法（${scale}）`] };

  const rule = { freq, ...base };
  if (get('BYMONTH')) rule.byMonth = nums('BYMONTH');
  if (get('BYMONTHDAY')) rule.byMonthDay = nums('BYMONTHDAY');
  if (get('BYSETPOS')) rule.bySetPos = nums('BYSETPOS');
  if (get('BYDAY')) parseByDay(get('BYDAY'), rule, notes);
  // 一週從哪天算起只在「隔幾週」或「一週裡的第幾個」時有差，其他情況不留，省得編輯畫面多一個沒意義的欄位
  if (freq === 'weekly' && (rule.interval > 1 || rule.bySetPos) && RR_DAYS.indexOf(get('WKST')) > 0) rule.weekStart = RR_DAYS.indexOf(get('WKST')) + 1;
  return { rule: normalizeRule(rule), notes };
}

/** RRULE 文字 → 規則；不支援的回 null（要知道原因用 parseRRule）。 */
export const fromRRule = (text, ctx) => parseRRule(text, ctx).rule;
