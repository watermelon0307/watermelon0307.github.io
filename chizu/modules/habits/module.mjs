import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'habits', name: '習慣島', en: 'Habits', icon: 'island', tint: 'matcha', group: 'core', order: 8, base: import.meta.url, desc: '想養成的習慣，各自長成一座小島', keywords: '打卡 習慣',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
