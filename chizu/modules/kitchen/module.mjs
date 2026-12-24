import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'kitchen', name: '廚房', en: 'Kitchen', icon: 'cooking-pot', tint: 'caramel', group: 'life', order: 3, base: import.meta.url, desc: '冰箱、食譜、購物清單', keywords: '食譜 冰箱 購物 買菜',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
