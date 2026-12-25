import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { dbTools } from './tools.mjs';

const add = async () => (await import('./view.mjs')).openNew(go);
export default defineModule({
  id: 'database', name: '資料庫', en: 'Database', icon: 'database', tint: 'sea', group: 'tool', order: 2, base: import.meta.url, desc: '自己設計欄位、關聯與視圖', keywords: '表格 欄位 關聯 rollup 清單 collection',
  tools: dbTools,
  commands: [{ id: 'database.new', title: '新增資料庫', icon: 'database', keywords: '表格 範本 匯入 csv excel', run: add }],
  widgets: [{ id: 'database.recent', title: '資料庫', desc: '最近打開的', icon: 'database', tint: 'sea', sizes: ['s', 'm', 'l'], load: () => import('./widgets.mjs').then((m) => m.recent) }]
});
