// 鍵盤：方向鍵跨區塊、整塊選取、縮排、搬移與快捷鍵。Enter、Backspace 走 beforeinput（input.mjs），手機的鍵盤才會一致。
import { isMac } from '../core/ui/hooks.mjs';
import { listen } from './surface.mjs';
import * as M from './model.mjs';
import { isTextType, blockName } from './registry.mjs';
import { plainOf, ATOM, lenOf } from './inline.mjs';
import { offsetIn } from './dom.mjs';
import { foreign, imeKey, removePicked } from './input.mjs';
import { toggleMark, linkHere } from './format.mjs';

export function bindKeys(s) {
  return listen(s.root, 'keydown', (e) => {
    if (foreign(s, e) || e.defaultPrevented || imeKey(s, e)) return;
    if (onKey(s, e)) { e.preventDefault(); e.stopPropagation(); }
  });
}
const isSafari = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent);
const VERTICAL = { ArrowUp: -1, ArrowDown: 1 }, SIDE = { ArrowLeft: -1, ArrowRight: 1 };

// 回 true 表示處理掉了
function onKey(s, e) {
  const mod = isMac ? e.metaKey : e.ctrlKey, other = isMac ? e.ctrlKey : e.metaKey;
  if (!VERTICAL[e.key]) s.goalX = null;
  if (s.popup.peek() && !mod && s.opts.popupKey?.(e)) return true;
  if (mod && !other) { const hit = shortcut(s, e); if (hit !== undefined) return hit; }
  if (s.opts.single) return singleKey(s, e, mod);
  if (s.picked.peek()) return pickedKey(s, e, mod);
  s.refresh();
  if (!s.sel) return false;
  if (e.key === 'Escape') return s.readOnly ? false : (s.pick(s.targets()), true);
  if (e.key === 'Tab' && !mod && !e.altKey) return s.readOnly ? false : (indent(s, e.shiftKey ? -1 : 1), true);
  if (e.altKey || mod) return false;
  if (VERTICAL[e.key]) return vertical(s, VERTICAL[e.key], e.shiftKey);
  if (SIDE[e.key] && !e.shiftKey) return sideways(s, SIDE[e.key]);
  if (e.key === 'Home' || e.key === 'End') { getSelection().modify(e.shiftKey ? 'extend' : 'move', e.key === 'Home' ? 'backward' : 'forward', 'lineboundary'); return true; }
  return false;
}
function singleKey(s, e, mod) {
  if (e.key === 'Enter' && !e.shiftKey && !mod && s.opts.onEnter) { s.opts.onEnter(); return true; }
  if (e.key === 'Escape' && s.opts.onEscape) { s.opts.onEscape(); return true; }
  if (VERTICAL[e.key] && !mod && !e.altKey && s.opts.onLeave) { s.refresh(); return atEdge(s, VERTICAL[e.key]) && s.opts.onLeave(VERTICAL[e.key] < 0 ? 'up' : 'down') !== false; }
  if (e.key === 'Home' || e.key === 'End') { getSelection().modify(e.shiftKey ? 'extend' : 'move', e.key === 'Home' ? 'backward' : 'forward', 'lineboundary'); return true; }
  return false;
}

// ── 帶 ⌘／Ctrl 的 ──
const MARK_KEYS = { b: 'bold', i: 'italic', u: 'underline', e: 'code' };
// undefined：不是這裡的快捷鍵，繼續往下看
function shortcut(s, e) {
  const k = e.key.toLowerCase(), code = e.code, shift = e.shiftKey, single = s.opts.single;
  if (k === 'z') { if (shift) s.redo(); else s.undo(); return true; }
  if (k === 'y' && !shift) { s.redo(); return true; }
  if (k === 'a' && !shift) return selectMore(s);
  if (k === 'v') { s.plainPaste = shift ? e.timeStamp : 0; if (shift && isSafari) s.opts.pastePlain?.(); return false; }            // ⌘Shift+V 只貼文字；貼上本身由 paste 事件處理
  if (s.readOnly) return k === 'f' && !shift && !single ? s.opts.find?.() ?? true : undefined;
  if (!shift && !e.altKey && MARK_KEYS[k]) { toggleMark(s, MARK_KEYS[k]); return true; }
  if (shift && (k === 'x' || k === 's')) { toggleMark(s, 'strike'); return true; }
  if (shift && k === 'h') { toggleMark(s, 'mark'); return true; }
  if (k === 'k' && !shift) { s.refresh(); if (s.picked.peek() || (M.isCaret(s.sel) && !linkHere(s))) return undefined; s.opts.link?.(); return true; }          // 沒選字時 ⌘K 還是整個 App 的搜尋
  if (single) return undefined;
  if (k === 'f' && !shift && !e.altKey) { s.opts.find?.(); return true; }
  if (k === 'd' && !shift) { duplicate(s); return true; }
  if (k === '/') { s.opts.blockMenu?.(); return true; }
  if (shift && VERTICAL[e.key]) { move(s, VERTICAL[e.key]); return true; }
  if (k === 'enter' && !shift) return flip(s);
  if (e.altKey && /^Digit[0-6]$/.test(code)) { const n = +code[5]; turn(s, n ? 'heading' : 'paragraph', n ? { level: n } : {}); return true; }
  const list = shift && { Digit7: 'numbered', Digit8: 'bullet', Digit9: 'checkbox' }[code];
  if (list) { turn(s, list); return true; }
  return undefined;
}
// 先選這一塊的字，再按一次選全部
function selectMore(s) {
  s.refresh();
  if (s.picked.peek()) { s.pick(s.doc.map((b) => b.id)); return true; }
  if (!s.sel) return false;
  const r = M.ordered(s.doc, s.sel), b = s.doc[r.i], n = M.sizeOf(b), whole = r.i !== r.j || (r.from.off === 0 && r.to.off === n);
  const first = s.doc[0], last = s.doc[s.doc.length - 1];
  s.select(whole || !n ? { anchor: M.startOf(first), focus: M.endOf(last) } : { anchor: M.startOf(b), focus: M.endOf(b) }, { reveal: false });
  return true;
}
// ⌘Enter：勾選或展開這一塊
function flip(s) {
  const ids = s.targets(), b = s.block(ids[0]);
  if (b?.type === 'checkbox') { for (const id of ids) if (s.block(id).type === 'checkbox') s.toggleCheck(id); return true; }
  if (b?.type === 'toggle' || b?.type === 'heading') { s.toggleFold(b.id); return true; }
  return undefined;
}

// ── 對區塊做的事（鍵盤、選單、手機工具列共用）──
const hold = (s, ids) => (s.picked.peek() ? { pick: ids } : { sel: s.sel });       // 做完之後選取維持原樣
export function indent(s, step) {
  const ids = s.targets();
  if (!ids.length || s.refuseLocked(ids)) return;
  s.apply(M.indentBlocks(s.doc, ids, step), { ...hold(s, s.picked.peek()), label: step > 0 ? '往內縮' : '往外退' });
}
export function move(s, dir) {
  const ids = s.targets(), next = M.moveStep(s.doc, ids, dir);
  if (next === s.doc) return s.say(dir < 0 ? '已經在最上面' : '已經在最下面');
  s.apply(next, { ...hold(s, s.picked.peek()), label: dir < 0 ? '往上搬' : '往下搬' });
  s.say(dir < 0 ? '已往上搬' : '已往下搬');
}
export function duplicate(s) {
  const r = M.duplicateBlocks(s.doc, s.targets());
  s.apply(r.blocks, { pick: r.ids, label: '複製一份' });
}
export function turn(s, type, fields = {}) {
  const ids = s.targets();
  if (!ids.length || s.refuseLocked(ids)) return;
  const same = ids.every((id) => { const b = s.block(id); return b.type === type && Object.entries(fields).every(([k, v]) => b[k] === v); });
  const next = M.turnBlocks(s.doc, ids, same ? 'paragraph' : type, same ? {} : fields), text = isTextType(same ? 'paragraph' : type);
  s.apply(next, { ...(s.picked.peek() || !text ? { pick: ids } : { sel: s.sel }), label: '換成' + blockName({ type: same ? 'paragraph' : type, ...fields }) });
}

// ── 方向鍵 ──
const lineOf = (el) => parseFloat(getComputedStyle(el).lineHeight) || 24;
function atEdge(s, dir) {
  const row = s.rows.get(s.sel.focus.id), at = s.caretRect();
  if (!row?._txt || !at) return true;
  const box = row._txt.getBoundingClientRect(), line = lineOf(row._txt);
  return dir < 0 ? at.top - box.top < line * 0.85 : box.bottom - at.bottom < line * 0.85;
}
// 上下移動：同一塊裡交給瀏覽器；到了邊緣就自己跳到下一塊，左右位置不變
function vertical(s, dir, extend) {
  const rect = s.caretRect(), { focus } = s.sel;
  s.goalX ??= rect?.left ?? null;
  if (!atEdge(s, dir)) return false;
  const next = M.neighbor(s.doc, focus.id, dir, s.hidden);
  if (!next) { if (!extend && s.opts.onLeave?.(dir < 0 ? 'up' : 'down') === true) return true; return go(s, dir < 0 ? { id: focus.id, off: 0 } : M.endOf(s.block(focus.id)), extend); }
  if (!isTextType(next.type)) return extend ? go(s, dir < 0 ? M.startOf(next) : M.endOf(next), true) : s.readOnly ? false : pass(s, next.id);
  return go(s, { id: next.id, off: offsetAtX(s, next.id, s.goalX, dir > 0) }, extend);
}
function go(s, focus, extend) {
  const x = s.goalX;
  s.select({ anchor: extend ? s.sel.anchor : focus, focus });
  s.goalX = x;
  return true;
}
// 這一塊第一行（或最後一行）裡，最靠近 x 的位置
export function offsetAtX(s, id, x, first) {
  const row = s.rows.get(id), txt = row._txt, n = M.sizeOf(row._b);
  if (x == null || !n) return first ? 0 : n;
  row.scrollIntoView({ block: 'nearest' });
  const box = txt.getBoundingClientRect(), y = first ? box.top + lineOf(txt) / 2 : box.bottom - lineOf(txt) / 2;
  return offsetAtPoint(s, row, Math.max(box.left + 1, Math.min(x, box.right - 1)), y) ?? (first ? 0 : n);
}
export function offsetAtPoint(s, row, x, y) {
  const p = document.caretPositionFromPoint?.(x, y), r = p ? null : document.caretRangeFromPoint?.(x, y), node = p?.offsetNode || r?.startContainer;
  return node && row._txt.contains(node) ? offsetIn(row._txt, node, p ? p.offset : r.startOffset) : null;
}
// 左右：跨到上一塊的尾巴、下一塊的開頭；筆記連結、公式這類一次跳過一顆
function sideways(s, dir, over) {
  if (!over && !M.isCaret(s.sel)) return false;
  const { id, off } = over ? { id: over, off: dir < 0 ? 0 : 1 } : s.sel.focus, b = s.block(id), text = isTextType(b.type) ? plainOf(M.runsOf(b)) : '', edge = over || (dir < 0 ? off === 0 : off >= text.length);
  if (!edge) { if (text[dir < 0 ? off - 1 : off] !== ATOM) return false; s.select(M.at(id, off + dir)); return true; }
  const next = M.neighbor(s.doc, id, dir, s.hidden);
  if (!next) return dir < 0 && s.opts.onLeave?.('up') === true;
  if (isTextType(next.type)) { const p = dir < 0 ? M.endOf(next) : M.startOf(next); s.select({ anchor: p, focus: p }); return true; }
  if (s.readOnly) return false;
  return pass(s, next.id);
}
// 方向鍵走到圖片、表格上：先選起來，再按一次就走過去
function pass(s, id) { const x = s.goalX; s.pick([id]); s.passing = true; s.goalX = x; return true; }

// ── 整塊選取時 ──
function pickedKey(s, e, mod) {
  const ids = s.picked.peek(), dir = VERTICAL[e.key];
  if (e.key === 'Escape') { s.showPicks(null); s.root.blur(); getSelection().removeAllRanges(); return true; }
  if (e.key === 'Backspace' || e.key === 'Delete') { removePicked(s); return true; }
  if (e.key === 'Tab') { indent(s, e.shiftKey ? -1 : 1); return true; }
  if (e.key === 'Enter' && !mod) { editPicked(s, ids[ids.length - 1]); return true; }
  if (dir && !mod && !e.altKey) {
    const next = M.neighbor(s.doc, s.head || ids[0], dir, s.hidden);
    if (!next) return true;
    if (s.passing && !e.shiftKey) { if (!isTextType(next.type)) return pass(s, next.id); go(s, { id: next.id, off: offsetAtX(s, next.id, s.goalX, dir > 0) }); return true; }
    s.head = next.id;
    if (e.shiftKey) { const origin = s.origin || ids[0]; s.pick(between(s, origin, next.id)); s.origin = origin; s.head = next.id; } else { s.origin = null; s.pick([next.id]); }
    s.rows.get(next.id).scrollIntoView({ block: 'nearest' });
    return true;
  }
  if (SIDE[e.key] && s.passing) { s.goalX = null; return sideways(s, SIDE[e.key], ids[0]); }
  if (SIDE[e.key] && ids.length === 1 && !mod) { const p = SIDE[e.key] < 0 ? M.startOf(s.block(ids[0])) : M.endOf(s.block(ids[0])); if (isTextType(s.block(ids[0]).type)) s.select({ anchor: p, focus: p }); return true; }
  return e.key === ' ';          // 不要讓頁面跳一頁；其他的字接在這一塊後面寫（input.mjs）
}
export function between(s, a, b) {
  const [i, j] = [M.indexOf(s.doc, a), M.indexOf(s.doc, b)].sort((x, y) => x - y);
  return s.doc.slice(i, j + 1).filter((x) => !s.hidden.has(x.id)).map((x) => x.id);
}
// 進去改這一塊：文字放游標；圖片這類就在後面開新的一行
export function editPicked(s, id) {
  const b = s.block(id);
  if (isTextType(b.type)) return s.select({ anchor: M.endOf(b), focus: M.endOf(b) });
  if (s.opts.enterView?.(id)) return undefined;
  return leave(s, id, 'down');
}
export function leave(s, id, dir) {
  const step = dir === 'up' ? -1 : 1, next = M.neighbor(s.doc, id, step, s.hidden);
  if (next && isTextType(next.type)) { const p = step < 0 ? M.endOf(next) : M.startOf(next); return s.select({ anchor: p, focus: p }); }
  if (next && step < 0) return s.pick([next.id]);
  const i = M.indexOf(s.doc, id) + (step > 0 ? 1 : 0), p = M.paragraph({ indent: s.block(id)?.indent || 0 });
  return s.apply([...s.doc.slice(0, i), p, ...s.doc.slice(i)], { sel: M.at(p.id), label: '新增一段' });
}
export { lenOf };
