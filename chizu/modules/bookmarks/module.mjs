// 書籤：像瀏覽器的首頁，常去的網站在最上面，其他的一找就有。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'bookmarks', name: '書籤', en: 'Bookmarks', icon: 'bookmark-simple', tint: 'strawberry', group: 'small', order: 11, base: import.meta.url, desc: '網址收藏、分類與失效檢查', keywords: '網址 收藏 我的最愛 稍後讀 匯入 pocket raindrop bookmark',
  kinds: [{ kind: 'bookmark', name: '書籤', icon: 'bookmark-simple', color: 'strawberry', recent: false, route: (o) => '#/bookmarks?at=' + o.id, text: (o) => [o.title, o.url, o.desc, o.folder].filter(Boolean).join('\n'), sub: (o) => [String(o.url || '').replace(/^https?:\/\/(www\.)?/, '').split('/')[0], o.folder].filter(Boolean).join('・'), defaults: { url: '', desc: '', folder: '', pinned: false, later: false, readAt: null, savedAt: null, check: null } }],
  tools: () => import('./tools.mjs').then((m) => m.tools),
  commands: [
    { id: 'bookmarks.add', title: '收藏一個網址', icon: 'bookmark-plus', keywords: '書籤 我的最愛 網站 新增', run: () => import('./edit.mjs').then((m) => m.openBookmark()) },
    { id: 'bookmarks.import', title: '把瀏覽器的書籤搬過來', icon: 'file-input', keywords: '匯入 chrome safari firefox pocket raindrop instapaper', run: () => go('#/bookmarks/port') }
  ],
  widgets: [{ id: 'bookmarks.pins', title: '常去的網站', desc: '釘選的書籤，按了就開', icon: 'bookmark-simple', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.Pins) }],
  samples: { load: () => import('./samples.mjs').then((m) => m.samples) }
});
