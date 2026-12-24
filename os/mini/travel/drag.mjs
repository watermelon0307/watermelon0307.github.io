// 按住一站、拖到別的地方：同一天換順序、拖到別天，或拖到上面的日期格子。
// 按住 0.32 秒才拿起來，所以不會跟捲動打架；拿起來之後頁面不再跟著手指捲，靠近上下緣會自己捲。
// 不想拖的人（鍵盤、讀屏）：在一站上按 Alt＋上下，或打開它選「移到別天」。
const HOLD = 320;
/** box 裡每一站是 [data-stop]，每一天是 [data-day]（裡面的站照順序排），日期格子是 [data-chip]。
    drop(id, 第幾天, 前一站的 id 或 null)。回傳停掉的函式 */
export function dragging(v, box, drop) {
  let id = null, timer = 0, x0 = 0, y0 = 0, held = null, raf = 0, last = null;
  const K = () => { const r = v.el.getBoundingClientRect(); return { r, k: r.width / v.el.offsetWidth || 1 }; };
  const clear = () => { clearTimeout(timer); timer = 0; };
  const end = (e, ok) => {
    clear(); if (!held) { id = null; return; }
    cancelAnimationFrame(raf); const { ghost, row, mark, spot } = held; held = null; id = null;
    row.classList.remove('lifted'); mark.remove(); v.el.classList.remove('dragging'); v.el.querySelectorAll('[data-chip].over').forEach((c) => c.classList.remove('over')); ghost.remove();
    const eat = (x) => { x.stopPropagation(); x.preventDefault(); }; window.addEventListener('click', eat, true); setTimeout(() => window.removeEventListener('click', eat, true), 60);   // 放開的那一下不算點
    if (ok && spot) drop(row.dataset.stop, spot.d, spot.after);
  };
  const look = () => {   // 手指現在指著哪裡：先看日期格子，再看哪兩站中間
    const { x, y } = last, { r, k } = K(), chip = [...v.el.querySelectorAll('[data-chip]')].find((c) => { const q = c.getBoundingClientRect(); return x >= q.left && x <= q.right && y >= q.top && y <= q.bottom; });
    v.el.querySelectorAll('[data-chip].over').forEach((c) => c !== chip && c.classList.remove('over'));
    if (chip) { chip.classList.add('over'); held.mark.hidden = true; const d = +chip.dataset.chip, list = [...box.querySelectorAll('[data-day="' + d + '"] [data-stop]')].filter((n) => n !== held.row); held.spot = { d, after: list.at(-1)?.dataset.stop || null }; return; }
    let day = null, far = Infinity; for (const n of box.querySelectorAll('[data-day]')) { const q = n.getBoundingClientRect(), g = y < q.top ? q.top - y : y > q.bottom ? y - q.bottom : 0; if (g < far) { far = g; day = n; } } if (!day) return;
    const rows = [...day.querySelectorAll('[data-stop]')].filter((n) => n !== held.row); let after = null, line = (day.querySelector('[data-top]') || day).getBoundingClientRect().bottom;
    for (const n of rows) { const q = n.getBoundingClientRect(); if (y > q.top + Math.min(q.height, 60 * k) / 2) { after = n.dataset.stop; line = q.bottom; } }
    held.spot = { d: +day.dataset.day, after }; held.mark.hidden = false; const b = day.getBoundingClientRect(); held.mark.style.transform = `translate(${(b.left - r.left) / k}px, ${(line - r.top) / k}px)`; held.mark.style.width = b.width / k + 'px';
  };
  const move = () => { const { r, k } = K(); held.ghost.style.transform = `translate(${(last.x - r.left) / k - held.dx}px, ${(last.y - r.top) / k - held.dy}px)`; };
  const roll = () => {   // 靠近上下緣：自己捲
    if (!held) return; const q = v.body.getBoundingClientRect(), up = q.top + 90, down = q.bottom - 70, s = last.y < up ? (last.y - up) / 9 : last.y > down ? (last.y - down) / 7 : 0;
    if (s) { v.body.scrollTop += Math.max(-14, Math.min(14, s)); look(); } raf = requestAnimationFrame(roll);
  };
  const lift = (row) => {
    const { r, k } = K(), q = row.getBoundingClientRect(), ghost = row.cloneNode(true), mark = document.createElement('i'); clear();
    ghost.removeAttribute('data-stop'); ghost.classList.add('trip-ghost'); ghost.inert = true; ghost.style.width = q.width / k + 'px'; mark.className = 'trip-mark'; mark.hidden = true;
    held = { row, ghost, mark, dx: (last.x - q.left) / k, dy: Math.min(28, (last.y - q.top) / k), spot: null }; row.classList.add('lifted'); v.el.classList.add('dragging'); v.el.append(mark, ghost);
    try { navigator.vibrate?.(8); } catch { /* 不支援 */ } move(); look(); raf = requestAnimationFrame(roll);
  };
  const down = (e) => {
    if (id != null || (e.button && e.pointerType === 'mouse')) return; const row = e.target.closest?.('[data-stop]'); if (!row || !box.contains(row) || e.target.closest('[data-still]')) return;
    id = e.pointerId; x0 = e.clientX; y0 = e.clientY; last = { x: x0, y: y0 }; timer = setTimeout(() => lift(row), HOLD);
  };
  const go = (e) => { if (e.pointerId !== id) return; last = { x: e.clientX, y: e.clientY }; if (held) { move(); look(); } else if (Math.hypot(last.x - x0, last.y - y0) > 9) { clear(); id = null; } };
  const up = (e) => { if (e.pointerId === id) end(e, true); }, stop = (e) => { if (e.pointerId === id) end(e, false); };
  const still = (e) => { if (held) e.preventDefault(); }, esc = (e) => { if (held && e.key === 'Escape') { e.stopPropagation(); end(e, false); } }, menu = (e) => { if (held || timer) e.preventDefault(); };
  box.addEventListener('pointerdown', down); window.addEventListener('pointermove', go); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', stop); box.addEventListener('touchmove', still, { passive: false }); window.addEventListener('keydown', esc, true); box.addEventListener('contextmenu', menu);
  return () => { end({}, false); window.removeEventListener('pointermove', go); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', stop); window.removeEventListener('keydown', esc, true); };
}
