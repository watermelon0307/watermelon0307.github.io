import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'home', name: '家務', en: 'Home', icon: 'broom', tint: 'sea', group: 'life', order: 8, base: import.meta.url, desc: '輪流做的家事與家裡的大小事', keywords: '家事 打掃 家庭',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
