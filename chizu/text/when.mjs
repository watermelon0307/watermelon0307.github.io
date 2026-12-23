// 日期小工具，以及「文字裡寫到哪些日期」。抽待辦的期限、收據日期、搜尋的 before:／after: 都用這份。
// 完整的排程語句（重複、時段、找空檔）是 nl/ 的事，這裡只認「哪一天、幾點」。
// 純函式：現在時間一律從 now 進來。
import { fold } from './hans.mjs';

const DAY = 86400000, p2 = (n) => String(n).padStart(2, '0');
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

// ---------- 換算 ----------
export const epoch = (v) => (typeof v === 'number' ? v : v ? Date.parse(v) : NaN); // 只有日期的字串當成 UTC 零點，拿來比大小夠用
const offsetOf = (iso) => { const m = /([+-])(\d{2}):?(\d{2})$/.exec(String(iso).slice(10)); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) : 0; };
const ymdOf = (ms) => new Date(ms).toISOString().slice(0, 10);

// 當地日期：看字串自己的時差；有給 ref 就換算成 ref 的時差（同一個人在同一個地方看才有意義）。
export function localDate(iso, ref) {
  const s = String(iso ?? '');
  if (DATE_ONLY.test(s)) return s;
  const ms = epoch(s);
  return Number.isFinite(ms) ? ymdOf(ms + offsetOf(ref && String(ref).length > 10 ? ref : s) * 60000) : s.slice(0, 10);
}
export const addDays = (date, n) => ymdOf(Date.parse(date) + n * DAY);
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
export const weekday = (date) => new Date(Date.parse(date)).getUTCDay() || 7; // 1＝週一 … 7＝週日
export const makeDate = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d && y > 0 ? t.toISOString().slice(0, 10) : null; };
export const endOfMonth = (y, m) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
export function addMonths(date, n) {
  const [y, m, d] = date.split('-').map(Number), last = +endOfMonth(y, m + n).slice(8);
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
// 時差照原本的寫，不改成 Z，介面才顯示得出當地時間。
export function addMinutes(iso, n) {
  const off = offsetOf(iso), t = new Date(epoch(iso) + n * 60000 + off * 60000).toISOString().slice(0, 19);
  return /Z$/i.test(iso) ? t + 'Z' : `${t}${off < 0 ? '-' : '+'}${p2(Math.floor(Math.abs(off) / 60))}:${p2(Math.abs(off) % 60)}`;
}

const DIGIT = { 〇: 0, 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
// 「二十四」「十二」「二〇二六」「24」→ 數字；看不懂回 null。輸入要先折疊。
export function toNumber(s) {
  if (/^\d+$/.test(s)) return +s;
  if (/^[〇零一二三四五六七八九]{2,}$/.test(s) && !/[十百千]/.test(s)) return +[...s].map((c) => DIGIT[c]).join('');
  let total = 0, unit = 0;
  for (const c of s) {
    if (c in DIGIT) unit = DIGIT[c];
    else if (c === '十' || c === '百' || c === '千') { total += (unit || 1) * { 十: 10, 百: 100, 千: 1000 }[c]; unit = 0; }
    else return null;
  }
  return s ? total + unit : null;
}

// ---------- 找日期 ----------
const N = '(\\d{1,2}|[一二三四五六七八九十]{1,3})', CN = '(\\d{1,3}|[一二两三四五六七八九十]{1,3})';
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const EN_MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const EN_DAY = 'mon tue wed thu fri sat sun'.split(' ');
const EN_WEEKDAY = '(mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)';
const WEEK_CN = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7 };
const WEEK_JA = { 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6, 日: 7 };
const REL = { 今: 0, 今天: 0, 今日: 0, 今晚: 0, 今早: 0, 今夜: 0, 明天: 1, 明日: 1, 明晚: 1, 明早: 1, 后天: 2, 大后天: 3, 昨天: -1, 昨日: -1, 昨晚: -1, 前天: -2, 大前天: -3 };
const EN_REL = { today: 0, tonight: 0, eod: 0, tomorrow: 1, tmr: 1, yesterday: -1 };
const FRACTION_AFTER = /^\s*(?:杯|匙|大匙|小匙|茶匙|个|颗|条|片|张|份|瓶|的|cup|tsp|tbsp|lb|inch)/;
const REPEATED = /每(?:个|隔)?\s*$/;                 // 「每週一」是重複，不是某一天
const ADDRESS = /(?:路|街|巷|弄|段|道|村|里)\s*$/;   // 「中山路 12 號」是門牌

// 沒寫年份：挑離現在最近的那一年，但稍微偏向未來（待辦、日程多半還沒發生）。
function nearestYear(m, d, today) {
  const y = +today.slice(0, 4);
  let best = null, gap = Infinity;
  for (const yy of [y - 1, y, y + 1]) {
    const date = makeDate(yy, m, d);
    if (!date) continue;
    const n = daysBetween(today, date), cost = n < 0 ? -n * 2 : n;
    if (cost < gap) { gap = cost; best = date; }
  }
  return best;
}
// 民國年：115 年、115/12/24；1911 以前的西元年不會寫成兩三位數。
const fullYear = (y) => (y >= 1000 ? y : y >= 80 && y <= 200 ? y + 1911 : y < 80 ? 2000 + y : null);
const weekStart = (today) => addDays(today, 1 - weekday(today));
// 沒說哪一週的「週五」：下一個週五，今天剛好是週五就算下週（和 nl/ 一致）。
const nextWeekday = (today, w) => addDays(today, ((w - weekday(today) + 7) % 7) || 7);
const inWeek = (today, shift, w) => addDays(weekStart(today), shift * 7 + w - 1);

// 每條規則：[正規表示式, (m, today) → 日期 | { date, fuzzy, unit } | null]。寫在前面的優先，長的在前。
const RULES = [
  [/(?:民国)?(\d{2,4})\s*[年]\s*(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?/g, (m) => ymd(fullYear(+m[1]), +m[2], +m[3])],
  [/([〇零一二三四五六七八九]{4}|民国[一二三四五六七八九十百]{1,5})年([一二三四五六七八九十]{1,3})月([一二三四五六七八九十]{1,3})[日号]?/g, (m) => ymd(fullYear(toNumber(m[1].replace('民国', ''))), toNumber(m[2]), toNumber(m[3]))],
  [/(?:^|[^\d./-])((?:19|20)\d{2})([-/.])(\d{1,2})\2(\d{1,2})(?![\d/-])/g, (m) => ymd(+m[1], +m[3], +m[4]), 1],
  [/(?:^|[^\d./-])(1\d{2})([-/.])(\d{1,2})\2(\d{1,2})(?![\d/-])/g, (m) => ymd(+m[1] + 1911, +m[3], +m[4]), 1],
  [/(?:^|[^\d./-])(\d{1,2})\/(\d{1,2})\/((?:20)?\d{2})(?![\d/])/g, (m) => ymd(fullYear(+m[3]), +m[1], +m[2]) || ymd(fullYear(+m[3]), +m[2], +m[1]), 1],
  [new RegExp(`(?:(下个?|这个?|本|明年)\\s*)?${N}\\s*月\\s*${N}\\s*[日号]?(?![个份点\\d])`, 'g'), (m, today) => { const d = nearestYear(toNumber(m[2]), toNumber(m[3]), today); return m[1] === '明年' ? ymd(+today.slice(0, 4) + 1, toNumber(m[2]), toNumber(m[3])) : d; }],
  [new RegExp(`\\b${EN_MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d{2}))?(?![\\d:%])`, 'g'), (m, today) => enDate(m[1], m[2], m[3], today)],
  [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${EN_MONTH}(?:,?\\s+(20\\d{2}))?(?![a-z\\d])`, 'g'), (m, today) => enDate(m[2], m[1], m[3], today)],
  [/(?:^|[^\d./:-]|(?:^|\D):)(\d{1,2})\/(\d{1,2})(?![\d/%])/g, (m, today, rest) => (FRACTION_AFTER.test(rest) || (+m[1] === 1 && +m[2] < 10 && /^\s*(?:量|体积|路程)/.test(rest)) ? null : nearestYear(+m[1], +m[2], today)), 1],
  [/(大后天|大前天|今天|今日|今晚|今早|今夜|明天|明日|明晚|明早|后天|昨天|昨日|昨晚|前天)/g, (m, today) => addDays(today, REL[m[1]])],
  [/\b(today|tonight|tomorrow|tmr|yesterday|eod)\b/g, (m, today) => addDays(today, EN_REL[m[1]])],
  [/(下下|下|这|本|上)?个?(?:周|星期|礼拜)([一二三四五六日天1-7])(?![\d个年末])/g, (m, today) => (m[1] ? inWeek(today, { 下下: 2, 下: 1, 这: 0, 本: 0, 上: -1 }[m[1]], WEEK_CN[m[2]]) : nextWeekday(today, WEEK_CN[m[2]]))],
  [/(再来|来|今)?周?の?([月火水木金土日])曜日?/g, (m, today) => (m[1] ? inWeek(today, { 再来: 2, 来: 1, 今: 0 }[m[1]], WEEK_JA[m[2]]) : nextWeekday(today, WEEK_JA[m[2]]))],
  [new RegExp(`\\b(next|this|coming)\\s+${EN_WEEKDAY}\\b`, 'g'), (m, today) => { const w = enWeekday(m[2]); return m[1] === 'next' ? inWeek(today, 1, w) : nextWeekday(addDays(today, -1), w); }],
  [new RegExp(`\\b${EN_WEEKDAY}\\b(?!\\s*(?:is|are|was)\\b)`, 'g'), (m, today) => (/^(?:sat|sun|wed|mar)$/.test(m[1]) && !m[1].endsWith('day') ? null : nextWeekday(today, enWeekday(m[1])))],
  [/(下下|下|这|本)?个?(?:周末|周|星期|礼拜)末/g, (m, today) => fuzzy(inWeek(today, { 下下: 2, 下: 1 }[m[1]] || 0, 6), 'weekend')],
  [/(下下|下|这|本)个?(?:周末|礼拜末)/g, (m, today) => fuzzy(inWeek(today, { 下下: 2, 下: 1 }[m[1]] || 0, 6), 'weekend')],
  [/周末/g, (m, today) => fuzzy(inWeek(today, weekday(today) === 7 ? 1 : 0, 6), 'weekend')],
  [/\bthis weekend\b|\b(?:the )?weekend\b/g, (m, today) => fuzzy(inWeek(today, 0, 6), 'weekend')],
  [/(下个?|这个?|本)?月(底|初|中)/g, (m, today) => monthPart(m[1] && m[1][0] === '下' ? 1 : 0, m[2], today, !!m[1])],
  [/\bend of (?:the |this )?(month|week|year)\b|\beow\b/g, (m, today) => (m[1] === 'month' ? endOfMonth(+today.slice(0, 4), +today.slice(5, 7)) : m[1] === 'year' ? today.slice(0, 4) + '-12-31' : inWeek(today, 0, 5))],
  [/(去年|明年|今年)?的?(跨年夜|跨年(?=[那当晚])|平安夜|圣诞节|耶诞节|元旦|(?:西洋)?情人节|儿童节|劳动节|母亲节|父亲节|国庆日|双十节|万圣节)/g, (m, today) => holiday(m[2], m[1], today)],
  [/(明|今)?年底(?!薪)/g, (m, today) => `${+today.slice(0, 4) + (m[1] === '明' ? 1 : 0)}-12-31`],
  [new RegExp(`(?:^|[^\\d月第])${N}\\s*号(?!码|楼|线|室|出口|馆|店|桌|机|柜|门|窗|仓|车(?!站)|公车|公路|牌|房|床|位|座|井|厅|院|字|球|电池|选手|候选|病房|教室|摊)`, 'g'), (m, today) => dayOfMonth(toNumber(m[1]), today), 1],
  [new RegExp(`${CN}\\s*(天|日|周|星期|个星期|礼拜|个礼拜|个月|年)(?:之|以)?(后|内)`, 'g'), (m, today) => later(toNumber(m[1]), m[2], today)],
  [/\b(?:in|within)\s+(\d{1,3}|a|an|one|two|three)\s+(day|week|month)s?\b/g, (m, today) => later({ a: 1, an: 1, one: 1, two: 2, three: 3 }[m[1]] || +m[1], { day: '天', week: '周', month: '个月' }[m[2]], today)],
  [/(下下|下|这|本)个?(?:周|星期|礼拜)(?![一二三四五六日天末\d报会刊])/g, (m, today) => fuzzy(inWeek(today, { 下下: 2, 下: 1 }[m[1]] || 0, 5), 'week')],
  [/(下|这|本)个?月(?![底初中\d报刊])/g, (m, today) => fuzzy(monthPart(m[1] === '下' ? 1 : 0, '底', today, true), 'month')]
];
// 國曆日期固定的節日；農曆的（除夕、端午、中秋）交給 nl/ 和行事曆
const HOLIDAY = { 跨年夜: [12, 31], 跨年: [12, 31], 平安夜: [12, 24], 圣诞节: [12, 25], 耶诞节: [12, 25], 元旦: [1, 1], 情人节: [2, 14], 西洋情人节: [2, 14], 儿童节: [4, 4], 劳动节: [5, 1], 父亲节: [8, 8], 国庆日: [10, 10], 双十节: [10, 10], 万圣节: [10, 31] };
function holiday(name, which, today) {
  const year = +today.slice(0, 4) + ({ 去年: -1, 明年: 1 }[which] || 0), on = (y) => { if (HOLIDAY[name]) return makeDate(y, ...HOLIDAY[name]); const may = makeDate(y, 5, 1); return addDays(may, (7 - weekday(may)) % 7 + 7); }; // 母親節是五月第二個週日
  const date = on(year);
  return !which && date < today ? on(year + 1) : date;
}
const fuzzy = (date, unit) => date && { date, fuzzy: true, unit };
const ymd = (y, m, d) => (y ? makeDate(y, m, d) : null);
const enWeekday = (s) => EN_DAY.indexOf(s.slice(0, 3)) + 1;
function enDate(name, day, year, today) {
  const m = MONTHS.indexOf(name.slice(0, 3)) + 1;
  return year ? makeDate(+year, m, +day) : nearestYear(m, +day, today);
}
function monthPart(shift, part, today, named) {
  const first = addMonths(today.slice(0, 8) + '01', shift), [y, m] = first.split('-').map(Number);
  if (part === '底') return endOfMonth(y, m);
  const day = part === '中' ? 15 : 1, date = makeDate(y, m, day);
  return !named && date < today ? addMonths(date, 1) : date; // 已經過了就是下個月的
}
function dayOfMonth(d, today) {
  if (!d || d > 31) return null;
  for (let i = 0; i < 3; i++) { const [y, m] = addMonths(today.slice(0, 8) + '01', i).split('-').map(Number), date = makeDate(y, m, d); if (date && date >= today) return date; }
  return null;
}
function later(n, unit, today) {
  if (!n) return null;
  if (/月$/.test(unit)) return addMonths(today, n);
  return unit === '年' ? addMonths(today, n * 12) : addDays(today, n * (/周|星期|礼拜/.test(unit) ? 7 : 1));
}

const HOUR = '(\\d{1,2}|[一二两三四五六七八九十]{1,3})';
const CLOCK = new RegExp(`^\\s*[(（]?[一二三四五六日]?[)）]?\\s*(凌晨|清晨|早上|早晨|上午|中午|下午|傍晚|晚上|半夜|晚)?\\s*(?:${HOUR}\\s*[点时](?!数|间|候|代)\\s*(半|一刻|三刻|\\d{1,2}分?|[一二三四五六七八九十]{1,3}分)?|(\\d{1,2}):(\\d{2}))`);
const EN_CLOCK = /^\s*(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.?|p\.m\.?)(?![a-z])/;

// 從 f（已折疊）的開頭認時刻 → { time:'15:00', length } | null。「晚上」會影響十二小時制的換算。
export function readClock(f, evening = false) {
  let m = EN_CLOCK.exec(f);
  if (m) { const h = (+m[1] % 12) + (m[3][0] === 'p' ? 12 : 0); return +m[1] > 12 ? null : { time: `${p2(h)}:${m[2] || '00'}`, length: m[0].length }; }
  if (!(m = CLOCK.exec(f))) return null;
  let h = m[2] ? toNumber(m[2]) : +m[4];
  const min = m[2] ? ({ 半: 30, 一刻: 15, 三刻: 45 }[m[3]] ?? (m[3] ? toNumber(m[3].replace('分', '')) : 0)) : +m[5], part = m[1] || (evening ? '晚上' : '');
  if (h == null || h > 24 || min > 59) return null;
  if (h < 12 && (/下午|傍晚|晚/.test(part) || (part === '中午' && h < 5))) h += 12;
  if (h === 12 && /半夜|凌晨/.test(part)) h = 0;
  return { time: `${p2(h % 24)}:${p2(min)}`, length: m[0].length };
}

// → [{ from, to, text, date, time?, fuzzy?, unit? }]，依出現順序、不重疊。fuzzy＝只說到「下週」「週末」，date 是那段期間的合理期限。
export function findDates(text, now) {
  const src = String(text ?? ''), f = fold(src), today = localDate(now), hits = [];
  RULES.forEach(([re, get, lead], rank) => {
    for (const m of f.matchAll(re)) {
      const skip = lead ? m[0].length - m[0].replace(/^(?:\D:|[^\d一二三四五六七八九十])/, '').length : 0, from = m.index + skip, to = m.index + m[0].length;
      const before = f.slice(Math.max(0, from - 6), from);
      if (REPEATED.test(before) || (/号$/.test(m[0]) && ADDRESS.test(before))) continue;
      const got = get(m, today, f.slice(to));
      if (got) hits.push({ from, to, rank, ...(typeof got === 'string' ? { date: got } : got) });
    }
  });
  hits.sort((a, b) => a.from - b.from || b.to - a.to || a.rank - b.rank);
  const out = [];
  for (const { rank, ...h } of hits) {
    const last = out[out.length - 1];
    if (last && h.from < last.to) { if (h.to - h.from > last.to - last.from && h.to > last.to) out.pop(); else continue; }
    const clock = readClock(f.slice(h.to), /晚|夜/.test(f.slice(h.from, h.to)));
    if (clock) { h.time = clock.time; h.to += clock.length; }
    out.push({ ...h, text: src.slice(h.from, h.to) });
  }
  return out;
}
