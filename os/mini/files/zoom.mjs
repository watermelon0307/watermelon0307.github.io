// 兩指放大、點兩下放大。容器自己會捲，裡面那一塊的寬度跟著倍率變，所以放大之後就是平常的捲動（有慣性，也不會跟左右滑打架）。
// 裡面的留白請用百分比：放大的時候每個東西才會一起變大。
export function zoomer(box, inner, { max = 4, onzoom, ontap } = {}) {
  let z = 1, two = null, tap = null, timer = 0;
  const k = () => box.getBoundingClientRect().width / box.offsetWidth || 1, at = (x, y) => { const r = box.getBoundingClientRect(), s = k(); return [(x - r.left) / s, (y - r.top) / s]; };
  const pin = (e) => { const [a, b] = e.touches, [x, y] = at((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2); return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, x, y }; };
  /** 變成幾倍，[x, y]（容器裡的位置）那一點留在原地 */
  const set = (next, x = box.clientWidth / 2, y = box.clientHeight / 2) => { next = Math.round(Math.max(1, Math.min(max, next)) * 100) / 100; const r = next / z, l = (box.scrollLeft + x) * r - x, t = (box.scrollTop + y) * r - y; if (next !== z) { z = next; inner.style.width = z * 100 + '%'; onzoom?.(z); } box.scrollLeft = l; box.scrollTop = t; };
  const start = (e) => { if (e.touches.length !== 2) return; e.preventDefault(); tap = null; two = { ...pin(e), z, l: box.scrollLeft, t: box.scrollTop, r: 1, mx: 0, my: 0 }; inner.style.transformOrigin = two.l + two.x + 'px ' + (two.t + two.y) + 'px'; inner.style.willChange = 'transform'; };
  const go = (e) => { if (!two || e.touches.length !== 2) return; e.preventDefault(); const p = pin(e); two.r = Math.max(.7 / two.z, Math.min(max * 1.2 / two.z, p.d / two.d)); two.mx = p.x - two.x; two.my = p.y - two.y; inner.style.transform = 'translate3d(' + two.mx + 'px,' + two.my + 'px,0) scale(' + two.r + ')'; };
  const end = (e) => { if (!two || e.touches.length > 1) return; const t = two; two = null; inner.style.transform = ''; inner.style.willChange = ''; set(t.z * t.r, t.x, t.y); box.scrollLeft -= t.mx; box.scrollTop -= t.my; };
  box.addEventListener('touchstart', start, { passive: false }); box.addEventListener('touchmove', go, { passive: false }); box.addEventListener('touchend', end); box.addEventListener('touchcancel', end);
  box.addEventListener('gesturestart', (e) => e.preventDefault());   // iPhone 不要整頁一起放大
  box.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); set(z * Math.exp(-e.deltaY / 120), ...at(e.clientX, e.clientY)); }, { passive: false });
  // 點一下、點兩下：第一下先等一下，確定沒有第二下才算點一下
  box.addEventListener('click', (e) => { if (e.target.closest('button, a, input')) return; const now = performance.now(), p = at(e.clientX, e.clientY); if (tap && now - tap.t < 320 && Math.hypot(p[0] - tap.x, p[1] - tap.y) < 30) { clearTimeout(timer); tap = null; set(z > 1.05 ? 1 : 2.4, ...p); return; } tap = { t: now, x: p[0], y: p[1] }; clearTimeout(timer); timer = setTimeout(() => { tap = null; ontap?.(); }, 330); });
  return { get z() { return z; }, set, stop: () => clearTimeout(timer) };
}
