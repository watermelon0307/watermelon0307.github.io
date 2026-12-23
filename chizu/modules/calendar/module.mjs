import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'calendar', name: '日程', en: 'Calendar', icon: 'calendar-dots', tint: 'sea', group: 'core', order: 3, base: import.meta.url, desc: '行事曆、提醒、找空檔、農曆節氣', keywords: '行事曆 日曆 起司日曆 schedule',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
