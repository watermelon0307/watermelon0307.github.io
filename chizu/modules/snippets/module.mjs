import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'snippets', name: '程式碼筆記', en: 'Snippets', icon: 'code', tint: 'sea', group: 'make', order: 8, base: import.meta.url, desc: '程式碼片段、語法上色、版本', keywords: 'code 程式',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
