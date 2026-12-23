import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

let askOf = () => '';                                                               // 圖的問題（「這週專注多久」），工具載入後才有，給搜尋用
export default defineModule({
  id: 'dashboards', name: '儀表板', en: 'Dashboards', icon: 'gauge', tint: 'matcha', group: 'small', order: 24, base: import.meta.url, desc: '想知道的事，一頁看完', keywords: '統計 報表 數據 圖表 數字 週報 趨勢 比較',
  kinds: [{ kind: 'dashboard', name: '儀表板', icon: 'gauge', color: 'matcha', route: (o) => '#/dashboards/' + o.id, text: (o) => [o.title, ...(o.blocks || []).map((b) => b.title || askOf(b.metric))].filter(Boolean).join('\n'), sub: (o) => `${(o.blocks || []).length} 塊`, defaults: { range: 'week', custom: null, blocks: [] } }],
  tools: () => import('./tools.mjs').then((m) => { askOf = (id) => m.metricOf(id)?.ask() || ''; return m.dashboardTools; }),
  commands: [{ id: 'dashboards.open', title: '看我的數字', icon: 'gauge', keywords: '統計 報表 儀表板 數據', run: () => go('#/dashboards') }, { id: 'dashboards.new', title: '新的儀表板', icon: 'plus', keywords: '統計 報表', run: async () => { go('#/dashboards'); (await import('./panel.mjs')).openNew(); } }],
  widgets: [{ id: 'dashboards.numbers', title: '我的數字', desc: '儀表板上的答案，一行一個', icon: 'gauge', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.Numbers) }],
  samples: { load: () => import('./samples.mjs').then((m) => m.samples) }
});
