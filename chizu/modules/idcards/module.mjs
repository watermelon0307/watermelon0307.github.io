import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'idcards', name: '證件夾', en: 'ID cards', icon: 'identification-card', tint: 'cocoa', group: 'small', order: 14, base: import.meta.url, desc: '證件加密存放、到期提醒', keywords: '證件 護照',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
