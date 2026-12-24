// 第二大腦。開機只載入這份設定；主題、圖譜、問答都是打開才拿。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'brain', name: '第二大腦', en: 'Brain', icon: 'brain', tint: 'sea', group: 'learn', order: 3, base: import.meta.url, desc: '連結、問答、來源、重複與遺忘', keywords: '知識庫 圖譜 RAG PARA Zettelkasten 主題 MOC 雙向連結 常青筆記',
  kinds: [{ kind: 'pagesnap', name: '頁面快照', icon: 'camera', private: true, recent: false, route: (o) => '#/brain/snap/' + o.id, text: () => '' }],
  tools: () => Promise.all([import('./tools.mjs'), import('./more-tools.mjs')]).then((l) => l.flatMap((m) => m.list)),
  commands: [
    { id: 'brain.ask', title: '問我的筆記', icon: 'message-circle-question', keywords: '知識庫 問答 出處', run: () => go('#/brain/ask') },
    { id: 'brain.tidy', title: '整理筆記的連結', icon: 'link', keywords: '建議連結 重複 孤立 缺口', run: () => go('#/brain/tidy') },
    { id: 'brain.card', title: '寫一張卡片', icon: 'file-stack', keywords: '卡片盒 Zettelkasten 想法', run: async () => (await import('./box.mjs')).writeCard({ onDone: (o) => go('#/brain/box/' + o.id) }) },
    { id: 'brain.recall', title: '重溫舊筆記', icon: 'sprout', keywords: '遺忘曲線 常青 澆水 複習', run: () => go('#/brain/recall') },
    { id: 'brain.snap', title: '留一份知識庫快照', icon: 'camera', keywords: '備份 還原點', run: async () => (await import('./snaps.mjs')).takeWithToast() },
    { id: 'brain.pages', title: '頁面快照', icon: 'file-clock', keywords: '頁面快照 筆記快照', run: () => go('#/brain/pages') }
  ],
  widgets: [
    { id: 'brain.recall', title: '再看一眼', desc: '好久沒看的重要筆記', icon: 'sprout', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.Again) },
    { id: 'brain.lately', title: '最近在想', desc: '這幾週反覆寫到的主題', icon: 'brain', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.Lately) },
    { id: 'brain.find', title: '存起來的搜尋', desc: '把一個搜尋放在首頁', icon: 'magnifying-glass', sizes: ['m', 'l'], load: () => import('./widgets.mjs').then((m) => m.Saved) }
  ],
  settings: [{ id: 'search', title: '搜尋', icon: 'magnifying-glass', order: 9, load: () => import('./find-settings.mjs') }, { id: 'brain', title: '第二大腦', icon: 'brain', order: 41, load: () => import('./settings.mjs') }],
  samples: { load: () => import('./samples.mjs').then((m) => m.samples) }
});
