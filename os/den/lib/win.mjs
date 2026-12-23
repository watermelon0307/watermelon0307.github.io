// 很長的清單只畫看得到的那一段：一千部作品捲起來也順。每一行的高度先估，畫出來再量，字放大也不會錯位。
//   const w = windowed(v.body); … v.draw(() => [前面的東西, w.set([{ key, type, draw: () => 節點 }, …])])
import { h, paint } from '../../social/kit.mjs';

export function windowed(scroller, o = {}) {
  const box = h('div.dl-win', { class: o.class, key: o.key || 'win', keep: true }), known = new Map(), typical = new Map(Object.entries(o.height || {}));
  let lines = [], top = [0], a = 0, b = 0, raf = 0, width = 0, stopped = false;
  const tall = (l) => known.get(l.key) ?? typical.get(l.type) ?? 72;
  const sum = () => { top = [0]; for (const l of lines) top.push(top[top.length - 1] + tall(l)); };
  const at = (y) => { let lo = 0, hi = lines.length; while (lo < hi) { const m = (lo + hi) >> 1; if (top[m + 1] <= y) lo = m + 1; else hi = m; } return Math.min(lo, Math.max(0, lines.length - 1)); };
  /** 捲動框目前看到這份清單的哪一段（外殼會整個縮放，座標要除回來） */
  const seen = () => { const B = box.getBoundingClientRect(), S = scroller.getBoundingClientRect(), k = S.height / scroller.offsetHeight || 1; return [(S.top - B.top) / k, scroller.clientHeight]; };
  function place(force) {
    raf = 0; if (stopped || !box.isConnected) return; const [y, view] = seen(), room = Math.max(400, view), from = lines.length ? at(Math.max(0, y - room)) : 0, to = lines.length ? at(Math.max(0, y + view + room)) + 1 : 0;
    if (!force && from >= a && to <= b && (from - a < 24 && b - to < 24)) return; a = from; b = to;
    box.style.paddingTop = top[a] + 'px'; box.style.paddingBottom = Math.max(0, top[lines.length] - top[b]) + 'px';
    paint(box, lines.slice(a, b).map((l) => { const n = l.draw(); n.__line = l.key; return n; })); measure(y);
  }
  function measure(y) {
    const kids = [...box.children].slice(0, b - a), real = kids.map((n) => n.offsetHeight); let shift = 0, off = false;
    kids.forEach((_, i) => { const l = lines[a + i], was = tall(l); if (!real[i]) return; if (!typical.has(l.type)) typical.set(l.type, real[i]); known.set(l.key, real[i]); if (Math.abs(was - real[i]) > 0.5) { off = true; if (top[a + i + 1] <= y) shift += real[i] - was; } });
    if (!off) return; for (const [t] of typical) { const k = kids.findIndex((_, i) => lines[a + i].type === t); if (k >= 0 && real[k]) typical.set(t, real[k]); }
    sum(); box.style.paddingTop = top[a] + 'px'; box.style.paddingBottom = Math.max(0, top[lines.length] - top[b]) + 'px'; if (shift && scroller.scrollTop > 0) scroller.scrollTop += shift;
  }
  const soon = () => { raf ||= requestAnimationFrame(() => place(false)); };
  scroller.addEventListener('scroll', soon, { passive: true });
  const ro = 'ResizeObserver' in window ? new ResizeObserver(() => { const w = box.offsetWidth; if (w && w !== width) { width = w; known.clear(); o.onwidth?.(w); sum(); requestAnimationFrame(() => place(true)); } }) : null; ro?.observe(box);
  return {
    node: box,
    /** 換一份內容；回傳要放進畫面的節點 */
    set(next) { lines = next; const live = new Set(next.map((l) => l.key)); for (const k of known.keys()) if (!live.has(k)) known.delete(k); sum(); if (box.isConnected) place(true); else requestAnimationFrame(() => place(true)); return box; },
    /** 捲到某一行 */
    to(key, gap = 0) { const i = lines.findIndex((l) => l.key === key); if (i < 0) return; const [y] = seen(); scroller.scrollTop += top[i] - y - gap; place(true); },
    first() { const [y] = seen(); return lines[at(Math.max(0, y + 1))]?.key; },
    stop() { stopped = true; cancelAnimationFrame(raf); scroller.removeEventListener('scroll', soon); ro?.disconnect(); }
  };
}
