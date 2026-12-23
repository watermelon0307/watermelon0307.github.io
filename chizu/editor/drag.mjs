// 搬移區塊：算出放在哪裡、縮幾層，畫出那條線，靠近邊緣時自動捲動。
import * as M from './model.mjs';
import { blockName, blockType, isTextType } from './registry.mjs';
import { readableOf } from './inline.mjs';
import { make, iconEl } from './dom.mjs';

const STEP = 24, NEST = new Set(['bullet', 'numbered', 'checkbox', 'toggle', 'quote', 'callout']);

export const visible = (s, skip) => s.doc.filter((b) => !s.hidden.has(b.id) && !skip?.has(b.id));
// 這個高度是哪一塊
export function rowAtY(s, y, list = visible(s)) {
  let lo = 0, hi = list.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (s.rows.get(list[mid].id).getBoundingClientRect().bottom < y) lo = mid + 1; else hi = mid; }
  return list[lo] ? s.rows.get(list[lo].id) : null;
}
// 放在第幾塊前面、縮幾層。want：想要的層數，不合理的會收回來
function spotAt(s, y, want, moving) {
  const list = visible(s, moving), row = rowAtY(s, y, list);
  if (!row) return { to: 0, indent: 0, line: 0 };
  const box = row.getBoundingClientRect(), k = list.indexOf(row._b) + (y > (box.top + box.bottom) / 2 ? 1 : 0), prev = list[k - 1], next = list[k];
  const most = prev ? (prev.indent || 0) + (NEST.has(prev.type) && !s.isFolded(prev) ? 1 : 0) : 0, least = Math.min(most, next?.indent || 0);
  const i = prev ? M.indexOf(s.doc, prev.id) : -1, to = prev ? (s.isFolded(prev) ? M.foldEnd(s.doc, i) : i + 1) : 0;
  return { to, indent: Math.max(least, Math.min(most, want)), line: between(prev && s.rows.get(prev.id).getBoundingClientRect().bottom, next && s.rows.get(next.id).getBoundingClientRect().top, y) };
}
// 線畫在兩塊中間；中間隔著正在搬的那幾塊時，畫在靠手指的那一邊
function between(above, under, y) {
  if (above === undefined || under === undefined) return above ?? under;
  return under - above < 40 ? (above + under) / 2 : y - above < under - y ? above : under;
}
function drawLine(s, spot) {
  const wrap = s.root.parentElement;
  s.line ||= wrap.appendChild(make('div', 'ed-line', { 'aria-hidden': 'true' }));
  const box = wrap.getBoundingClientRect();
  s.line.style.transform = `translateY(${Math.round(spot.line - box.top - 1)}px)`;
  s.line.style.left = spot.indent * STEP + 'px';
}
// 從外面拖檔案進來時用；不給座標就把線拿掉
export function dropAt(s, x, y) {
  if (y === undefined) { s.line?.remove(); s.line = null; return null; }
  const spot = spotAt(s, y, 0);
  drawLine(s, spot);
  return spot;
}

// 開始搬。回傳 { move(e), done(取消?) }，滑鼠與手指共用
export function liftBlocks(s, ids, x, y) {
  const moving = M.withChildren(s.doc, ids), first = s.block(ids[0]), base = first.indent || 0, ghost = makeGhost(s, ids, first), scroller = s.scroller();
  let at = { x, y }, spot = null, frame = 0, over = false;
  for (const id of moving) s.rows.get(id)?.classList.add('is-lift');
  s.root.classList.add('is-dragging');
  const paint = () => {
    ghost.style.transform = `translate(${Math.min(at.x + 12, innerWidth - 220)}px, ${at.y + 8}px)`;
    spot = spotAt(s, at.y, base + Math.round((at.x - x) / STEP), moving);
    drawLine(s, spot);
  };
  const roll = () => {                                                              // 拖到上下邊緣時跟著捲
    if (over) return;
    const box = scroller === document.scrollingElement ? { top: 0, bottom: innerHeight } : scroller.getBoundingClientRect(), near = 56;
    const by = at.y < box.top + near ? at.y - box.top - near : at.y > box.bottom - near ? at.y - box.bottom + near : 0;
    if (by) { scroller.scrollTop += by / 4; paint(); }
    frame = requestAnimationFrame(roll);
  };
  paint();
  frame = requestAnimationFrame(roll);
  return {
    move(px, py) { at = { x: px, y: py }; paint(); },
    done(cancel) {
      over = true;
      cancelAnimationFrame(frame);
      ghost.remove(); dropAt(s);
      s.root.classList.remove('is-dragging');
      for (const id of moving) s.rows.get(id)?.classList.remove('is-lift');
      if (cancel || !spot || s.refuseLocked(ids)) return;
      const next = M.moveBlocks(s.doc, ids, spot.to, spot.indent);
      if (next !== s.doc) { s.apply(next, { pick: ids, label: '搬移' }); s.say('已搬移'); }
    }
  };
}
function makeGhost(s, ids, first) {
  const el = make('div', 'ed-ghost'), text = isTextType(first.type) ? readableOf(M.runsOf(first)).slice(0, 40) : '';
  el.append(iconEl(blockType(first.type)?.icon || 'square'), make('span'));
  el.lastChild.textContent = text || blockName(first);
  if (ids.length > 1) { const n = make('b'); n.textContent = ids.length; el.append(n); }
  document.body.append(el);
  return el;
}
