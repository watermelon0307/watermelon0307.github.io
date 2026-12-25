import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { projectTools } from './tools.mjs';

export default defineModule({
  id: 'projects', name: '專案', en: 'Projects', icon: 'kanban', tint: 'caramel', group: 'core', order: 6, base: import.meta.url, desc: '看板、甘特、時間軸等十二種視圖', keywords: '看板 kanban 甘特',
  tools: projectTools,
  commands: [{ id: 'projects.new', title: '開新專案', icon: 'kanban', keywords: '新增專案 計畫 企劃 範本 旅行 報告 活動 搬家', run: () => go('#/projects?new=') }],
  quick: [{ id: 'project', title: '專案', act: '加專案', icon: 'kanban', tint: 'caramel', order: 5, tool: 'create_project', open: true, run: () => go('#/projects?new=') }],
  widgets: [{ id: 'projects.one', title: '盯著一個專案', desc: '一個專案的進度和下一步', icon: 'kanban', sizes: ['s', 'm', 'l'], load: () => import('./widgets.mjs').then((m) => m.one) }]
});
