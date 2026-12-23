// 心智圖怎麼畫：六種造型、量字、排好的地圖、連線與節點。螢幕、PNG、SVG 都用這一份，看到的就是存出去的。
//   buildMap(tree, options, theme, memo) → { items, at, wires, lines, bounds, … }　量好每個節點、排好位置
//   paintMap(pen, map, view)　畫出來；view 決定位置（動畫用）、選到誰、哪些變淡
import { layoutTree } from './layout.mjs';
import { mix, shift, css, contrast, legible, TONES } from './color.mjs';
import { textWidth, wrap } from './text.mjs';
import { drawIcon } from './pen.mjs';
import { plain } from './mind-ops.mjs';

const TAU = Math.PI * 2;
export const LOOKS = [
  { key: 'soft', name: '柔色' }, { key: 'card', name: '卡片' }, { key: 'line', name: '底線' },
  { key: 'bubble', name: '湯圓' }, { key: 'hand', name: '手寫' }, { key: 'box', name: '方格' }
];
export const STRUCTURE_NAME = { both: '左右', right: '向右', left: '向左', org: '組織圖', up: '向上', radial: '放射', fishbone: '魚骨', timeline: '時間軸' };

// 每種造型三層：中心主題、主要分支、其他。pad 是左右、上下留白，wire 是連線的畫法
const KIND = {
  soft: { size: [20, 16, 14.5], weight: ['title', 'title', 'plain'], face: ['title', 'ui', 'ui'], pad: [[22, 13], [14, 8], [11, 6]], round: [16, 11, 9], wire: 'taper' },
  card: { size: [19, 15.5, 14.5], weight: ['title', 'title', 'plain'], face: ['title', 'ui', 'ui'], pad: [[22, 14], [16, 10], [14, 8]], round: [14, 11, 9], wire: 'curve', gapY: 1.2 },
  line: { size: [20, 16, 14.5], weight: ['title', 'title', 'plain'], face: ['title', 'ui', 'ui'], pad: [[20, 12], [7, 5], [5, 4]], round: [14, 7, 7], wire: 'taper', foot: true, gapY: 0.8 },
  bubble: { size: [20, 16, 14.5], weight: ['title', 'title', 'medium'], face: ['title', 'ui', 'ui'], pad: [[26, 16], [18, 9], [15, 7]], round: [30, 24, 20], wire: 'curve' },
  hand: { size: [24, 19.5, 17.5], weight: ['plain', 'plain', 'plain'], face: ['hand', 'hand', 'hand'], pad: [[24, 13], [16, 8], [12, 5]], round: [18, 13, 11], wire: 'hand' },
  box: { size: [19, 15.5, 14.5], weight: ['title', 'title', 'plain'], face: ['title', 'ui', 'ui'], pad: [[20, 13], [14, 8], [12, 6]], round: [4, 3, 3], wire: 'elbow' }
};
const WIDE = [19, 17, 19];                                                       // 一行最多幾個字寬，超過就換行
// 分支的顏色依序用，第一支不用起司黃（和中心主題撞色）。顏色只是幫忙分家，身分看的是位置和文字，所以超過八支可以再輪一次
const ORDER = ['caramel', 'taro', 'matcha', 'strawberry', 'sea', 'mint', 'cocoa', 'cheese'];
export const COLORS = ORDER;

// ---------- 量 ----------
export function measure(node, depth, look, theme, textScale = 1) {
  const kind = KIND[look], d = Math.min(depth, 2), k = theme.scale * textScale, size = kind.size[d] * k, lh = Math.round(size * (look === 'hand' ? 1.36 : 1.46)), weight = theme.weight[kind.weight[d]], family = theme.font[kind.face[d]], [padX, padY] = kind.pad[d].map((v) => v * k);
  const say = (s) => textWidth(s, size, family, weight), text = plain(node.text), lines = wrap(text, size * WIDE[d], say), textW = Math.max(text ? 0 : size * 2.4, ...lines.map(say));
  const lead = [], tail = [], small = size * 1.12, gap = size * 0.4; let x = padX;
  if (node.done !== undefined) { lead.push({ kind: 'done', x: x + small / 2, s: small }); x += small + gap; }
  if (node.icon) { lead.push({ kind: 'icon', x: x + small * 0.55, s: small * 1.1 }); x += small * 1.1 + gap; }
  const textX = x; x += textW;
  if (node.note) { tail.push({ kind: 'note', x: x + gap + small * 0.45, s: small * 0.9 }); x += gap + small * 0.9; }
  if (node.link && !node.plain) { tail.push({ kind: 'link', x: x + gap + small * 0.45, s: small * 0.9 }); x += gap + small * 0.9; }
  const h = lines.length * lh + padY * 2, w = Math.max(x + padX, look === 'bubble' ? h : 0);
  return { w: Math.ceil(w), h: Math.ceil(h), lines, size, lh, weight, family, textX, textW, padX, padY, marks: [...lead, ...tail], round: Math.min(kind.round[d] * k, h / 2) };
}

// ---------- 排 ----------
// memo 記住這次打開期間的分邊與顏色：加一支、搬一支時，其他分支不會突然換邊、換色
export function buildMap(tree, { structure = 'both', look = 'soft', tones = 'branch', spacing = 1, textScale = 1, narrow = false } = {}, theme, memo = newMemo()) {
  const kind = KIND[look] || KIND.soft, name = KIND[look] ? look : 'soft', k = theme.scale * spacing, seen = memo.sizes, dir = narrow ? 'v' : 'h', depth = new Map();
  (function dive(n, d) { depth.set(n.id, d); if (!n.collapsed) for (const c of n.children || []) dive(c, d + 1); })(tree, 0);
  const stamp = `${name}|${theme.key}|${textScale}`; if (memo.stamp !== stamp) { memo.stamp = stamp; seen.clear(); }
  // 節點物件沒變就不用重量（改一個字只會換掉路徑上的物件）
  const size = (n) => { const d = Math.min(depth.get(n.id), 2), was = seen.get(n.id); if (was && was.node === n && was.d === d) return was.m; const m = measure(n, d, name, theme, textScale); seen.set(n.id, { node: n, d, m }); return m; };
  const root = structure === 'both' ? withSides(tree, memo.sides) : tree;
  const out = layoutTree(root, { structure, size: (n) => size(n), gapX: (structure === 'radial' ? 40 : 44) * k, gapY: 12 * k * (kind.gapY || 1), dir });
  const map = { structure, look: name, dir, items: [], at: new Map(), wires: out.edges, lines: out.lines, bounds: out.bounds, k: theme.scale * textScale }, first = new Map(tree.children.map((n, i) => [n.id, i])), raw = new Map();
  (function collect(n) { raw.set(n.id, n); for (const c of n.children || []) collect(c); })(tree);
  for (const p of out.nodes) {
    const parent = map.at.get(p.parent), node = raw.get(p.id), own = node.color && colorOf(node.color, theme), branch = p.depth === 1 ? branchColor(node, first.get(p.id), tones, theme, memo.slots) : parent?.color;
    const item = { ...p, node, m: size(node), color: own || branch || theme.accent };
    item.tint = tint(item.color, theme, memo.tints); map.items.push(item); map.at.set(p.id, item);
  }
  if (structure === 'both') for (const i of map.items) if (i.depth === 1) memo.sides.set(i.id, i.side);
  return map;
}
export const newMemo = () => ({ sizes: new Map(), sides: new Map(), slots: new Map(), tints: new Map(), stamp: '' });
const withSides = (tree, sides) => ({ ...tree, children: tree.children.map((n) => (n.side || !sides.has(n.id) ? n : { ...n, side: sides.get(n.id) })) });
export const colorOf = (value, theme) => { const i = TONES.indexOf(value); return i >= 0 ? theme.nodes[i] : theme.of(value); };
function branchColor(node, index, tones, theme, slots) {
  if (tones === 'one') return theme.nodes[TONES.indexOf('caramel')];
  if (!slots.has(node.id)) { const used = [...slots.values()]; let s = 0; while (used.includes(s) && s < 8) s++; slots.set(node.id, s < 8 ? s : index % 8); }
  return theme.nodes[TONES.indexOf(ORDER[slots.get(node.id) % 8])];
}

// 一個分支色 → 線、淡底、實底、邊、字
function tint(c, theme, tints) {
  const key = css(c) + theme.key; if (tints.has(key)) return tints.get(key);
  const { bg, raised, ink, dark } = theme, cream = [1, 0.99, 0.95], cocoa = dark ? bg : ink, deep = shift(c, 1.1, dark ? 0.16 : -0.3), line = legible(shift(c, 1.08, dark ? 0 : -0.04), bg, deep, dark ? 2.6 : 1.9);
  const t = {
    line: css(line), soft: css(mix(bg, c, dark ? 0.24 : 0.24)), tint: css(mix(bg, c, dark ? 0.42 : 0.5)), solid: css(c), rim: css(shift(c, 1.1, dark ? -0.16 : -0.12)), pale: css(mix(bg, c, dark ? 0.32 : 0.36)),
    onSolid: css(contrast(cocoa, c) >= contrast(cream, c) ? cocoa : cream), card: css(raised), edge: css(mix(raised, ink, dark ? 0.24 : 0.17)), wash: css(mix(bg, c, 0.14))
  };
  tints.set(key, t); return t;
}

// ---------- 畫 ----------
// view：{ theme, pose(id) → { x, y, a }（中心與透明度）, select, hover, dim:Set, editing, box（世界座標的可見範圍）, folds:要畫收合鈕的 id, still }
export function paintMap(pen, map, view) {
  const { box } = view, posed = (id) => view.pose(id), inside = (i, p) => !box || (p.x + i.w / 2 + 60 > box.x0 && p.x - i.w / 2 - 60 < box.x1 && p.y + i.h / 2 + 40 > box.y0 && p.y - i.h / 2 - 40 < box.y1);
  pen.lineJoin = 'round'; pen.setLineDash([]);
  for (const l of map.lines) backbone(pen, l, view.theme, map);
  for (const w of map.wires) {
    const a = map.at.get(w.from), b = map.at.get(w.to), p = posed(w.from), q = posed(w.to); if (!q || !q.a) continue;
    if (box && !crosses(p, q, a, b, box)) continue;
    pen.globalAlpha = q.a * (view.dim?.has(b.id) ? 0.28 : 1); wire(pen, map, w, a, b, p, q);
  }
  for (const i of map.items) { const p = posed(i.id); if (!p || !inside(i, p)) continue; pen.globalAlpha = p.a * (view.dim?.has(i.id) ? 0.28 : 1); paintNode(pen, i, p, map, view); }
  for (const i of map.items) { if (!i.depth || !(i.hidden || view.folds?.has(i.id))) continue; const p = posed(i.id); if (!p || !inside(i, p)) continue; pen.globalAlpha = p.a * (view.dim?.has(i.id) ? 0.28 : 1); foldMark(pen, i, foldSpot(map, i, p), map, view); }
  pen.globalAlpha = 1;
}
const crosses = (p, q, a, b, box) => Math.max(p.x + a.w / 2, q.x + b.w / 2) > box.x0 && Math.min(p.x - a.w / 2, q.x - b.w / 2) < box.x1 && Math.max(p.y + a.h / 2, q.y + b.h / 2) > box.y0 && Math.min(p.y - a.h / 2, q.y - b.h / 2) < box.y1;

// 魚骨的脊、時間軸的軸
function backbone(pen, { role, points }, theme, map) {
  const [a, b] = points, k = map.k; pen.globalAlpha = 1; pen.strokeStyle = pen.fillStyle = css(theme.dark ? mix(theme.accent2, theme.bg, 0.2) : theme.accent2); pen.lineCap = 'round'; pen.lineWidth = (role === 'spine' ? 5 : 4) * k;
  pen.beginPath(); pen.moveTo(a.x, a.y); pen.lineTo(b.x, b.y); pen.stroke();
  if (role !== 'axis') return;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / len, uy = (b.y - a.y) / len, s = 9 * k;              // 時間往前走，尾端一個箭頭
  pen.beginPath(); pen.moveTo(b.x + ux * s, b.y + uy * s); pen.lineTo(b.x - ux * s * 0.5 - uy * s * 0.8, b.y - uy * s * 0.5 + ux * s * 0.8); pen.lineTo(b.x - ux * s * 0.5 + uy * s * 0.8, b.y - uy * s * 0.5 - ux * s * 0.8); pen.closePath(); pen.fill();
}

const FLAT = { right: 1, left: -1 }, TALL = { down: 1, up: -1 };
// 連線接在節點的哪裡。底線造型接在字的底線上，線才會一路連過去
const footOf = (map, item, p) => (KIND[map.look].foot && item.depth ? p.y + item.h / 2 - 1 : p.y);
export function foldSpot(map, item, p) {
  const gap = 11 * map.k, rows = map.structure === 'fishbone' || map.structure === 'timeline';
  if (!rows && TALL[item.side]) return { x: p.x, y: p.y + TALL[item.side] * (item.h / 2 + gap) };
  if (item.side === 'radial') { const d = Math.hypot(item.cx, item.cy) || 1, ux = item.cx / d, uy = item.cy / d, r = Math.min(Math.abs(ux) > 0.01 ? item.w / 2 / Math.abs(ux) : Infinity, Math.abs(uy) > 0.01 ? item.h / 2 / Math.abs(uy) : Infinity) + gap; return { x: p.x + ux * r, y: p.y + uy * r }; }
  return { x: p.x + (rows ? 1 : FLAT[item.side] || 1) * (item.w / 2 + gap), y: rows ? p.y : footOf(map, item, p) };
}

function wire(pen, map, w, a, b, p, q) {
  const kind = KIND[map.look].wire, t = b.tint, side = b.side, k = map.k, first = b.depth === 1; pen.strokeStyle = pen.fillStyle = t.line; pen.lineCap = 'round';
  const wide = first ? 6 * k : b.depth === 2 ? 3 * k : 2 * k, thin = first ? 2.8 * k : 1.7 * k, line = kind === 'taper' ? thin : (first ? 2.4 : 1.8) * k;
  pen.lineWidth = line;
  // 固定走線的（魚骨、時間軸、往下掛的清單）：跟著兩端的節點一起移動
  if (w.points.length > 2 || map.structure === 'fishbone' || map.structure === 'timeline') {
    if (map.structure === 'timeline' && first && map.dir === 'h') return;                 // 第一層就排在軸上
    const n = w.points.length - 1, at = w.points.map((s, i) => ({ x: s.x + mixed(p.x - a.cx, q.x - b.cx, i / n), y: s.y + mixed(p.y - a.cy, q.y - b.cy, i / n) }));
    if (KIND[map.look].foot && w.points.length > 2) at[n].y = footOf(map, b, q), at[n - 1].y = at[n].y;
    polyline(pen, at, map.look === 'box' ? 4 * k : 9 * k); return;
  }
  if (side === 'radial') { const r = rimPoint(a, p, q), e = rimPoint(b, q, p); if (kind === 'taper') ribbon(pen, r, e, wide, thin, 0); else { pen.beginPath(); pen.moveTo(r.x, r.y); pen.lineTo(e.x, e.y); pen.stroke(); } return; }
  const flat = !!FLAT[side], s = flat ? FLAT[side] : TALL[side] || 1;
  // 從中心主題出發的線往框裡縮一點，粗的那頭藏在框後面
  const tuck = a.depth ? 0 : Math.min(a.w, a.h) * 0.3, from = flat ? { x: p.x + s * (a.w / 2 - tuck), y: footOf(map, a, p) } : { x: p.x, y: p.y + s * (a.h / 2 - tuck) }, to = flat ? { x: q.x - s * (b.w / 2), y: footOf(map, b, q) } : { x: q.x, y: q.y - s * (b.h / 2) };
  if (kind === 'elbow') { const m = flat ? to.x - s * Math.min(18 * k, Math.abs(to.x - from.x) / 2) : to.y - s * Math.min(14 * k, Math.abs(to.y - from.y) / 2); polyline(pen, flat ? [from, { x: m, y: from.y }, { x: m, y: to.y }, to] : [from, { x: from.x, y: m }, { x: to.x, y: m }, to], 5 * k); return; }
  if (kind === 'taper') { ribbon(pen, from, to, wide, thin, flat ? 1 : 2); return; }
  bend(pen, from, to, flat, kind === 'hand' ? wobble(b.id, 3.2 * k) : null); pen.stroke();
}
const mixed = (a, b, t) => a + (b - a) * t;
function rimPoint(i, p, q) { const dx = q.x - p.x, dy = q.y - p.y, k = Math.min(dx ? i.w / 2 / Math.abs(dx) : Infinity, dy ? i.h / 2 / Math.abs(dy) : Infinity, 1); return { x: p.x + dx * k, y: p.y + dy * k }; }
function bend(pen, a, b, flat, jog) {
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, [j1, j2] = jog || [0, 0]; pen.beginPath(); pen.moveTo(a.x, a.y);
  if (flat) pen.bezierCurveTo(mx, a.y + j1, mx, b.y + j2, b.x, b.y); else pen.bezierCurveTo(a.x + j1, my, b.x + j2, my, b.x, b.y);
}
function underline(pen, i, p, k) { const y = p.y + i.h / 2 - 1; pen.strokeStyle = i.tint.line; pen.lineCap = 'round'; pen.lineWidth = (i.depth === 1 ? 2.8 : 1.7) * k; pen.beginPath(); pen.moveTo(p.x - i.w / 2, y); pen.lineTo(p.x + i.w / 2, y); pen.stroke(); }
// 由粗到細的枝條。flow：1 左右長、2 上下長、0 直線
function ribbon(pen, a, b, w0, w1, flow) {
  const h0 = w0 / 2, h1 = w1 / 2; pen.beginPath();
  if (!flow) { const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / d, ny = (b.x - a.x) / d; pen.moveTo(a.x + nx * h0, a.y + ny * h0); pen.lineTo(b.x + nx * h1, b.y + ny * h1); pen.lineTo(b.x - nx * h1, b.y - ny * h1); pen.lineTo(a.x - nx * h0, a.y - ny * h0); pen.closePath(); pen.fill(); return; }
  // 彎過去的那一段把控制點往外推，枝條才不會在陡的地方變細
  const flat = flow === 1, turn = Math.sign((flat ? b.y - a.y : b.x - a.x) * (flat ? b.x - a.x : b.y - a.y)) || 0, lean = ((h0 + h1) / 2) * turn;
  if (flat) { const m = (a.x + b.x) / 2; pen.moveTo(a.x, a.y - h0); pen.bezierCurveTo(m + lean, a.y - h0, m + lean, b.y - h1, b.x, b.y - h1); pen.lineTo(b.x, b.y + h1); pen.bezierCurveTo(m - lean, b.y + h1, m - lean, a.y + h0, a.x, a.y + h0); }
  else { const m = (a.y + b.y) / 2; pen.moveTo(a.x - h0, a.y); pen.bezierCurveTo(a.x - h0, m + lean, b.x - h1, m + lean, b.x - h1, b.y); pen.lineTo(b.x + h1, b.y); pen.bezierCurveTo(b.x + h1, m - lean, a.x + h0, m - lean, a.x + h0, a.y); }
  pen.closePath(); pen.fill();
}
export function polyline(pen, points, r) {
  pen.beginPath(); pen.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    const p = points[i], a = points[i - 1], b = points[i + 1]; if (!b) { pen.lineTo(p.x, p.y); break; }
    const la = Math.hypot(p.x - a.x, p.y - a.y), lb = Math.hypot(b.x - p.x, b.y - p.y), k = Math.min(r, la / 2, lb / 2); if (!(k > 0.1)) { pen.lineTo(p.x, p.y); continue; }
    pen.lineTo(p.x + ((a.x - p.x) / la) * k, p.y + ((a.y - p.y) / la) * k); pen.quadraticCurveTo(p.x, p.y, p.x + ((b.x - p.x) / lb) * k, p.y + ((b.y - p.y) / lb) * k);
  }
  pen.stroke();
}

// 手寫感的抖動由節點自己決定，每次重畫都一樣
function wobble(id, size) { let s = 7; for (const ch of String(id)) s = (s * 31 + ch.charCodeAt(0)) >>> 0; return Array.from({ length: 8 }, () => { s = (s * 1103515245 + 12345) >>> 0; return ((s % 1000) / 500 - 1) * size; }); }
function wobbleBox(pen, x, y, w, h, r, j) {
  pen.beginPath(); pen.moveTo(x + r, y + j[0]); pen.quadraticCurveTo(x + w / 2, y + j[1], x + w - r, y + j[2]); pen.quadraticCurveTo(x + w + j[3] * 0.6, y, x + w + j[3] * 0.4, y + r); pen.quadraticCurveTo(x + w + j[4], y + h / 2, x + w, y + h - r);
  pen.quadraticCurveTo(x + w, y + h, x + w - r, y + h + j[5]); pen.quadraticCurveTo(x + w / 2, y + h + j[6], x + r, y + h + j[7] * 0.5); pen.quadraticCurveTo(x, y + h, x + j[0] * 0.5, y + h - r); pen.quadraticCurveTo(x + j[1], y + h / 2, x + j[2] * 0.4, y + r); pen.quadraticCurveTo(x, y, x + r, y + j[0]); pen.closePath();
}

// 外框：畫出來，並回傳上面的字該用什麼顏色
function body(pen, i, x, y, map, theme) {
  const { w, h, depth, tint: t, m: { round: r } } = i, k = map.k, ink = css(theme.ink), box = (rr = r) => { pen.beginPath(); pen.roundRect(x, y, w, h, rr); };
  const fill = (c) => { pen.fillStyle = c; pen.fill(); }, stroke = (c, width) => { pen.strokeStyle = c; pen.lineWidth = width * k; pen.stroke(); }, main = i.node.color && !depth ? t : null;
  switch (map.look) {
    case 'soft': box(); fill(depth ? (depth === 1 ? t.tint : t.soft) : main ? main.solid : css(theme.accent)); return depth ? ink : main ? main.onSolid : css(theme.accentInk);
    case 'card':
      pen.fillStyle = theme.dark ? 'rgba(0,0,0,.28)' : css(theme.ink, 0.08); pen.beginPath(); pen.roundRect(x, y + 2 * k, w, h, r); pen.fill();
      if (!depth) { box(); fill(main ? main.solid : css(theme.accent)); return main ? main.onSolid : css(theme.accentInk); }
      box(); fill(t.solid); { const bar = 5 * k, left = i.side === 'left'; pen.beginPath(); pen.roundRect(left ? x : x + bar, y, w - bar, h, left ? [r, 2, 2, r] : [2, r, r, 2]); fill(t.card); } box(); stroke(t.edge, 1); return ink;
    case 'line': if (depth) return ink; box(); fill(css(theme.accentSoft)); stroke(css(theme.accent2), 1.6); return ink;
    case 'bubble': box(); fill(depth ? (depth === 1 ? t.solid : t.pale) : main ? main.solid : css(theme.accent)); stroke(depth ? t.rim : main ? main.rim : css(theme.accent2), 1.5); return depth === 1 ? t.onSolid : depth ? ink : main ? main.onSolid : css(theme.accentInk);
    case 'hand': wobbleBox(pen, x, y, w, h, r, wobble(i.id, 2 * k)); fill(depth ? (depth === 1 ? t.pale : css(theme.bg)) : main ? main.solid : css(theme.accentSoft)); stroke(depth ? t.line : css(theme.accent2), depth ? 1.7 : 2.4); return depth || !main ? ink : main.onSolid;
    default: box(); if (!depth) { fill(main ? main.solid : ink); return main ? main.onSolid : css(theme.bg); } fill(depth === 1 ? t.tint : t.card); stroke(t.line, 1.4); return ink;
  }
}
export function paintNode(pen, i, p, map, view) {
  const { theme } = view, { m, node } = i, x = p.x - i.w / 2, y = p.y - i.h / 2, on = view.select === i.id, foot = KIND[map.look].foot && i.depth, alpha = pen.globalAlpha;
  if (on || view.hover === i.id) halo(pen, i, x, y, on, foot, map, theme);
  if (foot) underline(pen, i, p, map.k);
  const color = body(pen, i, x, y, map, theme);
  for (const mark of m.marks) paintMark(pen, mark, x + mark.x, y + i.h / 2, node, color, map, theme, alpha);
  if (view.editing === i.id) return;                                             // 正在打字：字由輸入框顯示
  const done = node.done === true, soft = css(mix(i.depth ? theme.ink : theme.accentInk, i.depth ? theme.bg : theme.accent, 0.42)), words = done && i.depth ? soft : color;
  pen.font = `${m.weight} ${m.size}px ${m.family}`; pen.textAlign = 'left'; pen.textBaseline = 'middle'; pen.fillStyle = words;
  const top = y + (i.h - m.lines.length * m.lh) / 2;
  if (!node.text) { pen.globalAlpha = alpha * 0.45; pen.fillText('…', x + m.textX, top + m.lh / 2); pen.globalAlpha = alpha; }
  m.lines.forEach((s, n) => pen.fillText(s, x + m.textX, top + m.lh * (n + 0.5) + m.size * 0.04));
  if (done) { pen.strokeStyle = words; pen.lineWidth = 1.2 * map.k; pen.lineCap = 'butt'; pen.beginPath(); m.lines.forEach((s, n) => { const cy = top + m.lh * (n + 0.5) + m.size * 0.08; pen.moveTo(x + m.textX, cy); pen.lineTo(x + m.textX + textWidth(s, m.size, m.family, m.weight), cy); }); pen.stroke(); }
}
function paintMark(pen, mark, x, y, node, color, map, theme, alpha) {
  if (mark.kind === 'icon') { drawIcon(pen, node.icon, x, y, mark.s, color, theme); return; }
  if (mark.kind !== 'done') { pen.globalAlpha = alpha * 0.62; drawIcon(pen, mark.kind === 'note' ? 'sticky-note' : 'link', x, y, mark.s, color, theme); pen.globalAlpha = alpha; return; }
  const s = mark.s * 0.88, q = s / 2; pen.beginPath(); pen.roundRect(x - q, y - q, s, s, s * 0.28);
  if (!node.done) { pen.fillStyle = css(theme.surface); pen.fill(); pen.strokeStyle = css(theme.ink3); pen.lineWidth = 1.5 * map.k; pen.stroke(); return; }
  pen.fillStyle = css(shift(theme.tone.matcha.base, 1.2, theme.dark ? -0.05 : -0.1)); pen.fill(); pen.strokeStyle = css(theme.dark ? theme.bg : [1, 1, 1]); pen.lineWidth = s * 0.13; pen.lineCap = 'round'; pen.beginPath(); pen.moveTo(x - s * 0.24, y + s * 0.02); pen.lineTo(x - s * 0.06, y + s * 0.2); pen.lineTo(x + s * 0.26, y - s * 0.18); pen.stroke();
}
// 選到、指到的外圈
function halo(pen, i, x, y, on, foot, map, theme) {
  const k = map.k, gap = (foot ? 1 : 3) * k, width = (on ? 2.4 : 1.4) * k; pen.beginPath(); pen.roundRect(x - gap, y - gap, i.w + gap * 2, i.h + gap * 2, i.m.round + gap);
  if (foot && on) { pen.fillStyle = css(mix(theme.bg, theme.accent, theme.dark ? 0.2 : 0.34)); pen.fill(); }
  pen.strokeStyle = css(on ? theme.accentLine : mix(theme.accentLine, theme.bg, 0.45)); pen.lineWidth = width; pen.stroke();
}
// 收合鈕：收起來時寫著裡面還有幾個；展開時是一個減號
function foldMark(pen, i, at, map, { theme }) {
  const k = map.k, r = (i.hidden ? 9.5 : 8) * k; pen.beginPath(); pen.arc(at.x, at.y, r, 0, TAU); pen.fillStyle = i.hidden ? i.tint.solid : css(theme.surface); pen.fill(); pen.strokeStyle = i.hidden ? i.tint.rim : i.tint.line; pen.lineWidth = 1.3 * k; pen.stroke();
  if (!i.hidden) { pen.lineCap = 'round'; pen.lineWidth = 1.6 * k; pen.beginPath(); pen.moveTo(at.x - 3.4 * k, at.y); pen.lineTo(at.x + 3.4 * k, at.y); pen.stroke(); return; }
  pen.font = `${theme.weight.medium} ${(i.hidden > 99 ? 8.5 : 10.5) * k}px ${theme.font.num}`; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = i.tint.onSolid; pen.fillText(i.hidden > 999 ? '999+' : String(i.hidden), at.x, at.y + 0.6 * k);
}

// ---------- 不用元件也能畫成一張圖（筆記匯出、列印、縮圖） ----------
export function still(map, theme) {
  const pad = 28 * map.k, b = map.bounds, box = { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
  return { ...box, draw: (pen) => { pen.save(); pen.translate(-box.x, -box.y); paintMap(pen, map, { theme, pose: (id) => { const i = map.at.get(id); return { x: i.cx, y: i.cy, a: 1 }; } }); pen.restore(); } };
}
