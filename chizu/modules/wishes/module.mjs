import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'wishes', name: '願望樹', en: 'Wishes', icon: 'tree', tint: 'matcha', group: 'small', order: 17, base: import.meta.url, desc: '想要的、想去的、想成為的', keywords: '願望 夢想 清單',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
