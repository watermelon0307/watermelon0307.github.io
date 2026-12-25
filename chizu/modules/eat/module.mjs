import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { eatTools } from './tools.mjs';

export default defineModule({
  id: 'eat', name: '吃什麼', en: 'What to eat', icon: 'utensils', tint: 'caramel', group: 'life', order: 3, base: import.meta.url, desc: '從自己的清單幫忙選一餐', keywords: '午餐 晚餐 餐廳 美食 選擇困難 隨機 food',
  kinds: [{ kind: 'dish', name: '想吃的', icon: 'utensils', color: 'caramel', route: (o) => '#/eat?at=' + o.id, defaults: { meals: [], way: null, price: null, rate: null, note: '', off: false, eaten: [] } }],
  tools: eatTools,
  commands: [{ id: 'eat.open', title: '吃什麼', icon: 'utensils', keywords: '午餐 晚餐 選一個', run: () => go('#/eat') }],
  widgets: [{ id: 'eat.pick', title: '吃什麼', desc: '幫忙想一個', icon: 'utensils', tint: 'caramel', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.pick) }]
});
