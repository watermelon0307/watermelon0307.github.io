import { defineModule } from '../../core/registry.mjs';

const GO = (id, title, icon, hash, keywords) => ({ id: 'planner.' + id, title, icon, keywords, run: () => import('../../core/router.mjs').then((r) => r.go(hash)) });
const W = (id, title, desc, icon, sizes) => ({ id: 'planner.' + id, title, desc, icon, sizes, load: () => import('./widgets.mjs').then((m) => m[id]) });

export default defineModule({
  id: 'planner', name: '計畫', en: 'Planner', icon: 'target', tint: 'matcha', group: 'core', order: 7, base: import.meta.url, desc: '年、季、月、週、日與 OKR', keywords: '目標 OKR SMART 規劃 季度',
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [
    GO('new', '新目標', 'target', '#/planner/new', '目標 OKR SMART 計畫'), GO('week', '排這一週', 'calendar-range', '#/planner/plan', '每週計畫 週計畫'), GO('day', '排今天', 'sun', '#/planner/day', '每日計畫 1-3-5 時間塊'),
    GO('back', '從截止日倒推', 'flag', '#/planner/back', '反向排程 期限'), GO('sim', '試算完成日', 'chart-line', '#/planner/sim', '模擬 計畫模擬器 如果'), GO('review', '每週回顧', 'notebook-pen', '#/planner/review', 'GTD 週回顧'),
    { id: 'planner.easy', title: '今天很累，少做一點', icon: 'feather', keywords: '低負擔 休息', run: () => import('./moves.mjs').then((m) => m.openEasy()) }
  ],
  widgets: [W('goals', '目標', '這一季和這個月做到哪裡', 'target', ['s', 'm', 'l']), W('focus', '這週三件', '這週最重要的三件事', 'star', ['s', 'm'])],
  settings: [{ id: 'planner', title: '規劃', icon: 'target', order: 13, load: () => import('./settings.mjs') }],
  samples: (kit) => import('./samples.mjs').then((m) => m.samples(kit))
});
