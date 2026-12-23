import { defineModule, settled } from '../../core/registry.mjs';
export default defineModule({
  id: 'trash', name: '垃圾桶', en: 'Trash', icon: 'trash', group: 'system', order: 6, base: import.meta.url, required: true, desc: '刪掉的東西先放在這裡', keywords: '刪除 回收站 還原 救回',
  load: () => import('./view.mjs'), tools: () => import('./tools.mjs').then((m) => m.trashTools), onBoot: () => settled.then(() => import('./purge.mjs')).then((m) => m.startSweep())
});
