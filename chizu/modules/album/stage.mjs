// 看一張照片的舞台：左右滑換張、兩指或雙擊放大、往下拉關掉。手勢直接改樣式，不重畫元件，手指跟得上。
import { html, useEffect, useLayoutEffect, useRef, useState } from '../../core/lib.mjs';
import { useBlobUrl } from '../../core/blobs.mjs';
import { cx, reduced, useSize } from '../../core/ui.mjs';
import { dimOf, shownOf } from './data.mjs';
import { Thumb } from './thumb.mjs';

const fit = (w, h, W, H) => { const k = Math.min(W / w, H / h); return [w * k, h * k]; };
function Full({ o, W, H, children }) {
  const src = useBlobUrl(shownOf(o)), [ok, set] = useState(false), [w, h] = fit(...dimOf(o), W, H); useEffect(() => set(false), [src]);
  return html`<div class="al-full" style=${{ width: `${w}px`, height: `${h}px` }}><${Thumb} o=${o} />${src && html`<img class=${cx(ok && 'is-ok')} src=${src} alt=${o.note || o.title} draggable=${false} decoding="async" onLoad=${() => set(true)} />`}${children}</div>`;
}
/** over：疊在照片上的東西（人物標記），marking 時點一下回傳照片裡的位置 onMark(x, y) */
export function Stage({ list, i, onIndex, onTap, onClose, over, marking, onMark, pad = 0 }) {
  const box = useRef(), track = useRef(), { w: W, h: H } = useSize(box), s = useRef({ p: new Map(), z: 1, x: 0, y: 0, mode: null, tap: 0 }), cur = list[i];
  const put = (el, t, ease) => { if (!el) return; el.style.transition = ease && !reduced.value ? 'transform .26s cubic-bezier(.22,.8,.3,1)' : 'none'; el.style.transform = t; }, photo = () => track.current?.querySelector('[data-now] .al-full');
  const slide = (dx, ease) => put(track.current, `translate3d(${dx}px,0,0)`, ease), zoom = (ease) => { const o = s.current; put(photo(), `translate3d(${o.x}px,${o.y}px,0) scale(${o.z})`, ease); box.current?.classList.toggle('is-zoom', o.z > 1.01); };
  const calm = () => { const o = s.current, [w, h] = fit(...dimOf(cur), W, H), mx = Math.max(0, (w * o.z - W) / 2), my = Math.max(0, (h * o.z - H) / 2); o.x = Math.max(-mx, Math.min(mx, o.x)); o.y = Math.max(-my, Math.min(my, o.y)); };
  useLayoutEffect(() => { Object.assign(s.current, { z: 1, x: 0, y: 0, mode: null }); slide(0); zoom(); }, [cur?.id, W, H]);
  const turn = (d) => { if (!list[i + d]) { slide(0, true); return; } slide(-d * (W + 24), true); setTimeout(() => onIndex(i + d), reduced.value ? 0 : 230); };
  const zoomAt = (x, y, z) => { const o = s.current, r = box.current.getBoundingClientRect(), px = x - r.left - W / 2, py = y - r.top - H / 2, k = z / o.z; o.x = px - (px - o.x) * k; o.y = py - (py - o.y) * k; o.z = z; if (z <= 1) { o.z = 1; o.x = o.y = 0; } calm(); };
  const at = (e) => { const r = photo()?.getBoundingClientRect(); if (!r) return null; const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? [x, y] : null; };
  const down = (e) => { if (e.target.closest('button,a,input')) return; e.currentTarget.setPointerCapture(e.pointerId); const o = s.current; o.p.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (o.p.size === 1) Object.assign(o, { sx: e.clientX, sy: e.clientY, bx: o.x, by: o.y, t: e.timeStamp, mode: o.z > 1.01 ? 'pan' : null }); else { const [a, b] = [...o.p.values()]; Object.assign(o, { mode: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), z0: o.z }); slide(0); } };
  const move = (e) => {
    const o = s.current, q = o.p.get(e.pointerId); if (!q) return; const old = [...o.p.values()].map((p) => ({ ...p })); q.x = e.clientX; q.y = e.clientY;
    if (o.mode === 'pinch' && o.p.size > 1) { const [a, b] = [...o.p.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; o.x += mx - (old[0].x + old[1].x) / 2; o.y += my - (old[0].y + old[1].y) / 2; const z = Math.max(0.8, Math.min(6, (o.z0 * Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(1, o.d0))), r = box.current.getBoundingClientRect(), px = mx - r.left - W / 2, py = my - r.top - H / 2, k = z / o.z; o.x = px - (px - o.x) * k; o.y = py - (py - o.y) * k; o.z = z; zoom(); return; }
    const dx = e.clientX - o.sx, dy = e.clientY - o.sy; if (o.mode === 'pan') { o.x = o.bx + dx; o.y = o.by + dy; zoom(); return; } if (!o.mode && Math.hypot(dx, dy) > 8) o.mode = Math.abs(dx) > Math.abs(dy) ? 'x' : dy > 0 && onClose ? 'y' : 'no';
    if (o.mode === 'x') slide(dx * (list[i - Math.sign(dx)] ? 1 : 0.28)); else if (o.mode === 'y') put(photo(), `translate3d(${dx * 0.4}px,${dy}px,0) scale(${Math.max(0.6, 1 - dy / (H * 1.8))})`);
  };
  const up = (e) => {
    const o = s.current; if (!o.p.delete(e.pointerId)) return; if (o.p.size) { const [q] = o.p.values(); Object.assign(o, { mode: o.z > 1.01 ? 'pan' : 'no', sx: q.x, sy: q.y, bx: o.x, by: o.y }); return; }
    const dx = e.clientX - o.sx, dy = e.clientY - o.sy, fast = Math.abs(dx) / Math.max(1, e.timeStamp - o.t) > 0.45, m = o.mode; o.mode = null;
    if (m === 'x') { if (Math.abs(dx) > W * 0.22 || (fast && Math.abs(dx) > 24)) turn(dx < 0 ? 1 : -1); else slide(0, true); return; } if (m === 'y') { if (dy > 110) { onClose(); return; } zoom(true); return; }
    if (m === 'pinch' || m === 'pan') { if (o.z <= 1.02) { o.z = 1; o.x = o.y = 0; } calm(); zoom(true); if (m === 'pinch' || Math.hypot(dx, dy) > 6) return; } if (m === 'no' || e.type === 'pointercancel') return;
    if (marking) { const q = at(e); if (q) onMark(...q); return; }
    if (e.timeStamp - o.tap < 280) { clearTimeout(o.wait); o.tap = 0; zoomAt(e.clientX, e.clientY, o.z > 1.01 ? 1 : 2.6); zoom(true); } else { o.tap = e.timeStamp; o.wait = setTimeout(() => onTap?.(), 285); }
  };
  useEffect(() => { const el = box.current, h = (e) => { e.preventDefault(); if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY) && s.current.z <= 1.01) { const o = s.current; if (Math.abs(e.deltaX) > 30 && e.timeStamp - (o.wheel || 0) > 420) { o.wheel = e.timeStamp; turn(e.deltaX > 0 ? 1 : -1); } return; } zoomAt(e.clientX, e.clientY, Math.max(1, Math.min(6, s.current.z * Math.exp(-e.deltaY / (e.ctrlKey ? 90 : 320))))); zoom(); }; el.addEventListener('wheel', h, { passive: false }); return () => { el.removeEventListener('wheel', h); clearTimeout(s.current.wait); }; }, [i, W, H, list]);
  return html`<div class=${cx('al-stage', marking && 'is-mark')} ref=${box} style=${pad && { padding: `${pad}px` }} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}><div class="al-track" ref=${track}>${W > 0 && [-1, 0, 1].map((d) => { const o = list[i + d]; return o && html`<div key=${o.id} class="al-slide" data-now=${d === 0 ? '' : undefined} aria-hidden=${d !== 0} style=${{ transform: `translate3d(${d * (W + 24)}px,0,0)` }}><${Full} o=${o} W=${W} H=${H}>${d === 0 && over}</${Full}></div>`; })}</div></div>`;
}
