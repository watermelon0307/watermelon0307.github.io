import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'writer', name: '寫作室', en: 'Writer', icon: 'book-open-text', tint: 'taro', group: 'make', order: 7, base: import.meta.url, desc: '小說與劇本：章節、人物、時間線、世界觀', keywords: '小說 劇本 寫作',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
