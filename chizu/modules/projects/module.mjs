import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'projects', name: '專案', en: 'Projects', icon: 'kanban', tint: 'caramel', group: 'core', order: 6, base: import.meta.url, desc: '看板、甘特、時間軸等十二種視圖', keywords: '看板 kanban 甘特 里程碑 進度 範本 時間軸 專案管理',
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [
    { id: 'projects.new', title: '建立專案', icon: 'kanban', keywords: '新專案 規劃', run: () => go('#/projects/new') },
    { id: 'projects.care', title: '哪個專案需要看一下', icon: 'gauge', keywords: '進度 落後 卡住 過期', run: () => go('#/projects') }
  ],
  widgets: [{ id: 'projects.one', title: '一個專案', desc: '做到哪裡、接下來三件事', icon: 'kanban', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.One) }]
});
