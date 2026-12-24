import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'slides', name: '簡報', en: 'Slides', icon: 'presentation-chart', tint: 'caramel', group: 'make', order: 6, base: import.meta.url, desc: '投影片、動畫、演講者備註', keywords: 'PPT 投影片 presentation',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
