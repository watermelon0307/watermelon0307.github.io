import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'board', name: '參考板', en: 'Reference board', icon: 'images-square', tint: 'strawberry', group: 'make', order: 3, base: import.meta.url, desc: '把參考圖攤開來看，取色、翻轉、批註', keywords: 'PureRef 情緒板 圖板',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
