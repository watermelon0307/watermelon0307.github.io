// 翻頁：在觸控螢幕上左右滑換期間；換過去時整本往那一邊帶一下，看得出是往前還是往後翻。
import { useRef, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { useLatest, reduced } from '../../core/ui.mjs';

const EDGE = 24, START = 10, FAR = 56, FAST = 0.4;                                  // 從螢幕邊緣開始的滑動留給系統的返回手勢
const still = () => reduced.peek() || document.documentElement.dataset.motion === 'off';
const slide = (el, from, fade) => { el.style.transform = ''; if (!still()) el.animate([{ transform: `translateX(${from}px)`, opacity: fade ? 0.35 : 1 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' }); };

/** key 是現在的期間（字串大小就是先後），go(±1) 換到前後一個 */
export function useFlip(ref, key, go) {
  const turn = useLatest(go), was = useRef(key);
  useLayoutEffect(() => { const before = was.current; was.current = key; if (before !== key && ref.current) slide(ref.current, key > before ? 36 : -36, true); }, [key]);
  useEffect(() => {
    const el = ref.current; if (!el) return; let g = null;
    const down = (e) => { if (e.pointerType === 'mouse' || !e.isPrimary || e.clientX < EDGE || e.clientX > innerWidth - EDGE) return; g = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, on: false }; };
    const move = (e) => {
      if (!g || e.pointerId !== g.id) return; g.dx = e.clientX - g.x; const dy = Math.abs(e.clientY - g.y), dx = Math.abs(g.dx);
      if (!g.on) { if (Math.max(dx, dy) < START) return; if (dy * 1.3 >= dx || document.body.classList.contains('is-dragging')) { g = null; return; } g.on = true; }
      if (!still()) el.style.transform = `translateX(${g.dx * 0.35}px)`;
    };
    const up = (e) => {
      if (!g || e.pointerId !== g.id) return; const { on, dx, t } = g; g = null; if (!on) return;
      const far = e.type === 'pointerup' && (Math.abs(dx) > FAR || Math.abs(dx) / Math.max(1, e.timeStamp - t) > FAST); if (far) { el.style.transform = ''; turn.current(dx < 0 ? 1 : -1); } else slide(el, dx * 0.35);
    };
    const ev = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up };
    for (const k in ev) el.addEventListener(k, ev[k]); return () => { for (const k in ev) el.removeEventListener(k, ev[k]); };
  }, []);
}
