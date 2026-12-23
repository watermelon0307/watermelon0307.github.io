import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'journal', name: '手帳', en: 'Journal', icon: 'notebook', tint: 'strawberry', group: 'core', order: 10, base: import.meta.url, desc: '紙張、貼紙、拼貼與每日日記', keywords: '日記 手帳 bullet',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
