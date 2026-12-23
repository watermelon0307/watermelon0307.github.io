// 排程文字（cron）：「分 時 日 月 週」五欄標準寫法，加上常用的每月最後一天（L）、第幾個星期幾（1#2、5L）和 @daily 這類簡寫。
//
//   describeCron('0 7 * * 1-5')                                            → '每個平日 07:00'
//   nextRuns('0 7 * * 1-5', { from:'2026-12-24T09:00:00+08:00', tz:'Asia/Taipei', count:2 })
//                                                                          → ['2026-12-25T07:00:00+08:00', '2026-12-28T07:00:00+08:00']
//   buildCron({ kind:'weekly', days:[1, 3, 5], time:'07:30' })             → '30 7 * * 1,3,5'
import { dict } from './dict.mjs';
import { DAY_MS, daysInMonth, fromInstant, instantToISO, offsetAt, parseISO, resolveLocal } from './dates.mjs';

const MONTH_NAMES = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' '), DAY_NAMES = 'SUN MON TUE WED THU FRI SAT'.split(' ');
const FIELDS = [
  { key: 'minute', name: '分', min: 0, max: 59 }, { key: 'hour', name: '時', min: 0, max: 23 }, { key: 'day', name: '日', min: 1, max: 31 },
  { key: 'month', name: '月', min: 1, max: 12, words: MONTH_NAMES }, { key: 'weekday', name: '週', min: 0, max: 7, words: DAY_NAMES }
];
const SHORTCUTS = dict({ '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' });
const WEEK = ['', '一', '二', '三', '四', '五', '六', '日'], pad = (n) => String(n).padStart(2, '0');

/** 寫法有錯：message 是白話，field 是哪一欄（分時日月週），pos、end 是第幾個字。 */
export class CronError extends Error {
  constructor(message, { field = null, pos = 0, end = 0 } = {}) { super(message); this.name = 'CronError'; this.field = field; this.pos = pos; this.end = end; }
}

// ── 讀 ──────────────────────────────────────────────────────
/**
 * → { text, minutes, hours, days, months, weekdays（1＝週一…7＝週日）, lastDay, nth:[{ weekday, n }], anyDay, anyWeekday, raw:[五欄] }。
 * n 是第幾個，-1 是最後一個。寫法有錯丟 CronError。
 */
export function parseCron(str) {
  const src = String(str ?? '').trim(), text = SHORTCUTS[src.toLowerCase()] || src;
  if (!text) throw new CronError('排程是空的。五個欄位依序是：分、時、日、月、週，例如「0 7 * * *」是每天早上七點。');
  if (text[0] === '@') throw new CronError(`沒有「${text}」這個簡寫。可以用 @hourly、@daily、@weekly、@monthly、@yearly。`, { end: src.length });
  const parts = [...text.matchAll(/\S+/g)];
  if (parts.length !== 5) throw new CronError(`要有五個欄位（分、時、日、月、週），現在有 ${parts.length} 個。${parts.length === 6 ? '六個欄位的寫法多了「秒」，把第一個拿掉就可以。' : ''}`, { end: src.length });
  const read = parts.map((p, i) => readField(p[0], FIELDS[i], p.index)), [minute, hour, day, month, weekday] = read;
  return {
    text: parts.map((p) => p[0]).join(' '), raw: parts.map((p) => p[0]), minutes: minute.list, hours: hour.list, days: day.list, months: month.list,
    weekdays: [...new Set(weekday.list.map((d) => d % 7 || 7))].sort((a, b) => a - b), lastDay: day.last, nth: weekday.nth, anyDay: day.any, anyWeekday: weekday.any,
    star: read.map((f) => f.star) // 開頭是 * 的欄位：影響日和週要同時成立還是擇一，也影響夏令時間怎麼處理
  };
}

function readField(text, field, pos) {
  const out = new Set(), nth = [], fail = (message, part = text, at = 0) => new CronError(`${field.name}的欄位${message}`, { field: field.key, pos: pos + at, end: pos + at + part.length });
  let last = false, at = 0;
  for (const part of text.split(',')) {
    const start = at;
    at += part.length + 1;
    if (!part) throw fail('多了一個逗號。', ',', Math.max(0, start - 1));
    if (field.key === 'day' && /^L$/i.test(part)) { last = true; continue; }
    const special = field.key === 'weekday' && /^([0-7]|[a-z]{3})(?:#([1-5])|(L))$/i.exec(part);
    if (special) { nth.push({ weekday: valueOf(special[1], field, fail, part, start) % 7 || 7, n: special[3] ? -1 : +special[2] }); continue; }
    readRange(part, field, fail, start).forEach((n) => out.add(n));
  }
  const list = [...out].sort((a, b) => a - b), top = field.key === 'weekday' ? 6 : field.max;
  return { list, last, nth, star: /^[*?]/.test(text), any: !last && !nth.length && list.length >= top - field.min + 1 && (field.key !== 'weekday' || new Set(list.map((d) => d % 7)).size === 7) };
}
function valueOf(text, field, fail, part, at) {
  const i = field.words ? field.words.indexOf(text.toUpperCase()) : -1;
  if (i >= 0) return i + (field.key === 'month' ? 1 : 0);
  if (!/^\d+$/.test(text)) throw fail(`看不懂「${part}」。${field.words ? `可以寫數字，或 ${field.words[0]}、${field.words[1]} 這種縮寫。` : '可以寫數字、*、1-5、1,3,5 或 */10。'}`, part, at);
  const n = +text;
  if (n < field.min || n > field.max) throw fail(`只能是 ${field.min} 到 ${field.max}，現在寫了 ${n}。`, part, at);
  return n;
}
/** *、5、1-5、10-50/10、5/15（從 5 開始每 15）。尾巴比頭小就繞過去：FRI-MON、22-2。 */
function readRange(part, field, fail, at) {
  const [range, stepText, extra] = part.split('/'), step = stepText === undefined ? 1 : +stepText;
  if (extra !== undefined || (stepText !== undefined && !/^\d+$/.test(stepText)) || !step) throw fail(`「${part}」的 / 後面要是大於 0 的數字，例如 */5。`, part, at);
  const top = field.key === 'weekday' ? 6 : field.max, list = [];
  let from = field.min, to = top;
  if (range !== '*' && range !== '?') {
    const [a, b, more] = range.split('-');
    if (more !== undefined || a === '' || b === '') throw fail(`「${part}」的範圍要寫成「開始-結束」，例如 1-5。`, part, at);
    from = valueOf(a, field, fail, part, at);
    to = b !== undefined ? valueOf(b, field, fail, part, at) : stepText !== undefined ? top : from;
  }
  if (step > field.max) throw fail(`的間隔最多 ${field.max}，現在寫了 ${step}。`, part, at);
  const size = field.max - field.min + 1 - (field.key === 'weekday' ? 1 : 0), length = to >= from ? to - from : to - from + size;
  for (let i = 0; i <= length; i += step) list.push(from + i <= field.max ? from + i : from + i - size);
  return list;
}
const of = (c) => (typeof c === 'string' ? parseCron(c) : c);

// ── 說給人聽 ────────────────────────────────────────────────
const listText = (list, unit = '') => `${list.join('、')}${unit}`;
/** 等差數列而且頭尾剛好貼齊 → 間隔，不是就回 0。 */
const stepOf = (list) => { const d = list[1] - list[0]; return list.length > 1 && list.every((n, i) => !i || n - list[i - 1] === d) ? d : 0; };
const consecutive = (list) => list.length > 2 && stepOf(list) === 1;

/** '0 7 * * 1-5' → '每個平日 07:00'。寫法有錯丟 CronError。 */
export function describeCron(str) {
  const c = of(str), date = dateText(c), { text, times } = timeText(c);
  if (times) return `${date} ${text}`;
  return date === '每天' ? text.replace(/^，/, '') : `${date}，${text}`;
}
function dateText(c) {
  const months = c.months.length === 12 ? '' : consecutive(c.months) ? `${c.months[0]} 到 ${c.months.at(-1)} 月` : listText(c.months, ' 月');
  const days = c.anyDay ? '' : dayText(c), weekdays = c.anyWeekday ? '' : weekdayText(c);
  if (!days && !weekdays) return months ? `每年 ${months}的每一天` : '每天';
  const day = (/^\d/.test(days) ? ' ' : '') + days, both = c.star[2] || c.star[4];
  if (days && weekdays) return `${months ? `每年 ${months}的` : '每月'}${day}${both ? `，而且要是${weekdays.replace(/^每/, '')}` : `，以及${weekdays}`}`;
  if (days) return months ? `每年 ${months}${/^\d/.test(days) && c.months.length === 1 ? '' : '的'}${day}` : `每月${day}`;
  return months ? `每年 ${months}的${weekdays}` : weekdays;
}
function dayText(c) {
  const list = c.days, last = c.lastDay ? '最後一天' : '', step = stepOf(list);
  if (!list.length) return last;
  const text = step === 2 && list.length >= 15 ? (list[0] === 1 ? '單數日' : list[0] === 2 ? '雙數日' : `${list[0]} 日起每 2 天`) : consecutive(list) ? `${list[0]} 到 ${list.at(-1)} 日` : list.length > 8 && step ? `${list[0]} 日起每 ${step} 天` : listText(list, ' 日');
  return last ? `${text}和${last}` : text;
}
function weekdayText(c) {
  const key = c.weekdays.join(''), names = c.weekdays.map((d) => WEEK[d]);
  const plain = !key ? '' : key === '12345' ? '每個平日' : key === '67' ? '每個週末' : consecutive(c.weekdays) ? `每週${names[0]}到週${names.at(-1)}` : `每週${names.join('、')}`;
  const nth = c.nth.map(({ weekday, n }) => `每月${n < 0 ? '最後一個' : `第 ${n} 個`}週${WEEK[weekday]}`);
  return [plain, ...nth].filter(Boolean).join('，以及');
}
/** times：明確列出來的幾個時刻，接在日期後面不用逗號。 */
function timeText(c) {
  const { minutes: m, hours: h } = c, every = minuteText(m), span = h.length === 1 || (h.length < 24 && consecutive(h)), gap = h.length > 4 ? stepOf(h) : 0;
  if (m.length * h.length <= 6 || (m.length === 1 && h.length < 24 && !span && !gap && !evenHours(h))) return { times: true, text: h.flatMap((x) => m.map((y) => `${pad(x)}:${pad(y)}`)).join('、') };
  if (h.length === 24) return { text: every.whole };
  if (evenHours(h)) return { text: m.length === 1 ? `每 ${stepOf(h)} 小時${m[0] ? `的第 ${m[0]} 分` : '整點'}` : `每 ${stepOf(h)} 小時裡，${every.whole}` };
  if (span) return { text: `${pad(h[0])}:${pad(m[0])} 到 ${pad(h.at(-1))}:${pad(m.at(-1))}，${every.whole}` };
  if (gap) return { text: `${pad(h[0])}:${pad(m[0])} 到 ${pad(h.at(-1))}:${pad(m.at(-1))}，${m.length === 1 ? `每 ${gap} 小時` : `每隔 ${gap} 小時的那一個小時裡，${every.whole}`}` };
  return { text: `${listText(h)} 點這幾個小時，${every.whole}` };
}
/** 從 0 點開始、間隔能整除 24：說「每 2 小時」才不會誤導。 */
const evenHours = (h) => h.length > 1 && h[0] === 0 && stepOf(h) > 1 && stepOf(h) * h.length === 24;
function minuteText(m) {
  const step = stepOf(m);
  if (m.length === 60) return { whole: '每分鐘' };
  if (m.length === 1) return { whole: m[0] ? `每小時的第 ${m[0]} 分` : '每小時整點' };
  if (step > 1 && m[0] === 0 && step * m.length === 60) return { whole: `每 ${step} 分鐘` };
  if (step > 1 && m.length > 6) return { whole: `每小時從第 ${m[0]} 分起，每 ${step} 分鐘` };
  return { whole: consecutive(m) ? `每小時的第 ${m[0]} 到 ${m.at(-1)} 分，每分鐘` : `每小時的第 ${listText(m)} 分` };
}

// ── 下一次是什麼時候 ────────────────────────────────────────
const MAX_YEARS = 40; // 2/29 又要剛好是某個星期幾，最久要等這麼久；超過就是永遠不會到

/** from 可以是 ISO 字串、毫秒或 Date。 */
function instantOf(from) {
  if (typeof from === 'number') return { ms: from, offset: null };
  if (from instanceof Date) return { ms: from.getTime(), offset: null };
  const d = parseISO(String(from ?? ''));
  if (!d) throw new CronError('起算時間要像 2026-12-24T09:00:00+08:00 這樣寫。');
  return { wall: Math.round((d.serial - 25569) * DAY_MS), offset: d.offset };
}
/** 有 tz 就照那個時區（含夏令時間），沒有就用 from 帶的時差。 */
function zoneOf(tz, start) {
  if (tz) {
    try { offsetAt(0, tz); } catch (e) { throw new CronError(`${e.message}。`); }
    return { tz, resolve: (wall) => resolveLocal(wall, tz), offset: (ms) => offsetAt(ms, tz) };
  }
  if (start.offset === null) throw new CronError('要說明是哪個時區，例如 Asia/Taipei。');
  const shift = start.offset * 60000;
  return { tz: start.offset, resolve: (wall) => ({ ms: wall - shift, gap: false, later: null }), offset: () => start.offset };
}

/**
 * from 之後（不含 from 當下）的幾次執行時間 → ISO 字串陣列，最多 count 個；until 給了就只到那個時間為止（含）。
 * 夏令時間：固定時刻的排程，遇到被跳過的時間會在跳過後馬上執行，重複的那一小時只執行一次；分或時是 * 的照實際經過的時間。
 * 永遠不會到的（2 月 30 日）回空陣列。
 */
export function nextRuns(str, { from, tz = null, count = 5, until = null } = {}) {
  const c = of(str), start = instantOf(from), zone = zoneOf(tz, start), begin = start.ms ?? (start.offset === null ? zone.resolve(start.wall).ms : start.wall - start.offset * 60000);
  const stop = until === null ? Infinity : (() => { const u = instantOf(until); return u.ms ?? (u.offset === null ? zone.resolve(u.wall).ms : u.wall - u.offset * 60000); })();
  const out = [], limit = Math.min(Math.max(0, Math.trunc(count)), 1000), date = new Date(begin + zone.offset(begin) * 60000);
  let day = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  for (const end = day + MAX_YEARS * 366 * DAY_MS; out.length < limit && day <= end && day - DAY_MS <= stop; day += DAY_MS) {
    if (!onDay(c, new Date(day))) continue;
    for (const ms of runsOn(c, day, zone)) { if (ms > (out.at(-1) ?? begin) && ms <= stop && out.length < limit) out.push(ms); } // 整天被跳過的地方，兩天會落在同一刻
  }
  return out.map((ms) => (typeof zone.tz === 'string' ? instantToISO(ms, zone.tz) : fromInstant(ms, zone.tz).toISO()));
}
function onDay(c, t) {
  const y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate(), w = t.getUTCDay() || 7;
  if (!c.months.includes(m)) return false;
  const size = daysInMonth(y, m), day = c.days.includes(d) || (c.lastDay && d === size), weekday = c.weekdays.includes(w) || c.nth.some((x) => x.weekday === w && (x.n < 0 ? d + 7 > size : Math.ceil(d / 7) === x.n));
  return c.star[2] || c.star[4] ? day && weekday : day || weekday; // 傳統規則：日和週都有指定時，符合其中一個就算
}
function runsOn(c, day, zone) {
  const same = zone.offset(day - 14 * 3600000) === zone.offset(day + 38 * 3600000), shift = zone.offset(day) * 60000, out = [], wild = c.star[0] || c.star[1];
  for (const h of c.hours) for (const m of c.minutes) {
    const wall = day + (h * 60 + m) * 60000;
    if (same) { out.push(wall - shift); continue; } // 前後都沒有調整時鐘，直接減時差就好
    const r = zone.resolve(wall);
    if (r.gap ? !wild : true) out.push(r.ms);
    if (wild && r.later) out.push(r.later.ms);
  }
  return same ? out : [...new Set(out)].sort((a, b) => a - b);
}

/** 給輸入框用：{ ok, description, next:[…], error, field, pos, end }；不會丟錯。 */
export function checkCron(str, { from, tz = null, count = 3 } = {}) {
  try {
    const c = parseCron(str), next = from === undefined ? [] : nextRuns(c, { from, tz, count });
    const never = from !== undefined && !next.length ? '這個日期不存在，永遠不會執行。' : null;
    return { ok: !never, description: describeCron(c), next, error: never, field: never ? 'day' : null };
  } catch (e) {
    if (!(e instanceof CronError)) throw e;
    return { ok: false, description: '', next: [], error: e.message, field: e.field, pos: e.pos, end: e.end };
  }
}

// ── 畫面的表單 ↔ cron ──────────────────────────────────────
function clock(time) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(time ?? '').trim());
  if (!m || +m[1] > 23 || +m[2] > 59) throw new CronError('時間要像 07:30 這樣寫。');
  return [+m[1], +m[2]];
}
/** 好幾個時刻放在同一條排程裡，分鐘必須一樣（cron 會把時和分全部互相搭配）。 */
function clocks({ time, times }) {
  const list = (times?.length ? times : [time]).map(clock), minutes = [...new Set(list.map((t) => t[1]))];
  if (minutes.length > 1) throw new CronError('同一條排程裡，每個時間的「分」要一樣。不一樣的話，請分成兩條。');
  return `${minutes[0]} ${ranges([...new Set(list.map((t) => t[0]))].sort((a, b) => a - b))}`;
}
/** 1,2,3,5 → 1-3,5 */
function ranges(list) {
  const out = [];
  for (let i = 0; i < list.length; i++) { let j = i; while (list[j + 1] === list[j] + 1) j++; if (j - i >= 2) { out.push(`${list[i]}-${list[j]}`); i = j; } else out.push(list[i]); }
  return out.join(',');
}
const whole = (n, min, max, what) => { if (!Number.isInteger(n) || n < min || n > max) throw new CronError(`${what}要是 ${min} 到 ${max} 的整數。`); return n; };
const cronDay = (d) => whole(d, 1, 7, '星期') % 7;
const weekList = (days) => { if (!days?.length) throw new CronError('至少要選一天。'); return ranges([...new Set(days.map(cronDay))].sort((a, b) => a - b)); };
const evenly = (n, total, unit) => { if (!Number.isInteger(n) || n < 1 || total % n) throw new CronError(`每幾${unit}要選能整除 ${total} 的數字，間隔才會一樣長（例如 ${unit === '分鐘' ? '5、10、15、30' : '2、3、4、6、12'}）。`); return n === 1 ? '*' : `*/${n}`; };

/**
 * 表單 → cron。weekday、days 都是 1＝週一…7＝週日：
 * { kind:'minutes', every:15 }　{ kind:'hourly', minute:0, every:2 } 或 { kind:'hourly', minute:0, from:9, to:17 }
 * { kind:'daily', time:'07:00' } 或 times:['08:00','12:00']　{ kind:'weekdays', time }　{ kind:'weekends', time }　{ kind:'weekly', days:[1,3,5], time }
 * { kind:'monthly', day:1（或 [1,15]、'last'）, time }　{ kind:'monthly', nth:2（最後一個是 -1）, weekday:1, time }
 * { kind:'yearly', month:12, day:25, time }　{ kind:'custom', cron }
 * 每一種都可以加 months:[6,7,8]，只在那幾個月執行。
 */
export function buildCron(form) {
  const month = form.months?.length ? ranges([...new Set(form.months)].map((m) => whole(m, 1, 12, '月份')).sort((a, b) => a - b)) : '*';
  switch (form.kind) {
    case 'minutes': return `${evenly(form.every ?? 1, 60, '分鐘')} * * ${month} *`;
    case 'hourly': {
      const minute = whole(form.minute ?? 0, 0, 59, '分鐘');
      if (form.from !== undefined) return `${minute} ${whole(form.from, 0, 23, '開始的小時')}-${whole(form.to ?? 23, form.from, 23, '結束的小時')}${(form.every ?? 1) > 1 ? `/${whole(form.every, 1, 23, '間隔')}` : ''} * ${month} *`;
      return `${minute} ${evenly(form.every ?? 1, 24, '小時')} * ${month} *`;
    }
    case 'daily': return `${clocks(form)} * ${month} *`;
    case 'weekdays': return `${clocks(form)} * ${month} 1-5`;
    case 'weekends': return `${clocks(form)} * ${month} 0,6`;
    case 'weekly': return `${clocks(form)} * ${month} ${weekList(form.days)}`;
    case 'monthly': {
      if (form.nth !== undefined) return `${clocks(form)} * ${month} ${cronDay(form.weekday)}${form.nth === -1 ? 'L' : `#${whole(form.nth, 1, 5, '第幾個')}`}`;
      const days = [form.day ?? 1].flat(), last = days.includes('last'), numbers = days.filter((d) => d !== 'last').map((d) => whole(d, 1, 31, '日期')).sort((a, b) => a - b);
      return `${clocks(form)} ${[ranges(numbers), last && 'L'].filter(Boolean).join(',')} ${month} *`;
    }
    case 'yearly': {
      const m = whole(form.month, 1, 12, '月份');
      return `${clocks(form)} ${whole(form.day, 1, daysInMonth(2024, m), `${m} 月的日期`)} ${m} *`;
    }
    case 'custom': return parseCron(form.cron).text;
    default: throw new CronError('不認得這種重複方式。');
  }
}

/** cron → buildCron 用的表單，讓已經存好的排程可以再用表單改；太複雜的回 { kind:'custom', cron }。 */
export function readCron(str) {
  const c = of(str), custom = { kind: 'custom', cron: c.text }, months = c.months.length < 12 ? { months: c.months } : {}, times = c.minutes.length === 1 ? c.hours.map((h) => `${pad(h)}:${pad(c.minutes[0])}`) : null;
  const at = times && (times.length === 1 ? { time: times[0] } : { times }), free = c.anyDay && c.anyWeekday, form = guess();
  try { return form && buildCron(form) && sameCron(buildCron(form), c) ? form : custom; } catch { return custom; }
  function guess() {
    if (free && c.hours.length === 24) return times ? { kind: 'hourly', minute: c.minutes[0], ...months } : { kind: 'minutes', every: c.minutes.length === 60 ? 1 : stepOf(c.minutes), ...months };
    if (free && times && evenHours(c.hours) && c.star[1]) return { kind: 'hourly', minute: c.minutes[0], every: stepOf(c.hours), ...months };
    if (free && times && consecutive(c.hours)) return { kind: 'hourly', minute: c.minutes[0], from: c.hours[0], to: c.hours.at(-1), ...months };
    if (!at) return null;
    if (free) return { kind: 'daily', ...at, ...months };
    if (c.anyDay && c.nth.length === 1 && !c.weekdays.length) return { kind: 'monthly', nth: c.nth[0].n, weekday: c.nth[0].weekday, ...at, ...months };
    if (c.anyDay && !c.nth.length) { const key = c.weekdays.join(''); return key === '12345' ? { kind: 'weekdays', ...at, ...months } : key === '67' ? { kind: 'weekends', ...at, ...months } : { kind: 'weekly', days: c.weekdays, ...at, ...months }; }
    if (!c.anyWeekday) return null;
    if (c.months.length === 1 && c.days.length === 1 && !c.lastDay) return { kind: 'yearly', month: c.months[0], day: c.days[0], ...at };
    const days = [...c.days, ...(c.lastDay ? ['last'] : [])];
    return { kind: 'monthly', day: days.length === 1 ? days[0] : days, ...at, ...months };
  }
}
const sameCron = (text, c) => { const a = parseCron(text); return ['minutes', 'hours', 'days', 'months', 'weekdays', 'lastDay', 'nth', 'anyDay', 'anyWeekday'].every((k) => JSON.stringify(a[k]) === JSON.stringify(c[k])); };
