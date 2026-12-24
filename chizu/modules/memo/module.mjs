import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'memo', name: '便簽', en: 'Memo', icon: 'notepad', tint: 'cheese', group: 'small', order: 3, base: import.meta.url, desc: '極簡速記，寫完就走', keywords: '速記 便條',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
