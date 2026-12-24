import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'countdown', name: '倒數', en: 'Countdown', icon: 'hourglass-medium', tint: 'strawberry', group: 'small', order: 1, base: import.meta.url, desc: '重要的日子還有幾天', keywords: '紀念日 倒數日',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
