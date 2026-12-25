import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import '../../flow/kinds.mjs';
import { flowTools } from './tools.mjs';
import { addFlowSamples } from './samples.mjs';
import { boot, engine, waiting } from './live.mjs';

// 挑一條來跑：從指令面板執行時用
const runOne = async () => (await import('./quick.mjs')).openQuick();
export default defineModule({
  id: 'flow', name: '自動化', en: 'Flow', icon: 'workflow', tint: 'caramel', group: 'ai', order: 3, base: import.meta.url, desc: '排程、觸發、節點編輯、執行紀錄', keywords: '工作流 workflow 排程 自動',
  tools: flowTools,
  acts: ({ one }) => (one?.kind === 'flow' ? [{ label: '這條在做什麼', icon: 'workflow', tool: 'get_workflow', args: { workflow: one.id } }, { label: '執行紀錄', icon: 'history', tool: 'get_workflow_runs', args: { workflow: one.id } }] : [{ label: '有哪些自動化', icon: 'workflow', tool: 'list_workflows', args: {} }, { label: '最近的執行', icon: 'history', tool: 'get_workflow_runs', args: {} }]),
  commands: [
    { id: 'flow.new', title: '新增自動化', icon: 'workflow', keywords: '工作流 建立 排程 自動', run: () => go('#/flow/new') },
    { id: 'flow.quick', title: '執行某條自動化', icon: 'play', keywords: '工作流 快捷 跑 手動', run: runOne },
    { id: 'flow.today', title: '今日自動化', icon: 'history', keywords: '自動化 紀錄 執行', run: () => go('#/flow/runs?days=1') },
    { id: 'flow.stop', title: '全部停止自動化', icon: 'octagon-x', keywords: '取消 停掉 中止', run: async () => { const [m, { toast }] = await Promise.all([engine(), import('../../core/ui.mjs')]), n = (await import('./live.mjs')).working.peek(); await m.stopAll(); toast(n ? `已停止 ${n} 個執行` : '目前沒有執行中的流程', { icon: 'octagon-x' }); } }
  ],
  quick: [{ id: 'flow', title: '自動化', act: '建自動化', icon: 'workflow', tint: 'caramel', order: 9, run: ({ text }) => go('#/flow/new' + (text ? '?text=' + encodeURIComponent(text) : '')) }],
  widgets: [
    { id: 'flow.status', title: '自動化狀態', desc: '今日執行與排程', icon: 'workflow', sizes: ['s', 'm', 'l'], load: () => import('./widgets.mjs').then((m) => m.status) },
    { id: 'flow.buttons', title: '快速執行', desc: '一鍵執行常用流程', icon: 'layout-grid', sizes: ['s', 'm', 'l'], load: () => import('./widgets.mjs').then((m) => m.buttons) }
  ],
  finders: [{ id: 'flow', title: '執行自動化', order: 6, run: async (q) => { const t = q.trim().toLowerCase(); if (t.length < 2) return []; return store.all('flow', { archived: false }).filter((f) => (f.title || '').toLowerCase().includes(t)).slice(0, 4).map((f) => ({ id: 'run-' + f.id, icon: 'play', title: `執行「${f.title}」`, sub: '立刻跑一次', run: async () => (await import('./quick.mjs')).runFromAnywhere(f.id) })); } }],
  settings: [{ id: 'flow', cat: 'ui', page: true, title: '自動化', note: '補跑、並行、通知、紀錄保留', icon: 'workflow', order: 30, load: () => import('./settings.mjs') }],
  slots: { overlay: { load: () => import('./float.mjs'), order: 6 } },
  samples: addFlowSamples,
  onBoot: boot,
  badge: () => waiting.value || null
});
