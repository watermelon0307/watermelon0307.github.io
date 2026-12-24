import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'objects', name: '萬物', en: 'Objects', icon: 'cube', tint: 'taro', group: 'tool', order: 15, base: import.meta.url, desc: '人物、地點、書、作品、點子，彼此相連', keywords: '人物 地點 物件',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
