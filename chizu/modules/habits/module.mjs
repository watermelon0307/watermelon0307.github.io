import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { addReminders } from '../../core/remind.mjs';
import { habitTools, habitReminders } from './tools.mjs';

export default defineModule({
  id: 'habits', name: '習慣島', short: '習慣', en: 'Habits', icon: 'island', tint: 'matcha', group: 'core', order: 8, base: import.meta.url, desc: '想養成的習慣，各自長成一座小島', keywords: '打卡 習慣',
  tools: habitTools,
  acts: ({ one }) => [one?.kind === 'habit' && { label: '記一次', icon: 'check', tool: 'log_habit', args: { id: one.id } }, { label: '今天還沒做的', icon: 'list-checks', tool: 'list_habits', args: { left: true } }, { label: '連續幾天了', icon: 'flame', tool: 'list_habits', args: {} }],
  commands: [{ id: 'habits.new', title: '養一個習慣', icon: 'island', keywords: '新增習慣 打卡 養成', run: () => go('#/habits?new=') }],
  onBoot() { addReminders('habits', habitReminders); }
});
