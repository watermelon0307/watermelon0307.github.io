import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { rememberDays } from './source-days.mjs';
import { go } from '../../core/router.mjs';
import { addReminders } from '../../core/remind.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { habitTools, habitReminders } from './tools.mjs';

const css = () => loadCSS(new URL('./style.css', import.meta.url).href), W = (id, title, desc, icon, sizes, more) => ({ id: 'habits.' + id, title, desc, icon, sizes, tint: 'matcha', full: true, ...more, load: () => Promise.all([import('./widgets.mjs'), css()]).then(([m]) => m[id]) });
// 島上的東西只有習慣島自己看得到：不進搜尋、不能連結
const K = (kind, name, icon, route, defaults) => ({ kind, name, icon, color: 'matcha', noSearch: true, linkable: false, when: () => null, route, defaults });
export default defineModule({
  id: 'habits', name: '習慣島', short: '習慣', en: 'Habitopia', icon: 'island', tint: 'matcha', group: 'core', order: 8, base: import.meta.url, desc: '把每個小習慣，養成一座自己的小島', keywords: '打卡 習慣 養成 小島 葉幣 番茄鐘 habitopia',
  kinds: [K('isle', '小島佈置', 'island', (o) => '#/habits', { isle: '', items: [], spots: {} }), K('folk', '島民', 'users', () => '#/habits/folk', { who: '', isle: '', since: '', bond: 0, hat: '' }), K('seed', '習慣種子', 'sprout', () => '#/habits?build=1', { habitId: null, used: null }), K('isleshot', '小島照片', 'camera', () => '#/habits/album', { isle: '', blob: null, date: null }), K('islefriend', '朋友的島', 'map', (o) => '#/habits/visit?id=' + o.id, { data: null })],
  tools: habitTools,
  acts: ({ one }) => [one?.kind === 'habit' && { label: '記一次', icon: 'check', tool: 'log_habit', args: { id: one.id } }, { label: '今天還沒做的', icon: 'list-checks', tool: 'list_habits', args: { left: true } }, { label: '這週的習慣', icon: 'chart-column', tool: 'habit_report', args: { range: 'week' } }, { label: '抽個小任務', icon: 'dice-5', tool: 'draw_task', args: {} }],
  commands: [{ id: 'habits.new', title: '養一個習慣', icon: 'island', keywords: '新增習慣 打卡 養成', run: () => go('#/habits?new=') }, { id: 'habits.build', title: '佈置小島', icon: 'hammer', keywords: '習慣島 建造 家具', run: () => go('#/habits?build=1') }, { id: 'habits.coach', title: '島嶼管家芝芝', icon: 'sparkle', keywords: '習慣計畫 調整 回顧', run: () => css().then(() => import('./coach.mjs')).then((m) => m.openCoach()) }, { id: 'habits.rest', title: '習慣休息模式', icon: 'moon', keywords: '生病 旅行 考試 暫停', run: () => css().then(() => import('./rest.mjs')).then((m) => m.openRest()) }],
  widgets: [W('isle', '島嶼狀態', '小島現在的樣子和今天的進度', 'island', ['s', 'm', 'l']), W('tap', '快捷打卡', '點一下就記一次', 'check-circle', ['s', 'm', 'l'])],
  async onBoot() {
    addReminders('habits', habitReminders);
    const early = new Map();
    const stop = store.on(e => rememberDays(early, e.changes));
    try {
      const links = await import('./links.mjs');
      links.watch(early);
    } finally { stop(); }
  }
});
