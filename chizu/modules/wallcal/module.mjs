import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'wallcal', name: '日曆牆', en: 'Wall calendar', icon: 'calendar', tint: 'sea', group: 'small', order: 19, base: import.meta.url, desc: '一整年攤開來看', keywords: '年曆 全年',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
