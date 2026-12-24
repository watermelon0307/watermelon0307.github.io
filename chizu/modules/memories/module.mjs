import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'memories', name: '回憶館', en: 'Memories', icon: 'images', tint: 'strawberry', group: 'life', order: 11, base: import.meta.url, desc: '相簿、人生地圖、年度報告', keywords: '相簿 回顧 人生地圖 年度報告',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
