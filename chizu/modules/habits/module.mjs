import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { addReminders } from '../../core/remind.mjs';

export default defineModule({
  id: 'habits', name: '習慣島', en: 'Habits', icon: 'tree-palm', tint: 'matcha', group: 'core', order: 8, base: import.meta.url, desc: '想養成的習慣，各自長成島上的一樣東西', keywords: '打卡 習慣 每天 養成 追蹤 喝水 運動 早睡',
  commands: [
    { id: 'habits.new', title: '新的習慣', icon: 'plant', keywords: '養成 打卡 每天', run: () => go('#/habits/new') },
    { id: 'habits.list', title: '打勾習慣', icon: 'list-checks', keywords: '打卡 清單 今天', run: () => { settings.set('habits.view', 'list'); go('#/habits'); } }
  ],
  tools: () => import('./late.mjs').then((m) => m.tools),
  // 只有真的設了提醒的人才載入規則
  onBoot: () => { addReminders('habits', async (range) => { if (!settings.peek('habits.remind', true) || !store.all('habit').some((h) => h.reminders?.length && !h.paused)) return []; const L = await import('./logic.mjs'); return L.remindersBetween(range, { log: (h, d) => L.tap(store.peek(h.id), d), skip: (h, d) => L.setSkip(h.id, d), open: (h) => go(`#/focus?start=${L.targetOf(h)}&habit=${h.id}`) }); }); }
});
