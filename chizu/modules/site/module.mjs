import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'site', name: '個人網站', en: 'Site', icon: 'globe-hemisphere-east', tint: 'sea', group: 'tool', order: 14, base: import.meta.url, desc: '把筆記與作品變成一個網站', keywords: '作品集 部落格 發布',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
