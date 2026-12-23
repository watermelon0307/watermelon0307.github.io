import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { METRICS, TEMPLATES, metricOf } from './metrics.mjs';
import { samples } from './samples.mjs';

const T = () => import('./tools.mjs'), S = { type: 'string' };
export default defineModule({
  id: 'dashboards', name: '儀表板', en: 'Dashboards', icon: 'gauge', tint: 'matcha', group: 'small', order: 24, base: import.meta.url, desc: '想知道的事，一頁看完', keywords: '統計 報表 數據 圖表 數字 週報 趨勢 比較',
  kinds: [{ kind: 'dashboard', name: '儀表板', icon: 'gauge', color: 'matcha', route: (o) => '#/dashboards/' + o.id, text: (o) => [o.title, ...(o.blocks || []).map((b) => b.title || metricOf(b.metric)?.ask() || '')].filter(Boolean).join('\n'), sub: (o) => `${(o.blocks || []).length} 塊`, defaults: { range: 'week', custom: null, blocks: [] } }],
  tools: [{ name: 'create_dashboard', title: '組一個儀表板', icon: 'gauge', perm: 'create', keywords: '統計 報表 數據 圖表 看板', desc: `把使用者的待辦、專注、記帳、習慣、專案、日程放在一頁看。用 template 或自己挑 blocks（最多 8 個，挑真的會回答他問題的就好）。可以用的：${METRICS.filter((m) => !m.private).map((m) => `${m.id}（${m.ask()}）`).join('、')}。`, params: { type: 'object', properties: { title: { ...S, title: '名稱' }, template: { ...S, enum: TEMPLATES.map((t) => t.id), title: '模板' }, blocks: { type: 'array', maxItems: 8, items: { ...S, enum: METRICS.map((m) => m.id) }, title: '要放的圖' }, range: { ...S, enum: ['today', 'week', 'month', 'quarter', 'year'], title: '時間範圍' } } }, brief: (a) => a.title || TEMPLATES.find((t) => t.id === a.template)?.name || '儀表板', match: async (t) => (await T()).matchDashboard(t), run: async (a) => (await T()).create(a) }],
  commands: [{ id: 'dashboards.open', title: '看我的數字', icon: 'gauge', keywords: '統計 報表 儀表板 數據', run: () => go('#/dashboards') }, { id: 'dashboards.new', title: '新的儀表板', icon: 'plus', keywords: '統計 報表', run: async () => { go('#/dashboards'); (await import('./panel.mjs')).openNew(); } }],
  widgets: [{ id: 'dashboards.numbers', title: '我的數字', desc: '儀表板上的答案，一行一個', icon: 'gauge', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.Numbers) }],
  samples
});
