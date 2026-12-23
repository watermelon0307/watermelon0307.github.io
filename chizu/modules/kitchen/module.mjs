import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { addDays, today } from '../../core/time.mjs';

export default defineModule({
  id: 'kitchen', name: '廚房', en: 'Kitchen', icon: 'cooking-pot', tint: 'caramel', group: 'life', order: 3, base: import.meta.url, desc: '冰箱、食譜、購物清單', keywords: '食譜 冰箱 購物 買菜 菜單 過期',
  badge: () => { const end = addDays(today(), 1); return store.all('record', { archived: false }).filter((r) => r.home === '#/kitchen' && r.props?.expire && r.props.expire <= end).length; },
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [
    { id: 'kitchen.add', title: '放東西進冰箱', icon: 'refrigerator', keywords: '食材 買菜 保存期限', run: () => go('#/kitchen?add=1') },
    { id: 'kitchen.shop', title: '打開購物清單', icon: 'shopping-basket', keywords: '要買的 採買 賣場', run: () => go('#/kitchen/shop') },
    { id: 'kitchen.cook', title: '看能煮什麼', icon: 'chef-hat', keywords: '食譜 晚餐', run: () => go('#/kitchen/recipe') }
  ],
  widgets: [{ id: 'kitchen.soon', title: '冰箱先吃', desc: '快過期的東西', icon: 'refrigerator', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.SoonBox) }],
  samples: async (ctx) => (await import('./samples.mjs')).kitchenSamples(ctx),
  onBoot() { addReminders('kitchen', async (range) => (await import('./tools.mjs')).reminders(range, { on: settings.peek('kitchen.remind', true), at: settings.peek('kitchen.remindAt', '17:30') })); }
});
