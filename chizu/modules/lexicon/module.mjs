import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'lexicon', name: '背單字', en: 'Lexicon', icon: 'exam', tint: 'taro', group: 'small', order: 26, base: import.meta.url, desc: '多語言單字、聽寫與測驗', keywords: '單字 詞彙 英文',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
