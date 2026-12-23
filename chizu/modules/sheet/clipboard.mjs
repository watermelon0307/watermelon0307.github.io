// 和系統剪貼簿來往。鍵盤的複製貼上走瀏覽器事件；選單上的走 navigator.clipboard，瀏覽器不給讀時就用剛剛在這裡複製的那一份。
import { toast, copyText } from '../../core/ui.mjs';
import { shortId } from '../../core/id.mjs';
import { textRaw } from '../../calc/input.mjs';
import { clipOut, readClipHtml, readClipText, fromR1C1, looksCsv } from './clip.mjs';
import { nameOf, one, wholeCols, wholeRows } from './session.mjs';
import { parseDelimited } from '../../calc/csv.mjs';
import { moveTo } from './ops.mjs';

let memo = null;                                                                     // 這個分頁最近一次複製：{ id, clip, text, cut, doc, sheet, box }
export const hasMemo = () => !!memo;
function take(s, cut) {
  if (s.sel.peek().boxes.length > 1) toast('一次複製一塊，這次複製的是最後選的那塊。', { tone: 'warn' }); const x = s.sheet, t = x.clip(s.range), u = x.bounds(), b = s.box, big = wholeCols(b) || wholeRows(b), box = { r1: t.r1, c1: t.c1, r2: big && u ? Math.max(t.r1, Math.min(t.r2, u.r2)) : t.r2, c2: big && u ? Math.max(t.c1, Math.min(t.c2, u.c2)) : t.c2 };
  const id = shortId(10), clip = x.copy(nameOf(box)), out = clipOut(x, box, clip, id); memo = { id, clip, text: out.text, cut, doc: s.doc, sheet: x, box }; s.copied.value = { sheet: x, box, cut }; return out;
}
export function onCopy(s, e, cut = false) { if (s.edit.peek()) return; e.preventDefault(); e.stopPropagation(); const out = take(s, cut && !s.locked); e.clipboardData.setData('text/plain', out.text); e.clipboardData.setData('text/html', out.html); }
export function onPaste(s, e) { if (s.edit.peek()) return; e.preventDefault(); e.stopPropagation(); if (s.locked) return; const d = e.clipboardData, files = [...(d.files || [])].filter((f) => /\.(xlsx|csv|tsv|txt)$/i.test(f.name)); if (files.length) { import('./io.mjs').then((m) => m.importInto(s, files[0])); return; } const only = s.pasteOnly || 'all'; s.pasteOnly = null; paste(s, { html: d.getData('text/html'), text: d.getData('text/plain'), only }); }
export async function copyNow(s, cut = false) {
  const out = take(s, cut && !s.locked); try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([out.html], { type: 'text/html' }), 'text/plain': new Blob([out.text], { type: 'text/plain' }) })]); } catch { await copyText(out.text); }
  toast(cut ? '已剪下，到要放的地方貼上' : '已複製');
}
export async function pasteNow(s, opts = {}) {
  let html = '', text = ''; try { for (const it of await navigator.clipboard.read()) { if (it.types.includes('text/html')) html = await (await it.getType('text/html')).text(); if (it.types.includes('text/plain')) text = await (await it.getType('text/plain')).text(); } } catch { try { text = await navigator.clipboard.readText(); } catch { /* 沒有權限 */ } }
  if (!html && !text && memo) return paste(s, { memo: true, ...opts }); if (!html && !text) return void toast('讀不到剪貼簿。點一下格子，再用系統的貼上（長按輸入框，或 Ctrl＋V）。', { tone: 'warn' }); return paste(s, { html, text, ...opts });
}
/** 選到的範圍剛好是來源的整數倍，就重複貼滿。 */
function tiles(s, h, w) { const b = s.box, x = s.sheet, t = wholeCols(b) || wholeRows(b) ? { r1: b.r1, c1: b.c1, r2: wholeCols(b) ? b.r1 + h - 1 : b.r2, c2: wholeRows(b) ? b.c1 + w - 1 : b.c2 } : b, H = t.r2 - t.r1 + 1, W = t.c2 - t.c1 + 1, ny = H % h === 0 ? H / h : 1, nx = W % w === 0 ? W / w : 1, out = []; for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) out.push({ row: t.r1 + i * h, col: t.c1 + j * w }); void x; return { out, box: { r1: t.r1, c1: t.c1, r2: t.r1 + ny * h - 1, c2: t.c1 + nx * w - 1 } }; }
export function paste(s, { html = '', text = '', only = 'all', transpose = false, memo: own = false } = {}) {
  if (s.locked) return; const got = html ? readClipHtml(html) : null, mine = memo && (own || (got && got.id === memo.id) || (!html && text && text.replace(/\r\n?/g, '\n').trimEnd() === memo.text.trimEnd())) ? memo : null, x = s.sheet;
  if (mine?.cut && mine.doc === s.doc && s.book.sheets.includes(mine.sheet)) { const v = s.sel.peek(), b = mine.box; memo = null; s.copied.value = null; if (mine.sheet === x) return void moveTo(s, b, s.box.r1, s.box.c1); if (s.do('搬移', () => mine.sheet.move(nameOf(b), nameOf(one(v.row, v.col)), { sheet: x.name }))) s.pickBox({ r1: v.row, c1: v.col, r2: v.row + b.r2 - b.r1, c2: v.col + b.c2 - b.c1 }); return; }
  const clip = mine?.clip || got?.own; if (clip) { const h = transpose ? clip.cols : clip.rows, w = transpose ? clip.rows : clip.cols, t = tiles(s, h, w); if (s.do('貼上', () => { x.fit(t.box.r2 + 1, t.box.c2 + 1); for (const p of t.out) x.paste(nameOf(one(p.row, p.col)), clip, { only, transpose }); })) s.pickBox(t.box, { active: { row: t.box.r1, col: t.box.c1 } }); return; }
  let rows = got && got.rows.length ? got.rows : null; const plain = readClipText(text); if (rows && rows.length === 1 && rows[0].length === 1 && plain.length === 1 && plain[0].length === 1 && got.from === 'other') rows = null; if (!rows && !plain.length) return void toast('剪貼簿裡沒有可以貼的內容。', { tone: 'warn' }); rows ||= plain.map((l) => l.map((t) => ({ text: t, style: {} }))); if (transpose) rows = rows[0].map((_, c) => rows.map((l) => l[c]));
  const looks = only !== 'values' && got && got.from !== 'other', t = tiles(s, rows.length, rows[0].length); s.copied.value = null;
  const ok = s.do('貼上', () => {
    x.fit(t.box.r2 + 1, t.box.c2 + 1); for (const p of t.out) {
      rows.forEach((line, r) => line.forEach((cell, c) => { if (!cell) return; const at = { row: p.row + r, col: p.col + c }, name = nameOf(one(at.row, at.col)); if (looks && only !== 'formulas') { x.clear(name, 'formats'); if (Object.keys(cell.style).length) x.format(name, cell.style); } if (only === 'formats') return;
        const fx = only === 'values' ? null : cell.rc ? fromR1C1(cell.rc, at.row, at.col) : cell.formula; if (fx) { x.setRaw(at, fx); if (cell.value !== undefined && x.error(at)?.code === '#NAME?') x.setRaw(at, typeof cell.value === 'string' ? textRaw(cell.value) : cell.value); } else if (cell.value !== undefined) x.setRaw(at, typeof cell.value === 'string' ? textRaw(cell.value) : cell.value); else x.set(at, cell.text); }));
      if (looks) for (const m of got.merges) if (!transpose) x.merge(nameOf({ r1: p.row + m.r1, c1: p.col + m.c1, r2: p.row + m.r2, c2: p.col + m.c2 }));
    }
  }); if (!ok) return; s.pickBox(t.box, { active: { row: t.box.r1, col: t.box.c1 } });
  if (!got && looksCsv(plain)) toast('看起來是用逗號分開的資料', { action: { label: '拆成好幾欄', run: () => { s.undo(); const cut = parseDelimited(text, { delimiter: ',' }).rows; s.pick(t.box.r1, t.box.c1); s.do('貼上', () => { x.fit(t.box.r1 + cut.length, t.box.c1 + cut[0].length); x.setMany(nameOf(one(t.box.r1, t.box.c1)), cut.map((l) => l.map((v) => v ?? ''))); }); } } });
}
