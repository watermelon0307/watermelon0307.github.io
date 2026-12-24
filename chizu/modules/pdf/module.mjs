import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'pdf', name: 'PDF 工作室', en: 'PDF', icon: 'file-pdf', tint: 'strawberry', group: 'tool', order: 4, base: import.meta.url, desc: '閱讀、批註、合併、拆分', keywords: 'PDF 合併 拆分 批註',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
