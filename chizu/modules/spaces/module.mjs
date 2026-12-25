import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { addReminders } from '../../core/remind.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { spaceTools } from './tools.mjs';

const data = () => import('./data.mjs');
export default defineModule({
  id: 'spaces', name: '我的空間', en: 'Spaces', icon: 'door-open', tint: 'taro', group: 'core', order: 11, base: import.meta.url, desc: '學習、創作、生活各一間，一鍵切換', keywords: '工作區 情境模式 上課 會議',
  tools: spaceTools,
  acts: ({ one }) => [one?.kind === 'space' && { label: '房間裡有什麼', icon: 'door-open', tool: 'list_space', args: { space: one.id } }],
  commands: [{ id: 'spaces.go', title: '換到另一間房', icon: 'door-open', keywords: '空間 情境 模式 上課 開會 工作區', run: () => go('#/spaces') }, { id: 'spaces.leave', title: '離開這間房', icon: 'log-out', keywords: '空間 情境 出來', run: () => data().then((d) => d.leave()) }],
  widgets: [{ id: 'spaces.doors', title: '空間', desc: '按一下就進到那間房', icon: 'door-open', sizes: ['s', 'm', 'l'], load: () => { loadCSS(new URL('./style.css', import.meta.url).href); return import('./widgets.mjs').then((m) => m.doors); } }],
  slots: { nav: { load: () => import('./nav.mjs').then((m) => m.NavRoom), order: 1 } },
  async onBoot() { const d = await data(); d.boot(); addReminders('spaces', d.reminders); }
});
