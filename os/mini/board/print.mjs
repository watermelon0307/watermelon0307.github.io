// 縮小的牆（目錄用）和存成圖片：跟牆上同一套畫法，所以看到的就是印出來的樣子。
import { h, svg } from '../../social/kit.mjs';
import { snap } from '../../social/snap.mjs';
import { face, size, paper, route, around, tack, THREADS } from './pins.mjs';
import { shot, step } from './shots.mjs';

const geo = (p) => { const d = p.data, g = { id: p.id, p, t: d.t, x: +d.x || 0, y: +d.y || 0, r: +d.r || 0, w: d.w, h: d.h, s: d.s }; return Object.assign(g, size(p, g)); };
function sheet(list, pins, k, dots) {
  const by = new Map(list.map((g) => [g.id, g])), wait = [];
  const nodes = list.map((g) => { const n = h('div.brd-pin', { class: g.t, style: Object.assign(paper(g.p), { width: g.w + 'px', height: g.h + 'px', transform: `translate(${g.x - g.w / 2}px, ${g.y - g.h / 2}px) rotate(${g.r}deg)` }) }, face(g.p, g, dots?.(g.p) || [])), m = g.t === 'photo' && n.querySelector('img'); if (m) wait.push(shot(g.p.data.b, step(g.w * k)).then((u) => new Promise((ok) => { m.onload = () => { m.classList.add('ok'); ok(); }; m.onerror = ok; m.src = u; }), () => {})); return n; });
  const ties = pins.filter((p) => p.data.t === 'line' && by.has(p.data.a) && by.has(p.data.b)).map((p) => { const g = route(p.data.s, by.get(p.data.a), by.get(p.data.b)); return svg('g', { class: p.data.s === 'arrow' ? 'arrow' : 'thread', style: { color: (THREADS[p.data.c] || THREADS[0])[1] || 'var(--wall-ink)' } }, p.data.s !== 'arrow' && svg('path.sh', { d: g.d }), svg('path.ln', { d: g.d }), g.head && svg('path.ln', { d: g.head }), (g.ends || []).map(([x, y]) => svg('g', { transform: `translate(${x} ${y})` }, tack())), p.title && svg('text', { x: g.mid[0], y: g.mid[1] - 9, 'text-anchor': 'middle' }, p.title)); });
  return { nodes: [...nodes, svg('svg.brd-lines', { width: 1, height: 1 }, ties)], ready: Promise.all(wait) };
}
/** 目錄上的小牆：最多放 40 張，大的優先 */
export function mini(board, pins) {
  const all = pins.filter((p) => p.data.t !== 'line').map(geo), keep = all.length > 40 ? new Set([...all].sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 40)) : null, list = keep ? all.filter((g) => keep.has(g)) : all, q = around(list), plane = h('div.brd-plane', { 'data-audit': 'off' }), el = h('div.brd-mini', { 'data-wall': board.data.wall || 'linen', 'aria-hidden': 'true' }, h('i.brd-tex'), plane);
  let W = 0; const lay = () => { const w = el.offsetWidth, hh = el.offsetHeight; if (!w || w === W || !q) return; const first = !W; W = w; const k = Math.min((w - 36) / Math.max(60, q.r - q.l), (hh - 32) / Math.max(60, q.b - q.t), .62); plane.style.transform = `translate(${w / 2 - (q.l + q.r) / 2 * k}px, ${hh / 2 - (q.t + q.b) / 2 * k}px) scale(${k})`; if (first) plane.append(...sheet(list, pins, k * 2).nodes); };
  const eye = new ResizeObserver(() => { if (!el.isConnected) { eye.disconnect(); return; } lay(); }); eye.observe(el); return el;
}
/** 存成圖片：整面牆，或選到的那幾張 */
export async function picture(root, board, pins, { title } = {}) {
  const list = pins.filter((p) => p.data.t !== 'line').map(geo), q = around(list); if (!q) throw new Error('牆上還沒有東西。'); const pad = 56, W = Math.ceil(q.r - q.l + pad * 2), H = Math.ceil(q.b - q.t + pad * 2), k = Math.min(2, Math.sqrt(16e6 / (W * H)));
  const plane = h('div.brd-plane', { style: { transform: `translate(${pad - q.l}px, ${pad - q.t}px)` } }), el = h('div.brd-print', { 'data-wall': board.data.wall || 'linen', style: { width: W + 'px', height: H + 'px' } }, h('i.brd-tex'), plane), s = sheet(list, pins, k * (devicePixelRatio > 1 ? 1 : 1.2)); plane.append(...s.nodes); root.append(el);
  try { await Promise.race([s.ready, new Promise((r) => setTimeout(r, 20000))]); return await snap(el, { scale: k, type: 'image/jpeg', quality: .92 }); } finally { el.remove(); }
}
