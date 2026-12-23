import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'store', name: '擴充商店', en: 'Extensions', icon: 'storefront', tint: 'caramel', group: 'system', order: 7, base: import.meta.url, desc: '主題、小工具、模板與外掛', keywords: '外掛 插件 商店',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
