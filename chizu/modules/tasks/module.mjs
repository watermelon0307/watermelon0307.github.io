import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { tasksOn, setTaskDone, calTz } from '../../core/agenda.mjs';
import { addReminders } from '../../core/remind.mjs';
import { today, toISO, addMinutes } from '../../core/time.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'tasks', name: '待辦', en: 'Tasks', icon: 'check-circle', tint: 'cheese', group: 'core', order: 4, base: import.meta.url, desc: '待辦清單、四象限、1-3-5、小步驟', keywords: '任務 清單 todo GTD 行動模式 拖延 下一步 估時',
  badge: () => { const t = tasksOn(today()); return [...t.late, ...t.due, ...t.plan].filter((x) => !x.someday).length || null; },
  commands: () => import('./late.mjs').then((m) => m.commands),
  tools: () => import('./late.mjs').then((m) => m.tools),
  widgets: [
    { id: 'tasks.next', title: '下一步', desc: '正在做的事，只看下一個小動作', icon: 'footprints', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.Next) },
    { id: 'tasks.five', title: '今天的 1-3-5', desc: '一件大事、三件中的、五件小的', icon: 'list-numbers', sizes: ['m', 'l'], load: () => import('./widgets.mjs').then((m) => m.Five) }
  ],
  settings: [{ id: 'tasks', title: '待辦', icon: 'check-circle', order: 15, load: () => import('./settings.mjs') }],
  samples({ create, day, at, ids }) {
    create('task', { title: '買牛奶和貓砂', category: 'life', estimate: 15, order: 11 }); create('task', { title: '想一下明年想學什麼', order: 12, someday: true });
    create('task', { title: '主城的美術排程', status: 'waiting', assignee: ids.an, waitingSince: at(-2, '16:00'), projectId: ids.game, columnId: 'todo', order: 13, category: 'work' }); create('task', { title: '寄出合約', due: day(-1), priority: 'high', estimate: 10, category: 'work', order: 14 });
    for (const [title, est, min, k] of [['整理會議重點', 20, 35, -4], ['整理訪談筆記', 30, 40, -9], ['寄發票給廠商', 10, 8, -6]]) { const t = create('task', { title, estimate: est, spentMinutes: min, status: 'done', doneAt: at(k, '17:00'), category: 'work' }); create('session', { type: 'track', taskId: t.id, startAt: at(k, '16:00'), endAt: addMinutes(at(k, '16:00'), min), minutes: min, category: 'work' }); }
  },
  onBoot() {
    addReminders('tasks', async ({ from, to }) => [...await taskAlerts(from, to), ...care(from, to), ...five(from, to)]);
    keepStickyInStep();
  }
});

// 待辦的提醒。做完、延後都可以直接在提醒上按
async function taskAlerts(from, to) {
  const { remindersFor } = await import('../../cal/remind.mjs'), list = store.all('task', { archived: false }).filter((t) => t.reminders?.length && t.status !== 'done' && t.status !== 'cancelled'); if (!list.length) return [];
  return remindersFor(list, { from: toISO(new Date(from)), to: toISO(new Date(to)), tz: calTz() }).map((r) => { const id = r.event.id; return { key: 'task:' + r.key, at: r.at, title: r.event.title, body: r.text, icon: 'check-circle', open: '#/tasks/' + id, urgent: r.urgent, actions: [{ id: 'done', label: '做完了', run: () => setTaskDone(id) }, { id: 'go', label: '開始做', run: () => go('#/tasks/go/' + id) }] }; });
}
// 關心提醒：預設關閉。停下來一陣子問一次就好，同一段不會再問第二次
// 五分鐘倒數時人常常在別的 App 裡做事，時間到要叫得到；人就在那一頁時畫面自己會說，不用再跳一張
function five(from, to) {
  const g = settings.peek('tasks.go', null), at = g?.five?.left == null ? Date.parse(g?.five?.endAt || '') : NaN, t = g?.taskId && store.peek(g.taskId); if (!(at >= from && at <= to) || !t || t.deletedAt) return [];
  if (at <= Date.now() && !document.hidden && location.hash.startsWith('#/tasks/go')) return []; return [{ key: `tasks:five:${g.five.endAt}`, at, title: '五分鐘到了', body: `「${t.title}」要繼續嗎？停在這裡也可以。`, icon: 'timer', open: '#/tasks/go/' + g.taskId }];
}
function care(from, to) {
  const c = settings.peek('tasks.care', null), g = settings.peek('tasks.go', null), t = g?.taskId && store.peek(g.taskId); if (!c?.on || !g?.since || !t || t.deletedAt || t.status === 'done') return [];
  const at = Date.parse(addMinutes(g.at, c.minutes || 30)); return at >= from && at <= to ? [{ key: `tasks:care:${g.taskId}:${g.at}`, at, title: `「${t.title}」還順利嗎？`, body: '卡住了可以一起看看，想休息也沒關係。', icon: 'footprints', open: '#/tasks/go/' + g.taskId }] : [];
}
// 便利貼和它的待辦是同一件事：日期、負責人改了一邊，另一邊跟著改（復原時也一起）
const SHARED = ['due', 'start', 'assignee'];
function keepStickyInStep() {
  let busy = false;
  store.on((e) => {
    if (busy || e.type !== 'change' || !e.changes) return; const pairs = [];
    for (const c of e.changes) { const id = c.id || c.after?.id || c.before?.id, o = id && store.peek(id); if (!o || o.deletedAt) continue; if (o.kind === 'sticky' && o.taskId) pairs.push([o, store.peek(o.taskId)]); else if (o.kind === 'task' && o.source?.kind === 'sticky') pairs.push([o, store.peek(o.source.id)]); }
    const todo = pairs.filter(([a, b]) => b && !b.deletedAt && SHARED.some((k) => (a[k] || null) !== (b[k] || null))); if (!todo.length) return;
    busy = true; try { for (const [a, b] of todo) store.update(b.id, Object.fromEntries(SHARED.map((k) => [k, a[k] || null])), { undo: false }); } finally { busy = false; }
  });
}
