import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'inbox', name: '收件箱', en: 'Inbox', icon: 'tray', tint: 'caramel', group: 'core', order: 2, base: import.meta.url, desc: '想到什麼先丟進來，晚一點再整理', keywords: '收集 腦袋清空 靈感',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
