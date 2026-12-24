import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'reader', name: '閱讀', en: 'Reader', icon: 'book-open', tint: 'cocoa', group: 'learn', order: 5, base: import.meta.url, desc: '電子書、文章、畫線與閱讀進度', keywords: '電子書 EPUB TXT 書',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
