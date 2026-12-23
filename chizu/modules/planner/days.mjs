// 一天的性質與空位：休息日、低負擔日、精力最好的時段、一天最多排多少。
// 排程一律從這裡拿條件：休息日整天算占住，低負擔日只留一點點，所以怎麼排都不會排滿。
import { store } from '../../core/store.mjs';
import { occurrences, taskBlocks, scheduleOpts, isTaskOpen, calTz } from '../../core/agenda.mjs';
import { addDays, daysOf, atISO, mins, nowISO, timeOf, dateOf, diffMinutes, addMinutes } from '../../core/time.mjs';
import { freeGaps } from '../../cal/index.mjs';
import { expandAll } from '../../cal/recur.mjs';
import { prefs, kindOf } from './daykind.mjs';

export { KINDS, prefs, setPrefs, kindOf, setKind } from './daykind.mjs';

// ---------- 空位 ----------
const block = (date, a, b, title) => ({ key: `${title}:${a}`, date, originalDate: date, startAt: a, endAt: b, allDay: false, hold: true, event: { id: `hold:${a}`, kind: 'event', title, startAt: a, endAt: b, allDay: false, busy: 'busy', flexibility: 'fixed', status: 'scheduled' } });
const planned = (date, list) => list.filter((o) => o.task && o.date === date).reduce((n, o) => n + diffMinutes(o.startAt, o.endAt), 0);
const gapsIn = (list, from, to, min = 25) => freeGaps(list, scheduleOpts({ from, to, now: nowISO(), minMinutes: min }));

/** 已經有的行程和排好的待辦，加上休息日、低負擔日要留白的部分 */
export function busyList(from, to, exclude = []) {
  const skip = new Set(exclude), real = [...occurrences(from, to), ...taskBlocks(from, to).filter((b) => isTaskOpen(b.event))].filter((o) => !skip.has(o.event.id) && !skip.has(o.key));
  return [...real, ...locked(from, to), ...holds(from, to, real)];
}
// 上鎖空間裡的行程和待辦不顯示，但那段時間還是有事，不能把別的排進去
function locked(from, to) {
  const hid = (kind) => store.all(kind, { veiled: true }).filter((o) => store.veiled(o) && !o.archived), events = hid('event').filter((e) => e.busy !== 'free' && e.status !== 'cancelled');
  const tasks = hid('task').filter((t) => t.plannedAt && isTaskOpen(t) && dateOf(t.plannedAt) >= from && dateOf(t.plannedAt) <= to).map((t) => block(dateOf(t.plannedAt), t.plannedAt, addMinutes(t.plannedAt, t.estimate || 30), '上鎖的事'));
  return !events.length ? tasks : [...tasks, ...expandAll(events, { from, to, tz: calTz() }).filter((o) => !o.allDay && o.event.status !== 'cancelled').map((o) => block(o.date, o.startAt, o.endAt, '上鎖的行程'))];
}
function holds(from, to, real) {
  const p = prefs(), out = [];
  for (const d of daysOf(from, to)) {
    const kind = kindOf(d); if (kind === 'normal') continue;
    if (kind === 'rest') { out.push(block(d, atISO(d, '00:00'), atISO(addDays(d, 1), '00:00'), '休息')); continue; }
    let left = Math.max(0, p.lightMax - planned(d, real));
    for (const g of gapsIn(real, d, d, 5)) { const keep = Math.min(left, g.minutes); left -= keep; if (g.minutes - keep >= 5) out.push(block(d, addMinutes(g.startAt, keep), g.endAt, '留白')); }
  }
  return out;
}
/** 每一天還能排多少 → [{ date, kind, room 分鐘, planned, busy, gaps }]。room 已經扣掉一天的上限 */
export function roomOn(from, to, { exclude } = {}) {
  const list = busyList(from, to, exclude), all = gapsIn(list, from, to), max = prefs().dayMax;
  return daysOf(from, to).map((date) => {
    const gaps = all.filter((g) => g.date === date), free = gaps.reduce((n, g) => n + g.minutes, 0), used = planned(date, list), kind = kindOf(date);
    const busy = list.filter((o) => !o.hold && !o.task && !o.allDay && o.date === date && o.event.busy !== 'free').reduce((n, o) => n + diffMinutes(o.startAt, o.endAt), 0);
    return { date, kind, gaps, free, planned: used, busy, room: Math.max(0, Math.min(free, kind === 'light' ? prefs().lightMax - used : max - used)) };
  });
}
/** 給排程引擎的條件：一天的上限、從現在開始 */
export const planOpts = (from, to, more = {}) => scheduleOpts({ from, to, now: nowISO(), maxPerDay: prefs().dayMax, ...more });

// ---------- 依精力 ----------
/** 現在是哪種時段：'high' 精神最好｜'low' 比較累｜'mid' */
export function energyAt(time) { const p = prefs(), t = mins(time), inside = (w) => t >= mins(w.start) && t < mins(w.end); return inside(p.peak) ? 'high' : inside(p.low) ? 'low' : 'mid'; }
/** 要專心的排在精神好的時候，輕鬆的排在比較累的時候。回傳引擎看得懂的建議時刻 */
export function bestStart(energy) { const p = prefs(), at = energy === 'high' ? p.peak.start : energy === 'low' ? p.low.start : null; return at ? [{ field: 'start', text: energy === 'high' ? '精神最好的時候' : '比較累的時候', suggest: [at] }] : undefined; }
export const energyOf = (t, size) => t.energy && t.energy !== 'mid' ? t.energy : size === 'big' || (t.estimate || 0) >= 90 ? 'high' : size === 'small' ? 'low' : 'mid';
export const energyAtISO = (iso) => energyAt(timeOf(iso));
