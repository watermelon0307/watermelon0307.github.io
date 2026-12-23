// 手寫本的資料：一本＝一則 type 'ink' 的筆記，一頁＝筆記裡的一個 ink 區塊。這樣連結、資料夾、垃圾桶、時光機、匯出都直接能用。
// 區塊多的欄位：tone 紙色、bg 底圖 { kind:'pdf'|'image', blobId, page }、content 認出來的字（所以搜得到）。
// 筆記多的欄位：endless 無限長、recordings [{ id, blobId, at, dur, segs, others }]。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blockId } from '../../core/id.mjs';
import { fmtDate, dateOf } from '../../core/time.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { createNote, excerptOf } from '../notes/data.mjs';
import { PAGE_H, LAND_H, paperName } from './engine/paper.mjs';
import { isText } from './engine/strokes.mjs';

export const isInk = (n) => n?.kind === 'note' && n.type === 'ink' && !n.deletedAt;
export const inkNotes = () => store.all('note').filter((n) => n.type === 'ink' && !n.archived).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (a.updatedAt < b.updatedAt ? 1 : -1));
export const SHAPES = [['a4', '一頁一頁', 'file'], ['wide', '橫的', 'rectangle-horizontal'], ['endless', '無限長', 'scroll']];
export const lastPaper = () => ({ paper: 'line', tone: 'auto', shape: 'a4', ...settings.peek('ink.new', {}) });

const seen = new WeakMap();
/** 這一本的每一頁。同一份資料回傳同一個陣列，畫面才知道沒有變 */
export function pagesOf(note) {
  if (!Array.isArray(note?.blocks)) return []; let l = seen.get(note.blocks); if (!l || l.endless !== !!note.endless) { l = note.blocks.filter((b) => b?.type === 'ink').map((b) => (note.endless ? { ...b, endless: true } : b)); l.endless = !!note.endless; seen.set(note.blocks, l); } return l;
}
export const newPage = ({ paper = 'line', tone, shape = 'a4', h, bg, strokes = [] } = {}) => ({ ...newBlock('ink', { strokes, h: h || (shape === 'wide' ? LAND_H : PAGE_H), ...(paper && { paper }), ...(tone && tone !== 'auto' && { tone }), ...(bg && { bg }) }), id: blockId() });
/** 頁面放回筆記的區塊裡；筆記裡其他的字（在筆記那邊打的）留在原來的前後 */
export function withPages(note, pages) {
  const clean = pages.map(({ endless, ...p }) => p), all = note.blocks || [], first = all.findIndex((b) => b.type === 'ink'), blocks = first < 0 ? [...all, ...clean] : [...all.slice(0, first), ...clean, ...all.slice(first).filter((b) => b.type !== 'ink')];
  return { blocks, excerpt: wordsOf(clean).slice(0, 160) || excerptOf(blocks) };
}
/** 認出來的字和打上去的字 */
export const wordsOf = (pages) => pages.map((p) => [p.content, ...(p.strokes || []).filter(isText).map((s) => s.text)].filter(Boolean).join(' ')).filter(Boolean).join(' ').trim();
export const savePages = (id, pages, label = '手寫') => store.update(id, (n) => withPages(n, pages), { label, undo: false });
export const inkTitle = (n) => n.title?.trim() || wordsOf(pagesOf(n)).split(/\n/)[0].slice(0, 24) || `${fmtDate(dateOf(n.createdAt))}的手寫`;

/** 開一本新的。pages 不給就用上次的紙 */
export async function createInk({ title = '', pages, paper, tone, shape, endless, ...rest } = {}, label = '新增手寫') {
  const last = lastPaper(), s = shape || (endless ? 'endless' : last.shape), look = { paper: paper ?? last.paper, tone: tone ?? last.tone, shape: s };
  if (!pages) settings.set('ink.new', look);
  const list = (pages || [newPage(look)]).map((p) => newPage(p)), note = await createNote({ title, type: 'ink', blocks: [newBlock('ink', { strokes: [] })], ...rest }, { label }); return store.update(note.id, (n) => ({ ...withPages(n, list), ...(s === 'endless' && !pages?.some((p) => p.bg) && { endless: true }) }), { label, undo: false }) || store.peek(note.id);
}

// ---------- PDF、圖片 ----------
/** 檔案 → 頁面。PDF 一頁一頁、圖片一張一頁 */
export async function pagesFromFiles(files, onStep) {
  const { blobs } = await import('../../core/blobs.mjs'), { pdfShapes } = await import('./backdrop.mjs'), out = [];
  for (const f of files) {
    onStep?.(f.name); const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
    if (!isPdf && !/^image\//.test(f.type)) throw new Error(`「${f.name}」不是 PDF 也不是圖片。`);
    if (isPdf) { const shapes = await pdfShapes(f), blobId = await blobs.put(f, { name: f.name }); shapes.forEach((r, i) => out.push(newPage({ paper: '', h: Math.round(720 * r * 10) / 10, bg: { kind: 'pdf', blobId, page: i + 1 } }))); continue; }
    const url = URL.createObjectURL(f), img = new Image(); img.src = url; try { await img.decode(); } catch { throw new Error(`「${f.name}」這張圖打不開。`); } finally { URL.revokeObjectURL(url); }
    out.push(newPage({ paper: '', h: Math.round((720 * img.naturalHeight) / img.naturalWidth), bg: { kind: 'image', blobId: await blobs.put(f, { name: f.name }) } }));
  }
  return out;
}

// ---------- 模板 ----------
/** 自己存的模板。沒有頁面的（存壞了）挑了也開不出紙，不列 */
export const templates = () => store.all('inktpl').map((t) => ({ ...t, pages: (Array.isArray(t.pages) ? t.pages : []).filter((p) => p && typeof p === 'object') })).filter((t) => t.pages.length).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
export const saveTemplate = (title, pages, endless) => store.create('inktpl', { title, pages: pages.map(({ id, endless: e, content, ...p }) => p), ...(endless && { endless }) }, { label: '存成模板' });
export const paperLine = (n) => { const l = pagesOf(n); return `${l.length > 1 ? `${l.length} 頁・` : ''}${l[0]?.bg?.kind === 'pdf' ? 'PDF' : l[0]?.bg ? '圖片' : paperName(l[0]?.paper)}`; };
