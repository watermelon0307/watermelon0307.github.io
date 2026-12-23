// 在展場裡走路：滾輪、方向鍵、滑動都能往前；現在走到哪一區也在這裡算。
import { useEffect, useRef } from '../../core/lib.mjs';
import { reduced, useHotkey } from '../../core/ui.mjs';

/** 停點是帶 data-stop 的元素；snap 的展場一次走一件 */
export function useWalk(box, { x = true, snap = false, api, onAt, keys = true }) {
  const f = useRef(onAt), last = useRef(0); f.current = onAt; const stops = () => [...(box.current?.querySelectorAll('[data-stop]') || [])];
  const off = (el) => { const r = el.getBoundingClientRect(), b = box.current.getBoundingClientRect(); return x ? r.left + r.width / 2 - b.left - b.width / 2 : r.top - b.top - Math.max(64, (b.height - r.height) / 2); }, to = (el) => el && box.current.scrollBy({ [x ? 'left' : 'top']: off(el), behavior: reduced.peek() ? 'instant' : 'smooth' });
  const step = (d) => to(stops().map((el) => [off(el) * d, el]).filter(([n]) => n > 14).sort((a, b) => a[0] - b[0])[0]?.[1]); if (api) api.current = { step, to: (sec) => to(stops().find((s) => s.dataset.sec === sec)), start: () => to(stops()[0]) };
  useEffect(() => {
    const el = box.current; if (!el) return; let raf = 0;
    const look = () => { raf = 0; const all = stops(); let near = null, best = Infinity; for (const s of all) { const d = Math.abs(off(s)); if (d < best) { best = d; near = s; } } for (const s of all) s.toggleAttribute('data-at', s === near); const max = x ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight; f.current?.({ sec: near?.dataset.sec || '', p: max > 0 ? (x ? el.scrollLeft : el.scrollTop) / max : 1 }); }, scroll = () => { raf ||= requestAnimationFrame(look); };
    const wheel = (e) => { if (!x || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); if (!snap) { el.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 24 : 1); return; } if (Math.abs(e.deltaY) > 6 && Date.now() - last.current > 420) { last.current = Date.now(); step(Math.sign(e.deltaY)); } };
    el.addEventListener('scroll', scroll, { passive: true }); el.addEventListener('wheel', wheel, { passive: false }); look(); return () => { cancelAnimationFrame(raf); el.removeEventListener('scroll', scroll); el.removeEventListener('wheel', wheel); };
  }, []);
  useHotkey(keys ? (x ? 'arrowright' : 'arrowdown') : 'f24', () => step(1)); useHotkey(keys ? (x ? 'arrowleft' : 'arrowup') : 'f24', () => step(-1));
}
