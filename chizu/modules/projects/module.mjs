import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'projects', name: '專案', en: 'Projects', icon: 'kanban', tint: 'caramel', group: 'core', order: 6, base: import.meta.url, desc: '看板、甘特、時間軸等十二種視圖', keywords: '看板 kanban 甘特',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
