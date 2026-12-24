import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'forms', name: '表單', en: 'Forms', icon: 'list-checks', tint: 'matcha', group: 'tool', order: 3, base: import.meta.url, desc: '問卷、報名、統計', keywords: '問卷 投票 報名',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
