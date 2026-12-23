// 把要分享的筆記準備好：內容、附件，還有手寫、心智圖這種要先畫成圖的區塊。
import { store } from '../../../core/store.mjs';
import { blobs, blobIdsIn } from '../../../core/blobs.mjs';
import { blocksOf, nameOf, dayOf } from '../data.mjs';
import { fmtDate } from '../../../core/time.mjs';
import { blocksToHtml } from '../../../fmt/html.mjs';
import { maskNote } from './check.mjs';

export async function ready(id, { mask } = {}) { const n = store.peek(id); if (!n || n.sealed) return null; const full = { ...n, title: nameOf(n), blocks: clean(await blocksOf(n)) }; return mask ? maskNote(full) : full; }
// 空的段落、播放器用的時間連結（在外面點不動）不用帶出去
const clean = (blocks) => { const l = blocks.map((b) => (typeof b.content === 'string' && b.content.includes('](#t=') ? { ...b, content: b.content.replace(/\[([\d:]+)\]\(#t=[^)]*\)/g, '$1') } : b)); let end = l.length; while (end && l[end - 1].type === 'paragraph' && !(l[end - 1].content || '').trim()) end--; return l.slice(0, end); };
export const dataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('附件讀不出來')); r.readAsDataURL(blob); });
export async function filesOf(note) { const out = new Map(); for (const id of blobIdsIn([note.blocks, note.cover])) { const f = await blobs.get(id); if (f) out.set(id, f); } return out; }
const solid = (svg) => { const css = getComputedStyle(document.documentElement); return svg.replace(/var\((--[\w-]+)(?:,[^)]*)?\)/g, (_, v) => css.getPropertyValue(v).trim() || '#333'); };
/** 手寫、心智圖、有字的畫布：畫成 SVG，離開芝芝也看得到。回傳 (區塊) → HTML 或 null */
export async function drawer(blocks) {
  const ink = blocks.some((b) => b.type === 'ink') && (await import('../../../editor/blocks/ink.mjs')), mind = blocks.some((b) => b.type === 'mindmap') && (await import('../../../graph/mind.mjs')), made = new Map();
  for (const b of blocks) { try { if (ink && b.type === 'ink' && b.strokes?.length) { const { w, h, body } = ink.inkSvg(b); made.set(b.id, solid(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" style="max-width:100%;height:auto;background:#fff">${body}</svg>`)); } if (mind && b.type === 'mindmap') { const s = await mind.mindToSvg(b.content || '', { structure: b.structure || 'both', look: b.look || 'soft' }); made.set(b.id, solid(typeof s === 'string' ? s : s?.svg || '').replace(/^<svg /, '<svg style="max-width:100%;height:auto" ')); } } catch (e) { console.error('這一塊畫不出來，改用文字', e); } }
  return (b) => made.get(b.id) || null;
}
export async function htmlFile(note, { theme = 'auto' } = {}) { const urls = new Map(); for (const [id, f] of await filesOf(note)) urls.set(id, await dataUrl(f.blob)); return blocksToHtml(note, { standalone: true, theme, meta: [fmtDate(dayOf(note), { year: true })], asset: (id) => urls.get(id) || '', render: await drawer(note.blocks) }); }
export const fileName = (s) => (String(s || '').replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || '筆記').replace(/^\.+|\.+$/g, '');
