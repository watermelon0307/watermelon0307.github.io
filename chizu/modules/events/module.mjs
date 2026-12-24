import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'events', name: '活動簿', en: 'Events', icon: 'ticket', tint: 'strawberry', group: 'small', order: 13, base: import.meta.url, desc: '活動、票券與報名', keywords: '活動 票 演唱會',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
