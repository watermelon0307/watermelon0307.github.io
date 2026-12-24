import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'wardrobe', name: '衣櫃', en: 'Wardrobe', icon: 'coat-hanger', tint: 'taro', group: 'life', order: 4, base: import.meta.url, desc: '衣服、穿搭、洗滌與季節', keywords: '衣服 穿搭',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
