import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'sheet', name: '試算表', en: 'Sheets', icon: 'table', tint: 'matcha', group: 'make', order: 5, base: import.meta.url, desc: '公式、篩選、排序、資料驗證', keywords: 'Excel 表格 xlsx csv',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
