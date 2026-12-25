// 這一週的數字：全部從使用者自己的紀錄算，沒有就不列。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, weekOf, ymd, toDate } from '../../core/time.mjs';
import { minutesOn } from '../../core/agenda.mjs';
import { doneOn } from '../habits/data.mjs';
import { byDate, isBlank } from '../journal/data.mjs';

const when = (iso) => (iso ? ymd(toDate(iso)) : '');
export function thisWeek(d = today()) {
  const days = new Set(weekOf(d, settings.get('week.first', 1))), inWeek = (x) => days.has(x);
  const tasks = store.all('task').reduce((n, t) => n + (t.status === 'done' && inWeek(when(t.doneAt)) ? 1 : 0) + (t.doneLog || []).filter((l) => inWeek(when(l.at))).length, 0);
  const minutes = [...days].reduce((n, x) => n + minutesOn(x), 0);
  const habits = store.all('habit', { archived: false }).reduce((n, h) => n + [...days].filter((x) => doneOn(h, x)).length, 0);
  const pages = [...days].filter((x) => { const j = byDate.value.get(x); return j && !isBlank(j); }).length;
  const time = minutes < 60 ? [Math.round(minutes), '分'] : [+(minutes / 60).toFixed(1), '小時'];
  return [['tasks', '完成待辦', tasks, '件', '#/tasks?view=done'], ['focus', '專注', time[0], time[1], '#/focus'], ['habits', '習慣', habits, '次', '#/habits'], ['journal', '手帳', pages, '天', '#/journal']].map(([id, name, n, unit, href]) => ({ id, name, n, unit, href }));
}
