import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'mascot', name: '桌寵', en: 'Mascot', icon: 'cat', tint: 'cheese', group: 'system', order: 9, base: import.meta.url, desc: '芝芝的房間：衣服、動作與陪伴', keywords: '寵物 芝芝 桌面寵物',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
