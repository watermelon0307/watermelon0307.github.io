import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import '../../flow/kinds.mjs';
import { boot, waiting } from './live.mjs';
import { has } from '../../core/find.mjs';

// 挑一條來跑：從指令面板執行時用
const runOne = async () => (await import('./quick.mjs')).openQuick();
export default defineModule({
  id: 'flow', name: '自動化', en: 'Flow', icon: 'workflow', tint: 'caramel', group: 'ai', order: 3, base: import.meta.url, desc: '排程、觸發、節點編輯、執行紀錄', keywords: '工作流 workflow 排程 自動',
  // 分享頁存的模板；模板市場讀出來放在「我的模板」
  kinds: [{ kind: 'flowtpl', name: '自動化模板', icon: 'bookmark', color: 'cheese', route: (o) => '#/flow/market/' + o.id, text: (o) => [o.title, o.desc].filter(Boolean).join('\n'), sub: (o) => o.desc || '' }],
  templates: () => import('./samples.mjs').then((m) => m.flowTemplates),
  // 排程說明（清單上的「每天 07:00」）跟著一起載入
  tools: () => Promise.all([import('./tools.mjs'), import('../../flow/triggers.mjs')]).then(([m]) => m.flowTools),
  commands: [
    { id: 'flow.new', title: '新增自動化', icon: 'workflow', keywords: '工作流 建立 排程 自動', run: () => go('#/flow/new') },
    { id: 'flow.quick', title: '執行某條自動化', icon: 'play', keywords: '工作流 快捷 跑 手動', run: runOne },
    { id: 'flow.today', title: '今天自動跑了什麼', icon: 'history', keywords: '自動化 紀錄 執行', run: () => go('#/flow/runs?days=1') },
    { id: 'flow.stop', title: '緊急停止全部自動化', icon: 'octagon-x', keywords: '取消 停掉 中止', run: async () => (await import('./settings.mjs')).askStop() }
  ],
  widgets: [
    { id: 'flow.status', title: '自動化狀態', desc: '今天跑了什麼、接下來是什麼', icon: 'workflow', sizes: ['s', 'm', 'l'], load: () => import('./widgets.mjs').then((m) => m.status) },
    { id: 'flow.buttons', title: '快速執行', desc: '常用的自動化，按一下就跑', icon: 'layout-grid', sizes: ['s', 'm', 'l'], load: () => import('./widgets.mjs').then((m) => m.buttons) }
  ],
  finders: [{ id: 'flow', title: '執行自動化', order: 6, run: async (q) => { const t = q.trim().toLowerCase(); if (t.length < 2) return []; return store.all('flow', { archived: false }).filter((f) => has(f.title, t)).slice(0, 4).map((f) => ({ id: 'run-' + f.id, icon: 'play', title: `執行「${f.title}」`, sub: '立刻跑一次', run: async () => (await import('./quick.mjs')).runFromAnywhere(f.id) })); } }],
  settings: [{ id: 'flow', title: '自動化', icon: 'workflow', order: 30, load: () => import('./settings.mjs') }],
  slots: { overlay: { load: () => import('./float.mjs'), order: 6 } },
  samples: { load: () => import('./samples.mjs').then((m) => m.addFlowSamples) },
  onBoot: boot,
  badge: () => waiting.value || null
});
