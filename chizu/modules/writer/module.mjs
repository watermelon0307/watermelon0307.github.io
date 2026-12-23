// 寫作室：小說、劇本、文章。開機只載入這份設定，寫字的畫面、檢查、匯出都是用到才拿。
import { defineModule } from '../../core/registry.mjs';

const text = (bs) => (Array.isArray(bs) ? bs : []).map((b) => (typeof b?.content === 'string' ? b.content : '')).join('\n');
const shots = (l) => (Array.isArray(l) ? l : []).map((s) => [s?.view, s?.say, s?.cap].filter(Boolean).join(' ')).join('\n');
const open = (hash) => import('../../core/router.mjs').then((m) => m.go(hash));

export default defineModule({
  id: 'writer', name: '寫作室', en: 'Writer', icon: 'book-open-text', tint: 'taro', group: 'make', order: 7, base: import.meta.url, desc: '小說、劇本與長文章：章節、人物、伏筆、檢查與匯出', keywords: '小說 劇本 寫作 章節 投稿 報告 論文 Fountain EPUB',
  kinds: [
    { kind: 'manuscript', name: '作品', icon: 'book-open-text', color: 'taro', route: (o) => '#/writer/' + o.id, text: (o) => [o.title, o.line, o.notes, ...(o.people || []).map((p) => p?.name), ...(o.clues || []).map((c) => c?.text)].filter(Boolean).join('\n'), sub: (o) => o.line || { novel: '小說', script: '劇本', article: '文章' }[o.form] || '',
      defaults: { form: 'novel', style: null, line: '', author: '', cover: null, workId: null, people: [], places: [], clues: [], refs: [], citeStyle: 'apa', notes: '', goal: null, log: {}, last: null, vertical: false } },
    { kind: 'chapter', name: '章節', icon: 'file-text', color: 'taro', route: (o) => `#/writer/${o.bookId}/${o.id}`, text: (o) => [o.title, o.line, text(o.blocks), shots(o.shots)].filter(Boolean).join('\n'), sub: (o) => o.line || text(o.blocks).trim().slice(0, 60),
      defaults: { bookId: null, type: 'chapter', parentId: null, order: 0, blocks: [], status: 'draft', line: '', words: 0, when: '', place: '', pov: '', memo: '', review: null, comments: [] } }
  ],
  commands: [
    { id: 'writer-go', title: '接著寫', icon: 'feather', keywords: '寫作 小說 劇本 繼續 write', run: () => import('./open.mjs').then((m) => m.resume()) },
    { id: 'writer-new', title: '新作品', icon: 'book-open-text', keywords: '小說 劇本 文章 新書', run: () => import('./open.mjs').then((m) => m.openNew()) },
    { id: 'writer-compare', title: '比較兩份文件', icon: 'git-compare', keywords: '文檔比較 差異 版本 diff', run: () => open('#/writer/compare') }
  ],
  tools: () => import('./tools.mjs').then((m) => m.list),
  templates: () => import('./templates.mjs').then((m) => m.list),
  widgets: [{ id: 'writer.go', title: '接著寫', desc: '上次停在哪裡、今天寫了多少', icon: 'feather', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.Resume) }],
  samples: { load: () => import('./samples.mjs').then((m) => m.samples) }
});
