// 專案可能出問題的地方：過期、卡住、沒有人負責、剩下的時間不夠。全部從現有的資料算，頁面和工具看同一份。
import { titleOf } from '../../core/registry.mjs';
import { today, diffDays, fmtDuration, fmtShort } from '../../core/time.mjs';
import { isTaskOpen } from '../../core/agenda.mjs';
import { tasksOf, statsOf, paceOf, hoursOf } from './data.mjs';
import { roomOn } from '../planner/days.mjs';

const RANK = { bad: 0, warn: 1 }, names = (l, n = 2) => l.slice(0, n).map((t) => `「${titleOf(t)}」`).join('') + (l.length > n ? '…' : ''), FAR = 60;
/** 有幾件在等它（等它的事底下還有事在等，也算） */
function behind(t, open) { const seen = new Set(), walk = (id) => open.forEach((x) => { if ((x.blockedBy || []).includes(id) && !seen.has(x.id)) { seen.add(x.id); walk(x.id); } }); walk(t.id); seen.delete(t.id); return seen.size; }
/** 最多事情在等的那一件，而且它自己現在就能做 */
export function keyTask(open) { const ids = new Set(open.map((t) => t.id)); return open.filter((t) => !(t.blockedBy || []).some((id) => ids.has(id))).map((task) => ({ task, count: behind(task, open) })).filter((x) => x.count > 1).sort((a, b) => b.count - a.count)[0] || null; }

/**
 * → [{ id, about:'time' 來不來得及|'block' 卡住|'team', level:'bad'|'warn', text, tasks }]，要緊的排前面。
 * 沒有資料可以判斷的（沒寫期限、沒估時間）就不說，不拿猜的嚇人。
 */
export function risksOf(p, list = tasksOf(p.id), T = today()) {
  const open = list.filter(isTaskOpen), out = [], add = (id, about, level, text, tasks = []) => out.push({ id, about, level, text, tasks }); if (p.status === 'done' || !open.length) return out;
  const s = statsOf(p, list, T), pace = paceOf(p, list, T), left = hoursOf(p, list).left, key = keyTask(open);
  if (s.left !== null && s.left < 0) add('due', 'time', 'bad', `期限過了 ${-s.left} 天，還有 ${open.length} 件沒做完`);
  if (s.late.length) add('late', 'time', 'bad', `${s.late.length} 件過期：${names(s.late)}`, s.late);
  if (s.stuck.length) add('stuck', 'block', 'warn', s.stuck.length === 1 ? `「${titleOf(s.stuck[0].task)}」卡住：${s.stuck[0].why}` : `${s.stuck.length} 件卡住：${names(s.stuck.map((x) => x.task))}`, s.stuck.map((x) => x.task));
  if (key && ((key.task.due && diffDays(T, key.task.due) <= 2) || key.task.status === 'waiting')) add('key', 'block', key.task.due < T ? 'bad' : 'warn', `「${titleOf(key.task)}」沒做完，後面 ${key.count} 件都不能開始`, [key.task]);
  if (s.left >= 0 && s.left !== null && left) {
    const room = s.left <= FAR ? roomOn(T, p.due, { exclude: open.map((t) => t.id) }).reduce((n, d) => n + d.room, 0) : Infinity, each = left / (s.left + 1);
    if (left > room) add('hours', 'time', 'bad', `剩下的估 ${fmtDuration(left)}，到 ${fmtShort(p.due)} 的空檔只有 ${fmtDuration(Math.floor(room / 5) * 5)}`); else if (each >= 240) add('hours', 'time', 'warn', `還有 ${s.left} 天，剩下的估 ${fmtDuration(left)}，一天要做 ${fmtDuration(Math.ceil(each / 10) * 10)}`);
  }
  if (pace.late > 0) add('pace', 'time', pace.late > 7 ? 'bad' : 'warn', `照最近的速度要到 ${fmtShort(pace.date)} 才做得完，比期限晚 ${pace.late} 天`);
  else if (!pace.date && s.elapsed !== null && s.total > 2 && s.elapsed > 0.2 && s.elapsed - s.percent > 0.25) add('behind', 'time', 'warn', `時間過了 ${Math.round(s.elapsed * 100)}%，只做完 ${Math.round(s.percent * 100)}%`);
  const nobody = open.filter((t) => !t.assignee && !t.milestone); if (nobody.length && list.some((t) => t.assignee)) add('nobody', 'team', 'warn', `${nobody.length} 件還沒有人負責：${names(nobody)}`, nobody);
  const loose = open.filter((t) => !t.due && !t.milestone); if (s.left !== null && s.left >= 0 && s.left <= 21 && loose.length > open.length / 2) add('loose', 'time', 'warn', `剩 ${s.left} 天，還有 ${loose.length} 件沒排日期`, loose);
  if (s.quiet >= 14) add('quiet', 'time', 'warn', `${s.quiet} 天沒有動靜`);
  return out.sort((a, b) => RANK[a.level] - RANK[b.level]);
}
/** 沒有期限的專案說不出來不來得及 */
export const cantTell = (p, list) => !p.due && !list.some((t) => isTaskOpen(t) && t.due);
/** 照最近的速度哪天做完（說得出來才說） */
export function onTrack(p, list, T = today()) { const pace = paceOf(p, list, T); return pace.date ? `照最近的速度 ${fmtShort(pace.date)} 做完` : p.due ? `還有 ${diffDays(T, p.due)} 天` : ''; }
