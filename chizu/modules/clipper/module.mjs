import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const words = (list) => (Array.isArray(list) ? list : []).map((b) => [b?.content, b?.caption, ...(Array.isArray(b?.rows) ? b.rows.flat() : []), b?.children ? words(b.children) : ''].filter((x) => typeof x === 'string').join(' ')).join('\n');
export default defineModule({
  id: 'clipper', name: '網頁剪藏', en: 'Clipper', icon: 'scissors', tint: 'caramel', group: 'learn', order: 6, base: import.meta.url, desc: '把網頁剪下來讀、畫線、問問題', keywords: '剪藏 稍後閱讀 網頁 文章 螢光筆 分頁 工作階段 擴充功能 書籤小程式 read later',
  kinds: [
    { kind: 'webclip', name: '剪藏', icon: 'scissors', color: 'caramel', route: (o) => '#/clipper/' + o.id, text: (o) => [o.title, o.site, o.byline, o.excerpt, words(o.blocks), ...(o.marks || []).map((m) => m.note)].filter(Boolean).join('\n'), sub: (o) => [o.site, o.excerpt].filter(Boolean).join('・').slice(0, 80),
      defaults: { url: '', site: '', byline: '', published: '', lang: '', excerpt: '', cover: null, blocks: [], state: 'new', progress: 0, readAt: null, marks: [], trans: null, check: null, part: false, via: '' } },
    { kind: 'tabset', name: '分頁組', icon: 'layers', color: 'sea', route: (o) => '#/clipper/tabs/' + o.id, text: (o) => [o.title, o.note, ...(o.urls || []).flatMap((x) => [x.title, x.url])].filter(Boolean).join('\n'), sub: (o) => `${(o.urls || []).length} 個分頁`, defaults: { urls: [], note: '', openedAt: null } }
  ],
  tools: () => import('./tools.mjs').then((m) => m.tools),
  commands: [
    { id: 'clipper.take', title: '剪一個網頁', icon: 'scissors', keywords: '剪藏 存網頁 稍後讀 網址', run: () => go('#/clipper?add=1') },
    { id: 'clipper.open', title: '開網頁', icon: 'globe', keywords: '瀏覽器 上網 網址 網站 browser', run: () => go('#/clipper/open') },
    { id: 'clipper.ways', title: '在瀏覽器裡一按就剪下來', icon: 'puzzle', keywords: '書籤小程式 擴充功能 bookmarklet extension', run: () => go('#/clipper/ways') },
    { id: 'clipper.tabs', title: '打開存好的分頁組', icon: 'layers', keywords: '工作階段 分頁 群組 session', run: () => go('#/clipper/tabs') }
  ],
  widgets: [{ id: 'clipper.later', title: '稍後讀', desc: '還沒讀的文章', icon: 'book-open', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.Later) }],
  samples: { load: () => import('./samples.mjs').then((m) => m.samples) }
});
