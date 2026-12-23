// 桑基圖的排版：分欄、排順序、算高度與位置。純函式，不碰畫面。
import { toNumber, isNum } from './format.mjs';
import { sum } from './scale.mjs';

/** 連線 → 節點與連線的關係。繞回來的線（A→B→A、自己到自己）沒辦法畫成由左到右，挑出來另外說明 */
export function sankeyGraph(links, nodes = []) {
  const map = new Map(), add = (id) => { const k = String(id); if (!map.has(k)) map.set(k, { id: k, name: k, out: [], in: [], order: map.size }); return map.get(k); };
  nodes.forEach((n) => { const id = typeof n === 'string' ? n : n.id ?? n.name; Object.assign(add(id), typeof n === 'string' ? {} : { ...n, id: String(id), name: String(n.name ?? id) }); });
  const seen = new Map(), loops = [];
  let bad = 0;
  for (const l of links || []) {
    const from = l.from ?? l.source, to = l.to ?? l.target, value = toNumber(l.value ?? l.amount ?? l.count);
    if (from == null || to == null || from === '' || to === '' || !isNum(value) || value <= 0) { bad++; continue; }
    const key = from + '\u0001' + to, had = seen.get(key);
    if (had) { had.value += value; had.raws.push(l); continue; }
    seen.set(key, { from: add(from), to: add(to), value, raws: [l], color: l.color });
  }
  for (const l of seen.values()) { if (l.from === l.to || reaches(l.to, l.from)) loops.push(l); else { l.from.out.push(l); l.to.in.push(l); } }
  const list = [...map.values()].filter((n) => n.in.length || n.out.length);
  list.forEach((n) => { n.value = Math.max(sum(n.in.map((l) => l.value)), sum(n.out.map((l) => l.value))); });
  return { nodes: list, links: list.flatMap((n) => n.out), loops, bad, cols: columns(list) };
}
function reaches(a, b, seen = new Set()) { if (a === b) return true; if (seen.has(a)) return false; seen.add(a); return a.out.some((l) => reaches(l.to, b, seen)); }

/** 欄位：離起點最遠幾步就在第幾欄；沒有下一步的一律靠最右邊 */
function columns(nodes) {
  const depth = new Map(), far = (n) => { if (!depth.has(n)) depth.set(n, n.in.length ? 1 + Math.max(...n.in.map((l) => far(l.from))) : 0); return depth.get(n); };
  nodes.forEach(far);
  const last = Math.max(0, ...depth.values()), cols = Array.from({ length: last + 1 }, () => []);
  nodes.forEach((n) => { n.col = n.out.length ? depth.get(n) : last; cols[n.col].push(n); });
  return cols.filter((c) => c.length).map((c, i) => { c.forEach((n) => { n.col = i; }); return c; });
}

const mid = (n) => n.y + n.h / 2;
// 加權平均：連過來（連出去）的那些節點平均在多高
const pull = (list, side) => { const w = sum(list.map((l) => l.value)); return w ? sum(list.map((l) => mid(l[side]) * l.value)) / w : null; };

// 一欄裡不能重疊：先往下推開，超出底部再整個往上推回來
function settle(col, H, pad) {
  col.sort((a, b) => a.y - b.y || a.order - b.order);
  let y = 0;
  for (const n of col) { n.y = Math.max(n.y, y); y = n.y + n.h + pad; }
  y = H;
  for (const n of [...col].reverse()) { n.y = Math.min(n.y, y - n.h); y = n.y - pad; }
}

/**
 * 排版。回傳 { cols, nodes:[{ x, y, w, h, col }], links:[{ y0, y1, h }] }；y 由 0 到 H，x 由 0 到 W。
 * 節點高度和流量成正比，同一張圖只有一個比例；連線在節點上依對面的高低排順序，交叉最少。
 */
export function sankeyLayout(graph, { W, H, nodeW = 10, pad = 16, rounds = 12 } = {}) {
  const cols = graph.cols.map((c) => [...c].sort((a, b) => a.order - b.order)), most = Math.max(1, ...cols.map((c) => c.length)), gap = most > 1 ? Math.min(pad, (H * 0.5) / (most - 1)) : pad;
  const k = Math.min(...cols.map((c) => (H - gap * (c.length - 1)) / Math.max(1e-9, sum(c.map((n) => n.value)))));
  // 太細的節點也留 1px 才看得到；因此多出來的高度從這一欄的間距扣，不會畫出框外
  const space = cols.map((c) => { c.forEach((n) => { n.w = nodeW; n.h = Math.max(1, n.value * k); }); return c.length > 1 ? Math.max(0, Math.min(gap, (H - sum(c.map((n) => n.h))) / (c.length - 1))) : 0; });
  cols.forEach((c, i) => { let y = (H - sum(c.map((n) => n.h)) - space[i] * (c.length - 1)) / 2; c.forEach((n) => { n.x = cols.length > 1 ? ((W - nodeW) * i) / (cols.length - 1) : (W - nodeW) / 2; n.y = y; y += n.h + space[i]; }); });
  // 左右來回拉幾次，每次幅度變小：相連的節點會靠到差不多的高度，線就比較平
  for (let i = 0; i < rounds; i++) {
    const ease = 0.99 ** i, right = i % 2 === 0, order = right ? cols.slice(1) : cols.slice(0, -1).reverse();
    for (const c of order) { for (const n of c) { const t = pull(right ? n.in : n.out, right ? 'from' : 'to'); if (t != null) n.y += (t - mid(n)) * ease; } settle(c, H, space[c[0].col]); }
  }
  for (const n of graph.nodes) {
    let y = n.y;
    n.out.sort((a, b) => a.to.y - b.to.y || a.to.order - b.to.order).forEach((l) => { l.h = l.value * k; l.y0 = y; y += l.h; });
    y = n.y;
    n.in.sort((a, b) => a.from.y - b.from.y || a.from.order - b.from.order).forEach((l) => { l.y1 = y; y += l.value * k; });
  }
  return { cols, nodes: graph.nodes, links: graph.links, scale: k };
}
