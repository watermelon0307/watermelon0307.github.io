import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'subs',
  name: '訂閱簿',
  en: 'Subscriptions',
  icon: 'repeat',
  tint: 'caramel',
  group: 'small',
  order: 16,
  base: import.meta.url,
  desc: '每個月自動扣款的有哪些',
  keywords: '訂閱 會員 扣款',
  commands: [{ id: 'subs.new', title: '新增訂閱', icon: 'repeat', keywords: '會員 月費 扣款', run: () => go('#/subs?new=1') }],
  tools: () => import('./late.mjs').then((m) => m.tools)
});
