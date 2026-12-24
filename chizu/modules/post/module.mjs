import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'post', name: '郵局', en: 'Post', icon: 'mailbox', tint: 'caramel', group: 'small', order: 2, base: import.meta.url, desc: '寫給未來的信、時間膠囊', keywords: '未來信 時間膠囊',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
