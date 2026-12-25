import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { goalTools } from './tools.mjs';

export default defineModule({
  id: 'planner', name: '目標計畫', short: '目標', en: 'Planner', icon: 'target', tint: 'matcha', group: 'core', order: 7, base: import.meta.url, desc: '年、季、月、週的目標與進度', keywords: '目標 OKR SMART 規劃 季度',
  tools: goalTools,
  acts: ({ one }) => (one?.kind === 'goal' ? [{ label: '拆成小目標', icon: 'list-tree', tool: 'split_goal', args: { id: one.id } }] : [{ label: '目標的進度', icon: 'target', tool: 'list_goals', args: {} }]),
  commands: [{ id: 'planner.new', title: '訂目標', icon: 'target', keywords: '新增目標 OKR 年度計畫', run: () => go('#/planner?new=') }],
  quick: [{ id: 'goal', title: '目標', act: '加目標', icon: 'target', tint: 'matcha', order: 6, tool: 'create_goal', open: true, run: () => go('#/planner?new='), args: async (t) => { const r = (await import('./data.mjs')).readGoal(t); return { title: r.title || t, ...(r.period && { period: r.period }), ...(r.measure && { keyResults: [r.measure] }) }; } }],
  widgets: [{ id: 'planner.goals', title: '目標', desc: '這一段的目標和進度', icon: 'target', sizes: ['s', 'm', 'l'], load: () => import('./widgets.mjs').then((m) => m.goals) }]
});
