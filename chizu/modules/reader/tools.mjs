// 芝芝 AI、指令、自動化共用的閱讀工具。PDF 也算書，用同一組。
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, daysOf, fmtDuration } from '../../core/time.mjs';
import { fold } from '../../text/hans.mjs';
import { packOf, marksOf, isExcerpt, addMark, markHash, markPlace, percent, COLORS, STATUS } from './data.mjs';
import { searchPack, textAt, whereOf, placeAt } from './logic.mjs';
import { byDay, byBook } from './session.mjs';

const S = (description) => ({ type: 'string', description }), N = (description) => ({ type: 'number', description }), obj = (properties, required) => ({ type: 'object', properties, ...(required && { required }) }), BOOK = S('書名或編號；不寫就是最近在讀的那一本');
const key = (s) => fold(String(s || '')).toLowerCase().replace(/[\s《》「」]/g, ''), live = () => store.all('book'), hashOf = (b) => (b.format === 'pdf' ? '#/pdf/' : '#/reader/') + b.id;
/** 書名、編號，或「最近那一本」→ 書 */
export function findBook(ref) {
  const all = live(), want = key(ref); if (!want || /^(?:上次|最近|剛才|目前|現在)?(?:在讀)?(?:的)?(?:那本|這本|那一本|這一本)?書?$/.test(String(ref || ''))) { const b = all.filter((x) => x.readAt).sort((a, c) => (a.readAt < c.readAt ? 1 : -1))[0] || all[0]; if (!b) throw new Error('書架上還沒有書，先加一本。'); return b; }
  const hit = all.find((b) => b.id === ref) || all.find((b) => key(titleOf(b)) === want) || all.find((b) => key(titleOf(b)).includes(want)) || all.find((b) => want.includes(key(titleOf(b))) && key(titleOf(b)).length > 1); if (!hit) throw new Error(`書架上找不到「${String(ref).slice(0, 40)}」。`); return hit;
}
const known = (name) => { try { return findBook(name); } catch { return null; } }, blobOf = async (b) => { const x = await blobs.blob(b.blobId); if (!x) throw new Error('這本書的檔案不在這台裝置上。'); return x; };
async function packFor(b) { if (b.format === 'pdf' || b.refId) { const { loadSource } = await import('./source.mjs'), s = await loadSource(b.id); s.close(); return s.pack; } return packOf(b); }
/** 在一本書裡找字 → [{ where, text, open }] */
async function searchOne(b, query, max) {
  if (b.format === 'pdf') { const { findInPdf } = await import('../pdf/find.mjs'), r = await findInPdf(await blobOf(b), query, { max }); return { total: r.total, hits: r.hits.map((h) => ({ where: `第 ${h.page} 頁`, text: h.before + h.hit + h.after, open: `#/pdf/${b.id}?page=${h.page}` })) }; }
  const pack = await packFor(b), r = searchPack(pack, query, { fold, max }); return { total: r.total, hits: r.hits.map((h) => ({ where: whereOf(pack, h.c, h.from), text: h.before + h.hit + h.after, open: `#/reader/${b.id}?c=${h.c}&o=${h.from}` })) };
}
const colorOf = (c) => COLORS.find(([id, n]) => id === c || String(c || '').startsWith(n))?.[0] || settings.peek('reader.color', 'cheese');

export const tools = [
  { name: 'open_book', title: '打開一本書', icon: 'book-open', perm: 'read', keywords: '繼續讀 看書 閱讀 PDF 電子書', desc: '打開書架上的書或 PDF，接著上次讀到的地方；也可以指定頁碼、章節或百分之幾。', params: obj({ book: BOOK, page: N('PDF 的第幾頁'), chapter: S('章節名稱或第幾章'), percent: N('全書的百分之幾，0～100') }),
    match(text) { const m = /^(?:幫我)?(?:打開|開啟|繼續讀|接著讀|繼續看|讀)(?:一下)?(?:《(.+?)》|(.+?))(?:的?第\s*(\d+)\s*頁)?(?:這本書|這本)?$/.exec(text.trim()); if (/^(?:繼續讀書?|接著讀|繼續看書)$/.test(text.trim())) return { args: {}, score: .9 }; const b = m && known(m[1] || m[2]); return b ? { args: { book: titleOf(b), ...(m[3] && { page: +m[3] }) }, score: m[1] ? .95 : .82 } : null; },
    async run({ book, page, chapter, percent: pct }) {
      const b = findBook(book); let hash = hashOf(b); if (b.format === 'pdf') { if (page) hash += '?page=' + Math.max(1, Math.round(page)); }
      else if (chapter || pct !== undefined) { const pack = await packFor(b); if (chapter) { const n = /^\s*第?\s*(\d+)\s*[章回節]?\s*$/.exec(chapter), i = n ? +n[1] - 1 : pack.toc.find((t) => key(t.title).includes(key(chapter)))?.c ?? -1; if (i < 0 || i >= pack.chapters.length) throw new Error(`《${titleOf(b)}》裡找不到「${chapter}」這一章。`); hash += `?c=${i}`; } else { const p = placeAt(pack, Math.min(1, Math.max(0, pct / 100))); hash += `?c=${p.c}&o=${p.o}`; } }
      return { message: `打開《${titleOf(b)}》${percent(b) ? `，上次讀到 ${percent(b)}%` : ''}`, ids: [b.id], open: hash };
    } },
  { name: 'search_book', title: '在書裡找', icon: 'search', perm: 'read', keywords: '全文搜尋 書 PDF 哪一頁', desc: '在一本書（或書架上每一本）的內文裡找字，回傳前後文、章節或頁碼與可以打開的連結。', params: obj({ query: S('要找的字'), book: S('書名或編號；不寫就找書架上每一本'), limit: N('最多幾處，預設 20') }, ['query']),
    match(text) { const m = /^在?(?:《(.+?)》|(.{1,30}?)(?:這本書|那本書))(?:裡面?|中)?(?:找|搜尋|查)(?:一下)?[「『]?(.+?)[」』]?$/.exec(text.trim()), b = m && known(m[1] || m[2]); return b ? { args: { book: titleOf(b), query: m[3] }, score: .93 } : null; },
    async run({ query, book, limit = 20 }) {
      const q = String(query || '').trim(); if (!q) throw new Error('要找什麼字？'); const list = book ? [findBook(book)] : live().filter((b) => b.onShelf !== false).sort((a, c) => ((a.readAt || '') < (c.readAt || '') ? 1 : -1)).slice(0, 30), out = []; let total = 0; if (!list.length) throw new Error('書架上還沒有書，先加一本。');
      for (const b of list) { if (out.length >= limit) break; try { const r = await searchOne(b, q, limit - out.length); total += r.total; out.push(...r.hits.map((h) => ({ book: titleOf(b), ...h }))); } catch (e) { if (book) throw e; } }
      return { message: total ? `找到 ${total} 處「${q}」` : `沒有找到「${q}」`, data: out, ids: [...new Set(list.map((b) => b.id))].slice(0, 5), open: out[0]?.open };
    } },
  { name: 'read_book', title: '讀書的內容', icon: 'book-open-text', perm: 'read', keywords: '內文 章節 問書', desc: '拿一本書某一章（或 PDF 某幾頁）的文字，用來回答問題、整理重點。不寫章節會先回傳目錄。', params: obj({ book: BOOK, chapter: N('第幾章，從 1 開始'), from: N('從第幾個字開始'), max: N('最多幾個字，預設 6000') }),
    async run({ book, chapter, from = 0, max = 6000 }) { const b = findBook(book), pack = await packFor(b); if (!chapter) return { message: `《${titleOf(b)}》有 ${pack.chapters.length} 章`, data: { title: titleOf(b), author: b.author, chapters: pack.chapters.slice(0, 300).map((c, i) => ({ n: i + 1, title: whereOf(pack, i), chars: c.len })) }, ids: [b.id] }; const i = Math.round(chapter) - 1; if (i < 0 || i >= pack.chapters.length) throw new Error(`這本書只有 ${pack.chapters.length} 章。`); const t = textAt(pack, i), text = t.slice(from, from + Math.min(20000, max)); return { message: whereOf(pack, i), data: { chapter: i + 1, title: whereOf(pack, i), text, from, chars: t.length, more: from + text.length < t.length }, ids: [b.id], open: `#/reader/${b.id}?c=${i}` }; } },
  { name: 'highlight_text', title: '畫線', icon: 'highlighter', perm: 'create', keywords: '螢光筆 底線 眉批 標記', desc: '在書或 PDF 裡把一段原文標上顏色，可以順便寫一句眉批。text 要是書裡真的有的句子。', params: obj({ book: BOOK, text: S('要標的原文'), color: { type: 'string', enum: COLORS.map((c) => c[0]), description: 'cheese 黃、matcha 綠、sea 藍、strawberry 粉、taro 紫' }, type: { type: 'string', enum: ['highlight', 'underline', 'strike'] }, note: S('眉批') }, ['text']), brief: (a) => `標「${String(a.text || '').slice(0, 30)}」`,
    async run({ book, text, color, type = 'highlight', note = '' }) {
      const b = findBook(book), want = String(text || '').trim(); if (!want) throw new Error('要標哪一句？'); let data;
      if (b.format === 'pdf') { const { findInPdf } = await import('../pdf/find.mjs'), h = (await findInPdf(await blobOf(b), want, { max: 1 })).hits[0]; if (!h) throw new Error(`《${titleOf(b)}》裡找不到這一句。`); data = { page: h.page, quads: h.quads, top: h.top, text: h.hit }; }
      else { const pack = await packFor(b), h = searchPack(pack, want, { fold, max: 1 }).hits[0]; if (!h) throw new Error(`《${titleOf(b)}》裡找不到這一句。`); data = { c: h.c, from: h.from, to: h.to, text: textAt(pack, h.c).slice(h.from, h.to), where: whereOf(pack, h.c) }; }
      const m = addMark({ bookId: b.id, type: type === 'strike' && b.format !== 'pdf' ? 'highlight' : type, color: colorOf(color), note, ...data }); return { message: `在《${titleOf(b)}》${markPlace(m)}畫好線了`, ids: [m.id], open: markHash(m), undo: store.lastTx };
    } },
  { name: 'export_highlights', title: '匯出畫線', icon: 'notebook-pen', perm: 'create', keywords: '摘句 摘錄 眉批 筆記 卡片', desc: '把一本書的畫線與眉批匯出成閱讀筆記（之後會兩邊同步）、卡片，或只回傳文字。', params: obj({ book: BOOK, to: { type: 'string', enum: ['note', 'cards', 'text'], description: 'note 筆記、cards 卡片、text 只要文字' } }), brief: (a) => `匯出${a.book ? `《${a.book}》` : ''}的畫線`,
    match(text) { const m = /^(?:把|幫我把)?(?:《(.+?)》|(.{1,30}?))?的?(?:畫線|劃線|摘句|螢光筆|眉批)(?:都|全部)?(?:匯出|整理|存|做)成(筆記|卡片)$/.exec(text.trim()); return m ? { args: { ...((m[1] || m[2]) && { book: m[1] || m[2] }), to: m[3] === '卡片' ? 'cards' : 'note' }, score: .93 } : null; },
    async run({ book, to = 'note' }) {
      const b = findBook(book), marks = marksOf(b.id).filter(isExcerpt); if (!marks.length) throw new Error(`《${titleOf(b)}》還沒有畫線。`); if (to === 'text') return { message: `${marks.length} 處畫線`, data: marks.map((m) => ({ text: m.text, note: m.note, place: markPlace(m), open: markHash(m) })), ids: [b.id] };
      const sync = await import('./sync.mjs'); if (to === 'cards') { const r = await sync.marksToCards(marks, titleOf(b)); return { message: r.added ? `做好 ${r.added} 張卡片` : '這些卡片都做過了', ids: r.ids, open: '#/cards', undo: store.lastTx }; }
      const r = await sync.exportMarks(b.id); return { message: `${r.total} 處畫線收進筆記了`, ids: [r.noteId], open: '#/notes/' + r.noteId };
    } },
  { name: 'reading_stats', title: '看閱讀紀錄', icon: 'chart-column', perm: 'read', keywords: '讀了多久 閱讀時間 書', desc: '最近讀了多久、讀哪幾本、讀完幾本。', params: obj({ days: N('最近幾天，預設 7') }), match: (t) => (/(?:最近|這週|這個月|今天).{0,6}讀了(?:多久|幾本|哪些書|什麼書)|閱讀(?:時間|紀錄|統計)/.test(t) ? { args: { days: /今天/.test(t) ? 1 : /月/.test(t) ? 30 : 7 }, score: .9 } : null),
    run({ days = 7 }) { const day = byDay(), from = addDays(today(), 1 - Math.max(1, days)), sum = daysOf(from, today()).reduce((n, d) => n + (day.get(d) || 0), 0), books = [...byBook()].map(([id, m]) => ({ b: store.peek(id), m })).filter((x) => x.b && (x.b.readAt || '') >= from).sort((a, c) => c.m - a.m), done = live().filter((b) => b.status === 'done' && (b.finishedAt || '') >= from); return { message: sum >= 1 ? `最近 ${days} 天讀了${fmtDuration(sum)}${done.length ? `，讀完 ${done.length} 本` : ''}` : `最近 ${days} 天還沒有閱讀紀錄`, data: { minutes: Math.round(sum), books: books.slice(0, 10).map((x) => ({ title: titleOf(x.b), minutes: Math.round(x.m), percent: percent(x.b), status: STATUS[x.b.status] || '' })), finished: done.map(titleOf) }, ids: books.slice(0, 5).map((x) => x.b.id), open: '#/reader/log' }; } }
];
