import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'research', name: '研究室', en: 'Research', icon: 'flask', tint: 'sea', group: 'learn', order: 4, base: import.meta.url, desc: '來源、證據矩陣、引用、觀點比較', keywords: '文獻 引用 APA MLA 證據',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
