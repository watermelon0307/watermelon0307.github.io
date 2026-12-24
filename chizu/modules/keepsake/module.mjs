import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'keepsake', name: '紀念冊', en: 'Keepsake', icon: 'heart', tint: 'strawberry', group: 'small', order: 18, base: import.meta.url, desc: '重要的日子與它的樣子', keywords: '紀念日 紀念',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
