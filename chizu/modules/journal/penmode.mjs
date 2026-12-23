// 用筆直接畫在紙上。每畫完一筆就存，復原一次少一筆；手停住一下，線會自己拉直。
import { html, useRef, useState, useEffect } from '../../core/lib.mjs';
import { makeStroke, liveStroke, strokesBox, shiftStroke, touched } from './brushes.mjs';
import { elId } from './layouts/kit.mjs';
import { spin, center } from './gear.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const MANY = 60;                                                                       // 一個元素裡太多筆，每多一筆就要重算整疊
/** 元素裡的筆畫 → 整頁座標 */
const onPage = (e) => { const k = e.w / (e.vw || e.w); return e.strokes.map((s) => shiftStroke(s, e.x / k, e.y / k, k)); };
/** 一疊整頁座標的筆畫 → 一個剛好包住它們的元素。只移整數，存很多次也不會慢慢歪掉 */
export function inkEl(strokes, id = elId()) { const b = strokesBox(strokes); if (!b) return null; const x = Math.floor(b.x), y = Math.floor(b.y), w = Math.ceil(b.x + b.w) - x, h = Math.ceil(b.y + b.h) - y; return { id, t: 'ink', x, y, w, h, vw: w, vh: h, strokes: strokes.map((s) => shiftStroke(s, -x, -y)) }; }
/** 橡皮擦：碰到的整筆拿掉。回傳新的 elements，沒碰到就是 null */
export function rubOut(elements, a, b, r) {
  let hit = false; const out = []; for (const e of elements) {
    if (e.t !== 'ink' || e.hide) { out.push(e); continue; } const [cx, cy] = center(e), k = (e.vw || e.w) / e.w, to = (p) => { const [x, y] = spin(p.x - cx, p.y - cy, -(e.r || 0)); return { x: (x + e.w / 2) * k, y: (y + e.h / 2) * k }; }, left = e.strokes.filter((s) => !touched(s, to(a), to(b), r * k));
    if (left.length === e.strokes.length) out.push(e); else { hit = true; if (left.length) out.push({ ...e, strokes: left }); }
  } return hit ? out : null;
}
const steady = (raw, end) => { const a = raw[0], d = Math.hypot(end.x - a.x, end.y - a.y), n = Math.max(2, Math.round(d / 5)); return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((end.x - a.x) * i) / n, y: a.y + ((end.y - a.y) * i) / n, p: 0.5, t: i * 8 })); };

export function DrawLayer({ api, kit, mine }) {
  const box = useRef(), g = useRef(null), stylus = useRef(false), [, draw] = useState(0), up = () => draw((n) => n + 1); useEffect(() => () => clearTimeout(g.current?.hold), []);
  const at = (e) => { const r = box.current.getBoundingClientRect(), k = 400 / r.width; return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k, p: e.pressure || 0.5, t: e.timeStamp }; };
  const add = (s) => api.save((p) => { const old = p.elements.find((e) => e.id === mine.current && e.t === 'ink' && !e.r && e.strokes.length < MANY), el = inkEl(old ? [...onPage(old), s] : [s], old?.id); if (!el) return null; mine.current = el.id; return { elements: old ? p.elements.map((e) => (e.id === el.id ? { ...e, ...el } : e)) : [...p.elements, el] }; }, { label: '畫一筆' });
  const down = (e) => {
    if (e.button > 0) return; if (e.pointerType === 'pen') stylus.current = true; else if (e.pointerType === 'touch' && stylus.current) return;                 // 用過觸控筆以後，手掌碰到不算
    if (g.current) { if (e.pointerType === 'touch' && g.current.raw.length < 8) { clearTimeout(g.current.hold); g.current = null; up(); } return; }                       // 剛落筆又多一根手指：是要縮放，不是要畫
    e.stopPropagation(); box.current.setPointerCapture?.(e.pointerId); const p = at(e); g.current = { id: e.pointerId, raw: [p], real: e.pointerType === 'pen', last: p, key: 'jnrub' + e.timeStamp }; up();
  };
  const move = (e) => {
    const s = g.current; if (!s || e.pointerId !== s.id) return; e.stopPropagation(); const list = (e.getCoalescedEvents?.() || []).length ? e.getCoalescedEvents() : [e], p = at(e);
    if (kit.rub) { api.save((c) => { const els = rubOut(c.elements, s.last, p, 5); return els && { elements: els }; }, { label: '擦掉', merge: s.key }); s.last = p; return; }
    if (s.line) s.raw = steady(s.raw, p); else for (const x of list) s.raw.push(at(x));
    if (Math.hypot(p.x - s.last.x, p.y - s.last.y) > 2.4) { s.last = p; clearTimeout(s.hold); s.hold = setTimeout(() => { if (g.current === s && s.raw.length > 6 && !s.line) { s.line = true; s.raw = steady(s.raw, s.last); up(); } }, 520); } up();
  };
  const end = (e) => { const s = g.current; if (!s || e.pointerId !== s.id) return; e.stopPropagation(); clearTimeout(s.hold); g.current = null; if (!kit.rub && e.type !== 'pointercancel') add(makeStroke(s.raw, kit, s.real)); up(); };
  const s = g.current; return html`<div class="jn-draw" ref=${box} onPointerDown=${down} onPointerMove=${move} onPointerUp=${end} onPointerCancel=${end}>${s && !kit.rub && html`<svg width="400" height="560" viewBox="0 0 400 560" fill="none" stroke-linecap="round" dangerouslySetInnerHTML=${{ __html: liveStroke(s.raw, kit, s.real) }}></svg>`}</div>`;
}
