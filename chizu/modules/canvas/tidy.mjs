// 沒有連線的東西怎麼排整齊（純函式）。群組、外框算一整塊，裡面的一起搬；鎖住的不動。
import { readingOrder } from './doc.mjs';
import { boundsOf } from './make.mjs';

const GAP = 24, KINDS = ['frame', 'sticky', 'text', 'shape', 'ref', 'image', 'video', 'audio', 'web', 'table', 'code', 'shot', 'device', 'icon', 'ink', 'path'];
function blocks(doc) {
  const node = new Map(doc.nodes.map((n) => [n.id, n])), up = (n) => node.get(n.groupId) || node.get(n.parentId) || null, top = (n) => { let at = n; for (let i = 0; up(at) && i < 30; i++) at = up(at); return at; }, all = new Map();
  for (const n of doc.nodes) { if (n.hidden) continue; const t = top(n); if (!all.has(t.id)) all.set(t.id, { top: t, ids: [] }); all.get(t.id).ids.push(n.id); }
  return [...all.values()].filter((b) => !b.top.locked && !b.ids.some((id) => node.get(id).locked)).map((b) => ({ ...b, ...(['frame', 'group'].includes(b.top.type) && b.ids.length > 1 && b.top.type === 'group' ? boundsOf({ nodes: b.ids.map((id) => node.get(id)), edges: [] }) : { x: b.top.x, y: b.top.y, w: b.top.w, h: b.top.h }), id: b.top.id }));
}
// 搬一整塊：裡面每一個都移一樣的距離；沒有接在物件上的線留在原地
const move = (doc, list) => { const node = new Map(doc.nodes.map((n) => [n.id, n])); return list.flatMap(({ b, x, y }) => { const dx = Math.round(x - b.x), dy = Math.round(y - b.y); return dx || dy ? b.ids.map((id) => ({ op: 'set', kind: 'node', id, value: { x: node.get(id).x + dx, y: node.get(id).y + dy } })) : []; }); };
const corner = (list) => ({ x: Math.min(...list.map((b) => b.x)), y: Math.min(...list.map((b) => b.y)) });
// 一欄一樣寬、一列一樣高，看起來才整齊
function grid(list, at) {
  const cols = Math.max(1, Math.min(list.length, Math.round(Math.sqrt(list.length * 1.5)))), W = Array(cols).fill(0), H = []; list.forEach((b, i) => { W[i % cols] = Math.max(W[i % cols], b.w); const r = Math.floor(i / cols); H[r] = Math.max(H[r] || 0, b.h); });
  const sum = (v, n) => v.slice(0, n).reduce((a, x) => a + x + GAP, 0); return { places: list.map((b, i) => ({ b, x: at.x + sum(W, i % cols), y: at.y + sum(H, Math.floor(i / cols)) })), h: sum(H, H.length) };
}
export function settleGrid(doc) { const list = readingOrder(blocks(doc)); return list.length > 1 ? move(doc, grid(list, corner(list)).places) : []; }
export function settleTypes(doc) {
  const list = readingOrder(blocks(doc)); if (list.length < 2) return []; const at = corner(list), kinds = [...new Set(list.map((b) => b.top.type))].sort((a, b) => KINDS.indexOf(a) - KINDS.indexOf(b)), out = []; let y = at.y;
  for (const k of kinds) { const g = grid(list.filter((b) => b.top.type === k), { x: at.x, y }); out.push(...g.places); y += g.h + GAP * 2; } return move(doc, out);
}
/** 已經大致成列的，拉直並排成一樣的間距 */
export function settleRows(doc) {
  const list = blocks(doc); if (list.length < 2) return []; const rows = [], at = corner(list);
  for (const b of [...list].sort((a, c) => a.y - c.y)) { const mid = b.y + b.h / 2, row = rows.find((r) => mid > r.top && mid < r.bottom); if (row) row.list.push(b); else rows.push({ top: b.y, bottom: b.y + b.h, list: [b] }); }
  let y = at.y; const out = []; for (const r of rows) { let x = at.x; for (const b of r.list.sort((a, c) => a.x - c.x)) { out.push({ b, x, y }); x += b.w + GAP; } y += Math.max(...r.list.map((b) => b.h)) + GAP; } return move(doc, out);
}
