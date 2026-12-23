// 圖 → 畫布文件，以及把畫布上連著線的東西重新排整齊（純函式，Node 也能跑）。
//   toDoc(圖, { old }) → { nodes, edges }　　old：原本那份文件，同一個步驟會沿用原本的 id、顏色和自己調過的大小
//   arrange(doc, { ids, dir, type }) → Map(id → { x, y, w, h })　　位置以原本的左上角為準，不會整張圖跳走
import { aim } from './aim.mjs';
import { layered, layoutTree } from '../../../graph/layout.mjs';

const FONT = 14, LEAD = 20, HEAD = 44, PAD = 24;
export const emWidth = (s) => { let n = 0; for (const ch of String(s)) { const c = ch.codePointAt(0); n += c > 0x2e7f ? 1 : /[MW@%mw]/.test(ch) ? 0.86 : /[A-Z0-9]/.test(ch) ? 0.64 : /[ilj.,:;'| ]/.test(ch) ? 0.32 : 0.56; } return n; };
const even = (v) => Math.ceil(v / 2) * 2;
function fold(text, max, size = FONT) { const all = String(text || '').split('\n').map((l) => emWidth(l) * size + 2), w = Math.min(max, Math.max(0, ...all)); return { w, lines: all.reduce((n, l) => n + Math.max(1, Math.ceil(l / Math.max(w, 1) - 0.001)), 0) }; }

// 每種形狀能放字的範圍不一樣（canvas/shapes.mjs 的 textBox），倒推回要多大才放得下
const ROOM = { diamond: [0.56, 0.5, 128, 84], ellipse: [0.7, 0.7, 84, 84], hexagon: [0.68, 0.88, 128, 56], parallelogram: [0.64, 0.88, 136, 52], cylinder: [0.88, 0.58, 108, 84], document: [0.88, 0.72, 124, 68], cloud: [0.72, 0.62, 136, 88], triangle: [0.52, 0.48, 130, 112], star: [0.44, 0.36, 130, 124], actor: [1, 0.2, 72, 120], pill: [0.78, 1, 104, 44], folder: [0.9, 0.7, 150, 90] };
export function sizeFor(shape, text, size = FONT) {
  if (shape === 'class') { const parts = String(text).split(/^\s*-{2,}\s*$/m).map((s) => s.replace(/^\n+|\n+$/g, '')), all = parts.join('\n').split('\n'); return { w: even(Math.min(320, Math.max(148, ...all.map((l) => emWidth(l) * 13 + 34)))), h: even(parts.concat(['', '']).slice(0, Math.max(3, parts.length)).reduce((n, s) => n + Math.max(26, s.split('\n').length * 18.2 + 15), 4)) }; }
  const [kx, ky, minW, minH] = ROOM[shape] || [1, 1, 112, 48], f = fold(text, shape === 'diamond' ? 132 : 172, size), pad = ROOM[shape] ? 12 : 30, tall = f.lines * (size * 1.4);
  let w = Math.max(minW, (f.w + pad) / kx), h = Math.max(minH, (tall + (ky < 1 ? 10 : 24)) / ky);
  if (shape === 'ellipse') w = h = Math.max(w, h);
  return { w: even(w), h: even(h) };
}
export const LOOK = {
  pill: { fill: 'matcha-soft', stroke: 'matcha' }, diamond: { fill: 'cheese-soft', stroke: 'cheese' }, cylinder: { fill: 'sea-soft', stroke: 'sea' }, parallelogram: { fill: 'taro-soft', stroke: 'taro' },
  hexagon: { fill: 'strawberry-soft', stroke: 'strawberry' }, ellipse: { fill: 'sea-soft', stroke: 'sea' }, document: { fill: 'surface', stroke: 'caramel' }
};
export const lookFor = (shape) => ({ ...(LOOK[shape] || { fill: 'surface', stroke: 'ink-3' }) });

export const classText = (n) => [n.stereo ? `«${n.stereo}»\n${n.text}` : n.text, n.attrs.join('\n'), n.methods.join('\n')].join('\n---\n');
export const cardLabel = (e) => [e.text, (e.fromCard || e.toCard) && `${e.fromCard || '1'} ▸ ${e.toCard || '1'}`].filter(Boolean).join('　');

function nodeDoc(n, type) {
  if (type === 'class') { const text = classText(n); return { type: 'shape', data: { shape: 'class', text }, style: { fontSize: 13, ...(n.stereo ? { fill: 'taro-soft', stroke: 'taro' } : { fill: 'surface', stroke: 'ink-3' }) }, ...sizeFor('class', text) }; }
  switch (n.shape) {
    case 'start': return { type: 'shape', w: 22, h: 22, data: { shape: 'ellipse', text: '', role: 'start' }, style: { fill: 'ink', stroke: 'ink', strokeWidth: 0 } };
    case 'end': return { type: 'shape', w: 26, h: 26, data: { shape: 'ellipse', text: '', role: 'end' }, style: { fill: 'ink', stroke: 'surface', strokeWidth: 5 } };
    case 'choice': return { type: 'shape', w: 40, h: 40, data: { shape: 'diamond', text: '', role: 'choice' }, style: lookFor('diamond') };
    case 'fork': return { type: 'shape', w: 110, h: 8, data: { shape: 'rect', text: '', role: 'fork' }, style: { fill: 'ink-2', stroke: 'ink-2', strokeWidth: 0 } };
    case 'note': { const f = fold(n.text, 150, 13); return { type: 'sticky', w: even(Math.max(120, f.w + 32)), h: even(f.lines * 18.2 + 30), data: { text: n.text, role: 'note' }, style: { fill: 'cheese-soft', fontSize: 13 } }; }
    default: { const shape = n.shape || 'round', style = lookFor(shape); if (n.fill) style.fill = n.fill; return { type: 'shape', data: { shape, text: n.text }, style: type === 'state' ? { ...style, stroke: style.stroke === 'ink-3' ? 'sea' : style.stroke } : style, ...sizeFor(shape, n.text) }; }
  }
}
export function edgeLook(e) {
  const out = { arrow: e.end !== 'none' ? (e.start && e.start !== 'none' ? 'both' : 'end') : 'none' };
  if (e.end && !['none', 'arrow'].includes(e.end)) out.headEnd = e.end;
  if (e.start && !['none', 'arrow'].includes(e.start)) out.headStart = e.start;
  if (e.start === 'arrow' && e.end === 'none') out.headStart = 'arrow';
  if (e.line === 'dash') out.dash = 'dash'; if (e.line === 'thick') out.width = 3;
  return out;
}

// 文字寫法講得出來的形狀；講不出來的（雲、星星、文件…）留著原本的
const PLAIN = new Set(['rect', 'round']), SAYABLE = new Set(['rect', 'round', 'pill', 'cylinder', 'ellipse', 'hexagon', 'parallelogram', 'diamond', 'trapezoid', 'subroutine']);
/** old：原本的那一份（對得上的沿用）　avoid：畫布上別的東西已經用掉的 id */
export function toDoc(d, { old = null, avoid = [] } = {}) {
  if (d.type === 'sequence') return sequenceDoc(d);
  if (d.type === 'mind') return mindDoc(d.root);
  const was = new Map((old?.nodes || []).filter((n) => n.data?.key).map((n) => [n.data.key, n])), used = new Set([...avoid, ...(old?.nodes || []).map((n) => n.id), ...(old?.edges || []).map((e) => e.id)]), id = new Map(), nodes = [], edges = [];
  let seq = 0;
  const fresh = (head = 'd') => { let v; do v = head + ++seq; while (used.has(v)); used.add(v); return v; };
  const ident = (key) => { id.set(key, was.get(key)?.id || fresh()); return id.get(key); };
  // 自己調過大小、改過顏色、連過資料的留著；字變長了就用新的大小。便利貼、資料卡這些不是形狀的，只有位置跟著排
  const keep = (made, n) => {
    const o = was.get(n.id); if (!o) return made;
    if (o.type !== 'shape') return { ...o, data: o.type === 'sticky' || o.type === 'text' ? { ...o.data, text: made.data.text } : o.data };
    const shape = PLAIN.has(made.data.shape) && !SAYABLE.has(o.data.shape) ? o.data.shape : made.data.shape, alike = o.data.shape === shape;
    return { ...o, ...made, data: { ...o.data, ...made.data, shape }, style: { ...made.style, ...(alike ? o.style : {}) }, ...(alike && o.data.text === made.data.text ? { w: o.w, h: o.h } : {}) };
  };
  const spot = old?.nodes?.length ? { x: Math.min(...old.nodes.map((n) => n.x)), y: Math.min(...old.nodes.map((n) => n.y)) } : { x: 0, y: 0 };
  for (const g of d.groups) nodes.push({ ...was.get(g.id), id: ident(g.id), type: 'frame', ...spot, w: 100, h: 100, data: { title: g.text, key: g.id }, style: was.get(g.id)?.style || { fill: 'surface-2', stroke: 'line' }, group: g.parent });
  for (const n of d.nodes) { const made = keep(nodeDoc(n, d.type), n); nodes.push({ ...spot, ...made, id: ident(n.id), data: { ...made.data, key: n.id }, group: n.group }); }
  for (const n of nodes) { n.parentId = n.group ? id.get(n.group) || null : null; delete n.group; }
  const oldEdge = new Map((old?.edges || []).map((e) => [`${e.from.node}>${e.to.node}>${e.label || ''}`, e]));
  for (const e of d.edges) {
    if (!id.has(e.from) || !id.has(e.to)) continue;
    const label = d.type === 'class' ? cardLabel(e) : e.text || '', o = oldEdge.get(`${id.get(e.from)}>${id.get(e.to)}>${label}`), eid = o?.id && !edges.some((x) => x.id === o.id) ? o.id : fresh('l');
    edges.push({ id: eid, from: { node: id.get(e.from) }, to: { node: id.get(e.to) }, kind: o?.kind || (d.type === 'state' ? 'curve' : 'elbow'), label, color: o?.color || 'ink-3', ...edgeLook(e), ...(o?.auto ? { from: o.from, to: o.to, auto: o.auto } : {}), ...(e.fromCard || e.toCard ? { card: [e.fromCard || '', e.toCard || ''], text: e.text || '' } : {}) });
  }
  for (const n of d.nodes) if (n.shape === 'note' && n.of && id.has(n.of)) edges.push({ id: fresh('l'), from: { node: id.get(n.of) }, to: { node: id.get(n.id) }, kind: 'straight', arrow: 'none', dash: 'dot', label: '', color: 'ink-3' });
  const doc = { nodes, edges }, at = arrange(doc, { dir: d.dir, type: d.type });
  for (const n of nodes) Object.assign(n, at.get(n.id));
  // 打字的時候圖一直在長：讓第一個節點留在原地，眼睛才不會跟丟
  const first = nodes.find((n) => n.type !== 'frame' && was.has(n.data.key)), o = first && was.get(first.data.key);
  if (o) { const dx = o.x + o.w / 2 - first.x - first.w / 2, dy = o.y - first.y; for (const n of nodes) { n.x += dx; n.y += dy; } }
  aimed(doc, d.dir);
  return doc;
}

const aimed = (doc, dir) => { const edge = new Map(doc.edges.map((e) => [e.id, e])); for (const p of aim(doc, { dir })) Object.assign(edge.get(p.id), p.value); };

/** 把文件裡連著線的東西照箭頭排好。外框當作一整塊，裡面自己再排一次 */
export function arrange(doc, { ids = null, dir = 'TB', type = 'flow' } = {}) {
  const pick = ids && new Set(ids), list = doc.nodes.filter((n) => n.type !== 'group' && n.type !== 'ink' && n.type !== 'path' && !n.hidden && (!pick || pick.has(n.id))), node = new Map(list.map((n) => [n.id, n])), up = (id) => { const p = node.get(id)?.parentId; return p && node.has(p) ? p : null; };
  const links = doc.edges.filter((e) => node.has(e.from.node) && node.has(e.to.node) && e.from.node !== e.to.node), box = new Map(), flat = dir === 'LR' || dir === 'RL';
  const kids = (id) => list.filter((n) => up(n.id) === id);
  const above = (id, level) => { let at = id; while (at && up(at) !== level) at = up(at); return at; };
  const lay = (level) => {
    const items = kids(level).map((n) => { if (!kids(n.id).length) return { id: n.id, w: n.w, h: n.h }; const inner = lay(n.id); return { id: n.id, w: Math.max(n.data?.title ? emWidth(n.data.title) * 14 + 40 : 0, inner.w + PAD * 2), h: inner.h + HEAD + PAD, inner }; });
    const edges = [], seen = new Set();
    for (const e of links) { const a = above(e.from.node, level), b = above(e.to.node, level); if (!a || !b || a === b || seen.has(a + b)) continue; seen.add(a + b); edges.push({ from: a, to: b, label: e.label }); }
    const label = Math.max(0, ...edges.map((e) => (e.label ? emWidth(e.label.split('\n')[0]) * 12.5 + 22 : 0))), gap = type === 'class' ? 64 : 48;
    const r = layered(items, edges, { dir, gapLayer: flat ? Math.max(gap + 12, Math.min(180, label + 30)) : label ? 66 : gap, gapNode: type === 'class' ? 44 : flat ? 26 : 34, gapPart: 56 });
    for (const p of r.nodes) box.set(p.id, { x: p.x, y: p.y, w: p.w, h: p.h, level });
    return { w: r.bounds.w, h: r.bounds.h };
  };
  lay(null);
  // 裡層的座標是相對外框的，換成世界座標
  const at = new Map(), place = (id) => { if (at.has(id)) return at.get(id); const b = box.get(id), p = b.level && place(b.level), out = p ? { x: p.x + PAD + b.x, y: p.y + HEAD + b.y, w: b.w, h: b.h } : { x: b.x, y: b.y, w: b.w, h: b.h }; at.set(id, out); return out; };
  for (const id of box.keys()) place(id);
  const old = list.filter((n) => !up(n.id)), dx = old.length ? Math.min(...old.map((n) => n.x)) : 0, dy = old.length ? Math.min(...old.map((n) => n.y)) : 0, r2 = (v) => Math.round(v * 100) / 100;
  for (const b of at.values()) { b.x = r2(b.x + dx); b.y = r2(b.y + dy); }
  return at;
}

// ── 循序圖：參與者排成一排，訊息由上往下。線接在每個人底下那條細長的「生命線」上，搬動時會跟著走 ──
const ROW = 46, LIFE_W = 8;
export function sequenceDoc(d) {
  const nodes = [], edges = [], n = d.actors.length, person = d.actors.some((a) => a.person), headH = person ? 92 : 44, index = new Map(d.actors.map((a, i) => [a.id, i]));
  const headW = d.actors.map((a) => Math.max(a.person ? 72 : 104, Math.min(190, emWidth(a.text) * FONT + 34))), gaps = Array.from({ length: Math.max(0, n - 1) }, (_, i) => Math.max(150, (headW[i] + headW[i + 1]) / 2 + 28));
  const spread = (a, b, need) => { const [i, j] = a < b ? [a, b] : [b, a], have = gaps.slice(i, j).reduce((s, g) => s + g, 0); if (j > i && have < need) for (let k = i; k < j; k++) gaps[k] += (need - have) / (j - i); };
  for (const s of d.steps) if (s.kind === 'msg') { const a = index.get(s.from), b = index.get(s.to), w = Math.min(360, emWidth(s.text.split('\n')[0]) * 12.5 + 70); if (a === b) { if (a < n - 1) spread(a, a + 1, w + 40); } else spread(a, b, w); }
  const cx = d.actors.map((_, i) => gaps.slice(0, i).reduce((s, g) => s + g, headW[0] / 2)), open = [], blocks = [], notes = [], msgs = [], rows = [];
  let y = headH + 40;
  for (const s of d.steps) {
    if (s.kind === 'msg') { msgs.push({ ...s, y: y + (s.from === s.to ? 6 : 0) }); y += s.from === s.to ? ROW + 16 : ROW; }
    else if (s.kind === 'note') { const c = s.of.map((o) => cx[index.get(o)] ?? 0), f = fold(s.text, 200, 13), w = Math.max(110, f.w + 28, s.side === 'over' && c.length > 1 ? Math.max(...c) - Math.min(...c) + 80 : 0), h = f.lines * 18.2 + 18, mid = (Math.min(...c) + Math.max(...c)) / 2; notes.push({ s, x: s.side === 'over' ? mid - w / 2 : s.side === 'left' ? Math.min(...c) - w - 16 : Math.max(...c) + 16, y: y - 18, w, h }); y += h + 14; }
    else if (s.kind === 'open') { const b = { s, y: y - 20, deep: open.length, rows: [] }; open.push(b); blocks.push(b); y += 30; }
    else if (s.kind === 'else') { if (open.length) { rows.push({ y: y - 14, text: s.text, deep: open.length - 1, word: s.word }); y += 24; } }
    else if (open.length) { const b = open.pop(); b.h = y - 14 - b.y; y += 12; }
  }
  for (const b of open) b.h = y - b.y;
  const total = Math.max(120, y - headH), left = Math.min(0, ...notes.map((v) => v.x)) - 26, right = Math.max((cx.at(-1) || 0) + (headW.at(-1) || 0) / 2, ...notes.map((v) => v.x + v.w)) + 26;
  for (const b of blocks) nodes.push({ id: 'b' + nodes.length, type: 'shape', x: left + b.deep * 12, y: b.y, w: right - left - b.deep * 24, h: b.h, data: { shape: 'rect', text: [WORDS[b.s.word] || b.s.word, b.s.text].filter(Boolean).join('　'), role: 'block', word: b.s.word, note: b.s.text }, style: { fill: 'none', stroke: 'taro', strokeWidth: 1.25, align: 'left', valign: 'top', fontSize: 12.5, color: 'ink-2' } });
  d.actors.forEach((a, i) => {
    const g = 'g' + i, w = headW[i], h = headH, x = cx[i] - w / 2;
    nodes.push({ id: g, type: 'group', x, y: 0, w, h: headH + total, data: { title: a.text }, style: {} });
    nodes.push({ id: 'h' + i, type: 'shape', x: a.person ? cx[i] - 36 : x, y: a.person ? 0 : headH - 44, w: a.person ? 72 : w, h: a.person ? h : 44, groupId: g, data: { shape: a.person ? 'actor' : 'round', text: a.text, role: 'head' }, style: a.person ? { fill: 'surface', stroke: 'ink-2' } : { fill: 'sea-soft', stroke: 'sea' } });
    nodes.push({ id: 'v' + i, type: 'shape', x: cx[i] - LIFE_W / 2, y: headH, w: LIFE_W, h: total, groupId: g, data: { shape: 'rect', text: '', role: 'life', key: a.id }, style: { fill: 'surface-2', stroke: 'line', strokeWidth: 1 } });
  });
  for (const v of notes) nodes.push({ id: 'n' + nodes.length, type: 'shape', x: v.x, y: v.y, w: v.w, h: v.h, data: { shape: 'rect', text: v.s.text, role: 'note', side: v.s.side, of: v.s.of }, style: { fill: 'cheese-soft', stroke: 'cheese', strokeWidth: 1, fontSize: 13 } });
  const t = (at) => Math.round(((at - headH) / total) * 1e5) / 1e5;
  msgs.forEach((m, k) => {
    const a = index.get(m.from), b = index.get(m.to), self = a === b, right2 = b > a;
    edges.push({ id: 'm' + k, from: { node: 'v' + a, side: self || right2 ? 'right' : 'left', t: t(m.y) }, to: { node: 'v' + b, side: self ? 'right' : right2 ? 'left' : 'right', t: t(self ? m.y + 24 : m.y) }, kind: self ? 'curve' : 'straight', label: m.text, color: 'ink-2', ...edgeLook(m), role: 'msg' });
  });
  rows.forEach((r, k) => edges.push({ id: 'r' + k, from: { x: left + r.deep * 12, y: r.y }, to: { x: right - r.deep * 12, y: r.y }, kind: 'straight', arrow: 'none', dash: 'dash', color: 'taro', label: r.text || (r.word === 'and' ? '同時' : '不然'), labelAt: 0.5, role: 'else', word: r.word, note: r.text }));
  nodes.forEach((v, i) => { v.z = i + 1; });
  return { nodes, edges };
}
export const WORDS = { loop: '重複', alt: '如果', opt: '可能', par: '同時', critical: '一定要', break: '中斷', rect: '' };

// ── 心智圖：節點就是一般的形狀，連線沒有箭頭 ──
const MIND_TONES = ['cheese', 'taro', 'matcha', 'strawberry', 'sea', 'caramel'];
export const mindLook = (depth, tone) => (depth === 0 ? { fill: 'accent', stroke: 'accent', fontSize: 17, bold: true } : depth === 1 ? { fill: tone + '-soft', stroke: tone, fontSize: 14.5 } : { fill: 'none', stroke: 'none', strokeWidth: 0, fontSize: 14 });
export function mindSize(text, depth) { const s = depth === 0 ? 17 : 14, f = fold(text || '想法', depth === 0 ? 220 : 200, s); return { w: even(Math.max(depth ? 56 : 120, f.w + (depth === 0 ? 48 : depth === 1 ? 34 : 24))), h: even(f.lines * s * 1.4 + (depth === 0 ? 26 : depth === 1 ? 18 : 10)) }; }
export function mindDoc(root, { structure = 'both', x = 0, y = 0 } = {}) {
  const nodes = [], edges = []; let n = 0;
  const walk = (k, depth, tone, parent) => {
    const id = 'k' + ++n, size = mindSize(k.text, depth);
    nodes.push({ id, type: 'shape', x: 0, y: 0, ...size, z: n, data: { shape: depth > 1 ? 'rect' : 'pill', text: k.text, mind: true, depth, ...(depth ? {} : { structure }) }, style: mindLook(depth, tone) });
    if (parent) edges.push({ id: 'c' + n, from: { node: parent }, to: { node: id }, kind: 'curve', arrow: 'none', label: '', color: tone, width: depth === 1 ? 2.5 : 1.75, mind: true });
    (k.children || []).forEach((c, i) => walk(c, depth + 1, depth === 0 ? MIND_TONES[(i + 1) % MIND_TONES.length] : tone, id));
  };
  walk(root, 0, 'cheese', null);
  const doc = { nodes, edges }, at = arrangeMind(doc, 'k1', { x, y });
  for (const v of nodes) Object.assign(v, at.get(v.id));
  return doc;
}
/** 從中心主題開始重排整棵樹；中心點不動。同層的先後照現在的上下位置 */
export function arrangeMind(doc, rootId, center = null, structure = null) {
  const node = new Map(doc.nodes.map((n) => [n.id, n])), kids = new Map(), root = node.get(rootId), how = structure || root?.data.structure || 'both', at = new Map();
  if (!root) return at;
  for (const e of doc.edges) if (e.mind && node.has(e.from.node) && node.has(e.to.node)) kids.set(e.from.node, [...(kids.get(e.from.node) || []), e.to.node]);
  const c = center || { x: root.x + root.w / 2, y: root.y + root.h / 2 }, seen = new Set(), down = how === 'org' || how === 'up';
  const side = (n) => (how === 'both' && !center && n.data.depth === 1 ? { side: n.x + n.w / 2 < c.x ? 'left' : 'right' } : {});
  const tree = (id) => { seen.add(id); const n = node.get(id); return { id, w: n.w, h: n.h, ...side(n), children: (kids.get(id) || []).filter((k) => !seen.has(k)).sort((a, b) => (center ? 0 : down ? node.get(a).x - node.get(b).x : node.get(a).y - node.get(b).y)).map(tree) }; };
  for (const p of layoutTree(tree(rootId), { structure: how, gapX: 46, gapY: 14 }).nodes) at.set(p.id, { x: Math.round((c.x + p.x) * 100) / 100, y: Math.round((c.y + p.y) * 100) / 100, w: p.w, h: p.h });
  return at;
}
