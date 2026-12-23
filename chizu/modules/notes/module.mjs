import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'notes', name: '筆記', en: 'Notes', icon: 'note', tint: 'taro', group: 'core', order: 5, base: import.meta.url, desc: '十八種筆記、雙向連結、模板', keywords: '文件 文檔 markdown',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
