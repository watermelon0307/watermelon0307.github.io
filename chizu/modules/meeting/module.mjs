import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'meeting', name: '會議室', en: 'Meeting', icon: 'users-three', tint: 'sea', group: 'ai', order: 6, base: import.meta.url, desc: '議程、投票、計時、決策與行動事項', keywords: '會議 開會 議程',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
