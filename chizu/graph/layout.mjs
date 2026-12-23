// 排版：樹（六種結構）、分層流程、格狀、圓形、同心圓。全部是「純資料進、純資料出」，不碰畫面。
//
// 共同的輸出：{ nodes:[{ id, x, y, w, h, cx, cy, … }], edges:[{ from, to, points:[{x,y},…] }], bounds:{ x, y, w, h } }
//   x、y 是左上角，cx、cy 是中心。單位是像素，原點：樹＝根節點中心，其他＝整塊的左上角。
//
//   layoutTree(root, { structure, gapX, gapY, compact, size, head, dir })
//     root { id, w, h, children:[…], collapsed?, side? }；尺寸也可以由 size(node) → { w, h } 給。
//     structure：right 向右　left 向左　both 左右對稱　org 組織圖（向下）　up 向上　radial 放射　fishbone 魚骨　timeline 時間軸
//     節點多帶 { depth, side, parent, hidden }：side 是它長在父節點的哪一邊，hidden 是收合時藏起來幾個。
//     另外有 lines:[{ role:'spine'|'axis', points }]（魚骨的脊、時間軸的軸）。
//     both 會自動左右平衡；第一層節點有 side:'left'|'right' 時照它的。timeline 的 dir:'v' 是直式，適合手機。
//   layered(nodes, edges, opts)　見 layered.mjs
//   grid(nodes, { cols, gapX, gapY, aspect })　circle(nodes, { gap, start })　concentric(nodes, { level, gap })
//   toTree(nodes, edges, rootId?) → root　把一般的圖沿著連線展開成樹（給圖譜的樹狀排法用）
import { grow, fishbone, radial, timeline } from './trees.mjs';
export { layered } from './layered.mjs';

export const STRUCTURES = ['right', 'both', 'org', 'radial', 'fishbone', 'timeline', 'left', 'up'];
const point = (x, y) => ({ x, y });

// ---------- 樹 ----------
export function layoutTree(root, options = {}) {
  const o = { structure: 'right', gapX: 44, gapY: 14, compact: true, head: 'right', dir: 'h', ...options }, t = prepare(root, o);
  if (!t) return pack([], [], []);
  const lines = [];
  switch (o.structure) {
    case 'right': case 'left': case 'org': case 'up': grow(t, t.kids, SIDE[o.structure], o); break;
    case 'both': bothSides(t, o); break;
    case 'radial': radial(t, o); break;
    case 'fishbone': lines.push(...fishbone(t, o)); break;
    case 'timeline': lines.push(...timeline(t, o)); break;
    default: throw new Error(`沒有「${o.structure}」這種排法，可以用：${STRUCTURES.join('、')}`);
  }
  const all = []; walk(t, (n) => all.push(n));
  return pack(all.map(({ id, cx, cy, w, h, depth, side, parent, hidden, raw }) => ({ id, x: cx - w / 2, y: cy - h / 2, w, h, cx, cy, depth, side, parent: parent?.id ?? null, hidden, node: raw })), all.filter((n) => n.parent).map((n) => ({ from: n.parent.id, to: n.id, side: n.side, points: n.path || connect(n.parent, n) })), lines);
}
const SIDE = { right: 'right', left: 'left', org: 'down', up: 'up' };

// 內部用的樹：量好尺寸、收合的子節點不進來
function prepare(root, o) {
  if (!root) return null;
  const size = o.size || ((n) => n), make = (raw, parent, depth) => {
    const s = size(raw) || {}, kids = raw.children || [];
    const n = { id: raw.id, raw, parent, depth, w: s.w > 0 ? s.w : 120, h: s.h > 0 ? s.h : 36, cx: 0, cy: 0, side: '', hidden: 0, kids: [] };
    if (raw.collapsed) n.hidden = countAll(kids); else n.kids = kids.map((k) => make(k, n, depth + 1));
    return n;
  };
  return make(root, null, 0);
}
const countAll = (kids) => kids.reduce((a, k) => a + 1 + countAll(k.children || []), 0);
function walk(n, fn) { fn(n); for (const k of n.kids) walk(k, fn); }

// 從父節點的外緣連到子節點的內緣
function connect(p, n) {
  switch (n.side) {
    case 'right': return [point(p.cx + p.w / 2, p.cy), point(n.cx - n.w / 2, n.cy)];
    case 'left': return [point(p.cx - p.w / 2, p.cy), point(n.cx + n.w / 2, n.cy)];
    case 'down': return [point(p.cx, p.cy + p.h / 2), point(n.cx, n.cy - n.h / 2)];
    case 'up': return [point(p.cx, p.cy - p.h / 2), point(n.cx, n.cy + n.h / 2)];
    default: return [rim(p, n), rim(n, p)];
  }
}
// 從 a 的中心往 b 看，剛好碰到 a 邊框的那一點
export function rim(a, b) {
  const dx = b.cx - a.cx, dy = b.cy - a.cy; if (!dx && !dy) return point(a.cx, a.cy);
  const k = Math.min(dx ? a.w / 2 / Math.abs(dx) : Infinity, dy ? a.h / 2 / Math.abs(dy) : Infinity, 1);
  return point(a.cx + dx * k, a.cy + dy * k);
}

// 左右對稱：有指定 side 的照指定，其他依高度平均分到兩邊（順序不變：先右邊由上到下，再左邊由上到下）
function bothSides(t, o) {
  const height = (k) => { grow(k, k.kids, 'right', o); let a = Infinity, b = -Infinity; walk(k, (n) => { a = Math.min(a, n.cy - n.h / 2); b = Math.max(b, n.cy + n.h / 2); }); return b - a + o.gapY; };
  const set = { right: t.kids.filter((k) => k.raw.side === 'right'), left: t.kids.filter((k) => k.raw.side === 'left') }, free = t.kids.filter((k) => !set.right.includes(k) && !set.left.includes(k));
  const hs = free.map(height), sum = (list) => list.reduce((a, b) => a + b, 0), fixed = sum(set.right.map(height)) - sum(set.left.map(height));
  let cut = 0, best = Infinity;
  for (let k = 0; k <= free.length; k++) { const gap = Math.abs(fixed + sum(hs.slice(0, k)) - sum(hs.slice(k))); if (gap < best - 1e-9 || (gap < best + 1e-9 && k <= Math.ceil(free.length / 2))) { best = gap; cut = k; } }
  const right = new Set([...set.right, ...free.slice(0, cut)]);
  grow(t, t.kids.filter((k) => right.has(k)), 'right', o);
  grow(t, t.kids.filter((k) => !right.has(k)), 'left', o);
}

// ---------- 其他排法 ----------
const sizeOf = (n, o) => { const s = o.size?.(n) || n; return { w: s.w > 0 ? s.w : o.w || 40, h: s.h > 0 ? s.h : o.h || 40 }; };
const placed = (n, s, cx, cy, more) => ({ id: n.id, x: cx - s.w / 2, y: cy - s.h / 2, w: s.w, h: s.h, cx, cy, ...more });

// 格狀：每格一樣大（取最大的尺寸）；沒給 cols 就依 aspect（寬 ÷ 高）決定幾欄
export function grid(nodes, options = {}) {
  const o = { gapX: 24, gapY: 24, aspect: 1.4, ...options }, sizes = nodes.map((n) => sizeOf(n, o)); if (!nodes.length) return pack([], [], []);
  const cw = Math.max(...sizes.map((s) => s.w)) + o.gapX, ch = Math.max(...sizes.map((s) => s.h)) + o.gapY;
  const cols = Math.max(1, Math.min(nodes.length, Math.floor(o.cols) || Math.round(Math.sqrt((nodes.length * ch * o.aspect) / cw)) || 1));
  return pack(nodes.map((n, i) => placed(n, sizes[i], (i % cols) * cw + (cw - o.gapX) / 2, Math.floor(i / cols) * ch + (ch - o.gapY) / 2, { col: i % cols, row: Math.floor(i / cols) })), [], []);
}

// 圓形：依順序繞一圈，圓的大小剛好讓相鄰的不碰到。start 是第一個的角度（預設正上方）
export function circle(nodes, options = {}) {
  const o = { gap: 24, start: -Math.PI / 2, minR: 40, ...options }, sizes = nodes.map((n) => sizeOf(n, o)); if (!nodes.length) return pack([], [], []);
  if (nodes.length === 1) return shift(pack([placed(nodes[0], sizes[0], 0, 0, { angle: o.start })], [], []));
  const need = sizes.map((s) => Math.hypot(s.w, s.h) + o.gap), total = need.reduce((a, b) => a + b, 0), r = Math.max(o.minR, o.r || 0, ringRadius(need));
  let used = -need[0] / 2;
  return shift(pack(nodes.map((n, i) => { const t = o.start + ((used + need[i] / 2) / total) * 2 * Math.PI; used += need[i]; return placed(n, sizes[i], Math.cos(t) * r, Math.sin(t) * r, { angle: t }); }), [], []));
}
// 每段弧照 need 的比例分，求出弦長都夠的最小半徑
function ringRadius(need) { const total = need.reduce((a, b) => a + b, 0); let r = 0; need.forEach((v, i) => { const next = need[(i + 1) % need.length], arc = Math.min(Math.PI, ((v + next) / 2 / total) * 2 * Math.PI); r = Math.max(r, (v + next) / 4 / Math.sin(arc / 2)); }); return r; }

// 同心圓：level(node) 越大越靠中心（預設看 node.level，再看 weight）；一圈放不下就往外加一圈
export function concentric(nodes, options = {}) {
  const o = { gap: 26, ringGap: 30, level: (n) => n.level ?? n.weight ?? 0, start: -Math.PI / 2, ...options }; if (!nodes.length) return pack([], [], []);
  const by = new Map(); nodes.forEach((n) => { const l = +o.level(n) || 0; if (!by.has(l)) by.set(l, []); by.get(l).push(n); });
  const out = []; let inner = 0, ring = 0;
  for (const l of [...by.keys()].sort((a, b) => b - a)) {
    const list = by.get(l), sizes = list.map((n) => sizeOf(n, o)), need = sizes.map((s) => Math.hypot(s.w, s.h) + o.gap), big = Math.max(...need) - o.gap;
    if (!out.length && list.length === 1) { out.push(placed(list[0], sizes[0], 0, 0, { ring: 0, angle: 0 })); inner = big / 2; ring = 1; continue; }
    const r = Math.max(inner ? inner + o.ringGap + big / 2 : 0, list.length > 1 ? ringRadius(need) : 0), total = need.reduce((a, b) => a + b, 0);
    let used = -need[0] / 2;
    list.forEach((n, i) => { const t = o.start + ring * 0.35 + ((used + need[i] / 2) / total) * 2 * Math.PI; used += need[i]; out.push(placed(n, sizes[i], Math.cos(t) * r, Math.sin(t) * r, { ring, angle: t })); });
    inner = r + big / 2; ring++;
  }
  return shift(pack(out, [], []));
}

// 沿著連線把圖展開成樹：先照方向走，走不到的再反著走；還是走不到的（不相連）掛在根下面
export function toTree(nodes, edges, rootId = null) {
  if (!nodes.length) return null;
  const at = new Map(nodes.map((n) => [n.id, { ...n, children: [] }])), out = new Map(), into = new Map(nodes.map((n) => [n.id, 0]));
  const add = (a, b, back) => { if (!out.has(a)) out.set(a, []); out.get(a).push([b, back]); };
  for (const e of edges) { if (!at.has(e.from) || !at.has(e.to) || e.from === e.to) continue; add(e.from, e.to, 0); add(e.to, e.from, 1); into.set(e.to, into.get(e.to) + 1); }
  const deg = (id) => out.get(id)?.length || 0, rank = [...at.keys()].sort((a, b) => into.get(a) - into.get(b) || deg(b) - deg(a) || (a < b ? -1 : 1));
  const root = at.has(rootId) ? rootId : rank[0], seen = new Set([root]);
  const spread = (from) => { for (const queue = [from]; queue.length;) { const u = queue.shift(); for (const [v] of [...(out.get(u) || [])].sort((p, q) => p[1] - q[1])) if (!seen.has(v)) { seen.add(v); at.get(u).children.push(at.get(v)); queue.push(v); } } };
  spread(root);
  for (const id of rank) if (!seen.has(id)) { seen.add(id); at.get(root).children.push(at.get(id)); spread(id); }
  return at.get(root);
}

// ---------- 收尾 ----------
export function boundsOf(nodes, lines = []) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const eat = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const n of nodes) { eat(n.x, n.y); eat(n.x + n.w, n.y + n.h); }
  for (const l of lines) for (const p of l.points) eat(p.x, p.y);
  return x0 === Infinity ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
const pack = (nodes, edges, lines) => ({ nodes, edges, lines, bounds: boundsOf(nodes, [...edges, ...lines]) });
// 圓形類的原點移到左上角，跟其他排法一致
function shift(out) { const { x, y } = out.bounds; for (const n of out.nodes) { n.x -= x; n.cx -= x; n.y -= y; n.cy -= y; } out.bounds.x = out.bounds.y = 0; return out; }
