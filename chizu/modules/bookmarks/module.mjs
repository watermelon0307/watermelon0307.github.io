import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'bookmarks', name: '書籤', en: 'Bookmarks', icon: 'bookmark-simple', tint: 'strawberry', group: 'small', order: 11, base: import.meta.url, desc: '網址收藏、分類與失效檢查', keywords: '網址 收藏',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
