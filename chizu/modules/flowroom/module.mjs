import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'flowroom', name: '流程室', en: 'Flowcharts', icon: 'tree-structure', tint: 'caramel', group: 'small', order: 27, base: import.meta.url, desc: '流程圖與步驟', keywords: '流程圖',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
