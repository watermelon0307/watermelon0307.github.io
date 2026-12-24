import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'things', name: '收納盒', en: 'Things', icon: 'package', tint: 'cocoa', group: 'life', order: 5, base: import.meta.url, desc: '東西放哪裡、保固到什麼時候', keywords: '收納 物品 保固 位置',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
