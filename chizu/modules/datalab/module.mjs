// 資料實驗室：丟一個檔進來，先看懂、再整理、再問問題。計算都在背景的 Worker，打開才載。
import { defineModule } from '../../core/registry.mjs';

export default defineModule({
  id: 'datalab', name: '資料實驗室', en: 'Data lab', icon: 'chart-line-up', tint: 'sea', group: 'tool', order: 12, base: import.meta.url, desc: '讀 CSV、Excel，算統計、畫圖', keywords: '分析 統計 圖表 csv',
  kinds: [{
    kind: 'dataset', name: '資料分析', icon: 'chart-line-up', color: 'sea', route: (o) => '#/datalab/' + o.id, text: (o) => [o.title, o.excerpt, ...(o.asks || []).map((a) => a.q)].filter(Boolean).join('\n'),
    sub: (o) => (o.shape ? `${o.shape.rows.toLocaleString()} 列・${o.shape.cols} 欄` : ''), defaults: () => ({ file: null, parts: [], steps: [], asks: [], shape: null, excerpt: '' })
  }],
  commands: [{ id: 'datalab.open', title: '分析一個檔案', icon: 'chart-line-up', keywords: 'csv excel 統計 資料 分析 清理', run: () => import('./start.mjs').then((m) => m.openFile()) }],
  tools: () => import('./toollist.mjs').then((m) => m.labTools)
});
