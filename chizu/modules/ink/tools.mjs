// 芝芝、指令列、自動化用的手寫工具
import { store } from '../../core/store.mjs';
import { route } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { canShareWithAI } from '../../core/registry.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { createNote, findNote } from '../notes/data.mjs';
import { createInk, newPage, pagesOf, savePages, inkTitle, inkNotes } from './data.mjs';
import { paperName } from './engine/paper.mjs';
import { readText as read, inReadingOrder } from './read.mjs';
import { toGraph, toTree, toOutline } from './group.mjs';

const kind = (p) => (p === 'blank' ? '' : p), say = (t) => { throw new Error(t); };
function pick(id, ctx) {
  const now = route.peek(), at = id || (['ink', 'notes'].includes(now.id) && now.path?.[0]) || inkNotes()[0]?.id, n = at ? findNote(at) : null; if (!n) say('還沒有手寫的筆記。');
  if (!pagesOf(n).length) say(`「${inkTitle(n)}」裡面沒有手寫。`); if (ctx?.source === 'ai' && !canShareWithAI(n)) say('這一本設成不給芝芝看。'); return n;
}
const readText = (strokes, o) => read(strokes, { ...o, send: true });                       // 開口要芝芝讀這一頁，就是答應給它看
const pageAt = (n, page) => { const l = pagesOf(n), p = l[(page || 1) - 1]; return p || say(`這一本只有 ${l.length} 頁。`); };
// 這一本上次看到第幾頁（從 1 算；沒有紀錄是 0）：手寫畫面每捲到一頁都會記在設定 ink.at（studio.mjs 的 lastSeen）
const seenAt = (n) => pagesOf(n).findIndex((p) => p.id === settings.peek('ink.at', {})[n.id]) + 1;
const isOpen = (n) => { const now = route.peek(); return ['ink', 'notes'].includes(now.id) && now.path?.[0] === n.id; };
/**
 * 要讀哪幾頁 → 頁碼的陣列（從 1 算）。說了第幾頁就是那一頁；說「這頁」、或沒說但正開著這一本，是現在看到的那一頁；
 * 說「整本」、或沒開著，才是全部。one＝一次只能做一頁的（心智圖）：沒有「全部」，退回第一頁
 */
function which(n, { page, scope } = {}, one) {
  if (page) { pageAt(n, page); return [page]; }
  const all = scope === 'book' && !one, here = !all && (scope === 'page' || isOpen(n)) ? seenAt(n) || 1 : 0;
  return here ? [here] : one ? [1] : pagesOf(n).map((_, i) => i + 1);
}

export async function create_ink_note({ title = '', paper, shape, text } = {}) {
  const n = await createInk({ title, ...(paper && { paper: kind(paper) }), shape }); if (text?.trim()) { const [first, ...rest] = pagesOf(n); savePages(n.id, [{ ...first, strokes: [{ b: 'text', c: 'ink', s: 32, x: 60, y: 60, w: 880, p: [], t: Date.now(), text: text.trim() }] }, ...rest]); }
  return { message: `開好了，用${paperName(pagesOf(n)[0].paper)}紙。`, ids: [n.id], open: '#/ink/' + n.id };
}
export async function add_ink_page({ id, paper, count = 1 } = {}, ctx) {
  const n = pick(id, ctx), l = pagesOf(n), last = l.at(-1), made = Array.from({ length: Math.min(20, Math.max(1, count)) }, () => newPage({ paper: paper ? kind(paper) : last.bg ? 'line' : last.paper || '', tone: last.tone, h: last.bg ? undefined : last.h })); savePages(n.id, [...l, ...made], '加一頁');
  return { message: `「${inkTitle(n)}」加了 ${made.length} 頁，現在有 ${l.length + made.length} 頁。`, ids: [n.id], open: `#/ink/${n.id}?page=${l.length + 1}`, undo: () => savePages(n.id, pagesOf(store.peek(n.id)).filter((p) => !made.some((m) => m.id === p.id)), '復原') };
}
export async function ink_to_text({ id, page, scope } = {}, ctx) {
  const n = pick(id, ctx), l = pagesOf(n), nums = which(n, { page, scope }), out = []; for (const k of nums) { const p = l[k - 1]; out.push(p.strokes?.length ? await readText(inReadingOrder(p.strokes), { signal: ctx?.signal }) : ''); }
  // 好幾頁的本子只讀了其中一頁時，說清楚是第幾頁
  const text = out.map((t, i) => (nums.length > 1 ? `第 ${nums[i]} 頁\n${t || '（空白）'}` : t)).join('\n\n'), one = nums.length === 1 && l.length > 1 ? `第 ${nums[0]} 頁` : '';
  return { message: text.trim() ? (one ? `${one}\n${text}` : text) : `${one || '這一頁'}是空的。`, data: { text, pages: nums }, ids: [n.id] };
}
export async function ink_to_mindmap({ id, page, scope } = {}, ctx) {
  const n = pick(id, ctx), l = pagesOf(n), [k] = which(n, { page, scope }, true), at = l.length > 1 ? `第 ${k} 頁` : '', g = toGraph(l[k - 1].strokes || []); if (g.nodes.length < 2) say(`${at}沒看出節點。把每個想法圈起來，再用線連起來，我就看得懂。`);
  const rows = []; for (const r of toTree(g)) { const node = g.nodes.find((x) => x.id === r.id); rows.push({ ...r, text: node.text || (node.strokes.length ? (await readText(inReadingOrder(node.strokes), { signal: ctx?.signal })).replace(/\s*\n\s*/g, ' ') : '') }); }
  const m = await createNote({ type: 'mindmap', title: rows[0].text || `${inkTitle(n)} 心智圖`, blocks: [newBlock('mindmap', { content: toOutline(rows) })], folderId: n.folderId, links: [{ to: n.id, rel: '來自' }] }, { label: '手寫變成心智圖' }); return { message: `${at ? `用${at}` : ''}做好了，${rows.length} 個節點。字認錯的地方直接點節點改。`, data: { page: k }, ids: [m.id], open: '#/notes/' + m.id };
}
