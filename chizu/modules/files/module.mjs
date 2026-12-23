// 檔案櫃：所有檔案在一個地方找得到，看得出是誰在用。重的程式（預覽、整理、壓縮）用到才載入。
import { defineModule } from '../../core/registry.mjs';

const go = (h) => import('../../core/router.mjs').then((m) => m.go(h));
export default defineModule({
  id: 'files', name: '檔案櫃', en: 'Files', icon: 'folders', tint: 'caramel', group: 'tool', order: 1, base: import.meta.url, desc: '檔案、分類、重複、相似圖與空間', keywords: '文件 附件 空間 重複 照片 資料夾 改名 壓縮 pdf zip psd 3d',
  kinds: [{ kind: 'filebox', name: '檔案資料夾', icon: 'folder', color: 'caramel', recent: false, linkable: false, route: (o) => '#/files/box/' + o.id, defaults: { rule: null, order: 0 } }],
  tools: () => import('./tools.mjs').then((m) => m.fileTools),
  commands: [
    { id: 'files.add', title: '放進檔案', icon: 'file-plus', keywords: '上傳 匯入 附件 加入檔案', run: () => import('./acts.mjs').then((m) => m.pickAndAdd()).then((ids) => { if (ids?.length) go('#/files' + (ids.length === 1 ? '/all?f=' + ids[0] : '')); }) },
    { id: 'files.same', title: '找重複的檔案', icon: 'copy', keywords: '去重 相似 一樣', run: () => go('#/files/same') },
    { id: 'files.space', title: '看檔案佔多少空間', icon: 'chart-pie', keywords: '容量 清理 大檔案', run: () => go('#/files/space') },
    { id: 'files.tidy', title: '整理檔案', icon: 'wand-sparkles', keywords: '分類 歸檔 資料夾', run: () => go('#/files/tidy') }
  ],
  // 標題找不到、但內容裡有的文件
  finders: [{ id: 'files', title: '檔案內容', order: 60, run: async (q, { signal } = {}) => { if (q.trim().length < 2) return []; const m = await import('./find.mjs'); return m.findInside(q, signal); } }],
  captures: [{ id: 'files', title: '檔案', icon: 'file-plus', order: 50, run: ({ close }) => { close?.(); return import('./acts.mjs').then((m) => m.pickAndAdd()); } }],
  widgets: [{ id: 'files.recent', title: '最近的檔案', desc: '剛放進來的檔案和圖片', icon: 'folders', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs') }]
});
