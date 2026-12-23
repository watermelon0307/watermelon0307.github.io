// 抓著把手上下拖來換順序：那一列跟著手指走，其他列讓開；放開才真的換。滑到清單邊緣會自己捲。
/** 接在把手的 onpointerdown。row 是那一列，onmove(原本第幾個, 要去第幾個) */
export function drag(e, row, onmove) {
  if (e.button || !row) return; const grip = e.currentTarget, rows = [...row.parentElement.children].filter((x) => x.dataset.sort != null), from = rows.indexOf(row), H = row.offsetHeight, k = row.getBoundingClientRect().height / H || 1;
  let scroll = row.parentElement; while (scroll && !(scroll.scrollHeight > scroll.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(scroll).overflowY))) scroll = scroll.parentElement;
  const y0 = e.clientY, s0 = scroll?.scrollTop || 0; let to = from, y = y0, raf = 0;
  e.preventDefault(); try { grip.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } row.classList.add('held');
  const put = () => {
    const d = (y - y0) / k + (scroll ? scroll.scrollTop - s0 : 0), dy = Math.max(-from * H, Math.min((rows.length - 1 - from) * H, d)); to = Math.round(from + dy / H); row.style.transform = 'translateY(' + dy + 'px)';
    rows.forEach((r, i) => { if (r !== row) r.style.transform = i > from && i <= to ? 'translateY(' + -H + 'px)' : i < from && i >= to ? 'translateY(' + H + 'px)' : ''; });
  };
  const creep = () => { raf = 0; if (!scroll) return; const b = scroll.getBoundingClientRect(), v = y < b.top + 36 ? -7 : y > b.bottom - 36 ? 7 : 0; if (v) { scroll.scrollTop += v; put(); raf = requestAnimationFrame(creep); } };
  const move = (x) => { if (x.pointerId !== e.pointerId) return; y = x.clientY; put(); if (!raf) raf = requestAnimationFrame(creep); };
  const end = (x) => {
    if (x.pointerId !== e.pointerId) return; cancelAnimationFrame(raf); grip.removeEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel']) grip.removeEventListener(t, end);
    row.classList.remove('held'); rows.forEach((r) => { r.style.transform = ''; }); if (x.type === 'pointerup' && to !== from) onmove(from, to);
  };
  grip.addEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel']) grip.addEventListener(t, end);
}
/** 把第 a 個搬到第 b 個 */
export const shift = (list, a, b) => { const out = [...list]; out.splice(b, 0, ...out.splice(a, 1)); return out; };
