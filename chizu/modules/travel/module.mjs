import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'travel', name: '旅行', en: 'Travel', icon: 'suitcase-rolling', tint: 'sea', group: 'life', order: 9, base: import.meta.url, desc: '行程、行李、票券、花費', keywords: '旅遊 行李 出國',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
