// 區塊左邊的把手：滑鼠移過去才出現（＋ 與六點）；手指用長按。畫在編輯面外面，不佔內文的位置。
import { listen } from './surface.mjs';
import { make, iconEl } from './dom.mjs';
import * as M from './model.mjs';
import { liftBlocks, rowAtY } from './drag.mjs';
import { openPopup } from './popups.mjs';

export function bindHandle(s, wrap) {
  const box = make('div', 'ed-hd'), plus = button('plus', '在下面加一塊'), grip = button('grip-vertical', '按一下開選單，拖曳可以搬移');
  box.append(plus, grip);
  wrap.append(box);
  let row = null, frame = 0;
  const hide = () => { if (row) { row = null; box.classList.remove('is-on'); } };
  const show = (next) => {
    if (next === row) return;
    row = next;
    const w = wrap.getBoundingClientRect(), r = row.getBoundingClientRect(), room = w.left - clipLeft(wrap) + (r.left - w.left), line = firstLine(row, r), wide = room >= 46;
    box.classList.toggle('is-slim', !wide);
    box.style.transform = `translate(${Math.round(r.left - w.left - Math.min(room, wide ? 48 : 22))}px, ${Math.round(line - w.top - 13)}px)`;
    box.classList.add('is-on');
  };
  const follow = (e) => {
    if (e.pointerType === 'touch' || s.lifted || s.readOnly) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const w = wrap.getBoundingClientRect(), t = e.target;
      if (box.contains(t)) return;
      const inside = e.clientY >= w.top && e.clientY <= w.bottom && e.clientX >= w.left - 60 && e.clientX <= w.right && (wrap.contains(t) || t.contains?.(wrap));
      const at = inside && rowAtY(s, e.clientY);
      if (at) show(at); else hide();
    });
  };
  const stops = [
    listen(document, 'pointermove', follow, { passive: true }), listen(document, 'pointerleave', hide), listen(s.root, 'keydown', hide),
    listen(plus, 'mousedown', (e) => e.preventDefault()), listen(grip, 'mousedown', (e) => e.preventDefault()),
    listen(plus, 'click', () => { const id = row?._b.id; hide(); if (id) addBelow(s, id); }),
    listen(grip, 'pointerdown', (e) => { if (e.button === 0 && row) grab(s, row._b.id, e, grip, hide); }),
    listen(grip, 'contextmenu', (e) => e.preventDefault()),
    bindPress(s)
  ];
  return () => { cancelAnimationFrame(frame); stops.forEach((f) => f()); box.remove(); };
}
function button(icon, label) { const b = make('button', '', { type: 'button', tabindex: '-1', title: label, 'aria-label': label }); b.append(iconEl(icon)); return b; }
// 第一行字的中間在哪裡，把手才會跟字對齊
function firstLine(row, r) {
  const own = row._mk || row._txt;
  if (!own) return r.top + 20;
  const line = parseFloat(getComputedStyle(row._txt).lineHeight) || 24;
  return row._txt.getBoundingClientRect().top + line / 2;
}
// 左邊到哪裡會被裁掉
function clipLeft(el) {
  for (let n = el.parentElement; n; n = n.parentElement) if (getComputedStyle(n).overflowX !== 'visible') return n.getBoundingClientRect().left + n.clientLeft;
  return 0;
}
const chosen = (s, id) => (s.isPicked(id) ? s.targets() : [id]);
export function addBelow(s, id) {
  const b = s.block(id), i = M.indexOf(s.doc, id);
  if (M.isBlank(b) && b.type === 'paragraph') s.select(M.at(id)); else {
    const p = M.paragraph({ indent: b.indent || 0 }), end = s.isFolded(b) ? M.foldEnd(s.doc, i) : i + 1;
    s.apply([...s.doc.slice(0, end), p, ...s.doc.slice(end)], { sel: M.at(p.id), label: '新增一段' });
  }
  openPopup(s, 'slash', { from: 0 });
}
function grab(s, id, e, grip, hide) {
  const ids = chosen(s, id), x = e.clientX, y = e.clientY;
  let drag = null;
  try { grip.setPointerCapture(e.pointerId); } catch { /* 指標已經放開 */ }
  const stops = [
    listen(grip, 'pointermove', (m) => { if (!drag && Math.hypot(m.clientX - x, m.clientY - y) > 4) { s.lifted = true; drag = liftBlocks(s, ids, x, y); hide(); } drag?.move(m.clientX, m.clientY); }),
    listen(grip, 'pointerup', () => finish(false)), listen(grip, 'pointercancel', () => finish(true)),
    listen(window, 'keydown', (k) => { if (drag && k.key === 'Escape') { k.preventDefault(); k.stopPropagation(); finish(true); } }, true)
  ];
  const finish = (cancel) => {
    stops.forEach((f) => f());
    s.lifted = false;
    if (drag) return drag.done(cancel);
    if (cancel) return undefined;
    if (!s.isPicked(id)) s.pick([id]);
    return s.opts.blockMenu?.(grip);
  };
}

// ── 手指長按 ──
// 正在打字時，長按文字是系統的選字；沒在打字、或按的是圖片與符號，長按就提起這一塊：放開出選單，移動就搬。
const HOLD = 420;
function bindPress(s) {
  let timer = 0, from = null, drag = null, lifted = null, moved = false;
  const clear = () => { clearTimeout(timer); timer = 0; from = null; };
  const start = (e) => {
    clear();
    const t = e.target.nodeType === 1 ? e.target : e.target.parentElement, row = s.rowOf(t);
    if (e.touches.length > 1 || !row || s.readOnly || s.opts.single || t.closest('.ed-body') !== s.root) return;
    if ((row._txt?.contains(t) && s.hasFocus()) || t.closest('input,textarea,video,audio,canvas,[data-live]')) return;
    const p = e.touches[0];
    from = { x: p.clientX, y: p.clientY, id: row._b.id };
    timer = setTimeout(() => {
      timer = 0; moved = false; lifted = row._b.id;
      navigator.vibrate?.(10);
      s.pick(chosen(s, lifted), { focus: false });
      s.lifted = true;
    }, HOLD);
  };
  const move = (e) => {
    const p = e.touches[0];
    if (lifted) {
      e.preventDefault();
      if (!drag && Math.hypot(p.clientX - from.x, p.clientY - from.y) > 8) { moved = true; drag = liftBlocks(s, s.targets(), from.x, from.y); }
      drag?.move(p.clientX, p.clientY - 24);                                   // 線畫在手指上面一點，才不會被擋住
    } else if (from && Math.hypot(p.clientX - from.x, p.clientY - from.y) > 8) clear();
  };
  const end = (e) => {
    if (lifted) {
      e.preventDefault();
      drag?.done(e.type === 'touchcancel');
      if (!moved && e.type === 'touchend') s.opts.blockMenu?.(s.rows.get(lifted));
      setTimeout(() => { s.lifted = false; }, 50);
    } else if (from && s.picked.peek() && e.type === 'touchend') { e.preventDefault(); togglePick(s, from.id); }
    drag = lifted = null;
    clear();
  };
  const stops = [
    listen(s.root, 'touchstart', start, { passive: true }), listen(s.root, 'touchmove', move, { passive: false }),
    listen(s.root, 'touchend', end), listen(s.root, 'touchcancel', end),
    listen(s.root, 'contextmenu', (e) => { if (lifted || timer) e.preventDefault(); }), listen(document, 'selectstart', (e) => { if ((timer || lifted) && s.root.contains(e.target)) e.preventDefault(); })
  ];
  return () => { clear(); stops.forEach((f) => f()); };
}
// 已經選了整塊時，點別塊就一起選，再點一下拿掉；要回去打字就按「完成」
function togglePick(s, id) {
  const now = s.picked.peek(), next = now.includes(id) ? now.filter((x) => x !== id) : s.doc.filter((b) => b.id === id || now.includes(b.id)).map((b) => b.id);
  if (next.length) s.pick(next, { focus: false }); else { s.showPicks(null); s.tick.value++; }
}
