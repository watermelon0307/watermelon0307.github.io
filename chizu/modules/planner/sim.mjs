// 計畫模擬器：假設每天多兩小時、少做一件事，完成日會怎麼變。只算給人看，不動到任何資料。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, weekday } from '../../core/time.mjs';
import { live, isOpen, isWaiting } from '../tasks/logic.mjs';
import { minutesFor, scoreOf } from '../tasks/plan.mjs';
import { samples } from '../tasks/estimate.mjs';
import { roomOn } from './days.mjs';
import { tasksOf, childGoals, goalOf } from './goals.mjs';

const HORIZON = 28, LONGEST = 730;
/** 前一件沒做完，後一件不能開始：照先後排好；互相在等的照原來的順序 */
export function inOrder(items) {
  const by = new Map(items.map((x) => [x.id, x])), out = [], state = new Map();
  const visit = (x) => { if (state.has(x.id)) return; state.set(x.id, 1); for (const id of x.after || []) if (by.has(id)) visit(by.get(id)); out.push(x); };
  items.forEach(visit); return out;
}
/**
 * 一件一件照順序做，每天做到空位用完為止。
 * items [{ id, title, minutes, due, after }]、days [{ date, room }]（四週份，之後照同一個星期幾的平均接下去）
 * daily 給了就是每天固定做這麼久（今天只算剩下的空檔），沒給就照每天的空檔再加減 extra
 * → { finish 全部做完的日期, at:Map(id → 完成日), late:[id], perDay:[{ date, minutes }], endless }
 */
export function simulate(items, days, { extra = 0, daily = 0, skip = [], restDays = [] } = {}) {
  const off = new Set(skip), queue = inOrder(items.filter((x) => !off.has(x.id) && x.minutes > 0)), at = new Map(), perDay = [], usual = usualRoom(days);
  let i = 0, left = queue[0]?.minutes || 0, date = days[0]?.date || today(), n = 0;
  while (i < queue.length && n < LONGEST) {
    const d = days[n], base = d ? d.room : usual[weekday(date) - 1]; let room = restDays.includes(weekday(date)) || d?.kind === 'rest' ? 0 : daily ? Math.min(daily, n ? daily : base) : Math.max(0, base + (base > 0 || extra > 0 ? extra : 0)), used = 0;
    while (room > 0 && i < queue.length) { const m = Math.min(room, left); room -= m; left -= m; used += m; if (left <= 0) { at.set(queue[i].id, date); i++; left = queue[i]?.minutes || 0; } }
    perDay.push({ date, minutes: used }); date = addDays(date, 1); n++;
  }
  const endless = i < queue.length;
  return { finish: endless ? null : queue.length ? perDay.at(-1).date : days[0]?.date || today(), at, endless, perDay, late: queue.filter((x) => x.due && (at.get(x.id) || '9') > x.due).map((x) => x.id), minutes: queue.reduce((s, x) => s + x.minutes, 0) };
}
const usualRoom = (days) => Array.from({ length: 7 }, (_, w) => { const l = days.slice(1).filter((d) => weekday(d.date) === w + 1); return l.length ? l.reduce((s, d) => s + d.room, 0) / l.length : 0; });

const goalTasks = (id, depth = 0) => (depth > 4 ? [] : [...tasksOf(id), ...childGoals(id).flatMap((g) => goalTasks(g.id, depth + 1))]);
/** 要模擬的事：某個目標底下的，或全部還沒做完的 → { items, days } */
export function gather({ goalId, ids } = {}) {
  const hist = samples(), list = (goalId ? goalTasks(goalId) : ids ? ids.map((id) => store.peek(id)).filter(Boolean) : live().filter((t) => !t.parentId)).filter((t) => isOpen(t) && !isWaiting(t) && !t.someday);
  const items = list.map((t) => ({ id: t.id, title: titleOf(t), minutes: Math.max(5, minutesFor(t, hist) - (t.spentMinutes || 0)), due: t.due, after: t.blockedBy, guessed: !t.estimate, score: scoreOf(t) })).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || b.score - a.score);
  return { items, days: roomOn(today(), addDays(today(), HORIZON - 1), { exclude: list.map((t) => t.id) }) };
}
/** 要算的是什麼：一個目標、一個專案、只知道一共幾小時，或全部還沒做完的待辦 → { title, items, days }。頁面和工具都從這裡拿 */
export function workOf({ goal, project, hours } = {}) {
  const g = goalOf(goal), p = !g && project ? store.peek(project) : null; if (g) return { title: titleOf(g), goal: g, ...gather({ goalId: g.id }) };
  if (p?.kind === 'project' && !p.deletedAt) return { title: titleOf(p), project: p, ...gather({ ids: live().filter((t) => t.projectId === p.id).map((t) => t.id) }) };
  if (+hours > 0) return { title: '', hours: +hours, items: [{ id: 'all', title: '這件事', minutes: Math.round(+hours * 60) }], days: gather({ ids: [] }).days };
  return { title: '', ...gather() };
}
