// 套用與取消樣式。沒有選字時改的是「接下來要打的字」。
import * as M from './model.mjs';
import { isTextType } from './registry.mjs';
import { markRange, rangeMark, withMark, clearMarks, spanOf, spliceRuns, lenOf, textRun, okHref, NONE } from './inline.mjs';

export const MARK_NAME = { bold: '粗體', italic: '斜體', underline: '底線', strike: '刪除線', code: '程式碼', mark: '螢光', sup: '上標', sub: '下標', color: '文字顏色', bg: '底色', size: '字的大小', font: '字體', link: '連結' };

const SWAPS = new Set(['size', 'font']);                       // 這幾種是換一個，不是加上去

// 選取範圍裡每一塊文字的 [id, 起, 迄]；整塊選取時就是整塊
export function spansOf(s) {
  if (s.picked.peek()) return s.targets().filter((id) => isTextType(s.block(id).type)).map((id) => [id, 0, M.sizeOf(s.block(id))]);
  const r = M.ordered(s.doc, s.sel);
  if (!r) return [];
  return s.doc.slice(r.i, r.j + 1).filter((b) => isTextType(b.type)).map((b) => [b.id, b.id === r.from.id ? r.from.off : 0, b.id === r.to.id ? r.to.off : M.sizeOf(b)]).filter(([, a, z]) => z > a);
}
// 現在的選取是不是都有這個樣式（工具列亮不亮）。沒選字時看接著打字會帶什麼
export function markNow(s, key) {
  if (!s.sel || !s.rows.has(s.sel.focus.id)) return null;
  if (!s.picked.peek() && M.isCaret(s.sel)) return isTextType(s.block(s.sel.focus.id).type) ? s.typingMarks()[key] ?? null : null;
  const spans = spansOf(s).filter(([id, a, z]) => /\S/.test(M.sizeOf(s.block(id)) ? 'x' : '') && z > a);
  if (!spans.length) return null;
  const all = spans.map(([id, a, z]) => rangeMark(s.runs(id), a, z, key));
  return all.every((v) => v && JSON.stringify(v) === JSON.stringify(all[0])) ? all[0] : null;
}
export function toggleMark(s, key, value = true) {
  const on = markNow(s, key), next = on && (value === true || on === value) ? false : value;
  return setMark(s, key, next);
}
export function setMark(s, key, value) {
  s.refresh();
  if (!s.sel || s.readOnly || s.refuseLocked()) return;
  if (!s.picked.peek() && M.isCaret(s.sel)) { if (isTextType(s.block(s.sel.focus.id).type)) s.setPending(withMark(s.typingMarks(), key, value)); return; }
  change(s, (runs, a, z) => markRange(runs, a, z, key, value), (SWAPS.has(key) ? '換' : value ? '加上' : '拿掉') + (MARK_NAME[key] || '格式'));
}
export const clearFormat = (s) => change(s, clearMarks, '清除格式');
function change(s, fn, label) {
  const spans = new Map(spansOf(s).map((x) => [x[0], x]));
  if (!spans.size) return;
  const list = s.doc.map((b) => { const x = spans.get(b.id); return x ? M.withRuns(b, fn(M.runsOf(b), x[1], x[2])) : b; });
  s.apply(list, { ...(s.picked.peek() ? { pick: s.picked.peek() } : { sel: s.sel }), label });
}

// ── 連結 ──
export function normalHref(text) {
  const t = String(text || '').trim();
  if (!t) return '';
  if (/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(t)) return 'mailto:' + t;
  if (/^(https?:|mailto:|tel:|#\/)/i.test(t)) return okHref(t);
  return /^[^\s/]+\.[^\s]{2,}$/.test(t) ? 'https://' + t : okHref(t) && /^[a-z][\w+.-]*:/i.test(t) ? t : '';
}
// 游標所在（或選到）的連結：{ id, from, to, href, text }
export function linkHere(s) {
  if (!s.sel || s.picked.peek()) return null;
  const r = M.ordered(s.doc, s.sel);
  if (!r || r.i !== r.j || !isTextType(s.doc[r.i].type)) return null;
  const hit = spanOf(s.runs(r.from.id), r.from.off, 'link');
  return hit && hit.to >= r.to.off ? { id: r.from.id, from: hit.from, to: hit.to, href: hit.value.href } : null;
}
export function setLink(s, href, { id, from, to, text }) {
  const runs = s.runs(id), link = href ? { href } : false, marks = runs.length ? undefined : NONE;
  const next = text !== undefined && !(to > from) ? spliceRuns(runs, from, to, textRun(text, withMark(NONE, 'link', link))) : markRange(runs, from, to, 'link', link);
  s.setRuns(id, next, { sel: M.at(id, text !== undefined && !(to > from) ? from + text.length : to), label: href ? '加上連結' : '拿掉連結', merge: null, marks });
}
export { lenOf };
