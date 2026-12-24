import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'calc', name: '計算', en: 'Calculator', icon: 'calculator', tint: 'cheese', group: 'tool', order: 9, base: import.meta.url, desc: '計算、換算、成本、報價、公式筆記', keywords: '計算機 單位 匯率 報價',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
