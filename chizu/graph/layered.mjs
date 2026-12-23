// 有向圖分層排版：流程編輯器的「幫我排整齊」。從上到下（或從左到右）一層一層放，盡量不交叉，線會繞過節點。
//
//   layered(nodes, edges, { dir, gapLayer, gapNode, route, align }) → {
//     nodes:[{ id, x, y, w, h, cx, cy, layer, order }],
//     edges:[{ index, id, from, to, points:[{x,y},…], back, label:{x,y} }],      index 是它在傳進來的 edges 裡排第幾
//     bounds:{ x:0, y:0, w, h }, layers, crossings, skipped:[{ index, why }] }
//
//   nodes [{ id, w, h, start? }]　start:true 的節點會盡量放在最前面（流程的觸發點）
//   edges [{ id?, from, to, weight?, fromPort?, toPort?, label? }]　fromPort／toPort 是第幾個出口／入口（0 起算），排版會照出口的順序避免交叉
//   dir：'LR' 左到右（預設）、'TB' 上到下、'RL'、'BT'
//   route：'ortho' 直角走線（各走各的軌道，不重疊）、'poly' 斜線加轉折點（預設）。points 的頭尾在節點邊框上；
//     一律從出口那一側離開、從入口那一側進去，往回走的線（迴圈，back:true）會繞過旁邊，不會穿過節點。
//   align：同一層裡大小不同時靠 'center'（預設）或 'start'
//   roundPath(points, r) → 圓角的 SVG 路徑字串
import { placeAcross } from './layered-place.mjs';
import { routeEdges } from './layered-route.mjs';
import { orderLayers, countCrossings } from './layered-order.mjs';
import { assignLayers } from './layered-rank.mjs';
export { roundPath } from './layered-route.mjs';

const DEFAULTS = { dir: 'LR', gapLayer: 72, gapNode: 28, gapPart: 48, route: 'poly', align: 'center' };

export function layered(nodes, edges, options = {}) {
  const o = { ...DEFAULTS, ...options };
  if (!['LR', 'TB', 'RL', 'BT'].includes(o.dir)) throw new Error(`方向只能是 LR、TB、RL、BT，不能是「${o.dir}」`);
  const flat = o.dir === 'LR' || o.dir === 'RL', { list, links, skipped } = readGraph(nodes, edges, flat);
  if (!list.length) return { nodes: [], edges: [], bounds: { x: 0, y: 0, w: 0, h: 0 }, layers: 0, crossings: 0, skipped };
  const parts = splitParts(list, links).map((part) => layPart(part, o));
  return toScreen(packParts(parts, o), o, skipped);
}

// ---------- 讀進來 ----------
// 內部一律用「由上往下」來算：w 是橫的、h 是縱的；左右向的圖先把寬高對調，最後再轉回來
function readGraph(nodes, edges, flat) {
  const at = new Map(), list = [], links = [], skipped = [], twins = new Map();
  for (const n of nodes) {
    if (n?.id == null || at.has(n.id)) continue;
    const w = n.w > 0 ? n.w : 160, h = n.h > 0 ? n.h : 56;
    const v = { id: n.id, w: flat ? h : w, h: flat ? w : h, start: !!n.start, real: true, outs: 1, ins: 1 };
    at.set(n.id, v); list.push(v);
  }
  edges.forEach((e, index) => {
    const from = at.get(e.from), to = at.get(e.to);
    if (!from || !to) { skipped.push({ index, why: `找不到節點「${from ? e.to : e.from}」` }); return; }
    const key = `${index}`, same = JSON.stringify([e.from, e.to]), link = { index, key, id: e.id ?? null, from, to, weight: e.weight > 0 ? +e.weight : 1, out: +e.fromPort || 0, in: +e.toPort || 0, label: e.label, twin: 0, twins: 1, ports: e.fromPort != null || e.toPort != null };
    from.outs = Math.max(from.outs, link.out + 1); to.ins = Math.max(to.ins, link.in + 1);
    if (!twins.has(same)) twins.set(same, []);
    twins.get(same).push(link); links.push(link);
  });
  for (const group of twins.values()) group.forEach((l, i) => { l.twin = i; l.twins = l.ports ? 1 : group.length; });
  return { list, links, skipped };
}

// 不相連的部分各自排，再並排放在一起
function splitParts(list, links) {
  const near = new Map(list.map((v) => [v, []])), seen = new Set(), parts = [];
  for (const l of links) { near.get(l.from).push(l.to); near.get(l.to).push(l.from); }
  for (const v of list) {
    if (seen.has(v)) continue;
    const queue = [v]; seen.add(v);
    for (let i = 0; i < queue.length; i++) for (const u of near.get(queue[i])) if (!seen.has(u)) { seen.add(u); queue.push(u); }
    const mine = new Set(queue);
    parts.push({ nodes: list.filter((x) => mine.has(x)), links: links.filter((l) => mine.has(l.from)) });
  }
  return parts;
}

// ---------- 一個相連的部分 ----------
function layPart({ nodes, links }, o) {
  turnLoopsAround(nodes, links);
  assignLayers(nodes, links.filter((l) => l.from !== l.to));
  const { layers, chains } = buildLayers(nodes, links);
  orderLayers(layers);
  const crossings = countCrossings(layers);
  addSideLanes(layers, chains);
  placeAcross(layers, o);
  return { nodes, crossings, layers: layers.length, ...routeEdges(layers, chains, o) };
}

// 找出往回走的線（迴圈）：從流程的起點往下走，碰到還在走的祖先就是往回
function turnLoopsAround(nodes, links) {
  const out = new Map(nodes.map((v) => [v, []])), into = new Map(nodes.map((v) => [v, 0])), state = new Map();
  for (const l of links) { l.back = false; if (l.from !== l.to) { out.get(l.from).push(l); into.set(l.to, into.get(l.to) + 1); } }
  const walk = (root) => {
    const stack = [[root, 0]]; state.set(root, 1);
    while (stack.length) {
      const top = stack[stack.length - 1], l = out.get(top[0])[top[1]++];
      if (!l) { state.set(top[0], 2); stack.pop(); continue; }
      const s = state.get(l.to);
      if (s === 1) l.back = true; else if (!s) { state.set(l.to, 1); stack.push([l.to, 0]); }
    }
  };
  const first = [...nodes.filter((v) => v.start), ...nodes.filter((v) => !v.start && !into.get(v)), ...nodes];
  for (const v of first) if (!state.has(v)) walk(v);
}

// 跨很多層的線，在經過的每一層都放一個佔位點，排的時候才會替它留路
function buildLayers(nodes, links) {
  const layers = Array.from({ length: Math.max(...nodes.map((v) => v.layer)) + 1 }, () => []), chains = [];
  for (const v of nodes) { v.up = []; v.down = []; layers[v.layer].push(v); }
  for (const l of links) {
    const top = l.back ? l.to : l.from, low = l.back ? l.from : l.to, stops = [];
    for (let k = top.layer + 1; k < low.layer; k++) { const d = dummy(k); layers[k].push(d); stops.push(d); }
    if (top !== low) [top, ...stops, low].reduce((a, b, i) => { join(a, b, l, i === 1, i === stops.length + 1); return b; });
    chains.push({ link: l, top, low, stops });
  }
  return { layers, chains };
}
const dummy = (layer) => ({ real: false, layer, w: 2, h: 0, up: [], down: [], outs: 1, ins: 1 });
// a 在上、b 在下。port 讓同一個節點的多個出口有先後順序；繞回來的線方向相反，出入口也對調
function join(a, b, l, first, last) {
  const seg = { a, b, weight: l.weight, link: l, pa: first && !l.back ? (l.out + 1) / (a.outs + 1) : 0.5, pb: last && !l.back ? (l.in + 1) / (b.ins + 1) : 0.5 };
  a.down.push(seg); b.up.push(seg);
}

// 往回走的線和自己連自己的線：在節點旁邊留一條車道，線從出口繞出來、沿著車道往回、再從入口進去
function addSideLanes(layers, chains) {
  for (const c of chains) {
    if (!c.link.back && c.top !== c.low) continue;
    const lane = (v, side) => { const d = dummy(v.layer), list = layers[v.layer]; list.splice(list.indexOf(v) + (side > 0 ? 1 : 0), 0, d); return d; };
    if (c.top === c.low) { c.laneTop = c.laneLow = lane(c.top, 1); continue; }
    const { stops } = c;
    unhook(c, stops);
    const side = laneSide(c.top, c.top.down.map((s) => s.b), stops[0] || c.low, layers);
    c.laneTop = lane(c.top, side); c.laneLow = lane(c.low, stops.length ? laneSide(c.low, c.low.up.map((s) => s.a), stops[stops.length - 1], layers) : side);
    [c.laneTop, ...stops, c.laneLow].reduce((a, b) => { const seg = { a, b, weight: 1, link: c.link, pa: 0.5, pb: 0.5 }; a.down.push(seg); b.up.push(seg); return b; });
  }
  for (const list of layers) list.forEach((v, i) => { v.pos = i; });
}
// 車道開在節點的哪一邊：看它要去的地方，在節點其他鄰居的左邊還是右邊；沒有別的鄰居就看大概位置
function laneSide(v, others, goal, layers) {
  const near = others.filter((u) => u.layer === goal.layer).map((u) => u.pos);
  if (near.length) return goal.pos >= near.reduce((a, b) => a + b, 0) / near.length ? 1 : -1;
  const share = (u) => u.pos / Math.max(1, layers[u.layer].length - 1);
  return share(goal) >= share(v) ? 1 : -1;
}
function unhook({ top, low, link }, stops) { for (const v of [top, low, ...stops]) { v.up = v.up.filter((s) => s.link !== link); v.down = v.down.filter((s) => s.link !== link); } }

// ---------- 合起來 ----------
// 最大的一塊放前面，其他的依原本順序排在旁邊；太寬就換一列
function packParts(parts, o) {
  const main = parts.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a)), rest = parts.filter((p) => p !== main), area = parts.reduce((a, p) => a + (p.w + o.gapPart) * (p.h + o.gapPart), 0);
  const limit = Math.max(main.w, Math.sqrt(area) * 1.5); let x = 0, y = 0, row = 0;
  for (const p of [main, ...rest]) {
    if (x > 0 && x + p.w > limit) { x = 0; y += row + o.gapPart; row = 0; }
    p.dx = x; p.dy = y; x += p.w + o.gapPart; row = Math.max(row, p.h);
  }
  return parts;
}

function toScreen(parts, o, skipped) {
  const W = Math.max(...parts.map((p) => p.dx + p.w)), H = Math.max(...parts.map((p) => p.dy + p.h)), flat = o.dir === 'LR' || o.dir === 'RL', flip = o.dir === 'RL' || o.dir === 'BT', r = (v) => Math.round(v * 100) / 100;
  const spot = (x, y) => { const m = flip ? H - y : y; return flat ? { x: r(m), y: r(x) } : { x: r(x), y: r(m) }; };
  const nodes = [], edges = [];
  for (const p of parts) {
    for (const v of p.nodes) { const c = spot(v.x + p.dx, v.y + p.dy), w = flat ? v.h : v.w, h = flat ? v.w : v.h; nodes.push({ id: v.id, x: r(c.x - w / 2), y: r(c.y - h / 2), w, h, cx: c.x, cy: c.y, layer: v.layer, order: v.pos }); }
    for (const e of p.edges) edges.push({ index: e.link.index, id: e.link.id, from: e.link.from.id, to: e.link.to.id, back: e.link.back || e.link.from === e.link.to, points: e.points.map((q) => spot(q.x + p.dx, q.y + p.dy)), label: spot(e.label.x + p.dx, e.label.y + p.dy) });
  }
  return { nodes, edges: edges.sort((a, b) => a.index - b.index), bounds: { x: 0, y: 0, w: r(flat ? H : W), h: r(flat ? W : H) }, layers: Math.max(...parts.map((p) => p.layers)), crossings: parts.reduce((a, p) => a + p.crossings, 0), skipped };
}
