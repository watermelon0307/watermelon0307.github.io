// 日曆的手勢：拖日程（滑鼠直接拖、觸控按住再拖）、左右滑換日週月。手感和其他頁面共用 core/ui 的 dragPress。
import { html, useRef, useState, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { dragPress, dragScroll, useLatest, reduced, cx, loadCSS } from '../../core/ui.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const EDGE = 26, TURN = 620;                                                        // 停在左右邊緣多久會翻頁
/**
 * 拖曳。opts：
 *   pick(元素, { x, y, touch }) → 這次拖的東西；null＝不能拖
 *   move(g, x, y)　每一格畫面都會叫，自動捲動時也會　　drop(g, x, y)　放開　　cancel(g)　按 Esc 或被系統打斷
 *   hold(g, x, y)　觸控按住沒有移動就放開，當成長按　　turn(±1)　停在左右邊緣：翻到前後一頁
 */
export function useGrab(ref, opts) {
  const o = useLatest(opts);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    let g = null, raf = 0, at = [0, 0], from = at, rest = at, since = 0, touch = false, waited = 0;
    const turn = (now) => {
      const r = el.getBoundingClientRect(), side = at[0] > r.right - EDGE ? 1 : at[0] < r.left + EDGE ? -1 : 0;
      if (!side || !o.current.turn) { waited = 0; return; } if (!waited) waited = now; else if (now - waited > TURN) { waited = now; o.current.turn(side); }
    };
    // 在邊緣停一下才自動捲動，只是快速經過的不算
    const tick = (now) => { if (!g) return; if (Math.hypot(at[0] - rest[0], at[1] - rest[1]) > 16) { rest = at; since = now; } if (now - since > 130) dragScroll(...at); turn(now); o.current.move(g, ...at); raf = requestAnimationFrame(tick); };
    const off = dragPress(el, {
      delay: 260,
      begin(e, s) { touch = !s.mouse; g = o.current.pick(s.el, { x: s.x, y: s.y, touch }) || null; if (!g) return false; from = [s.x, s.y]; at = [e.clientX, e.clientY]; rest = at; since = performance.now(); waited = 0; raf = requestAnimationFrame(tick); return true; },
      move(e) { at = [e.clientX, e.clientY]; },
      end(e, s, cancel) {
        cancelAnimationFrame(raf); const q = g; g = null; if (!q) return;
        if (cancel) { o.current.cancel?.(q); return; }
        if (touch && Math.hypot(at[0] - from[0], at[1] - from[1]) < 8) { o.current.cancel?.(q); o.current.hold?.(q, ...at); return; }
        o.current.move(q, ...at); o.current.drop(q, ...at);
      }
    });
    return () => { off(); cancelAnimationFrame(raf); if (g) { o.current.cancel?.(g); g = null; } };
  }, []);
}
/** 跟著指標走的影子：把原本那一條複製一份 */
export function ghostOf(el, x, y) {
  const r = el.getBoundingClientRect(), c = el.cloneNode(true), dx = x - r.left, dy = y - r.top, wide = Math.min(r.width, 220);
  c.classList.add('cz-ghost', 'cv-ghost'); c.style.cssText += `;width:${wide}px;height:${r.height}px;`; document.body.append(c);
  const move = (px, py) => { c.style.transform = `translate(${px - Math.min(dx, wide - 12)}px,${py - dy}px) rotate(1deg)`; }; move(x, y);
  return { move, end: () => c.remove() };
}

let swiped = 0;
export const justSwiped = () => Date.now() - swiped < 320;
const DUR = 240;
/**
 * 左右滑換頁。ref 底下的 <Track> 一起動；key 變成上一個或下一個時（按了前後按鈕）也會滑過去。
 * go(±1) 換頁　vertical：{ start(), move(dy), end(dy, 速度) } 上下拖（收合月曆用）
 */
export function useSwipe(ref, key, opts) {
  const o = useLatest(opts), st = useRef({}).current;
  const shift = (x, anim) => { const el = ref.current; if (!el) return; el.classList.toggle('is-anim', !!anim); el.style.setProperty('--dx', x + 'px'); };
  useLayoutEffect(() => {
    const dir = st.key && !st.arrived ? (key === st.next ? 1 : key === st.prev ? -1 : 0) : 0; clearTimeout(st.t);
    Object.assign(st, { key, prev: opts.prev, next: opts.next, arrived: false }); shift(0);
    if (!dir || reduced.peek() || document.documentElement.dataset.motion === 'off') return;
    shift(dir * ref.current.clientWidth); void ref.current.offsetWidth; shift(0, true); st.t = setTimeout(() => shift(0), DUR + 20);
  }, [key]);
  useEffect(() => {
    const el = ref.current; if (!el) return; let g = null, sum = 0, last = 0, lock = 0;
    const settle = (dir, w) => { shift(-dir * w, true); clearTimeout(st.t); st.t = setTimeout(() => { if (dir) { st.arrived = true; o.current.go(dir); } else shift(0); }, DUR); };
    const down = (e) => { if (e.pointerType === 'mouse' || !e.isPrimary || o.current.off || e.target.closest('[data-noswipe]')) return; g = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, dy: 0 }; };
    const move = (e) => {
      if (!g || e.pointerId !== g.id) return; if (document.body.classList.contains('is-dragging')) { if (g.way === 'x') shift(0); g = null; return; }
      g.dx = e.clientX - g.x; g.dy = e.clientY - g.y;
      if (!g.way) { const ax = Math.abs(g.dx), ay = Math.abs(g.dy); if (Math.max(ax, ay) < 10) return; if (ay >= ax && !o.current.vertical) { g = null; return; } g.way = ay >= ax ? 'y' : 'x'; g.w = el.clientWidth; try { el.setPointerCapture(g.id); } catch { /* 指標已放開 */ } if (g.way === 'y') o.current.vertical.start(); }
      if (g.way === 'x') shift(g.dx); else o.current.vertical.move(g.dy);
    };
    const up = (e) => {
      if (!g || e.pointerId !== g.id) return; const q = g; g = null; if (!q.way) return; swiped = Date.now(); const time = Math.max(1, e.timeStamp - q.t);
      if (q.way === 'y') { o.current.vertical.end(q.dy, q.dy / time); return; }
      const far = Math.abs(q.dx) > q.w * 0.28 || (Math.abs(q.dx) / time > 0.35 && Math.abs(q.dx) > 24); settle(far && e.type !== 'pointercancel' ? (q.dx < 0 ? 1 : -1) : 0, q.w);
    };
    // 觸控板左右滑：累積到一定距離才翻一頁，翻完停一下，不會一次衝過好幾個月
    const wheel = (e) => { if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || e.ctrlKey || o.current.off || e.target.closest('[data-noswipe]')) return; e.preventDefault(); const now = Date.now(); if (now < lock) return; sum = now - last > 200 ? e.deltaX : sum + e.deltaX; last = now; if (Math.abs(sum) > 70) { lock = now + 520; o.current.go(sum > 0 ? 1 : -1); sum = 0; } };
    const click = (e) => { if (justSwiped()) { e.preventDefault(); e.stopPropagation(); } };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('click', click, true);
    return () => { clearTimeout(st.t); for (const [n, f] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['wheel', wheel]]) el.removeEventListener(n, f); el.removeEventListener('click', click, true); };
  }, []);
}
/**
 * 前、現在、後三頁排成一列。key 不變的那一頁換位置時不會重畫，所以換月不閃。
 * 新補上來的那一頁還在畫面外，等眼前這頁先出來再畫，按「下個月」才會馬上有反應。
 */
export function Track({ keys, render, class: c }) {
  const [ready, setReady] = useState([keys[1]]);
  useEffect(() => { const t = setTimeout(() => setReady(keys), 60); return () => clearTimeout(t); }, [keys.join()]);
  return html`<div class=${cx('cv-tr', c)}>${keys.map((k, i) => html`
    <div key=${k} class=${cx('cv-tr-p', i === 1 && 'is-cur')} style=${{ '--i': i - 1 }} aria-hidden=${i === 1 ? undefined : 'true'} inert=${i !== 1}>${(i === 1 || ready.includes(k)) && render(k, i === 1)}</div>`)}</div>`;
}
