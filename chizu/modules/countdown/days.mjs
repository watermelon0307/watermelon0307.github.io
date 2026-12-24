// 倒數的日子怎麼算：還有幾天、過了幾天、滿幾年、下一個整數日。都是純函式，今天是哪一天由外面給。
import { addDays, addMonths, at, dateOf, diffDays } from '../../core/time.mjs';
import { fromLunar, lunarText, nextFestival, toLunar } from '../../cal/lunar.mjs';

const yearOf = (date) => +date.slice(0, 4);
const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

// 農曆某月某日在那一年是國曆哪天：那年沒有這個閏月就過平月，那個月沒有三十就過廿九（閏月也一樣，不會跑到前一個月去）
const lunarOn = (year, month, day, leap) => fromLunar({ year, month, day, leap }) || fromLunar({ year, month, day: day - 1, leap });
export const lunarIn = (year, { month, day, leap }) => (leap && lunarOn(year, month, day, true)) || lunarOn(year, month, day, false);
// 2 月 29 日生的，平年過 2 月 28 日
const solarIn = (year, date) => (date.slice(5) === '02-29' && !isLeapYear(year) ? `${year}-02-28` : `${String(year).padStart(4, '0')}-${date.slice(5)}`);

// 從 from 這天起（含），下一次是哪天
export function nextDate(c, from) {
  if (c.mode !== 'yearly') return c.date;
  if (c.festival) return nextFestival(c.festival, from) || c.date;
  if (c.lunar) { const y = toLunar(from)?.year ?? yearOf(from); for (let i = y - 1; i <= y + 2; i++) { const d = lunarIn(i, c.lunar); if (d && d >= from) return d; } return c.date; }
  const d = solarIn(yearOf(from), c.date); return d >= from ? d : solarIn(yearOf(from) + 1, c.date);
}
// 生日沒說哪一年出生的，記下的是以後的日子，算不出幾歲
export const isBirthday = (c) => /(?:生日|誕辰|birthday)$/i.test(String(c.title || '').trim());
const bornUnknown = (c) => isBirthday(c) && !!c.createdAt && !!c.date && c.date >= dateOf(c.createdAt);
export const turnText = (c, years) => (isBirthday(c) ? `${years} 歲` : `滿 ${years} 年`);
// 到 target 那天滿幾年；不知道是哪一年開始的就沒有
function yearsAt(c, target) {
  if (c.festival || bornUnknown(c)) return null;
  if (c.lunar) return c.lunar.year ? (toLunar(target)?.year ?? yearOf(target)) - c.lunar.year || null : null;
  const n = yearOf(target) - yearOf(c.date); return n > 0 ? n : null;
}
// dir：left 還沒到｜today 就是今天｜past 過了
export function look(c, today) {
  if (c.mode === 'since') { const n = diffDays(c.date, today); return n < 0 ? { dir: 'left', days: -n, target: c.date } : { dir: 'past', days: n + (c.first ? 1 : 0), target: c.date }; }
  const target = nextDate(c, today), n = target ? diffDays(today, target) : 0;
  return { dir: n > 0 ? 'left' : n < 0 ? 'past' : 'today', days: Math.abs(n), target, years: c.mode === 'yearly' && target ? yearsAt(c, target) : null };
}
export const sayOf = (c, l) => (l.dir === 'today' ? '就是今天' : l.dir === 'left' ? '還有' : c.mode === 'since' ? '已經' : '過了');
export const isOver = (c, l) => c.mode === 'until' && l.dir === 'past';

// 從那天算起：接下來的整數日（100、200、300、500、每 1000 天）和週年
const ROUND = [100, 200, 300, 500, 1000];
export function milestones(c, today, count = 3) {
  if (c.mode !== 'since') return [];
  const add = c.first ? 1 : 0, now = diffDays(c.date, today) + add, out = [];
  const rounds = [...ROUND, ...Array.from({ length: 6 }, (_, i) => (Math.max(1, Math.floor(now / 1000)) + i + 1) * 1000)];
  for (const n of new Set(rounds)) if (n >= now) out.push({ name: `${n.toLocaleString('en-US')} 天`, date: addDays(c.date, n - add) });
  for (let y = Math.max(1, yearOf(today) - yearOf(c.date)), k = 0; k < count + 1; y++, k++) { const d = solarIn(yearOf(c.date) + y, c.date); if (d >= today) out.push({ name: `${y} 週年`, date: d }); }
  return out.sort((a, b) => a.date.localeCompare(b.date)).slice(0, count).map((m) => ({ ...m, left: diffDays(today, m.date) }));
}
// 1 年 3 個月 12 天
export function spanText(from, to) {
  if (from > to) [from, to] = [to, from];
  let months = (yearOf(to) - yearOf(from)) * 12 + (+to.slice(5, 7) - +from.slice(5, 7)); if (addMonths(from, months) > to) months--;
  const y = Math.floor(months / 12), m = months % 12, d = diffDays(addMonths(from, months), to);
  return [y && `${y} 年`, m && `${m} 個月`, d && `${d} 天`].filter(Boolean).join(' ') || '0 天';
}
export const lunarLine = (date) => { try { const t = lunarText(date); return t ? '農曆' + t : ''; } catch { return ''; } };   // 1900 年以前、2100 年以後沒有農曆資料

export function remindersFor(list, { from, to }) {
  const out = [], first = dateOf(new Date(from)), days = Math.max(1, diffDays(first, dateOf(new Date(to))) + 1);
  for (const c of list) for (let i = 0; i < days; i++) {
    const day = addDays(first, i), when = +at(day, c.time || '09:00'), push = (key, title, body) => out.push({ key: `cd-${c.id}-${key}`, at: when, title, body, icon: 'hourglass', open: '#/countdown/' + c.id }); if (when < from || when > to) continue;
    if (c.mode === 'since') { const m = c.remind?.length && milestones(c, day, 1)[0]; if (m?.left === 0) push('m' + m.date, `${c.title}：${m.name}`, '今天剛好滿'); continue; }
    const l = look(c, day); if (l.dir === 'past' || !(c.remind || []).includes(l.days)) continue;
    push(`${l.target}-${l.days}`, l.days ? `${c.title}：還有 ${l.days} 天` : `今天是${c.title}`, l.years ? turnText(c, l.years) : lunarLine(l.target));
  }
  return out;
}
