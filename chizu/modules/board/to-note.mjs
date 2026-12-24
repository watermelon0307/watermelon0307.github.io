// 參考板做成筆記：寫了筆記或來源的圖一張一段，其他收成一組圖庫；板子上的字和色票也帶過去。圖不會多存一份。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { createNote } from '../notes/data.mjs';
import { marksOf, textRun, writeInline } from '../../editor/inline.mjs';

/** 純文字 → 筆記裡的字：* _ [ 這些記號照樣顯示，不會變成格式 */
const mdSafe = (t) => writeInline(textRun(t));
const txt = (v) => String(v ?? '').trim(), site = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return '來源'; } };
/** 看圖的順序：一排一排，由左到右。高度差不到半張的算同一排 */
export function inOrder(nodes) {
  const rows = []; for (const n of [...nodes].sort((a, b) => a.y - b.y)) { const r = rows.find((x) => n.y + n.h / 2 < x.end); if (r) r.list.push(n); else rows.push({ end: n.y + n.h, list: [n] }); }
  return rows.flatMap((r) => r.list.sort((a, b) => a.x - b.x));
}
/** 純函式：板子上的東西 → 筆記的區塊 */
export function boardBlocks(nodes) {
  const out = [], wall = []; const pic = (n) => ({ blobId: n.data.blobId, caption: txt(n.data.alt), nw: n.data.nw, nh: n.data.nh });
  for (const n of inOrder(nodes)) {
    const d = n.data || {}; if (n.type === 'image' && d.blobId) {
      const from = /^https?:/.test(d.from || '') ? writeInline(textRun(txt(d.author) || site(d.from), marksOf({ link: d.from }))) : mdSafe(txt(d.author)); if (!txt(d.note) && !from) { wall.push(pic(n)); continue; }
      out.push({ type: 'image', ...pic(n) }); if (txt(d.note)) out.push(...txt(d.note).split(/\n{2,}/).map((t) => ({ type: 'paragraph', content: mdSafe(t) }))); if (from) out.push({ type: 'paragraph', content: '來源：' + from });
    } else if (['text', 'sticky'].includes(n.type) && txt(d.text)) out.push({ type: 'paragraph', content: mdSafe(txt(d.text)) });
    else if (n.type === 'swatch' && d.colors?.length) out.push({ type: 'paragraph', content: `${mdSafe(txt(d.title) || '色票')}：${d.colors.map((c) => '`' + String(c.hex || c) + '`').join(' ')}` });
  }
  if (wall.length === 1) out.unshift({ type: 'image', ...wall[0] }); else if (wall.length) out.unshift({ type: 'gallery', layout: 'masonry', items: wall }); return out;
}
/** 整塊板子（或選到的幾張）→ 一則連回這塊板子的筆記 */
export async function noteFromBoard(board, ids = null) {
  const o = typeof board === 'string' ? store.peek(board) : board, all = (o?.doc?.nodes || []).filter((n) => !ids || ids.includes(n.id)), blocks = boardBlocks(all); if (!blocks.length) throw new Error('板子上還沒有圖或字。');
  const n = await createNote({ title: titleOf(o), blocks }, { label: '參考板做成筆記' }); store.link(n.id, o.id, '來自'); return n;
}
