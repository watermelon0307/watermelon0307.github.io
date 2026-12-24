import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'database', name: '資料庫', en: 'Database', icon: 'database', tint: 'sea', group: 'tool', order: 2, base: import.meta.url, desc: '自己設計欄位、關聯與視圖', keywords: '表格 欄位 關聯 rollup',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
