// 手畫的圖 → 節點與關係（純函式）：圈起來的是節點，兩端碰到兩個節點的長線是關係，沒圈的字照遠近湊成一組。
import { inPolygon, polylineLength, unionBoxes } from '../../canvas/geom.mjs';
import { pointsOf, boxOf, isText } from './engine/strokes.mjs';

const mid = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 }), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), diag = (b) => Math.hypot(b.w, b.h);
const away = (p, b) => Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.y - p.y, 0, p.y - b.y - b.h));
/** 是不是一個圈（橢圓、方框都算） */
function isLoop(s) {
  if (isText(s) || s.b === 'highlighter') return false; const pts = pointsOf(s), b = boxOf(s); if (pts.length < 4 || b.w < 60 || b.h < 34) return false; if (['ellipse', 'rect', 'diamond', 'hexagon', 'triangle'].includes(s.g)) return true;
  let area = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p.x * q.y - q.x * p.y; }); return dist(pts[0], pts.at(-1)) < diag(b) * 0.28 && Math.abs(area / 2) > b.w * b.h * 0.45 && polylineLength(pts) < diag(b) * 4.4;
}
const isLine = (s, size) => { if (isText(s) || s.b === 'highlighter') return false; if (s.g === 'line' || s.g === 'arrow') return true; const pts = pointsOf(s), len = polylineLength(pts); return len > size * 1.5 && dist(pts[0], pts.at(-1)) > len * 0.72; };
const ends = (s) => { const pts = pointsOf(s); return s.g === 'arrow' ? [pts[0], pts[1]] : [pts[0], pts.at(-1)]; };

/** 一頁的筆畫 → { nodes: [{ id, strokes, box, text }], links: [[a, b]] }；節點不到兩個就是沒看出結構 */
export function toGraph(strokes) {
  const loops = strokes.filter(isLoop), outer = loops.filter((a) => !loops.some((b) => b !== a && inPolygon(mid(boxOf(a)), pointsOf(b)) && boxOf(b).w > boxOf(a).w)), nodes = outer.map((s, i) => ({ id: 'n' + i, loop: s, strokes: [], box: boxOf(s) }));
  const rest = []; for (const s of strokes) { if (outer.includes(s) || s.b === 'highlighter') continue; const c = mid(boxOf(s)), at = nodes.find((n) => inPolygon(c, pointsOf(n.loop))); if (at) at.strokes.push(s); else rest.push(s); }
  // 字大約多大：用中位數，才不會被長線帶偏
  const sizes = rest.concat(nodes.flatMap((n) => n.strokes)).map((s) => diag(boxOf(s))).sort((a, b) => a - b), size = Math.max(24, sizes[sizes.length >> 1] || 40);
  const maybe = rest.filter((s) => isLine(s, size)), words = rest.filter((s) => !maybe.includes(s));
  for (const g of clusters(words, size)) nodes.push({ id: 'n' + nodes.length, strokes: g, box: unionBoxes(g.map(boxOf)) });
  const near = Math.max(56, size * 1.1), links = [], find = (p) => { let best = null, d = near; for (const n of nodes) { const x = away(p, n.box); if (x < d) { d = x; best = n; } } return best; };
  for (const s of maybe) { const [a, b] = ends(s).map(find); if (a && b && a !== b) links.push([a.id, b.id]); else { const n = find(mid(boxOf(s))); n?.strokes.push(s); } }
  // 箭頭常常分兩三筆畫，箭頭的那幾撇會變成很小的一組：沒有連到、又小的就不要
  const linked = new Set(links.flat()); const keep = nodes.filter((n) => n.loop || linked.has(n.id) || diag(n.box) > size * 1.2);
  return { nodes: keep.map((n) => ({ id: n.id, strokes: n.strokes, box: n.box, text: n.strokes.filter(isText).map((s) => s.text).join(' ') })), links: links.filter(([a, b]) => keep.some((n) => n.id === a) && keep.some((n) => n.id === b)) };
}
function clusters(list, size) {
  const groups = []; for (const s of list) { const b = boxOf(s), wide = { x: b.x - size * 0.9, y: b.y - size * 0.45, w: b.w + size * 1.8, h: b.h + size * 0.9 }, hit = groups.filter((g) => g.some((o) => { const q = boxOf(o); return q.x < wide.x + wide.w && q.x + q.w > wide.x && q.y < wide.y + wide.h && q.y + q.h > wide.y; })); const one = [s, ...hit.flat()]; for (const g of hit) groups.splice(groups.indexOf(g), 1); groups.push(one); } return groups;
}
/** 關係 → 一棵樹（連最多的當中心；沒連到的掛在中心下面） → [{ id, depth }]，照上到下的順序 */
export function toTree({ nodes, links }) {
  if (!nodes.length) return []; const next = new Map(nodes.map((n) => [n.id, []])); for (const [a, b] of links) { next.get(a).push(b); next.get(b).push(a); }
  const all = mid(unionBoxes(nodes.map((n) => n.box))), score = (n) => next.get(n.id).length * 1000 - dist(mid(n.box), all), root = nodes.slice().sort((a, b) => score(b) - score(a))[0], done = new Set([root.id]), out = [], at = new Map(nodes.map((n) => [n.id, n]));
  const walk = (id, depth) => { out.push({ id, depth }); const kids = next.get(id).filter((k) => !done.has(k)); kids.forEach((k) => done.add(k)); kids.sort((a, b) => mid(at.get(a).box).y - mid(at.get(b).box).y).forEach((k) => walk(k, depth + 1)); };
  walk(root.id, 0); for (const n of nodes) if (!done.has(n.id)) { done.add(n.id); walk(n.id, 1); } return out;
}
/** [{ depth, text }] → 心智圖區塊的縮排大綱 */
export const toOutline = (rows) => rows.map((r) => '  '.repeat(r.depth) + (r.text.trim().replace(/\s*\n\s*/g, ' ') || '（沒寫）')).join('\n');
