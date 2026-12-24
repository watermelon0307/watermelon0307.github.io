// 研究室：一個題目一間，從問題、來源、筆記、證據走到結論。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const TYPE = { article: '期刊文章', book: '書', chapter: '書裡的一章', conf: '研討會論文', thesis: '學位論文', preprint: '預印本', report: '報告', news: '新聞報導', web: '網頁', video: '影片', interview: '訪談', file: '其他檔案' }, who = (o) => (Array.isArray(o.authors) ? o.authors : []).filter(Boolean).map((a) => a.literal || [a.given, a.family].filter(Boolean).join(' ')).join('、');
export default defineModule({
  id: 'research', name: '研究室', en: 'Research', icon: 'flask', tint: 'sea', group: 'learn', order: 4, base: import.meta.url, desc: '來源、證據矩陣、引用、觀點比較', keywords: '文獻 引用 APA MLA 證據 論文 報告 參考書目 競品 bibtex',
  kinds: [
    { kind: 'research', name: '研究題目', icon: 'flask', color: 'sea', route: (o) => '#/research/' + o.id, text: (o) => [o.title, o.why, ...(Array.isArray(o.claims) ? o.claims : []).map((c) => c?.text), ...(Array.isArray(o.events) ? o.events : []).map((e) => e?.text), o.conclusion].filter(Boolean).join('\n'), sub: (o) => (o.claims?.length ? `${o.claims.length} 個主張` : '剛開始'), defaults: { why: '', state: 'open', claims: [], log: [], table: null, events: [], feeds: [], conclusion: '' } },
    { kind: 'source', name: '來源', icon: 'book-marked', color: 'sea', route: (o) => '#/research/s/' + o.id, text: (o) => [o.title, who(o), o.container, o.publisher, o.abstract, o.note, o.doi].filter(Boolean).join('\n'), sub: (o) => [TYPE[o.type], who(o).slice(0, 30), String(o.date || '').slice(0, 4)].filter(Boolean).join('・'), defaults: { type: 'web', authors: [], editors: [], date: '', container: '', publisher: '', place: '', volume: '', issue: '', pages: '', edition: '', number: '', degree: '', doi: '', isbn: '', arxiv: '', url: '', accessed: '', lang: '', abstract: '', note: '', key: '', refs: [], cites: [], trust: {}, from: null, rooms: [] } },
    { kind: 'evidence', name: '摘錄', icon: 'quote', color: 'sea', recent: false, linkable: false, route: (o) => (o.roomId ? `#/research/${o.roomId}/evidence?e=${o.id}` : '#/research/s/' + o.sourceId), text: (o) => [o.quote, o.note].filter(Boolean).join('\n'), defaults: { roomId: null, claimId: '', sourceId: null, stance: 'for', quote: '', note: '', at: '', mark: null } }
  ],
  tools: () => import('./tools.mjs').then((m) => m.tools),
  commands: [
    { id: 'research.new', title: '開一個研究題目', icon: 'flask', keywords: '研究 論文 報告 新題目', run: () => import('./home.mjs').then((m) => m.openRoom()) },
    { id: 'research.source', title: '加一個來源', icon: 'book-plus', keywords: '文獻 DOI arXiv ISBN BibTeX RIS 論文', run: () => import('./add.mjs').then((m) => m.openAdd()) },
    { id: 'research.trace', title: '看一則內容的資料從哪裡來', icon: 'waypoints', keywords: '溯源 出處 引用 被誰用到', run: () => go('#/research/trace') }
  ],
  blocks: () => import('./block.mjs'),
  samples: { load: () => import('./samples.mjs').then((m) => m.samples) }
});
