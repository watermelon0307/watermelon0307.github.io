// PDF 工作室。書和批註的資料種類在 reader 裡，這裡只有畫面與改檔案的工具。
import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
export default defineModule({
  id: 'pdf', name: 'PDF 工作室', en: 'PDF', icon: 'file-pdf', tint: 'strawberry', group: 'tool', order: 4, desc: '閱讀、批註、合併、拆分', keywords: 'PDF 合併 拆分 批註 簽名 掃描 表單 浮水印 頁碼',
  base: import.meta.url,
  tools: () => import('./tools.mjs').then((m) => m.tools),
  commands: [
    { id: 'pdf-open', title: '打開 PDF', icon: 'file-pdf', keywords: '看 PDF 檔案', run: () => import('./home.mjs').then((m) => m.pickPdfs()) },
    { id: 'pdf-merge', title: '合併 PDF', icon: 'combine', keywords: '接在一起', run: () => import('./ops.mjs').then((m) => m.openMerge()) },
    { id: 'pdf-images', title: '圖片轉 PDF', icon: 'images', keywords: '照片 掃描', run: () => import('./ops.mjs').then((m) => m.openImages()) }
  ],
  finders: [{ id: 'pdf-page', title: '到第幾頁', order: 9, run: async (q) => { const m = /^(.{1,30}?)\s*第?\s*(\d{1,5})\s*頁$/.exec(q.trim()); if (!m) return []; const key = m[1].replace(/[《》\s]/g, '').toLowerCase(), { go } = await import('../../core/router.mjs'); return store.all('book').filter((b) => b.format === 'pdf' && b.title.replace(/\s/g, '').toLowerCase().includes(key) && +m[2] <= (b.pages || 0)).slice(0, 4).map((b) => ({ id: 'page-' + b.id, icon: 'file-pdf', title: `《${b.title}》第 ${+m[2]} 頁`, sub: '打開到這一頁', run: () => go(`#/pdf/${b.id}?page=${+m[2]}`) })); } }],
  opens: [{ title: '用 PDF 工作室打開', icon: 'file-pdf', exts: ['pdf'], run: (f) => import('../reader/open.mjs').then((m) => m.fromFile(f, { onShelf: false })) }]
});
