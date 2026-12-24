import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'mail', name: '信件', en: 'Mail', icon: 'envelope-simple', tint: 'caramel', group: 'ai', order: 7, base: import.meta.url, desc: '讀信、摘要、轉待辦、草稿與追蹤', keywords: '郵件 email 信箱',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
