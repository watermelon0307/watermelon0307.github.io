import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'receipts', name: '收據箱', en: 'Receipts', icon: 'receipt', tint: 'matcha', group: 'small', order: 15, base: import.meta.url, desc: '收據拍照、分類、對帳', keywords: '發票 收據',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
