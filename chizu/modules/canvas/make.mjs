// 用程式擺東西的小工具（純函式）：各種起點、匯入、芝芝的工具都用它做出畫布文件。
import { emWidth, lookFor, sizeFor } from './diagram/place.mjs';

export const tone = (t) => (t ? { fill: t + '-soft', stroke: t } : { fill: 'surface', stroke: 'line' });

/** b = build(); b.box('字', x, y, w, h, 'sea'); … b.doc()　　in(框, fn) 裡面的座標從那個框的左上角算 */
export function build() {
  const nodes = [], edges = []; let n = 0, at = [0, 0], parent = null;
  const add = (type, x, y, w, h, data = {}, style = {}, more = {}) => { const id = 'n' + ++n; nodes.push({ id, type, x: x + at[0], y: y + at[1], w, h, z: n, parentId: parent, data, style, ...more }); return id; };
  const inside = (id, fn) => { const f = nodes.find((v) => v.id === id), was = [at, parent]; at = [f.x, f.y]; parent = id; fn(); [at, parent] = was; return id; };
  const end = (v) => (Array.isArray(v) ? { x: v[0] + at[0], y: v[1] + at[1] } : typeof v === 'string' ? { node: v } : v);
  return {
    nodes, edges, add, in: inside, doc: () => ({ nodes, edges }),
    shape: (shape, text, x, y, w, h, style = lookFor(shape), data = {}) => { const s = w ? { w, h } : sizeFor(shape, text); return add('shape', x, y, s.w, s.h, { shape, text, ...data }, style); },
    box: (text, x, y, w, h, t, style) => add('shape', x, y, w, h, { shape: 'round', text }, { ...tone(t), ...style }),
    sticky: (text, x, y, t = 'cheese', w = 150, h = 110, style) => add('sticky', x, y, w, h, { text }, { fill: t + '-soft', ...style }),
    text: (text, x, y, { size = 16, w, ...style } = {}) => { const lines = text.split('\n'), wide = Math.ceil(Math.max(...lines.map(emWidth)) * size * 1.04) + 4; return add('text', x, y, w || wide, Math.ceil(lines.length * size * 1.4), { text, ...(w ? {} : { autoW: true }) }, { fontSize: size, ...style }); },
    frame: (title, x, y, w, h, fn, style = { fill: 'surface', stroke: 'line' }) => { const id = add('frame', x, y, w, h, { title }, style); if (fn) inside(id, fn); return id; },
    line: (a, b, { arrow = 'end', color = 'ink-3', kind = 'curve', label = '', ...more } = {}) => { const id = 'e' + ++n; edges.push({ id, from: end(a), to: end(b), kind, arrow, color, label, ...more }); return id; },
    picture: (x, y, w, h, alt = '') => add('image', x, y, w, h, { alt }),
    icon: (icon, text, x, y, t = 'sea') => add('icon', x, y, 104, 96, { icon, text }, { color: t }),
    shot: (text, seconds, x, y, w = 280) => add('shot', x, y, w, Math.round(w * 9 / 16) + 76, { text, seconds }),
    device: (device, x, y, fn) => { const s = DEVICES[device], id = add('device', x, y, s.w, s.h, { device }); if (fn) inside(id, fn); return id; }
  };
}
export const DEVICES = {
  phone: { label: '手機', icon: 'smartphone', w: 300, h: 620, pad: [12, 12, 12, 12], r: 42, r2: 32 },
  tablet: { label: '平板', icon: 'tablet', w: 620, h: 820, pad: [22, 22, 22, 22], r: 30, r2: 14 },
  browser: { label: '瀏覽器', icon: 'app-window', w: 880, h: 580, pad: [44, 1, 1, 1], r: 12, r2: 0 },
  laptop: { label: '筆電', icon: 'laptop', w: 900, h: 560, pad: [18, 62, 40, 62], r: 16, r2: 6 },
  watch: { label: '手錶', icon: 'watch', w: 220, h: 300, pad: [46, 16, 46, 16], r: 54, r2: 42 }
};

/** 把一份文件的 id 全部換新、搬到 (x, y) 為中心，才能放進另一張畫布 */
export function fresh(doc, newId, center = null) {
  const id = new Map([...doc.nodes.map((n) => [n.id, newId('n')]), ...doc.edges.map((e) => [e.id, newId('e')])]), box = boundsOf(doc), dx = center ? center.x - box.x - box.w / 2 : 0, dy = center ? center.y - box.y - box.h / 2 : 0, end = (v) => (v.node ? { ...v, node: id.get(v.node) } : { x: v.x + dx, y: v.y + dy });
  return {
    nodes: doc.nodes.map((n) => ({ ...n, id: id.get(n.id), x: n.x + dx, y: n.y + dy, parentId: id.get(n.parentId) || null, groupId: id.get(n.groupId) || null })),
    edges: doc.edges.filter((e) => (!e.from.node || id.has(e.from.node)) && (!e.to.node || id.has(e.to.node))).map((e) => ({ ...e, id: id.get(e.id), from: end(e.from), to: end(e.to) }))
  };
}
export function boundsOf(doc) {
  const real = doc.nodes.filter((n) => n.type !== 'group' && !n.hidden); let x = Infinity, y = Infinity, r = -Infinity, b = -Infinity;
  for (const n of real) { x = Math.min(x, n.x); y = Math.min(y, n.y); r = Math.max(r, n.x + n.w); b = Math.max(b, n.y + n.h); }
  for (const e of doc.edges || []) for (const p of [e.from, e.to]) if (!p.node && Number.isFinite(p.x)) { x = Math.min(x, p.x); y = Math.min(y, p.y); r = Math.max(r, p.x); b = Math.max(b, p.y); }
  return x === Infinity ? { x: 0, y: 0, w: 0, h: 0 } : { x, y, w: r - x, h: b - y };
}
