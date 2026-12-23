// 蓋在畫布上的一層：取色、量比例時，一根手指做正事，兩指縮放和滾輪還是照常。
import { html, useRef } from '../../core/lib.mjs';

const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** 兩指（或中鍵拖）：起點的那一塊一直跟著手指 */
function grab(f, a, b = null) {
  const v = f.view, c0 = b ? middle(a, b) : a, d0 = b ? Math.max(20, apart(a, b)) : 1, held = f.clientToWorld(c0.x, c0.y);
  return (p, q) => {
    const c = q ? middle(p, q) : p, zoom = Math.max(0.02, Math.min(40, q ? (v.zoom * apart(p, q)) / d0 : v.zoom)), r = f.el.getBoundingClientRect();
    f.setView({ x: held.x - (c.x - r.left - r.width / 2) / zoom, y: held.y - (c.y - r.top - r.height / 2) / zoom, zoom });
  };
}

/** onDown／onMove／onUp：一根手指或滑鼠左鍵的拖曳；onHover：滑鼠沒按著 */
export function Glass({ s, label, class: c, onDown, onMove, onUp, onCancel, onHover, onLeave, children }) {
  const points = useRef(new Map()), mine = useRef(null), move = useRef(null), f = s.surface;
  const at = (e) => ({ x: e.clientX, y: e.clientY });
  const down = (e) => {
    if (e.button > 1) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    points.current.set(e.pointerId, at(e));
    const all = [...points.current.values()];
    if (all.length === 2) { if (mine.current !== null) onCancel?.(); mine.current = null; move.current = grab(f, all[0], all[1]); return; }
    if (all.length > 2 || move.current) return;
    if (e.button === 1) { move.current = grab(f, at(e)); return; }
    mine.current = e.pointerId;
    onDown?.(e);
  };
  const moved = (e) => {
    if (!points.current.has(e.pointerId)) { onHover?.(e); return; }
    points.current.set(e.pointerId, at(e));
    if (move.current) move.current(...points.current.values());
    else if (mine.current === e.pointerId) onMove?.(e);
  };
  const up = (e) => {
    if (!points.current.delete(e.pointerId)) return;
    if (move.current) { if (points.current.size === 1) move.current = () => {}; if (!points.current.size) move.current = null; return; }
    if (mine.current === e.pointerId) { mine.current = null; (e.type === 'pointercancel' ? onCancel : onUp)?.(e); }
  };
  const wheel = (e) => { e.preventDefault(); f.el.dispatchEvent(new WheelEvent('wheel', e)); };
  return html`<div class=${'rb-glass ' + (c || '')} role="application" aria-label=${label} onPointerDown=${down} onPointerMove=${moved} onPointerUp=${up} onPointerCancel=${up} onPointerLeave=${onLeave} onWheel=${wheel}>${children}</div>`;
}
