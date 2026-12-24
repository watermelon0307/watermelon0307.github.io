import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'genesis', name: 'Genesis', en: 'Genesis', icon: 'wand-sparkles', tint: 'cheese', group: 'make', order: 11, base: import.meta.url, desc: '說出想法，做出自己的小軟體', keywords: 'App 產生器 應用生成 無程式碼',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
