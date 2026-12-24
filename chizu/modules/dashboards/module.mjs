import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'dashboards', name: '儀表板', en: 'Dashboards', icon: 'gauge', tint: 'matcha', group: 'small', order: 24, base: import.meta.url, desc: '自己組的數字與圖表', keywords: '統計 報表',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
