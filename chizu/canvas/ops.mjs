// 對選取做的事 → patches（純函式，不碰畫面）。每個函式回傳還沒套用的改動，由 surface 統一送出。
import { overlaps, aabb, round2 } from './geom.mjs';

const set = (id, value) => ({ op: 'set', kind: 'node', id, value });

export function boxPatches(model, boxes) {
  const out = [];
  for (const [id, b] of boxes) {
    const n = model.get(id), value = {};
    if (!n) continue;
    for (const key of ['x', 'y', 'w', 'h', 'rot']) if (b[key] !== undefined && Math.abs(b[key] - n[key]) > 0.004) value[key] = round2(b[key]);
    if (Object.keys(value).length) out.push(set(id, value));
  }
  return out;
}

export function removePatches(model, ids, edgeIds = []) {
  const nodes = model.expand(ids, { groups: true }), edges = new Set(edgeIds.filter((id) => model.edge(id)));
  for (const id of nodes) for (const e of model.edgesOf(id)) edges.add(e);
  return [...[...edges].map((id) => ({ op: 'del', kind: 'edge', id })), ...nodes.map((id) => ({ op: 'del', kind: 'node', id }))];
}

export function groupPatches(model, ids, id) {
  const units = model.units(ids);
  if (units.length < 2) return null;
  const list = units.map((u) => model.get(u)), first = list[0];
  const sharedGroup = list.every((n) => n.groupId === first.groupId) ? first.groupId : null;
  const sharedParent = list.every((n) => n.parentId === first.parentId) ? first.parentId : null;
  const value = { id, type: 'group', x: 0, y: 0, w: 1, h: 1, z: Math.max(...list.map((n) => n.z)), groupId: sharedGroup, parentId: sharedGroup ? null : sharedParent };
  // 在群組裡的節點不自己記上層容器，由群組記，才不會各走各的
  return [{ op: 'add', kind: 'node', id, value }, ...units.map((u) => set(u, { groupId: id, parentId: null }))];
}

export function ungroupPatches(model, ids) {
  const patches = [], freed = [];
  for (const id of ids) {
    const g = model.get(id);
    if (g?.type !== 'group') continue;
    for (const m of model.membersOf(id)) { patches.push(set(m, { groupId: g.groupId, parentId: g.parentId })); freed.push(m); }
    patches.push({ op: 'del', kind: 'node', id });
  }
  return { patches, ids: freed };
}

export const flagPatches = (model, ids, key, on) => ids.filter((id) => model.get(id) && model.get(id)[key] !== on).map((id) => set(id, { [key]: on }));

function spread(list, below, above) {
  const k = list.length;
  if (!below && !above) return list.map((_, i) => i + 1);
  if (!above) return list.map((_, i) => below.z + i + 1);
  if (!below) return list.map((_, i) => above.z - k + i);
  return list.map((_, i) => below.z + ((above.z - below.z) * (i + 1)) / (k + 1));
}

// how：'front' 最上層｜'back' 最底層｜'forward' 往上一層｜'backward' 往下一層
export function orderPatches(model, ids, how) {
  const move = new Set(model.expand(ids)), layers = new Map();
  // 外框、泳道永遠墊在一般節點底下，所以只和同一層的比上下
  for (const n of model.ordered()) { const k = model.layer(n); if (layers.has(k)) layers.get(k).push(n); else layers.set(k, [n]); }
  return [...layers.values()].flatMap((all) => orderLayer(all, move, how));
}
function orderLayer(all, move, how) {
  const picked = all.filter((n) => move.has(n.id)), rest = all.filter((n) => !move.has(n.id));
  if (!picked.length || !rest.length) return [];
  const at = slotFor(all, rest, move, picked, how);
  if (at === null) return [];
  const seq = [...rest.slice(0, at), ...picked, ...rest.slice(at)];
  if (seq.every((n, i) => n === all[i])) return [];
  const z = spread(picked, rest[at - 1], rest[at]);
  // 上下鄰居的 z 一樣或太擠，塞不進中間值，就整份重新編號
  const tight = z.some((v, i) => (i ? v - z[i - 1] < 1e-6 : rest[at - 1] && v - rest[at - 1].z < 1e-6)) || (rest[at] && rest[at].z - z[z.length - 1] < 1e-6);
  if (tight) return seq.map((n, i) => (n.z === i + 1 ? null : set(n.id, { z: i + 1 }))).filter(Boolean);
  return picked.map((n, i) => set(n.id, { z: z[i] }));
}

// 「往上一層」要跳過看起來沒有重疊的節點，不然按了好幾次畫面都沒變
function slotFor(all, rest, move, picked, how) {
  if (how === 'front') return rest.length;
  if (how === 'back') return 0;
  const boxes = picked.map(aabb), touches = (n) => boxes.some((b) => overlaps(b, aabb(n))), up = how === 'forward';
  const edge = up ? all.lastIndexOf(picked[picked.length - 1]) : all.indexOf(picked[0]);
  const beyond = (up ? all.slice(edge + 1) : all.slice(0, edge).reverse()).filter((n) => !move.has(n.id));
  const next = beyond.find(touches) || beyond[0];
  return next ? rest.indexOf(next) + (up ? 1 : 0) : null;
}

// 複製到剪貼簿的內容：節點（含群組、容器裡的東西）和兩端都在裡面的連線
export function pack(model, ids, edgeIds = []) {
  const all = model.expand(ids, { groups: true }), inside = new Set(all), edges = new Set();
  for (const id of all) for (const e of model.edgesOf(id)) { const { from, to } = model.edge(e); if ((!from.node || inside.has(from.node)) && (!to.node || inside.has(to.node))) edges.add(e); }
  for (const e of edgeIds) { const it = model.edge(e); if (it && !it.from.node && !it.to.node) edges.add(e); }
  const seq = model.ranks();
  return JSON.parse(JSON.stringify({
    kind: 'chizu/canvas', version: 1,
    nodes: all.map((id) => ({ ...model.get(id), ...pickBox(model.box(id)) })).sort((a, b) => (seq.get(a.id) || 0) - (seq.get(b.id) || 0)),
    edges: [...edges].map((id) => model.edge(id))
  }));
}
const pickBox = ({ x, y, w, h, rot }) => ({ x, y, w, h, rot: rot || 0 });

export function unpack(model, payload, { dx = 0, dy = 0, newId, keepParent = true }) {
  const map = new Map(payload.nodes.map((n) => [n.id, newId('n')])), base = model.topZ();
  const up = (id) => map.get(id) || null;
  const nodes = payload.nodes.map((n, i) => ({
    ...n, id: map.get(n.id), x: round2(n.x + dx), y: round2(n.y + dy), z: base + i + 1, groupId: up(n.groupId),
    parentId: up(n.parentId) || (keepParent && n.parentId && !n.groupId && model.get(n.parentId) ? n.parentId : null)
  }));
  const end = (e) => (e.node ? { ...e, node: map.get(e.node) } : { x: round2(e.x + dx), y: round2(e.y + dy) });
  const edges = (payload.edges || []).filter((e) => (!e.from.node || map.has(e.from.node)) && (!e.to.node || map.has(e.to.node))).map((e) => ({ ...e, id: newId('e'), from: end(e.from), to: end(e.to) }));
  const inside = new Set(map.values());
  return {
    patches: [...nodes.map((n) => ({ op: 'add', kind: 'node', id: n.id, value: n })), ...edges.map((e) => ({ op: 'add', kind: 'edge', id: e.id, value: e }))],
    ids: nodes.filter((n) => !n.groupId && !inside.has(n.parentId)).map((n) => n.id), edgeIds: edges.map((e) => e.id), map
  };
}
