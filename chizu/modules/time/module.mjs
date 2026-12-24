import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'time', name: '時間帳本', en: 'Time', icon: 'clock-clockwise', tint: 'matcha', group: 'tool', order: 13, base: import.meta.url, desc: '時間花在哪裡、工時與回放', keywords: '工時 時間分析 週報',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
