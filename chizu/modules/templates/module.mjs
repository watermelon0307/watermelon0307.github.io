import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'templates', name: '模板工廠', en: 'Templates', icon: 'stamp', tint: 'cheese', group: 'system', order: 8, base: import.meta.url, desc: '把任何頁面存成模板，下次直接用', keywords: '模板 範本',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
