// 穿搭板：一件一件疊在一起，像紙娃娃。可以拖動、放大縮小、換前後。位置都是百分比，放大縮小都不會跑掉。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Icon, cx, loadCSS } from '../../core/ui.mjs';
import { Garment } from './garments.mjs';
import { cutOf } from './kinds.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
// [左右, 上下, 寬度, 前後]：外套在後面露出半邊，上衣壓著褲子
const SPOT = { outer: [30, 36, 50, 1], bottom: [58, 64, 44, 2], top: [56, 31, 50, 3], dress: [56, 46, 60, 3], shoes: [27, 86, 29, 4], bag: [85, 55, 27, 5], acc: [84, 13, 24, 6] };
const LONG = { shorts: [58, 58, 40], skirt: [58, 57, 40], coat: [31, 42, 54], cap: [85, 11, 24], scarf: [86, 17, 25], belt: [84, 30, 22] };
/** 還沒擺過的照預設放；沒有外套時整套往中間靠 */
export function arrange(items) {
  const outer = items.some((g) => g.type === 'outer'), n = {};
  return items.map((g) => { const [x, y, s, z] = [...(LONG[g.cut] || SPOT[g.type] || SPOT.acc), SPOT[g.type]?.[3] || 6], k = n[g.type] = (n[g.type] || 0) + 1; return { id: g.id, g, x: (outer || ['shoes', 'bag', 'acc'].includes(g.type) ? x : x - 8) + (k - 1) * 9, y: y + (k - 1) * 7, s, z: z + (k - 1) * 0.1 }; });
}
export function Board({ pieces, onChange, onPick, pick, small }) {
  const box = useRef(), [w, setW] = useState(small || 300), [live, setLive] = useState(null), drag = useRef(null), list = live || pieces;
  useEffect(() => { if (small) return; const r = new ResizeObserver(([e]) => setW(e.contentRect.width)); r.observe(box.current); return () => r.disconnect(); }, [small]);
  const at = (p) => ({ left: p.x + '%', top: p.y + '%', zIndex: Math.round(p.z * 10) });
  if (small) return html`<div class="wd-board is-small" style=${{ width: small + 'px' }}>${pieces.map((p) => html`<span key=${p.id} style=${at(p)}><${Garment} g=${p.g} size=${small * p.s / 100} /></span>`)}</div>`;
  const down = (e, p, mode) => { e.preventDefault(); e.stopPropagation(); const r = box.current.getBoundingClientRect(); drag.current = { id: p.id, mode, x: e.clientX, y: e.clientY, from: p, r, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e) => { const d = drag.current; if (!d) return; const dx = (e.clientX - d.x) / d.r.width * 100, dy = (e.clientY - d.y) / d.r.height * 100; if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return; d.moved = true; setLive(pieces.map((p) => (p.id !== d.id ? p : d.mode === 'size' ? { ...p, s: Math.max(12, Math.min(90, d.from.s + dx * 2)) } : { ...p, x: Math.max(4, Math.min(96, d.from.x + dx)), y: Math.max(4, Math.min(96, d.from.y + dy)) }))); };
  const up = () => { const d = drag.current; drag.current = null; if (!d) return; if (!d.moved) { if (d.mode !== 'size') onPick?.(d.id === pick ? null : d.id); return; } const next = live; setLive(null); if (next) onChange?.(next); };
  return html`<div ref=${box} class="wd-board" onClick=${(e) => e.target === box.current && onPick?.(null)}>${list.map((p) => html`<div key=${p.id} role="button" tabindex="0" aria-label=${`${p.g.title}，按一下換一件`} aria-pressed=${pick === p.id} class=${cx('wd-piece', pick === p.id && 'is-on')} style=${at(p)} onPointerDown=${(e) => down(e, p)} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onKeyDown=${(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick?.(p.id === pick ? null : p.id); } }}><${Garment} g=${p.g} size=${w * p.s / 100} />${pick === p.id && html`<i class="wd-size" onPointerDown=${(e) => down(e, p, 'size')} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}><${Icon} n="move-diagonal" size=${14} /></i>`}</div>`)}</div>`;
}
export const warmText = (g) => ['很薄', '薄', '普通', '偏暖', '暖', '很暖'][g.warm ?? cutOf(g.cut).warm] || '普通';
