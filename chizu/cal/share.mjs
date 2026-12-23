// 要貼給別人看的文字：我什麼時候有空、這個行程的時間地點。
// 別人會看到，所以空檔只寫時間，不提那段時間為什麼沒空；行程也不帶參加的人與備註，除非呼叫的人明講要放。
import { dayNum, dayStr, fromMin, isDate, asList } from './day.mjs';
import { zone, toMs, isoToZoned, tzLabel, homeTz } from './tz.mjs';
import { describe } from './rule.mjs';
import { tzOf, MIN } from './busy.mjs';
import { freeGaps } from './schedule.mjs';
import { shortDay, longDay, minutesText, textOf } from './words.mjs';

// 10:24 這種零碎的開頭往後靠到整刻，結尾往前靠
function tidy({ startAt, endAt }, z, step) {
  const size = step * MIN, lo = toMs(startAt), hi = toMs(endAt), up = (z.local(lo).min % step) * MIN + (lo % MIN), down = (z.local(hi).min % step) * MIN + (hi % MIN);
  return { lo: up ? lo - up + size : lo, hi: hi - down };
}

// 同一天的結尾寫 24:00，比隔天 00:00 好懂
const endClock = (z, lo, hi) => { const a = z.local(lo), b = z.local(hi); return b.day > a.day && b.min === 0 ? '24:00' : fromMin(b.min); };
const rangeText = (z, lo, hi) => `${fromMin(z.local(lo).min)}–${endClock(z, lo, hi)}`;

/**
 * 有空的時段，寫成可以直接貼給別人的文字。選項同 freeSlots（from／to 或 days、now、tz、workHours、protect、buffer…），另外：
 *   minMinutes 至少多長才列（預設 60）　　title 第一行（預設「我這幾天有空的時間」）　　alsoTz 對方的時區，會在後面附上對方的時間
 * 只列時間，不會透露行程內容。完全沒空時照實說。
 */
export function availability(occurrences, { minMinutes = 60, title = '我這幾天有空的時間', alsoTz, step = 15, ...options } = {}) {
  const tz = tzOf(occurrences, options.tz), z = zone(tz), other = alsoTz && zone(alsoTz).name !== z.name ? zone(alsoTz) : null, days = new Map();
  for (const gap of freeGaps(occurrences, { ...options, tz, minMinutes })) {
    const { lo, hi } = tidy(gap, z, step);
    if (hi - lo >= minMinutes * MIN) days.set(gap.date, [...(days.get(gap.date) ?? []), { lo, hi }]);
  }
  if (!days.size) return `這段時間都排滿了，沒有 ${minutesText(minMinutes)}以上的空檔。`;
  // 對方那邊可能是前一天或隔天，日期一換就要寫出來
  const theirs = (list) => { let shown = z.local(list[0].lo).day; return list.map(({ lo, hi }) => { const day = other.local(lo).day, head = day === shown ? '' : shortDay(dayStr(day)); shown = day; return head + rangeText(other, lo, hi); }).join('、'); };
  const lines = [...days].map(([date, list]) => `${shortDay(date)}${list.map((s) => rangeText(z, s.lo, s.hi)).join('、')}${other ? `（${tzLabel(other.name)} ${theirs(list)}）` : ''}`);
  return [`${title}（${tzLabel(tz)}）`, ...lines, `每段至少 ${minutesText(minMinutes)}。`].join('\n');
}

// 結尾要不要寫年份：「12 月 31 日到 1 月 1 日」不會看錯，開頭有寫年份或隔很久才需要
const endDay = (first, last, year) => longDay(last, { year: first.slice(0, 4) !== last.slice(0, 4) && (year || dayNum(last) - dayNum(first) > 180) });

// 一段時間的寫法：同一天只寫一次日期；跨日的兩邊都寫
function spanText(z, lo, hi, year) {
  const a = z.local(lo), b = z.local(hi), from = longDay(dayStr(a.day), { year });
  if (hi <= lo) return `${from}${fromMin(a.min)}`;
  if (b.day === a.day || (b.day === a.day + 1 && b.min === 0)) return `${from}${rangeText(z, lo, hi)}`;
  return `${from}${fromMin(a.min)} 到 ${endDay(dayStr(a.day), dayStr(b.day), year)}${fromMin(b.min)}`;
}

function whenLines(item, event, { tz, now }) {
  const own = zone(homeTz(event, tz)), mine = zone(tz ?? own.name), start = isoToZoned(item.startAt, own.name), year = start?.date.slice(0, 4) !== isoToZoned(now, mine.name)?.date.slice(0, 4);
  if (!start) return []; // 時間壞掉的資料，其他能寫的照寫
  if (item.allDay || isDate(item.startAt)) {
    const last = item.endAt > item.startAt ? item.endAt : item.startAt, days = dayNum(last) - dayNum(item.startAt) + 1;
    return [days > 1 ? `${longDay(item.startAt, { year })}到 ${endDay(item.startAt, last, year)}，共 ${days} 天` : `${longDay(item.startAt, { year })}全天`];
  }
  const lo = toMs(item.startAt, own.name), hi = toMs(item.endAt, own.name), away = own.offsetAt(lo) !== mine.offsetAt(lo);
  return [spanText(own, lo, hi, year) + (away ? `（${tzLabel(own.name)}）` : ''), ...(away ? [`${tzLabel(mine.name)}是 ${spanText(mine, lo, hi, year)}`] : [])];
}

/**
 * 一個行程（或展開後的某一次）的分享文字：名稱、時間、重複、地點、連結，一行一項。
 * 選項：now（同一年就不寫年份）、tz（看的人的時區；和行程不同時兩邊的時間都寫）、note（自己加的一句話）、
 *   include:['description', 'participants', 'checklist']（預設都不放，避免不小心把備註傳出去）。
 */
export function eventCardText(event, options = {}) {
  const item = event?.event ? event : { ...event }, e = event?.event ?? event;
  if (!e?.startAt) return '';
  const include = new Set(options.include ?? []), people = asList(e.participants).map((p) => textOf(p.name ?? p)).filter(Boolean), todo = asList(e.checklist).map((c) => textOf(c.title)).filter(Boolean).map((t) => `・${t}`);
  const place = textOf(e.location), link = textOf(e.url), about = textOf(e.description);
  return [
    `${textOf(e.title) || '沒有名稱的行程'}${e.status === 'cancelled' ? '（已取消）' : ''}`, ...whenLines(item, e, options), !event.event && e.recurrence && describe(e.recurrence, e.startAt), place && `地點：${place}`, link && `連結：${link}`,
    include.has('participants') && people.length && `參加：${people.join('、')}`, include.has('description') && about, include.has('checklist') && todo.length && `準備：\n${todo.join('\n')}`, options.note
  ].filter(Boolean).join('\n');
}
