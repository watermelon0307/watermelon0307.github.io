import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'tasks', name: '待辦', en: 'Tasks', icon: 'check-circle', tint: 'cheese', group: 'core', order: 4, base: import.meta.url, desc: '待辦清單、四象限、1-3-5、小步驟', keywords: '任務 清單 todo GTD',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
