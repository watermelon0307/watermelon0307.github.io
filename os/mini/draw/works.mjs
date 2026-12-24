// 一張畫的來歷：誰畫的、用了什麼、最後誰動過，還有縮小的樣子。牆上、標籤、匯出都問這裡。
import { h } from '../../social/kit.mjs';
import { blobURL } from '../../social/media.mjs';
import { pid } from '../../social/net.mjs';
import { twin } from './pack.mjs';
import { Board } from './board.mjs';
import { TOOLS } from './brush.mjs';
import { tilesOf, strokesOf } from './sync.mjs';
import { layersOf } from './table.mjs';
import { PAPERS, paperOf, sizeOf, lay } from './paper.mjs';

/** 接力的每一段：{ i, by 誰拿著, at, done 畫好的時間, edge 露出來的邊 } */
export const partsOf = (it) => Array.from({ length: Math.max(2, Math.min(4, it?.data.n || 3)) }, (_, i) => { const c = it?.data['c' + i], d = it?.data['d' + i]; return { i, by: c?.p || null, at: c?.at || 0, done: d || 0, edge: it?.data['e' + i] || null }; });
/** 整個房間的筆畫整理一次：畫 id → { last, by, n, who, use, rows } */
export function index(app) {
  const s = app.store, out = new Map(), of = (id) => { let o = out.get(id); if (!o) out.set(id, (o = { last: 0, by: null, n: 0, who: {}, use: {} })); return o; };
  for (const x of s.list('snap')) if (x.parent) { const o = of(x.parent), d = x.data; o.n += d.n || 0; o.by = d.last || null; o.last = Math.max(o.last, (s.get(x.parent)?.made || 0) + (d.t || 0)); for (const k in d.who || {}) o.who[k] = (o.who[k] || 0) + d.who[k]; for (const k in d.use || {}) o.use[k] = (o.use[k] || 0) + d.use[k]; o.gone = new Set(d.rows || []); }
  for (const kind of ['ink', 'fold']) for (const x of s.list(kind)) if (x.parent && !out.get(x.parent)?.gone?.has(x.id)) { const o = of(x.parent), keys = Object.values(x.data); o.n += keys.length; if (keys.length) o.who[x.author] = (o.who[x.author] || 0) + keys.length; for (const q of keys) if (q?.t && q.t !== 'wipe') o.use[q.t] = (o.use[q.t] || 0) + 1; if (keys.length && x.changed > o.last) { o.last = x.changed; o.by = x.author; } }
  return out;
}
const none = { last: 0, by: null, n: 0, who: {}, use: {} };
export const about = (idx, it) => { const o = idx.get(it.id) || none; return { ...o, last: Math.max(o.last, it.made) }; };
/** 畫的人，畫得多的在前面 */
export const painters = (o, it) => { const l = Object.entries(o.who).sort((a, b) => b[1] - a[1]).map((e) => e[0]).filter(Boolean); for (const p of partsOf(it)) if (it.data.mode === 'fold' && p.by && p.done && !l.includes(p.by)) l.push(p.by); return l.length ? l : [it.author]; };
export const names = (app, list, max = 3) => { const l = list.slice(0, max).map((p) => app.room.nameOf(p)); return l.join('、') + (list.length > max ? '等 ' + list.length + ' 人' : ''); };
/** 媒材：鉛筆、水彩，奶油紙 */
export const medium = (o, it) => { const l = Object.entries(o.use).filter(([k]) => TOOLS[k] && k !== 'eraser').sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => TOOLS[k].name); return (l.length ? l.join('、') + '，' : '') + PAPERS[paperOf(it.data)].name; };
export const mine = (o) => !!o.who[pid()];

// ---------- 縮小的樣子 ----------
const small = new Map(); let line = Promise.resolve();
/** 還沒有縮圖的畫：在這台裝置上照筆畫畫一張小的（一次一張，畫過就記著） */
const loose = (app, it) => { const s = app.store, snap = s.get(twin(it.id)), gone = new Set(snap?.data.rows || []); return [snap, s.list(it.data.mode === 'fold' ? 'fold' : 'ink', { parent: it.id }).filter((r) => !gone.has(r.id) && !r.sealed)]; };
const sum = (app, it) => { const [snap, rows] = loose(app, it); return it.id + ':' + (snap?.ver || 0) + ':' + rows.reduce((n, r) => n + r.ver, 0) + paperOf(it.data); };
function sketch(app, it, node, key) {
  const [snap, rows] = loose(app, it);
  const show = (c) => { node.width = c.width; node.height = c.height; node.getContext('2d').drawImage(c, 0, 0); }, old = small.get(key); if (old) { show(old); return; }
  const z = sizeOf(it.data), q = 520 / Math.max(z.w, z.h); node.width = Math.round(z.w * q); node.height = Math.round(z.h * q); lay(node.getContext('2d'), node.width, node.height, paperOf(it.data), q); if (!rows.length && !snap) return;
  line = line.then(async () => { const b = new Board({ win: { x: 0, y: 0, w: z.w, h: z.h }, q }), ls = layersOf(it); b.order(ls.map((l) => l.id)); for (const l of ls) b.look(l.id, { o: l.o }); const list = rows.flatMap(strokesOf); await b.load(await tilesOf(snap), list); const c = b.flat({ back: (g, w, hh) => lay(g, w, hh, paperOf(it.data), q) }); b.dispose(); small.set(key, c); if (small.size > 40) small.delete(small.keys().next().value); show(c); }).catch(() => {});
}
/** 一張畫的小圖（img 或 canvas）。fresh＝不要用縮圖，照現在的筆畫畫 */
export function face(app, it, { fresh = false } = {}) {
  const z = sizeOf(it.data), ratio = z.w + ' / ' + z.h, id = it.data.thumb;
  if (id && !fresh) return h('img.draw-face', { key: id, alt: it.title || '一張畫', draggable: false, style: { aspectRatio: ratio, background: PAPERS[paperOf(it.data)].c }, ref: (n) => queueMicrotask(() => { if (!n.isConnected || n.dataset.id === id) return; n.dataset.id = id; blobURL(id).then((u) => { n.src = u; }, () => {}); }) });
  return h('canvas.draw-face', { key: 'c' + it.id, role: 'img', 'aria-label': it.title || '一張畫', style: { aspectRatio: ratio }, ref: (n) => queueMicrotask(() => { if (!n.isConnected) return; const k = sum(app, it); if (n.dataset.k === k) return; n.dataset.k = k; sketch(app, it, n, k); }) });   // 等真的放到畫面上才畫，重畫時丟掉的那一份就不用算
}
