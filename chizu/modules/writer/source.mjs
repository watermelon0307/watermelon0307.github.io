// 比較用的來源：章節、整本、筆記、某個舊版本、檔案櫃裡的文件、檔案、貼上的文字，都變成一串區塊。
import { store } from '../../core/store.mjs';
import { titleOf, kindInfo } from '../../core/registry.mjs';
import { versionsOf } from '../../core/versions.mjs';
import { shortId } from '../../core/id.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { partsOf, partName, bookName } from './data.mjs';
import { countBlocks } from './count.mjs';

const held = new Map(), lines = (t) => String(t).replace(/\r\n?/g, '\n').split('\n').filter((l, i, a) => l.trim() || (a[i - 1] || '').trim()).map((content) => newBlock('paragraph', { content }));
/** 檔案和貼上的文字只在這次打開的期間有，不會存起來 */
export function hold(title, blocks, sub = '') { const ref = 'x-' + shortId(6); held.set(ref, { ref, title, sub, blocks }); return ref; }
export const holdText = (text, title = '貼上的文字') => hold(title, lines(text), '貼上');
export const holdFile = async (file) => hold(file.name, await blocksOfFile(file), '檔案');
async function blocksOfFile(file) {
  const ext = /\.([^.]+)$/.exec(file.name || '')?.[1]?.toLowerCase() || '', bytes = async () => new Uint8Array(await file.arrayBuffer());
  if (ext === 'pdf') { const t = await (await import('../files/pdf.mjs')).pdfText(file); if (!t.trim()) throw new Error('這份 PDF 是掃描的圖，讀不到文字。先到「掃描」辨識成文字再比。'); return lines(t); }
  if (ext === 'docx') return (await import('../../fmt/docx.mjs')).docxToBlocks(await bytes()).blocks;
  if (['html', 'htm'].includes(ext)) { const r = (await import('../../fmt/html.mjs')).htmlToBlocks((await import('./import.mjs')).decode(await bytes())); return r.blocks || r; }
  if (['md', 'markdown'].includes(ext)) return (await import('../../fmt/md.mjs')).mdToBlocks((await import('./import.mjs')).decode(await bytes())).blocks;
  if (['txt', 'fountain', 'csv', 'json', ''].includes(ext) || /^text\//.test(file.type || '')) return lines((await import('./import.mjs')).decode(await bytes()));
  throw new Error(`「${file.name}」不是可以比較的文件。可以用 Word、PDF、純文字、Markdown 或網頁檔。`);
}
// ── 檔案櫃 ──
const DOC = /\.(?:docx|pdf|txt|md|markdown|html?)$/i, cabinet = async () => { const m = await import('../files/data.mjs'); await m.load(); return m; };
/** 檔案櫃裡讀得出文字的檔案，新的在前 */
export const shelf = async () => (await cabinet()).allRows().filter((r) => DOC.test(r.name)).map((r) => ({ kind: 'file', id: r.id, title: r.name, updatedAt: r.at }));
async function fromShelf(id) { const m = await cabinet(), row = m.rowOf(id); if (!row) return null; const got = { ref: id, id, title: row.name, sub: '檔案櫃', blocks: await blocksOfFile(await m.fileOf(row)) }; held.set(id, got); return got; }
export const canCompare = (o) => !!o && !o.deletedAt && !o.sealed && ['chapter', 'note', 'manuscript'].includes(o.kind);
export const nameFor = (o) => (o.kind === 'file' ? o.title : o.kind === 'chapter' ? partName(store.peek(o.bookId), o) : o.kind === 'manuscript' ? bookName(o) : titleOf(o));
export const placeFor = (o) => (o.kind === 'file' ? '檔案櫃' : o.kind === 'chapter' ? bookName(store.peek(o.bookId)) : kindInfo(o.kind).name);
async function blocksFor(o) {
  if (o.kind === 'note') return (await import('../notes/data.mjs')).blocksOf(o);
  if (o.kind === 'manuscript') { const { sectionsOf, joined } = await import('./out/sections.mjs'); return joined(sectionsOf(o, partsOf(o.id), {})); }
  if (o.shots?.length) { const { toBlocks } = await import('./script/format.mjs'); return toBlocks([], { style: 'short', shots: o.shots }); }
  return o.blocks || [];
}
const REASON = (v) => v.label || v.reason || '自動留的';
/** ref：物件編號、「編號@版本」、或 hold() 給的編號 → { title, sub, blocks, id, version, versions, editable }｜null */
export async function readSource(ref) {
  if (!ref) return null; if (held.has(ref)) return held.get(ref); if (/^(?:blob|media)_/.test(ref)) return fromShelf(ref); const [id, key] = String(ref).split('@'), o = store.peek(id); if (!canCompare(o)) return null;
  const versions = o.kind === 'manuscript' ? [] : (await versionsOf(id).catch(() => [])).map((v) => ({ key: String(v.key ?? v.at), at: v.at, label: `${fmtAgo(v.at)}・${REASON(v)}`, data: v.data || v.snapshot || v.obj })), v = key && versions.find((x) => x.key === key); if (key && !v) return null;
  const blocks = await blocksFor(v ? { ...o, ...v.data, kind: o.kind } : o); return { ref, id, version: key || '', title: nameFor(o), sub: v ? v.label : placeFor(o), blocks, versions, editable: !v && o.kind !== 'manuscript' && !o.shots?.length };
}
/** 收下選好的結果：先留一份舊的，再寫回去 */
export async function writeBack(id, blocks) {
  const { snapshot } = await import('../../core/versions.mjs'), o = store.peek(id); await snapshot(id, '比較後修改前', { force: true }).catch(() => {});
  if (o.kind === 'note') { const { noteFields } = await import('../notes/data.mjs'); store.update(id, noteFields({ blocks }), { label: '收下比較的修改' }); } else store.update(id, { blocks, words: countBlocks(blocks).all }, { label: '收下比較的修改' });
}
export async function saveAsNote(title, blocks) { const { noteFields } = await import('../notes/data.mjs'), n = store.create('note', { ...noteFields({ title, blocks }), folderId: null }, { label: '存成筆記' }); return n; }
