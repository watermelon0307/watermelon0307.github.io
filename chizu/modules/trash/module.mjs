import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'trash', name: '垃圾桶', en: 'Trash', icon: 'trash', group: 'system', order: 6, base: import.meta.url, desc: '刪掉的東西先放在這裡', keywords: '刪除 回收站',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
