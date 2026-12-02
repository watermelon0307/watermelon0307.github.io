/* WARMTH 3D SPACE · 介面小工具：圖示、提示、底部彈層。 */
export const ICON = {
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6"/>',
  fair: '<circle cx="16.4" cy="8" r="3"/><path d="M16.4 2.4v1.5M21.9 8h-1.5M20.3 4.1l-1 1M12.5 4.1l1 1"/><path d="M6.6 19.5a3.6 3.6 0 0 1 .5-7.2 5 5 0 0 1 9.5 1.4 2.9 2.9 0 0 1-.4 5.8z"/>',
  moon: '<path d="M20 14.2A8.2 8.2 0 1 1 9.8 4a6.6 6.6 0 0 0 10.2 10.2z"/>',
  clear: '<circle cx="12" cy="12" r="4.2"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6"/>',
  rain: '<path d="M7 15a4 4 0 0 1 .6-8 5.5 5.5 0 0 1 10.4 1.6A3.2 3.2 0 0 1 17 15z"/><path d="M9 18l-1 2.5M13 18l-1 2.5M17 18l-1 2.5"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/><path d="M9.6 4.6 12 6.4l2.4-1.8M9.6 19.4 12 17.6l2.4 1.8" opacity=".7"/>',
  storm: '<path d="M7 14.5a4 4 0 0 1 .6-8 5.5 5.5 0 0 1 10.4 1.6 3.2 3.2 0 0 1-.5 6.4"/><path d="M12.5 12 10 17h3.2L11.5 21.5"/>',
  fog: '<path d="M4 9h12M7 13h13M4 17h10M16 17h4"/>'
};
export const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n] || ''}</svg>`;

const $ = (s) => document.querySelector(s);
let toastT = 0;
export function toast(msg, ms = 2200) {
  const el = $('#sptoast'); if (!el) return;
  el.textContent = msg; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), ms);
}

let sheetEl = null, sheetClose = null;
/** 開底部彈層：html＝內容；回傳 { el, close }。同時只會有一個。 */
export function sheet(html, { onClose, cls = '' } = {}) {
  closeSheet(true);
  const wrap = $('#spsheet');
  wrap.innerHTML = `<div class="sp-sheet ${cls}" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  wrap.hidden = false;
  sheetEl = wrap.firstElementChild;
  sheetClose = onClose || null;
  requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('on')));
  wrap.onclick = (e) => { if (e.target === wrap) closeSheet(); };
  // 往下拖收起
  let y0 = 0, dy = 0, drag = false;
  const grab = sheetEl.querySelector('.grab');
  const start = (e) => { drag = true; y0 = e.clientY; dy = 0; sheetEl.style.transition = 'none'; try { grab.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } };
  const move = (e) => { if (!drag) return; dy = Math.max(0, e.clientY - y0); sheetEl.style.transform = `translateY(${dy}px)`; };
  const end = () => { if (!drag) return; drag = false; sheetEl.style.transition = ''; sheetEl.style.transform = ''; if (dy > 90) closeSheet(); };
  grab.style.touchAction = 'none';
  grab.addEventListener('pointerdown', start); grab.addEventListener('pointermove', move); grab.addEventListener('pointerup', end); grab.addEventListener('pointercancel', end);
  return { el: sheetEl, close: () => closeSheet() };
}
export function closeSheet(instant) {
  const wrap = $('#spsheet');
  if (!wrap || wrap.hidden) return;
  wrap.classList.remove('on');
  const cb = sheetClose; sheetClose = null; sheetEl = null;
  const done = () => { wrap.hidden = true; wrap.innerHTML = ''; };
  if (instant) done(); else setTimeout(done, 520);
  if (cb) try { cb(); } catch (e) { /* 略過 */ }
}
export const sheetOpen = () => { const w = $('#spsheet'); return !!(w && !w.hidden); };
