import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'files', name: '檔案櫃', en: 'Files', icon: 'folders', tint: 'caramel', group: 'tool', order: 1, base: import.meta.url, desc: '檔案、分類、重複、相似圖與空間', keywords: '文件 附件 空間 重複',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
