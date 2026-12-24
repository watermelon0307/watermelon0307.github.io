// 芝芝現在在做什麼、想說什麼：只看真的狀態（專注、時間、待辦、備份），不編故事。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { openTasks, tasksOn, occurrencesOn } from '../../core/agenda.mjs';
import { today, diffDays, dateOf, nowISO, hm, mins, fmtDuration } from '../../core/time.mjs';
import { inQuiet } from '../../core/remind.mjs';
import { now as focusNow, isRunning, passed, nameOf } from '../focus/clock.mjs';

export const mood = () => {
  const f = focusNow(), h = new Date().getHours(); if (f && isRunning(f)) return f.kind === 'break' ? { pose: 'sit', mood: 'happy' } : { pose: 'write', mood: 'work' };
  if (h >= 23 || h < 6 || inQuiet()) return { pose: 'sleep', mood: 'sleep' }; const T = today(), left = openTasks(T).length, did = tasksOn(T).done.length; return !left && did ? { pose: 'sit', mood: 'happy' } : { pose: 'sit', mood: 'idle' };
};
/** 一句話和可以去哪裡 */
export function say() {
  const f = focusNow(), h = new Date().getHours(), T = today(), t = openTasks(T), did = tasksOn(T).done.length;
  if (f && isRunning(f)) return f.kind === 'break' ? { text: '休息一下，動一動肩膀。', go: '#/focus' } : { text: `${nameOf(f) ? `「${nameOf(f)}」` : ''}已經專注 ${fmtDuration(Math.max(1, Math.round(passed(f) / 60000)))}了。`, go: '#/focus' };
  const m = mins(hm(new Date())), next = occurrencesOn(T).filter((e) => !e.allDay && mins(e.startAt.slice(11, 16)) > m).sort((a, b) => mins(a.startAt.slice(11, 16)) - mins(b.startAt.slice(11, 16)))[0], gap = next && mins(next.startAt.slice(11, 16)) - m;
  if (gap && gap <= 60) return { text: `再 ${gap} 分鐘就是「${titleOf(next)}」。`, go: '#/calendar/' + T };
  if (h >= 23 || h < 5) return { text: '這麼晚了，剩下的明天再說。', go: '#/planner' };
  if (t.length) return { text: `今天還有 ${t.length} 件事，先做「${titleOf(t[0])}」？`, go: '#/tasks/' + t[0].id }; if (did) return { text: `今天的 ${did} 件事都做完了。`, go: '#/today' };
  const last = settings.peek('backup.last')?.at; if (!settings.peek('sync.to') && store.everything().length > 60 && (!last || diffDays(dateOf(last), T) > 30)) return { text: last ? '上次備份是一個多月前了。' : '東西變多了，存一份備份吧。', go: '#/sync' };
  return { text: h < 11 ? '早安，今天想先做什麼？' : '今天沒有排事情。', go: '#/today' };
}
export const PETS = ['呼嚕呼嚕。', '再摸一下。', '下巴也要。', '好舒服。'];
/** 一起做過的事：都從真的紀錄算 */
export function together() {
  const all = store.everything(), first = all.reduce((m, o) => (o.createdAt && !o.sample && (!m || Date.parse(o.createdAt) < Date.parse(m)) ? o.createdAt : m), null), min = store.all('session').reduce((n, s) => n + (s.type === 'focus' ? s.minutes || 0 : 0), 0);
  return [[first ? diffDays(dateOf(first), dateOf(nowISO())) + 1 : 1, '天', '在一起'], [store.all('task', { archived: true }).filter((t) => t.status === 'done').length, '件', '一起做完的事'], [min < 600 ? min : Math.round(min / 60), min < 600 ? '分鐘' : '小時', '陪你專注'], [store.count('note') + store.count('journal'), '篇', '看你寫的']];
}
