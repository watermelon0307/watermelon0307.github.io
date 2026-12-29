import { loadDraft as loadCalendarDraft } from '../calendar/draft-loader.mjs';
import { defineModule } from '../../core/registry.mjs';
import { store, ready } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { openTasks, isLate } from '../../core/agenda.mjs';
import { taskTools } from './tools.mjs';

// 過期的一次改到今天，按錯可以復原
async function lateToToday() {
  const { toast } = await import('../../core/ui.mjs'), l = store.all('task', { archived: false }).filter((t) => isLate(t)); if (!l.length) return toast('沒有過期的待辦');
  store.tx('過期的改到今天', () => l.forEach((t) => store.update(t.id, { due: today() }))); toast(`${l.length} 件改到今天`, { undo: true });
}
export default defineModule({
  id: 'tasks', name: '待辦', en: 'Tasks', icon: 'check-circle', tint: 'cheese', group: 'core', order: 4, base: import.meta.url, desc: '待辦清單、四象限、1-3-5、小步驟', keywords: '任務 清單 todo GTD',
  tools: taskTools,
  acts: ({ one }) => (one?.kind === 'task' ? [{ label: '拆成小步驟', icon: 'list-tree', tool: 'split_task', args: { id: one.id } }, { label: '開始專注', icon: 'timer', tool: 'start_focus', args: { taskId: one.id } }, { label: '改到明天', icon: 'calendar-arrow-down', tool: 'update_task', args: { id: one.id, due: '明天' } }]
    : [{ label: '先做哪一件', icon: 'list-checks', tool: 'plan_day', args: {} }, { label: '排進空檔', icon: 'calendar-clock', run: async () => (await import('../calendar/sheets.mjs')).openArrange() }, { label: '過期的有哪些', icon: 'history', tool: 'list_tasks', args: { when: 'late' } }, { label: '這週要做什麼', icon: 'calendar-days', tool: 'list_tasks', args: { when: 'week' } }]),
  commands: [
    { id: 'tasks.135', title: '排今天的 1-3-5', icon: 'list-checks', keywords: '一件大事 三件 五件 優先 今天做什麼', run: () => go('#/tasks?view=today&as=135') },
    { id: 'tasks.matrix', title: '四象限', icon: 'squares-four', keywords: '重要 緊急 艾森豪 矩陣', run: () => go('#/tasks?view=all&as=matrix') },
    { id: 'tasks.late', title: '過期的待辦改到今天', icon: 'calendar-check', keywords: '逾期 延後 改期', run: lateToToday },
    { id: 'tasks.board', title: '待辦看板', icon: 'kanban', keywords: '狀態 進行中 kanban', run: () => go('#/tasks?view=all&as=board') },
    { id: 'tasks.done', title: '完成的紀錄', icon: 'checks', keywords: '做完 歷史 回顧', run: () => go('#/tasks?view=done') }
  ],
  quick: [{ id: 'task', title: '待辦', act: '加待辦', icon: 'check-circle', tint: 'cheese', order: 1, tool: 'create_task', hint: '例如：明天下午三點繳房租', args: async (t, ctx) => (await loadCalendarDraft()).readAs('task', t, ctx) }],
  settings: [{ id: 'tasks', cat: 'ui', page: true, title: '待辦', note: '起始頁、過期與已完成', icon: 'check-circle', order: 21, load: () => import('./settings.mjs') }],
  badge: () => openTasks().length || null,
  // 打開了「過期的自動改到今天」時，每天第一次開啟搬一次；原本就說好幾點的不搬，那是真的錯過了
  onBoot: () => ready.then(() => { const T = today(); if (!settings.peek('tasks.roll', false) || settings.peek('tasks.rolled') === T) return; settings.set('tasks.rolled', T); const l = store.all('task', { archived: false }).filter((t) => isLate(t) && !t.dueTime && !t.repeat); if (l.length) store.tx('過期的改到今天', () => l.forEach((t) => store.update(t.id, { due: T }))); })
});
