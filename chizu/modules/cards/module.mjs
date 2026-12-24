import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'cards', name: '知識卡', en: 'Flashcards', icon: 'cards-three', tint: 'cheese', group: 'learn', order: 2, base: import.meta.url, desc: '閃卡、背單字、間隔複習', keywords: 'Anki 單字 背單字 複習 閃卡',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
