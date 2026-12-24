// 把一張卡片拿起來，拖到別的地方。滑鼠拉 5px 就拿起來；手指要按住一下，不然是在捲動。表格的看板和專案管理的看板共用。
//   const stop = drag(容器, { pick: (目標節點) => ({ el, data }) 或 null, over(x, y, data), drop(data), leave() })
// 拿起來之後會有一張影子跟著手指；靠近邊緣自己捲（容器裡標了 data-scroll 的那些）。
export function drag(host, o) {
  let now = null, hold = 0, raf = 0, eat = false;
  const root = () => host.closest('.so') || host, scale = () => { const r = root(); return r.getBoundingClientRect().width / r.offsetWidth || 1; };
  const lift = () => {
    const n = now; if (!n) return; n.on = true; const r = n.el.getBoundingClientRect(), R = root().getBoundingClientRect(), k = (n.k = scale()); n.dx = (n.x0 - r.left) / k; n.dy = (n.y0 - r.top) / k; n.ox = R.left; n.oy = R.top;
    const g = (n.ghost = n.el.cloneNode(true)); g.removeAttribute('id'); g.classList.add('mi-ghost'); g.setAttribute('aria-hidden', 'true'); Object.assign(g.style, { position: 'absolute', left: 0, top: 0, width: r.width / k + 'px', height: r.height / k + 'px', margin: 0, zIndex: 25, pointerEvents: 'none' }); root().append(g); n.el.classList.add('lifted');
    try { host.setPointerCapture(n.id); } catch { /* 手指已經離開 */ } o.lift?.(n.data); go(); roll();
  };
  const go = () => { const n = now; n.ghost.style.transform = `translate3d(${(n.x - n.ox) / n.k - n.dx}px, ${(n.y - n.oy) / n.k - n.dy}px, 0) rotate(1.2deg)`; o.over?.(n.x, n.y, n.data); };
  // 靠近邊緣就捲：直的慢慢捲；橫的如果是一頁一頁的，停一下再翻
  const roll = () => {
    const n = now; if (!n?.on) return; let moved = false;
    for (const s of host.querySelectorAll('[data-scroll]')) { const r = s.getBoundingClientRect(); if (n.x < r.left - 40 || n.x > r.right + 40 || n.y < r.top - 40 || n.y > r.bottom + 60) continue;
      if (s.dataset.scroll === 'y') { const d = n.y < r.top + 56 ? -1 : n.y > r.bottom - 56 ? 1 : 0; if (d) { const a = s.scrollTop; s.scrollTop += d * 7; moved ||= a !== s.scrollTop; } } else { const d = n.x < r.left + 36 * n.k ? -1 : n.x > r.right - 36 * n.k ? 1 : 0; if (s.dataset.scroll === 'page') { if (!d) n.edge = 0; else if (!n.edge) n.edge = performance.now() + 380; else if (performance.now() > n.edge) { n.edge = performance.now() + 900; s.scrollBy({ left: d * s.clientWidth, behavior: 'smooth' }); setTimeout(() => now === n && o.over?.(n.x, n.y, n.data), 420); } } else if (d) { const a = s.scrollLeft; s.scrollLeft += d * 8; moved ||= a !== s.scrollLeft; } } }
    if (moved) o.over?.(n.x, n.y, n.data); raf = requestAnimationFrame(roll);
  };
  const end = (drop) => { clearTimeout(hold); cancelAnimationFrame(raf); const n = now; now = null; if (!n?.on) return; n.ghost.remove(); n.el.classList.remove('lifted'); eat = true; setTimeout(() => { eat = false; }, 80); if (drop) o.drop?.(n.data); o.leave?.(); };
  const down = (e) => { if (now || e.button) return; const p = o.pick(e.target); if (!p) return; now = { ...p, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' }; if (now.touch) hold = setTimeout(lift, 260); };
  const move = (e) => { const n = now; if (!n || e.pointerId !== n.id) return; n.x = e.clientX; n.y = e.clientY; if (n.on) go(); else if (Math.hypot(n.x - n.x0, n.y - n.y0) > (n.touch ? 9 : 5)) { if (n.touch) end(); else lift(); } };
  const up = (e) => { if (now && e.pointerId === now.id) end(true); }, off = (e) => { if (now && e.pointerId === now.id) end(false); };
  const block = (e) => { if (now?.on) e.preventDefault(); }, click = (e) => { if (eat) { e.preventDefault(); e.stopPropagation(); } }, menu = (e) => { if (now?.touch) e.preventDefault(); };
  const on = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', off], ['touchmove', block, { passive: false }], ['click', click, true], ['contextmenu', menu]];
  for (const [t, f, p] of on) host.addEventListener(t, f, p);
  return () => { end(false); for (const [t, f, p] of on) host.removeEventListener(t, f, p); };
}
/** 插在第幾個前面：看手指在每一張的上半還是下半 */
export function slot(box, y, sel) { const list = [...box.querySelectorAll(sel)].filter((n) => !n.classList.contains('lifted')); let i = 0; for (const n of list) { const r = n.getBoundingClientRect(); if (y > r.top + r.height / 2) i++; else break; } return i; }
