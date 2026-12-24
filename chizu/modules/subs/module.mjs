import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'subs', name: '訂閱簿', en: 'Subscriptions', icon: 'repeat', tint: 'caramel', group: 'small', order: 16, base: import.meta.url, desc: '每個月自動扣款的有哪些', keywords: '訂閱 會員 扣款',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
