import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'thinking', name: '思考室', en: 'Thinking', icon: 'lightbulb', tint: 'cheese', group: 'small', order: 25, base: import.meta.url, desc: '換個角度想：六頂帽子、反問、類比', keywords: '腦力激盪 思考 靈感雷達',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
