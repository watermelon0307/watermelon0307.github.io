// 磚塊的拖曳（應用中心、便利貼）：拖到兩個中間＝換位置，拖到圖示正中央＝放進同一個資料夾（沒給 onInto 就只換位置）。滑鼠直接拖，觸控按住再拖（core/ui/sort.mjs 的 press）。
import { useEffect } from '../../core/lib.mjs';
import { useLatest } from '../../core/ui/hooks.mjs';
import { press, autoScroll } from '../../core/ui/sort.mjs';

export function useTiles(ref, opts) {
  const o = useLatest(opts);
  useEffect(() => {
    const root = ref.current; if (!root) return; let g = null, raf = 0;
    const clear = () => { g?.mark?.classList.remove('is-before', 'is-after', 'is-into'); g?.sec?.classList.remove('is-over'); };
    const look = (x, y) => {
      let list = null, d = Infinity; for (const l of root.querySelectorAll('[data-sec]')) { const r = l.getBoundingClientRect(), k = Math.max(r.top - y, 0, y - r.bottom) + Math.max(r.left - x, 0, x - r.right); if (k < d) { d = k; list = l; } }
      if (!list) return null; const its = [...list.querySelectorAll('[data-app]')].filter((e) => e !== g.el);
      if (!g.folder && o.current.onInto) for (const e of its) { const r = (e.querySelector('i') || e).getBoundingClientRect(), m = r.width * 0.2; if (x > r.left + m && x < r.right - m && y > r.top + m && y < r.bottom - m) return { sec: list, el: e, into: e.dataset.app }; }
      const rows = list.dataset.axis === 'y'; for (const e of its) { const r = e.getBoundingClientRect(); if (y < r.top || (y < r.bottom && (rows ? y < r.top + r.height / 2 : x < r.left + r.width / 2))) return { sec: list, el: e, before: e.dataset.app }; }
      return { sec: list, el: its.at(-1) };
    };
    const show = (x, y) => { clear(); const t = look(x, y); g.at = t; g.mark = t?.el; g.sec = t?.sec; t?.sec.classList.add('is-over'); t?.el?.classList.add(t.into ? 'is-into' : t.before ? 'is-before' : 'is-after'); };
    const loop = () => { if (!g) return; autoScroll(g.x, g.y); show(g.x, g.y); raf = requestAnimationFrame(loop); };
    const off = press(root, {
      begin(e, s) { const el = s.el.closest('[data-app]'); if (!el || !root.contains(el) || o.current.off) return false; const ghost = el.cloneNode(true), r = el.getBoundingClientRect(); ghost.className += ' ap-ghost'; ghost.style.width = r.width + 'px'; document.body.append(ghost); el.classList.add('is-lift'); g = { el, ghost, folder: el.dataset.folder !== undefined, dx: s.x - r.left, dy: s.y - r.top, x: e.clientX, y: e.clientY }; loop(); return true; },
      move(e) { g.x = e.clientX; g.y = e.clientY; g.ghost.style.transform = `translate(${g.x - g.dx}px, ${g.y - g.dy}px)`; },
      end(e, s, cancelled) { cancelAnimationFrame(raf); const { at, el, ghost } = g; clear(); ghost.remove(); el.classList.remove('is-lift'); g = null; if (cancelled || !at) return; if (at.into) o.current.onInto(el.dataset.app, at.into); else o.current.onMove(el.dataset.app, at.sec.dataset.sec, at.before); }
    });
    return () => { off(); cancelAnimationFrame(raf); if (g) { clear(); g.ghost.remove(); } };
  }, []);
}
