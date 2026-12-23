// 重複：把「每週三」「隔週二」「每月第二個週三」「每年農曆八月十五」讀成 DEV.md 的重複規則，並推算第一次是哪天。
// 詞塊：{ t:'repeat', rule, … }，其中 need＝還要問清楚的事（'weekday' 每週哪天、'times' 一天幾點、'finer' 比一天還密、'date' 不知道哪天）
import { festivalDate, toLunar } from '../cal/lunar.mjs';
import { Y, R, at, dict } from './fold.mjs';
import { N, num } from './number.mjs';
import { addDays, weekday, ymd, shiftMonth, daysInMonth, isDate } from './env.mjs';
import { WK, readWeekdays, digitBelongsNext, readLunar, nextLunar, enNumber, enWeekday, enMonth } from './dates.mjs';

const token = (i, to, rule, more) => ({ t: 'repeat', from: i, to, rule, ...more });
export const makeRule = (freq, interval = 1, more = {}) => ({ freq, interval, ...more, until: null, count: null });
export const WORKDAYS = [1, 2, 3, 4, 5];
const weekly = (days, interval = 1) => makeRule('weekly', interval, days?.length ? { byWeekday: days } : {});

// ---- 每天、平日、週末 ----
const DAILY = Y`(?:每(?:一?個)?(?:天|日)|天天|每(?=早上|晚上|早|晚|清晨|傍晚|中午|下午|上午|凌晨))(?!新聞|日記|練習本)`, WORKDAY = Y`(?:每個?|每逢)?(?:工作日|上班日|平日|平常日|週間)(?:每天)?(?![票價限])|every\s+(?:week|work)day\b|on weekdays\b|weekdays\b`, WEEKENDS = Y`(?:每個?|每逢|每到)${WK}末|every weekend\b|on weekends\b`;
const EVERY_N_DAYS = Y`每隔(${N})[天日]|每(${N})[天日](?:一次)?|(${N})[天日]一次`, GAP_DAY = Y`隔天(?=一次)一次|隔日(?=一次)一次`;
function readDaily(s, i) {
  let m = at(WORKDAY, s, i);
  if (m) return token(i, i + m[0].length, weekly(WORKDAYS));
  m = at(WEEKENDS, s, i);
  if (m) return token(i, i + m[0].length, weekly([6, 7]));
  m = at(EVERY_N_DAYS, s, i);
  if (m) {
    const n = m[1] ? num(m[1]) + 1 : num(m[2] ?? m[3]);
    // 「每隔兩天」有人當兩天一次、有人當中間空兩天：照字面算，並問一下
    return token(i, i + m[0].length, makeRule('daily', n), m[1] && n > 2 ? { need: 'gap' } : null);
  }
  m = at(GAP_DAY, s, i);
  if (m) return token(i, i + m[0].length, makeRule('daily', 2));
  m = at(DAILY, s, i);
  return m && token(i, i + m[0].length, makeRule('daily'));
}

// ---- 每週 ----
const WEEK_HEAD = Y`(?:每逢|每到|每|逢)(隔)?(?:(${N})個?|個)?${WK}|隔(?:(${N})個?)?${WK}|(?:單|雙)週|(${N})個?${WK}(?=${N}次|[\u4e00-\u9fff]{1,4}[兩二三四五六七]次)`, TIMES = Y`(${N})[次回](?!元)`, OF_WEEK = Y`(?:的|裡的?)?${WK}(?=[一二三四五六日天])`;
const IS_GAP = R`隔`, IS_DOUBLE = R`^雙`;
function readWeekly(s, i) {
  const m = at(WEEK_HEAD, s, i);
  if (!m) return null;
  const gap = IS_GAP.test(m[0]), n = num(m[2] ?? m[3] ?? m[4] ?? '1'), interval = gap ? n + 1 : IS_DOUBLE.test(m[0]) ? 2 : n;
  let end = i + m[0].length;
  const times = at(TIMES, s, end);
  if (times) {
    const count = num(times[1]);
    return token(i, end + times[0].length, weekly(null, interval), count > 1 ? { need: 'weekday', times: count } : null);
  }
  const of = at(OF_WEEK, s, end), list = of || !digitBelongsNext(s, end) ? readWeekdays(s, of ? end + of[0].length : end, { bare: true }) : null;
  if (list) end = list.to;
  return token(i, end, weekly(list?.days, interval), list ? null : { need: 'weekday', weak: true });
}

// ---- 每月 ----
const MONTH_HEAD = Y`(?:每逢|每到|每)(隔)?(?:(${N})個|(?:一?個)?)月份?|隔月|隔(${N})個月|(${N})個月(?=${N}次)`, HALF_MONTH = Y`每半個月(?:一次)?|半個月一次`;
const NTH = Y`的?第(${N})(?:[、和跟及]第?(${N}))?個?${WK}([一二三四五六日天])`, LAST_WEEKDAY = Y`的?(?:最後一|倒數第一)個?${WK}([一二三四五六日天])`, NTH_WORKDAY = Y`的?(?:第(${N})|(最後一|倒數第一))個?(?:工作日|上班日)`;
const LAST_DAY = Y`的?月?(?:最後一[天日]|底|末|尾)`, FROM_END = Y`的?倒數第?(${N})[天日]`, FIRST_DAY = Y`的?月?(?:第一天|初(?![一二三四五六七八九十]))`, MID = Y`的?月?中(?!午)`;
const DAY_LIST = Y`的?(${N})\s?([號日])?`, DAY_MORE = Y`\s?(?:[、,/]|和|跟|及|與)?\s?(${N})\s?([號日])?(?![點時:個天次人月/]|[一二三四五六七八九十\d])`;
const monthly = (interval, more) => makeRule('monthly', interval, more);

// 每月 15 號、每月 1、15 號、每月 1 號和 15 號
function readMonthDays(s, j) {
  const m = at(DAY_LIST, s, j);
  if (!m || num(m[1]) < 1 || num(m[1]) > 31) return null;
  const days = [num(m[1])];
  let to = j + m[0].length, marked = !!m[2];
  for (let more; (more = at(DAY_MORE, s, to)); to += more[0].length) {
    const n = num(more[1]);
    if (n < 1 || n > 31 || days.includes(n)) break;
    days.push(n); marked = !!more[2];
    if (!more[2] && !at(DAY_MORE, s, to + more[0].length)) break;
  }
  return marked ? { days: days.sort((a, b) => a - b), to } : null;
}
function readMonthly(s, i) {
  let m = at(HALF_MONTH, s, i);
  if (m) return token(i, i + m[0].length, weekly(null, 2));
  m = at(MONTH_HEAD, s, i);
  if (!m) return null;
  const n = num(m[2] ?? m[3] ?? m[4] ?? '1'), interval = IS_GAP.test(m[0]) ? n + 1 : n, end = i + m[0].length;
  const done = (hit, more, extra) => token(i, end + hit[0].length, monthly(interval, more), extra);
  if ((m = at(NTH, s, end))) return done(m, { byWeekday: [WD(m[3])], bySetPos: [num(m[1]), ...(m[2] ? [num(m[2])] : [])] });
  if ((m = at(LAST_WEEKDAY, s, end))) return done(m, { byWeekday: [WD(m[1])], bySetPos: [-1] });
  if ((m = at(NTH_WORKDAY, s, end))) return done(m, { byWeekday: WORKDAYS, bySetPos: [m[1] ? num(m[1]) : -1] });
  if ((m = at(LAST_DAY, s, end))) return done(m, { byMonthDay: [-1] });
  if ((m = at(FROM_END, s, end))) return done(m, { byMonthDay: [-num(m[1])] });
  if ((m = at(FIRST_DAY, s, end))) return done(m, { byMonthDay: [1] });
  if ((m = at(MID, s, end))) return done(m, { byMonthDay: [15] });
  const list = readMonthDays(s, end);
  // 不是每個月都有 29–31 號：照字面設，另外問要不要改成月底
  if (list) return token(i, list.to, monthly(interval, { byMonthDay: list.days }), list.days.some((d) => d > 28) ? { need: 'monthEnd' } : null);
  m = at(TIMES, s, end);
  return m && num(m[1]) > 1 ? done(m, {}, { need: 'monthday' }) : token(i, end + (m ? m[0].length : 0), monthly(interval), { weak: true });
}
const WD = (c) => dictWD[c];
const dictWD = dict({ 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7 });

const QUARTER = Y`每(?:一?個)?季(?:度)?(初|第一天|末|底|最後一天)?(?:一次)?`, HALF_YEAR = Y`每半年(?:一次)?|半年一次`, IS_FIRST = R`初|第一天`;
function readSeason(s, i) {
  let m = at(HALF_YEAR, s, i);
  if (m) return token(i, i + m[0].length, monthly(6));
  m = at(QUARTER, s, i);
  if (!m) return null;
  const first = m[1] && IS_FIRST.test(m[1]);
  return token(i, i + m[0].length, monthly(3, m[1] ? { byMonth: first ? [1, 4, 7, 10] : [3, 6, 9, 12], byMonthDay: [first ? 1 : -1] } : {}), m[1] ? null : { weak: true });
}

// ---- 每年 ----
const YEAR_HEAD = Y`(?:每(隔)?(?:(${N})個?|一)?年的?|隔年|(${N})年一次)(?:\s(?=[\d一二三四五六七八九十]))?`, MONTH_DAY = Y`(${N})\s?月\s?(${N})\s?[號日]?|(\d{1,2})/(\d{1,2})(?!\d)`, YEAR_NTH = Y`(${N})月的?(?:第(${N})|(最後一))個?${WK}([一二三四五六日天])`, YEAR_MONTH = Y`(${N})月份?(?![的號])`;
const YEAR_FEST = Y`春節|農曆新年|過年|除夕夜?|小年夜|元宵節?|清明節?|端午節?|七夕(?:情人節)?|中元節?|中秋節?|重陽節?|冬至|元旦|白色情人節|情人節|婦女節|植樹節|兒童節|勞動節|母親節|父親節|教師節|國慶日?|雙十節|光復節|萬聖節|感恩節|平安夜|聖誕節?|耶誕節?|跨年夜?|復活節`;

/** 節日 → 每年重複的規則。固定日期、第幾個星期幾、農曆三種都能寫；節氣（清明、冬至）每年差一天，寫不出來回 null。 */
export function festivalRule(name, env) {
  const dates = [0, 1, 2, 3, 4, 5, 6].map((k) => festivalDate(name, env.y + k)).filter(Boolean);
  if (dates.length < 5) return null;
  const all = (key) => new Set(dates.map(key)).size === 1, month = +dates[0].slice(5, 7), day = +dates[0].slice(8);
  if (all((d) => d.slice(5))) return makeRule('yearly', 1, { byMonth: [month], byMonthDay: [day] });
  const lunar = dates.map(toLunar);
  if (lunar.every((l) => l && l.month === lunar[0].month && !l.leap && l.day === lunar[0].day)) return makeRule('lunar-yearly', 1, { lunar: { month: lunar[0].month, day: lunar[0].day, leap: false } });
  // 除夕是臘月最後一天，有時廿九有時三十：規則裡寫三十，小月會自動用廿九
  if (lunar.every((l) => l?.day === l?.monthDays && l.month === lunar[0].month)) return makeRule('lunar-yearly', 1, { lunar: { month: lunar[0].month, day: 30, leap: false } });
  const nth = (d) => Math.ceil(+d.slice(8) / 7);
  return all((d) => d.slice(5, 7)) && all(weekday) && all(nth) ? makeRule('yearly', 1, { byMonth: [month], byWeekday: [weekday(dates[0])], bySetPos: [nth(dates[0])] }) : null;
}
function readYearly(s, i, env) {
  let m = at(YEAR_HEAD, s, i);
  if (!m) return null;
  const n = num(m[2] ?? m[3] ?? '1'), interval = IS_GAP.test(m[0]) ? n + 1 : n, end = i + m[0].length, lunar = readLunar(s, end, env);
  if (lunar?.date) return token(i, lunar.to, makeRule('lunar-yearly', interval, { lunar: lunar.lunar }));
  m = at(YEAR_NTH, s, end);
  if (m) return token(i, end + m[0].length, makeRule('yearly', interval, { byMonth: [num(m[1])], byWeekday: [WD(m[4])], bySetPos: [m[2] ? num(m[2]) : -1] }));
  m = at(MONTH_DAY, s, end);
  if (m && num(m[1] ?? m[3]) <= 12) return token(i, end + m[0].length, makeRule('yearly', interval, { byMonth: [num(m[1] ?? m[3])], byMonthDay: [num(m[2] ?? m[4])] }));
  m = at(YEAR_FEST, s, end);
  const rule = m && festivalRule(m[0], env);
  // 節日的名字留在標題裡（每年母親節訂花）
  if (rule) return token(i, end, { ...rule, interval }, { fest: m[0] });
  m = at(YEAR_MONTH, s, end);
  if (m && num(m[1]) >= 1 && num(m[1]) <= 12) return token(i, end + m[0].length, makeRule('yearly', interval, { byMonth: [num(m[1])] }), { need: 'date' });
  return token(i, end, makeRule('yearly', interval), { need: 'date' });
}

// ---- 比一天還密 ----
const FINER = Y`每(?:隔)?(?:(${N}|半|\d{3})個?|一?個)?(小時|鐘頭|分鐘|刻鐘)|every\s+(\d{1,3})?\s*(hour|minute)s?\b`;
function readFiner(s, i) {
  const m = at(FINER, s, i);
  if (!m) return null;
  const hour = /[时头]|hour/.test(m[2] ?? m[4]), n = num(m[1] ?? m[3] ?? '1');
  return token(i, i + m[0].length, null, { need: 'finer', minutes: Math.round(n * (hour ? 60 : m[2]?.length === 2 && m[2][0] === '刻' ? 15 : 1)) });
}

// ---- 英文 ----
const EN_DAYS = '((?:mon(?!th)|tue|wed|thu|fri|sat|sun)[a-z]*(?:\\s*(?:,|and|&)+\\s*(?:mon(?!th)|tue|wed|thu|fri|sat|sun)[a-z]*)*)', EN_MONTH_DAY = /(?:on\s+)?the\s+(\d{1,2})(?:st|nd|rd|th)\s+(?:day\s+)?of\s+(?:every|each|the)\s+month\b/y;
const EN_WEEKLY = new RegExp(`(?:every|each)\\s+(?:(other|second|\\d)\\s+)?${EN_DAYS}\\b|(?:on\\s+)?(?=[a-z]+days\\b)${EN_DAYS}\\b|(?:weekly|every\\s+(?:(\\d|other)\\s+)?weeks?|biweekly)(?:\\s+on\\s+${EN_DAYS}\\b)?`, 'y');
const EN_NTH = /(?:on\s+)?(?:every|each|the)\s+(first|second|third|fourth|last|1st|2nd|3rd|4th)\s+(mon|tue|wed|thu|fri|sat|sun)[a-z]*\s+(?:of\s+)?(?:the|each|every)\s+month\b/y, NTH_EN = { first: 1, second: 2, third: 3, fourth: 4, last: -1, '1st': 1, '2nd': 2, '3rd': 3, '4th': 4 };
const EN_OTHER = /(daily|every ?day|each day)\b|every\s+(\d+|other)\s+days?\b|(?=every\s+(?:morning|afternoon|evening|night)\b)every\s+|(monthly|every month)(?:\s+on\s+the\s+(\d{1,2})(?:st|nd|rd|th)?)?\b|(yearly|annually|every year)(?:\s+on\s+([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?)?\b/y;
function readEnglish(s, i) {
  if (/[a-z]/.test(s[i - 1] ?? '')) return null;
  let m = at(EN_MONTH_DAY, s, i);
  if (m && +m[1] >= 1 && +m[1] <= 31) return token(i, i + m[0].length, monthly(1, { byMonthDay: [+m[1]] }), +m[1] > 28 ? { need: 'monthEnd' } : null);
  m = at(EN_NTH, s, i);
  if (m) return token(i, i + m[0].length, monthly(1, { byWeekday: [enWeekday(m[2])], bySetPos: [NTH_EN[m[1]]] }));
  m = at(EN_WEEKLY, s, i);
  // 「Weekly sync every Monday」：後面講得更清楚，前面的 weekly 是名字
  if (m && /^weekly\s+[a-z\d]/.test(s.slice(i)) && !m[5] && /\s(?:every|each)\s/.test(s.slice(i))) return null;
  if (m) {
    const step = m[1] ?? m[4], names = m[2] ?? m[3] ?? m[5], days = names ? [...new Set(names.split(/[^a-z]+/).filter((w) => w !== 'and' && w).map(enWeekday))].sort() : null;
    return token(i, i + m[0].length, weekly(days, step ? (+step || 2) : m[0].startsWith('biweekly') ? 2 : 1), days ? null : { need: 'weekday', weak: true });
  }
  m = at(EN_OTHER, s, i);
  if (!m) return null;
  const to = i + m[0].length;
  if (m[3]) return token(i, to, monthly(1, m[4] ? { byMonthDay: [+m[4]] } : {}), m[4] ? null : { weak: true });
  if (m[5]) return token(i, to, makeRule('yearly', 1, m[6] && enMonth(m[6]) ? { byMonth: [enMonth(m[6])], byMonthDay: [+m[7]] } : {}), m[6] ? null : { need: 'date' });
  return token(i, to, makeRule('daily', m[2] ? +m[2] || 2 : 1));
}

const READERS = [readFiner, readDaily, readWeekly, readMonthly, readSeason, readYearly];
/** 從 s[i] 讀一個重複詞塊。 */
export function readRepeat(s, i, env) {
  if (/[a-z]/.test(s[i])) return readDaily(s, i) ?? readFiner(s, i) ?? readEnglish(s, i);
  for (const read of READERS) { const tok = read(s, i, env); if (tok) return tok; }
  return null;
}

// ---- 次數、期間 ----
const COUNT = Y`(?:一共|總共|共計|共|重複|連上|上滿|上|做滿|做)(${N}|\d{3})\s?[次堂回場節]|for\s+(\d{1,3})\s+times\b|(\d{1,3}) times\b`, STREAK = Y`(?:連續|接連|連)(?:[上做吃跑練寫讀])?(${N}|\d{3})個?(天|晚|週|星期|禮拜|月|年)`, PERIOD = Y`(?:持續|為期|維持|一共|總共|共)(${N}|\d{3}|半)個?(天|週|星期|禮拜|月|年)|for\s+(\d{1,3}|a|an|one|two|three|four|five|six)\s+(day|week|month|year)s?\b`;
const NEXT_DAYS = Y`(?:接下來|未來|往後|今後)的?(${N})個?(天|週|星期|禮拜|月)|(?:the\s+)?next\s+(\d{1,2}|two|three|four|five|six|seven)\s+(day|week|month)s\b`;
const unitOf = (w) => ({ 天: 'day', 晚: 'day', 月: 'month', 年: 'year', day: 'day', week: 'week', month: 'month', year: 'year' }[w] ?? 'week');
/** 共 10 次、連續三天、持續兩個月、接下來五天。 */
export function readTimes(s, i) {
  if (/[a-z]/.test(s[i]) && /[a-z]/.test(s[i - 1] ?? '')) return null;
  let m = at(COUNT, s, i);
  if (m) return { t: 'count', from: i, to: i + m[0].length, n: num(m[1] ?? m[2] ?? m[3]) };
  m = at(STREAK, s, i);
  if (m) return { t: 'streak', from: i, to: i + m[0].length, n: num(m[1]), unit: unitOf(m[2]) };
  m = at(PERIOD, s, i);
  if (m) return { t: 'period', from: i, to: i + m[0].length, n: m[1] ? num(m[1]) : enNumber(m[3]), unit: unitOf(m[2] ?? m[4]) };
  m = at(NEXT_DAYS, s, i);
  return m && { t: 'period', from: i, to: i + m[0].length, n: m[1] ? num(m[1]) : enNumber(m[3]), unit: unitOf(m[2] ?? m[4]), ahead: true };
}

// ---- 第一次是哪天 ----
function daysOfMonth(rule, y, m, fallback) {
  const total = daysInMonth(y, m), all = Array.from({ length: total }, (_, k) => ymd(y, m, k + 1));
  if (rule.byMonth?.length && !rule.byMonth.includes(m)) return [];
  if (rule.byWeekday?.length) {
    const hits = all.filter((d) => rule.byWeekday.includes(weekday(d)));
    return rule.bySetPos?.length ? rule.bySetPos.map((p) => hits.at(p > 0 ? p - 1 : p)).filter(Boolean).sort() : hits;
  }
  const days = rule.byMonthDay?.length ? rule.byMonthDay : [fallback];
  return days.map((d) => (d > 0 ? all[d - 1] : all.at(d))).filter(Boolean).sort();
}
/** 規則從 from（含）開始的第一次；永遠不會發生回 null。 */
export function firstDate(rule, from, env) {
  if (!rule || !isDate(from)) return null;
  if (rule.freq === 'daily') return from;
  if (rule.freq === 'weekly') { let d = from; while (rule.byWeekday?.length && !rule.byWeekday.includes(weekday(d))) d = addDays(d, 1); return d; }
  if (rule.freq === 'lunar-yearly') return rule.lunar.day === 30 ? nextLunar(rule.lunar, env, from) ?? nextLunar({ ...rule.lunar, day: 29 }, env, from) : nextLunar(rule.lunar, env, from);
  for (let k = 0; k < 120; k++) {
    const { y, m } = shiftMonth(+from.slice(0, 4), +from.slice(5, 7), k), hit = daysOfMonth(rule, y, m, +from.slice(8)).find((d) => d >= from);
    if (hit) return hit;
  }
  return null;
}
/** 規則在 [a, b] 之間會發生的日子（給「除了下週」換成例外日期用），最多看一年。 */
export function datesBetween(rule, start, a, b, env) {
  const out = [];
  for (let d = firstDate(rule, a > start ? a : start, env), n = 0; d && d <= b && n < 366; d = firstDate(rule, addDays(d, 1), env), n++) out.push(d);
  return out;
}
