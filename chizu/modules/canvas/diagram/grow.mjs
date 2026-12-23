// 選一個節點就能長出下一個（純函式）：回傳一批 patches，套用一次就是一步復原。
//   grow(doc, id, 'child'|'sibling', { dir, auto, newId }) → { patches, id } | null　　auto：長完整張圖重排；不重排就放在旁邊的空位
//   relayout(doc, { dir, root }) → patches
import { arrange, arrangeMind, sizeFor, mindLook, mindSize, lookFor } from './place.mjs';
import { mindRootOf } from './read.mjs';
import { aim } from './aim.mjs';

const set = (id, value) => ({ op: 'set', kind: 'node', id, value });
const moves = (doc, at) => { const node = new Map(doc.nodes.map((n) => [n.id, n])), out = []; for (const [id, b] of at) { const n = node.get(id); if (n && (Math.abs(n.x - b.x) > 0.5 || Math.abs(n.y - b.y) > 0.5 || (n.type === 'frame' && (Math.abs(n.w - b.w) > 0.5 || Math.abs(n.h - b.h) > 0.5)))) out.push(set(id, n.type === 'frame' ? b : { x: b.x, y: b.y })); } return out; };
const parentOf = (doc, id) => doc.edges.find((e) => e.to.node === id && e.from.node && e.from.node !== id);
const hit = (a, b) => a.x < b.x + b.w + 12 && b.x < a.x + a.w + 12 && a.y < b.y + b.h + 12 && b.y < a.y + a.h + 12;

export function grow(doc, id, how, { dir = 'TB', auto = true, newId }) {
  const at = doc.nodes.find((n) => n.id === id);
  if (!at) return null;
  if (at.data?.mind) return growMind(doc, at, how, newId);
  const link = how === 'child' ? null : parentOf(doc, id), from = how === 'child' ? at : link && doc.nodes.find((n) => n.id === link.from.node), like = at.data?.shape === 'diamond' || at.data?.role ? null : at;
  const nid = newId('n'), node = blank(like, nid, doc), flat = dir === 'LR' || dir === 'RL';
  node.parentId = (from || at).parentId || null;
  const spot = from ? childSpot(doc, from, node, flat) : flat ? { x: at.x, y: at.y + at.h + 34 } : { x: at.x + at.w + 34, y: at.y };
  Object.assign(node, clear(doc, node, spot, how === 'sibling' ? !flat : !flat));
  // 分岔的線先把字填好，少打一次
  const edge = from && { id: newId('e'), from: { node: from.id }, to: { node: nid }, kind: link?.kind || doc.edges.find((e) => e.from.node === from.id)?.kind || (at.data?.role ? 'curve' : 'elbow'), arrow: 'end', label: from.data?.shape === 'diamond' ? branchName(doc, from.id) : '', color: 'ink-3' };
  const next = { nodes: [...doc.nodes, node], edges: edge ? [...doc.edges, edge] : doc.edges };
  let patches = [];
  if (auto) { const to = arrange(next, { dir }); Object.assign(node, pick(to.get(nid))); patches = [...moves(doc, to), ...aim(doc, { dir, at: to })]; }
  if (edge && !at.data?.role) { const now = auto ? aim(next, { dir, at: arrangedOf(next, patches) }) : aim(next, { dir }), mine = now.find((p) => p.id === edge.id); if (mine) Object.assign(edge, mine.value); }
  return { id: nid, patches: [{ op: 'add', kind: 'node', id: nid, value: node }, ...(edge ? [{ op: 'add', kind: 'edge', id: edge.id, value: edge }] : []), ...patches] };
}
const pick = (b) => (b ? { x: b.x, y: b.y } : {}), arrangedOf = (doc, patches) => new Map(patches.filter((p) => p.kind === 'node').map((p) => [p.id, p.value]));
function blank(like, id, doc) {
  const z = Math.max(0, ...doc.nodes.map((n) => n.z || 0)) + 1;
  if (like?.type === 'sticky') return { id, type: 'sticky', w: like.w, h: like.h, z, data: { text: '' }, style: { ...like.style } };
  if (like?.data?.shape === 'class') return { id, type: 'shape', ...sizeFor('class', '名稱\n---\n\n---\n'), z, data: { shape: 'class', text: '名稱\n---\n\n---\n' }, style: { ...like.style } };
  const keep = like && ['rect', 'round', 'hexagon', 'parallelogram', 'document', 'cylinder', 'ellipse'].includes(like.data?.shape), shape = keep ? like.data.shape : 'round';
  return { id, type: 'shape', ...sizeFor(shape, ''), z, data: { shape, text: '' }, style: keep ? { ...like.style } : lookFor('round') };
}
function branchName(doc, id) { const used = doc.edges.filter((e) => e.from.node === id).map((e) => e.label), pairs = [['是', '否'], ['成功', '失敗'], ['通過', '退回'], ['有', '沒有'], ['對', '錯']]; if (!used.length) return '是'; for (const [a, b] of pairs) { if (used.includes(a) && !used.includes(b)) return b; if (used.includes(b) && !used.includes(a)) return a; } return ''; }
function childSpot(doc, from, node, flat) {
  const kids = doc.edges.filter((e) => e.from.node === from.id).map((e) => doc.nodes.find((n) => n.id === e.to.node)).filter(Boolean), last = kids.sort((a, b) => (flat ? a.y - b.y : a.x - b.x)).at(-1);
  if (last) return flat ? { x: last.x, y: last.y + last.h + 26 } : { x: last.x + last.w + 34, y: last.y };
  return flat ? { x: from.x + from.w + 60, y: from.y + (from.h - node.h) / 2 } : { x: from.x + (from.w - node.w) / 2, y: from.y + from.h + 48 };
}
// 撞到別人就往旁邊讓
function clear(doc, node, spot, right) { const b = { ...spot, w: node.w, h: node.h }; for (let i = 0; i < 40; i++) { const o = doc.nodes.find((n) => !['group', 'frame', 'ink', 'path'].includes(n.type) && n.data?.shape !== 'lane' && hit(b, n)); if (!o) break; if (right) b.x = o.x + o.w + 30; else b.y = o.y + o.h + 26; } return { x: Math.round(b.x), y: Math.round(b.y) }; }

function growMind(doc, at, how, newId) {
  const link = parentOf(doc, at.id), sibling = how === 'sibling' && link, from = sibling ? doc.nodes.find((n) => n.id === link.from.node) : at, depth = (from.data.depth || 0) + 1, root = mindRootOf(doc, from.id), center = doc.nodes.find((n) => n.id === root), nid = newId('n');
  const kids = doc.edges.filter((e) => e.mind && e.from.node === from.id).map((e) => doc.nodes.find((n) => n.id === e.to.node)).filter(Boolean), tones = ['taro', 'matcha', 'strawberry', 'sea', 'caramel', 'cheese'], tone = depth === 1 ? tones[kids.length % tones.length] : link?.color || doc.edges.find((e) => e.to.node === from.id)?.color || 'taro';
  // 左右對稱的圖：少的那邊先長。新的接在同層後面，按 Enter 就接在選到的那個後面
  const mid = (n) => n.x + n.w / 2, left = kids.filter((k) => mid(k) < mid(center)).length, both = (center.data.structure || 'both') === 'both', goLeft = sibling ? mid(at) < mid(center) : depth === 1 ? both && left < kids.length - left : mid(from) < mid(center) && from.id !== root;
  const size = mindSize('', depth), y = sibling ? at.y + at.h / 2 + 1 : Math.max(from.y, ...kids.filter((k) => mid(k) < mid(center) === goLeft).map((k) => k.y + k.h)) + 1, x = sibling ? at.x + (['org', 'up'].includes(center.data.structure) ? at.w / 2 + 1 : 0) : goLeft ? from.x - 200 : from.x + from.w + (kids.length ? 200 : 60);
  const node = { id: nid, type: 'shape', x, y, ...size, z: Math.max(0, ...doc.nodes.map((n) => n.z || 0)) + 1, parentId: from.parentId || null, data: { shape: depth > 1 ? 'rect' : 'pill', text: '', mind: true, depth }, style: mindLook(depth, tone) };
  const edge = { id: newId('e'), from: { node: from.id }, to: { node: nid }, kind: 'curve', arrow: 'none', label: '', color: tone, width: depth === 1 ? 2.5 : 1.75, mind: true }, next = { nodes: [...doc.nodes, node], edges: [...doc.edges, edge] }, to = arrangeMind(next, root);
  Object.assign(node, pick(to.get(nid)));
  return { id: nid, patches: [{ op: 'add', kind: 'node', id: nid, value: node }, { op: 'add', kind: 'edge', id: edge.id, value: edge }, ...moves(doc, to)] };
}

/** 排整齊：心智圖照樹、其他照箭頭 */
export function relayout(doc, { dir = 'TB', ids = null, type } = {}) {
  const minds = doc.nodes.filter((n) => n.data?.mind && !doc.edges.some((e) => e.mind && e.to.node === n.id));
  if (minds.length && !ids) return minds.flatMap((r) => moves(doc, arrangeMind(doc, r.id)));
  const at = arrange(doc, { dir, ids, type }); return [...moves(doc, at), ...aim(doc, { dir, at, only: ids && new Set(ids) })];
}
/** 字改了之後：形狀要不要跟著變大（只會變大，不會把人拉大的縮回去） */
export function refit(node) {
  if (node.data?.mind) { const s = mindSize(node.data.text, node.data.depth || 0); return Math.abs(s.w - node.w) > 1 || Math.abs(s.h - node.h) > 1 ? s : null; }
  if (node.type !== 'shape' || node.data.shape === 'lane' || node.data.role) return null;
  const s = sizeFor(node.data.shape || 'rect', node.data.text, node.style.fontSize || (node.data.shape === 'class' ? 13 : 14));
  return s.w > node.w + 1 || s.h > node.h + 1 ? { w: Math.max(node.w, s.w), h: Math.max(node.h, s.h) } : null;
}
