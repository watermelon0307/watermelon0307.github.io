// 閱讀：書架、閱讀畫面、畫線與閱讀紀錄。開機只載入這份設定。
import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
const FORMAT = { epub: 'EPUB', txt: 'TXT', md: 'Markdown', html: '網頁檔', pdf: 'PDF', web: '網頁', note: '筆記' }, KIND = { ink: '手寫', box: '方框', arrow: '箭頭', stamp: '圖章', sign: '簽名', note: '便條', bookmark: '書籤' };
const bookName = (id) => { const b = store.peek(id); return b ? `《${b.title || '未命名'}》` : ''; };
export default defineModule({
  id: 'reader', name: '閱讀', en: 'Reader', icon: 'book-open', tint: 'cocoa', group: 'learn', order: 5, base: import.meta.url, desc: '電子書、文章、畫線與閱讀進度', keywords: '電子書 EPUB TXT 書 書架 書籤 小說 朗讀 摘句 閱讀紀錄',
  kinds: [
    { kind: 'book', name: '書', icon: 'book-open', color: 'cocoa', route: (o) => (o.format === 'pdf' ? '#/pdf/' : '#/reader/') + o.id, text: (o) => [o.title, o.author, o.review, o.shelf].filter(Boolean).join('\n'), sub: (o) => [o.author, FORMAT[o.format], o.pct > 0 ? `讀到 ${Math.round(Math.min(1, +o.pct || 0) * 100)}%` : ''].filter(Boolean).join('・'), defaults: { title: '', author: '', format: 'txt', blobId: null, poster: null, refId: null, url: '', fileName: '', size: 0, lang: '', writing: 'horizontal', dir: 'ltr', chars: 0, pages: 0, onShelf: true, shelf: '', status: 'want', place: null, pct: 0, readAt: null, seconds: 0, startedAt: null, finishedAt: null, review: '', look: null, noteId: null, history: [], tags: [] } },
    { kind: 'mark', name: '畫線', icon: 'highlighter', color: 'cheese', recent: false, route: (o) => (o.page ? `#/pdf/${o.bookId}?page=${o.page}&mark=${o.id}` : `#/reader/${o.bookId}?mark=${o.id}`), text: (o) => [o.text, o.note].filter(Boolean).join('\n') || KIND[o.type] || '畫線', sub: (o) => [bookName(o.bookId), o.page ? `第 ${o.page} 頁` : o.where].filter(Boolean).join('・'), defaults: { bookId: null, type: 'highlight', color: 'cheese', text: '', note: '', page: 0, c: 0, from: 0, to: 0, where: '', noteOff: false } }
  ],
  tools: () => import('./tools.mjs').then((m) => m.tools),
  commands: [
    { id: 'reader-add', title: '加一本書', icon: 'book-plus', keywords: 'EPUB TXT PDF 匯入 書架', run: () => Promise.all([import('./shelf.mjs'), import('../../core/ui.mjs'), import('./data.mjs')]).then(async ([s, ui, d]) => s.addFiles(await ui.pickFiles({ accept: d.ACCEPT, multiple: true }))) },
    { id: 'reader-go', title: '接著讀', icon: 'book-open', keywords: '繼續 上次 書', run: async () => { const { go } = await import('../../core/router.mjs'), b = store.all('book').filter((x) => x.readAt && x.status !== 'done').sort((a, c) => (a.readAt < c.readAt ? 1 : -1))[0]; go(b ? (b.format === 'pdf' ? '#/pdf/' : '#/reader/') + b.id : '#/reader'); } }
  ],
  opens: [{ title: '放到書架', icon: 'book-open', exts: ['epub'], run: async ({ objId, name }) => (await import('./open.mjs')).fromFile({ objId, name }) }],
  widgets: [{ id: 'reading-now', title: '正在讀', desc: '點一下接著讀', icon: 'book-open', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.NowReading) }, { id: 'reading-quote', title: '摘句', desc: '每天翻出一句你畫過的', icon: 'quote', sizes: ['m', 'l'], load: () => import('./widgets.mjs').then((m) => m.Quote) }],
  samples: { load: () => import('./samples.mjs').then((m) => m.default) },
  onBoot() {
    // 畫線和筆記兩邊同步：真的有動到才載入那段程式
    store.on((e) => { if (e.type === 'change' && e.changes.some((c) => { const o = c.after || c.before; return o?.kind === 'mark' || (o?.kind === 'note' && o.type === 'reading'); })) import('./sync.mjs').then((m) => m.follow(e)).catch((x) => console.error('畫線同步沒有做成', x)); });
  }
});
