import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'sync', name: '同步與備份', en: 'Sync', icon: 'cloud-arrow-up', tint: 'sea', group: 'system', order: 4, base: import.meta.url, desc: '備份、搬家、WebDAV、Obsidian、S3', keywords: '備份 匯出 匯入 同步 WebDAV',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
