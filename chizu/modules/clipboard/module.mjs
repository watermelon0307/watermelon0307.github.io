import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'clipboard', name: '剪貼簿', en: 'Clipboard', icon: 'clipboard', tint: 'cocoa', group: 'tool', order: 5, base: import.meta.url, desc: '複製過的東西，找得回來', keywords: '複製 貼上 歷史',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
