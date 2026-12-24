import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'datalab', name: '資料實驗室', en: 'Data lab', icon: 'chart-line-up', tint: 'sea', group: 'tool', order: 12, base: import.meta.url, desc: '讀 CSV、Excel，算統計、畫圖', keywords: '分析 統計 圖表 csv',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
