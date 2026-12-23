import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'planner', name: '計畫', en: 'Planner', icon: 'target', tint: 'matcha', group: 'core', order: 7, base: import.meta.url, desc: '年、季、月、週、日與 OKR', keywords: '目標 OKR SMART 規劃 季度',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
