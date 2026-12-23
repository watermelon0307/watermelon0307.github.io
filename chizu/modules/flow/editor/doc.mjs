// 流程 ↔ 畫布。流程是唯一的真相，畫布只負責畫和手勢；這一檔都是純函式。
//   docOf(flow)               → 畫布要長成的樣子 { nodes, edges }
//   patchesTo(surface, doc)   → 讓畫布變成那個樣子要做的事
//   fromPatches(flow, list)   → 把畫布上的動作翻成流程的修改 { flow, names, said }
//   settle(前, 後)             → 改完之後節點要擺在哪（原本整齊的保持整齊，自己排過的只讓出位子）
import {
  TRIGGER, NODE_W, NODE_H, GAP_X, GAP_Y, LOOP_PAD, edgesOf, boxOf, axisOf, nodeH, isContainer, layout, needsLayout, downstream, order,
  connect, disconnect, removeNodes, whyNot, parseDep, depStr, freeId, rewriteRefs, setNode
} from '../../../flow/model.mjs';
import { portsOf } from '../../../flow/registry.mjs';

export const NOTE = { w: 200, h: 120 };
const round = (n) => Math.round(n);
const nodeOf = (flow, id) => flow.nodes.find((n) => n.id === id);
export const mainPort = (n) => portsOf(n)[0].id;
export const hasError = (n) => n?.onError?.mode === 'branch';
/** 所有接得出去的口：一般的輸出，加上「出錯時」那一條 */
export const outsOf = (n) => (n === TRIGGER ? [{ id: 'out', label: '' }] : [...portsOf(n).filter((p) => p.id !== 'error'), ...(hasError(n) ? [{ id: 'error', label: '出錯時' }] : [])]);

// ---------- 流程 → 畫布 ----------
const at2 = (h, i, count) => (count === 1 ? 0.5 : (h / 2 + (i - (count - 1) / 2) * 24) / h);
/** 接點在節點邊上的位置。迴圈的接點對齊裡面的第一步，線看起來才會直直穿進去 */
export function portsFor(flow, n) {
  const box = boxOf(flow, n), axis = axisOf(flow, n) / box.h; if (n === TRIGGER) return [{ id: 'out', side: 'right', at: axis, kind: 'out' }];
  const outs = portsOf(n).filter((p) => p.id !== 'error'), named = outs.length > 1;
  return [
    { id: 'in', side: 'left', at: axis, kind: 'in' },
    ...outs.map((p, i) => ({ id: p.id, side: 'right', at: isContainer(n) ? axis : at2(box.h, i, outs.length), kind: 'out', ...(named ? { label: p.label ?? p.name } : null) })),
    ...(isContainer(n) ? [{ id: 'body', side: 'left', at: axis, kind: 'out' }] : []),
    ...(hasError(n) ? [{ id: 'error', side: 'right', at: (box.h - 12) / box.h, kind: 'out', color: 'bad', label: '出錯時' }] : [])
  ];
}
const deep = (flow, n) => { let k = 0; for (let p = n.parent && nodeOf(flow, n.parent); p && k < 9; p = p.parent && nodeOf(flow, p.parent)) k++; return k; };
export function docOf(flow) {
  const groups = flow.groups || [], known = new Set(groups.map((g) => g.id)), inGroup = (g) => (g && known.has(g) ? g : null), nodes = [];
  for (const g of groups) nodes.push({ id: g.id, type: 'group', x: 0, y: 0, w: 1, h: 1, parentId: null, groupId: null, data: { text: g.name || '' } });
  nodes.push({ id: TRIGGER, type: 'start', ...boxOf(flow, TRIGGER), parentId: null, groupId: inGroup(flow.trigger.group), data: { ports: portsFor(flow, TRIGGER) } });
  // 外面的框要先放，裡面的步驟才找得到它
  for (const n of flow.nodes.map((n) => [deep(flow, n), n]).sort((a, b) => a[0] - b[0]).map((x) => x[1])) nodes.push({ id: n.id, type: isContainer(n) ? 'loop' : 'step', ...boxOf(flow, n), parentId: n.parent || null, groupId: inGroup(n.group), data: { step: n, from: flow.id || '', ports: portsFor(flow, n) } });
  for (const t of flow.notes || []) nodes.push({ id: t.id, type: 'sticky', x: t.x, y: t.y, w: t.w || NOTE.w, h: t.h || NOTE.h, parentId: null, groupId: inGroup(t.group), style: { fill: t.fill || 'cheese-soft' }, data: { text: t.text || '' } });
  return { nodes, edges: edgesOf(flow).map(edgeDoc) };
}
const edgeDoc = (e) => ({ id: e.id, from: { node: e.from, port: e.port }, to: { node: e.to, port: 'in' }, kind: e.port === 'body' ? 'straight' : 'curve', arrow: 'none', color: e.port === 'error' ? 'bad' : 'fe-wire', width: 2 });

// ---------- 讓畫布追上流程 ----------
const same = (a, b) => a === b || (a && b && typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b));
const GEO = ['x', 'y', 'w', 'h', 'parentId', 'groupId'];
export function patchesTo(surface, doc, had = null) {
  const old = had || surface.getDoc(), want = new Map(doc.nodes.map((n) => [n.id, n])), lines = new Map(doc.edges.map((e) => [e.id, e])), have = new Map(old.nodes.map((n) => [n.id, n])), wires = new Map(old.edges.map((e) => [e.id, e])), out = [];
  for (const e of old.edges) { const w = lines.get(e.id); if (!w || w.from.node !== e.from.node || w.from.port !== e.from.port || w.to.node !== e.to.node) { out.push({ op: 'del', kind: 'edge', id: e.id }); wires.delete(e.id); } }
  for (const n of old.nodes) if (!want.has(n.id) || want.get(n.id).type !== n.type) { out.push({ op: 'del', kind: 'node', id: n.id }); have.delete(n.id); }
  for (const n of doc.nodes) {
    const h = have.get(n.id); if (!h) { out.push({ op: 'add', kind: 'node', id: n.id, value: n }); continue; }
    const value = {}; if (n.type !== 'group') for (const k of GEO) if ((h[k] ?? null) !== (n[k] ?? null)) value[k] = n[k];
    for (const k of Object.keys(n.data)) if (!same(h.data?.[k], n.data[k])) value['data.' + k] = n.data[k];
    if (n.style && h.style?.fill !== n.style.fill) value['style.fill'] = n.style.fill;
    if (Object.keys(value).length) out.push({ op: 'set', kind: 'node', id: n.id, value });
  }
  for (const e of doc.edges) { const h = wires.get(e.id); if (!h) out.push({ op: 'add', kind: 'edge', id: e.id, value: e }); else if (h.color !== e.color || h.kind !== e.kind) out.push({ op: 'set', kind: 'edge', id: e.id, value: { color: e.color, kind: e.kind } }); }
  return out;
}

// ---------- 畫布上的動作 → 流程 ----------
/** 說明 names：畫布暫時給的代號 → 流程裡的代號；said：要告訴使用者的話（有些動作做不到） */
export function fromPatches(flow, patches, { after = null } = {}) {
  const names = new Map(), said = [], adds = patches.filter((p) => p.op === 'add' && p.kind === 'node'), dels = new Set(patches.filter((p) => p.op === 'del' && p.kind === 'node').map((p) => p.id));
  let f = flow;
  if (adds.length) f = addCopies(f, adds, patches.filter((p) => p.op === 'add' && p.kind === 'edge'), names, after);
  for (const p of patches) if (p.op === 'del' && p.kind === 'edge') f = cutLine(f, p.prev, dels, said);
  if (dels.has(TRIGGER)) said.push('觸發器是起點，不能刪除；想換一種，點它一下就能改。');
  if (dels.size) f = drop(f, dels);
  const moves = patches.filter((p) => p.op === 'set' && p.kind === 'node'); if (moves.length) f = place(f, moves);
  for (const p of patches) if (p.op === 'set' && p.kind === 'edge' && (p.value.from || p.value.to)) f = reconnect(f, p, said);
  for (const p of patches) if (p.op === 'add' && p.kind === 'edge' && !names.size) f = join(f, p.value.from, p.value.to, said);
  return { flow: f, names, said };
}
const tryConnect = (f, from, port, to, said) => { const why = whyNot(f, from, port, to); if (why) { if (why !== '已經接好了') said.push(why); return f; } return connect(f, from, port, to); };
const portOf = (f, end) => end.port || (end.node === TRIGGER ? 'out' : nodeOf(f, end.node) ? mainPort(nodeOf(f, end.node)) : 'out');
const join = (f, from, to, said) => (from?.node && to?.node ? tryConnect(f, from.node, portOf(f, from), to.node, said) : f);
function cutLine(f, e, gone, said) {
  if (!e || gone.has(e.from.node) || gone.has(e.to.node) || !nodeOf(f, e.to.node)) return f;
  if (e.from.port === 'body' || e.from.node === TRIGGER) { said.push('沒有接在別人後面的步驟，一律從起點開始。想改順序，把線接到別的步驟就好。'); return f; }
  return disconnect(f, e.from.node, e.from.port, e.to.node);
}
function reconnect(f, p, said) {
  const old = p.prev || {}, from = { ...(old.from || p.value.from), ...p.value.from }, to = { ...(old.to || p.value.to), ...p.value.to }, a = old.from || from, b = old.to || to;
  const cut = a.node && a.node !== TRIGGER && a.port !== 'body' && nodeOf(f, b.node) ? disconnect(f, a.node, a.port, b.node) : f;
  if (!from.node || !to.node) return cut;
  const why = whyNot(cut, from.node, portOf(cut, from), to.node); if (why && why !== '已經接好了') { said.push(why); return f; }
  return why ? cut : connect(cut, from.node, portOf(cut, from), to.node);
}
function drop(f, ids) {
  const next = removeNodes(f, [...ids].filter((id) => nodeOf(f, id))); let out = next;
  if ((f.notes || []).some((t) => ids.has(t.id))) out = { ...out, notes: f.notes.filter((t) => !ids.has(t.id)) };
  if ((f.groups || []).some((g) => ids.has(g.id))) out = { ...out, groups: f.groups.filter((g) => !ids.has(g.id)) };
  return tidyGroups(out);
}
// 剩一個人的群組就解散
function tidyGroups(f) {
  if (!f.groups?.length) return f;
  const count = (id) => f.nodes.filter((n) => n.group === id).length + (f.notes || []).filter((n) => n.group === id).length + (f.trigger.group === id ? 1 : 0), keep = f.groups.filter((g) => count(g.id) > 1);
  return keep.length === f.groups.length ? f : { ...f, groups: keep };
}

// 貼上與原地複製：給新的代號，裡面互相用到的變數一起改；最前面的步驟接回原本的前一步，找不到就接在選到的後面
function addCopies(flow, adds, lines, names, after) {
  const steps = adds.filter((p) => p.value.data?.step), renamed = new Map(); let f = flow;
  for (const p of steps) { const { step } = p.value.data, id = freeId({ nodes: [...f.nodes, ...[...names.values()].map((x) => ({ id: x }))] }, step.type); names.set(p.id, id); renamed.set(step.id, id); }
  const made = steps.map((p) => {
    const { step, from } = p.value.data, parent = p.value.parentId ? names.get(p.value.parentId) || p.value.parentId : null, mine = !from || from === flow.id;
    const inside = lines.filter((l) => l.value.to?.node === p.id && names.has(l.value.from?.node) && l.value.from.port !== 'body').map((l) => depStr(names.get(l.value.from.node), l.value.from.port));
    const before = mine ? step.dependsOn.filter((d) => { const a = nodeOf(flow, parseDep(d).id); return a && !renamed.has(a.id) && (a.parent || null) === parent; }) : [];
    const last = !inside.length && !before.length && after && nodeOf(flow, after) && (nodeOf(flow, after).parent || null) === parent && !lines.some((l) => l.value.to?.node === p.id) ? [depStr(after, mainPort(nodeOf(flow, after)))] : [];
    return rewriteRefs({ ...structuredClone(step), id: names.get(p.id), parent, x: round(p.value.x), y: round(p.value.y), group: p.value.groupId || undefined, dependsOn: inside.length ? inside : before.length ? before : last }, renamed);
  });
  if (made.length) f = { ...f, nodes: [...f.nodes, ...made] };
  const notes = adds.filter((p) => p.value.type === 'sticky').map((p) => ({ id: p.id, x: round(p.value.x), y: round(p.value.y), w: round(p.value.w), h: round(p.value.h), text: p.value.data?.text || '', fill: p.value.style?.fill || undefined, group: p.value.groupId || undefined }));
  if (notes.length) f = { ...f, notes: [...(f.notes || []), ...notes] };
  const groups = adds.filter((p) => p.value.type === 'group').map((p) => ({ id: p.id, name: p.value.data?.text || '' }));
  return groups.length ? { ...f, groups: [...(f.groups || []), ...groups] } : f;
}

function place(flow, moves) {
  const of = new Map(); for (const p of moves) of.set(p.id, { ...of.get(p.id), ...p.value });
  let f = flow; const t = of.get(TRIGGER);
  if (t) f = { ...f, trigger: { ...f.trigger, ...xy(t, f.trigger), ...('groupId' in t ? { group: t.groupId || undefined } : null) } };
  if (f.nodes.some((n) => of.has(n.id))) f = { ...f, nodes: f.nodes.map((n) => { const v = of.get(n.id); return v ? { ...n, ...xy(v, n), ...('groupId' in v ? { group: v.groupId || undefined } : null) } : n; }) };
  if ((f.notes || []).some((n) => of.has(n.id))) f = { ...f, notes: f.notes.map((n) => { const v = of.get(n.id); return v ? { ...n, ...xy(v, n), ...('w' in v ? { w: round(v.w) } : null), ...('h' in v ? { h: round(v.h) } : null), ...('data.text' in v ? { text: v['data.text'] } : null), ...('style.fill' in v ? { fill: v['style.fill'] } : null), ...('groupId' in v ? { group: v.groupId || undefined } : null) } : n; }) };
  const homes = new Map(); for (const [id, v] of of) { const n = nodeOf(f, id); if (n && 'parentId' in v && (v.parentId || null) !== (n.parent || null)) homes.set(v.parentId || null, [...(homes.get(v.parentId || null) || []), id]); }
  for (const [home, ids] of homes) f = moveHome(f, ids, home);
  return f;
}
const xy = (v, n) => ({ x: 'x' in v ? round(v.x) : n.x, y: 'y' in v ? round(v.y) : n.y });

/** 搬進或搬出迴圈：跨過框的線拆開、原本的前後接起來，再接到新家最後一步的後面 */
export function moveHome(flow, ids, home) {
  const set = new Set(ids), left = nodeOf(flow, ids[0])?.parent || null, inside = (d) => set.has(parseDep(d).id);
  if (home && (set.has(home) || ids.some((id) => downUnder(flow, id, home)))) return flow;
  const via = (d, seen = new Set()) => { const { id } = parseDep(d); if (!set.has(id)) return [d]; if (seen.has(id)) return []; seen.add(id); return nodeOf(flow, id).dependsOn.flatMap((x) => via(x, seen)); };
  const stay = flow.nodes.filter((n) => !set.has(n.id) && (n.parent || null) === home), tail = home ? lastStep(flow, stay, order(flow, home).filter((id) => !set.has(id))) : left && !set.has(left) ? nodeOf(flow, left) : null, link = tail ? [depStr(tail.id, mainPort(tail))] : [];
  return { ...flow, nodes: flow.nodes.map((n) => { if (set.has(n.id)) { const own = n.dependsOn.filter(inside); return { ...n, parent: home, dependsOn: own.length ? own : link }; } return n.dependsOn.some(inside) ? { ...n, dependsOn: [...new Set(n.dependsOn.flatMap((d) => via(d)))] } : n; }) };
}
const downUnder = (flow, id, home) => { for (let p = nodeOf(flow, home); p; p = p.parent && nodeOf(flow, p.parent)) if (p.id === id) return true; return false; };
const lastStep = (flow, list, seq) => { const used = new Set(list.flatMap((n) => n.dependsOn.map((d) => parseDep(d).id))), ends = seq.filter((id) => !used.has(id)); return nodeOf(flow, ends.at(-1)); };
/** 某一層的最後一步（沒有人接在後面的） */
export const tailOf = (flow, home = null) => lastStep(flow, flow.nodes.filter((n) => (n.parent || null) === home), [...order(flow, home)]);

// ---------- 擺位置 ----------
const shift = (flow, ids, dx, dy) => { const set = new Set(ids); return { ...flow, nodes: flow.nodes.map((n) => (set.has(n.id) && n.x != null ? { ...n, x: n.x + dx, y: n.y + dy } : n)) }; };
const withKids = (flow, id) => { const out = [id]; for (const n of flow.nodes) if (n.parent === id) out.push(...withKids(flow, n.id)); return out; };
/** 自動排列，起點留在原地 */
export function arranged(flow) {
  const l = layout(flow); if (flow.trigger.x == null) return l;
  const dx = flow.trigger.x - l.trigger.x, dy = flow.trigger.y - l.trigger.y; return { ...l, trigger: { ...l.trigger, x: flow.trigger.x, y: flow.trigger.y }, nodes: l.nodes.map((n) => ({ ...n, x: n.x + dx, y: n.y + dy })) };
}
/** 現在的位置就是自動排列的結果（使用者沒有自己搬過） */
export function isNeat(flow) {
  if (needsLayout(flow)) return false; const l = arranged(flow);
  return l.nodes.every((n, i) => Math.abs(n.x - flow.nodes[i].x) < 1.5 && Math.abs(n.y - flow.nodes[i].y) < 1.5);
}
const shape = (f) => f.nodes.map((n) => `${n.id}<${n.parent || ''}<${n.dependsOn}<${nodeH(n)}`).join('|');
export function settle(before, after) {
  if (after.nodes === before?.nodes && after.trigger === before?.trigger) return after;
  if (before && !needsLayout(after) && shape(before) === shape(after)) return after;                          // 只是改設定或搬位置，不動版面
  if (!before || !before.nodes.length || isNeat(before)) return keep(arranged(after), after);
  let f = after; const fresh = f.nodes.filter((n) => n.x == null || n.y == null).map((n) => n.id); if (fresh.length > Math.max(3, f.nodes.length / 2)) return keep(arranged(after), after);
  const seq = [...order(f, null)], deepSeq = seq.flatMap(function go(id) { return [id, ...[...order(f, id)].flatMap(go)]; });
  for (const id of deepSeq) if (fresh.includes(id)) f = seat(f, id);
  for (const n of f.nodes) if (fresh.includes(n.id) || (isContainer(n) && grew(before, f, n.id))) f = makeRoom(f, n.id);
  return f;
}
// 排完位置沒變的節點沿用原本那一份，畫面不用重畫
const keep = (f, from) => ({ ...f, nodes: f.nodes.map((n, i) => { const o = from.nodes[i]; return o && o.id === n.id && o.x === n.x && o.y === n.y ? o : n; }) });
const grew = (a, b, id) => { const x = nodeOf(a, id), y = nodeOf(b, id); return !x || boxOf(a, x).w !== boxOf(b, y).w || boxOf(a, x).h !== boxOf(b, y).h; };
// 新節點坐在前一步的右邊；那裡有人就往下找
function seat(flow, id) {
  const n = nodeOf(flow, id), dep = n.dependsOn.map(parseDep)[0], prev = dep ? nodeOf(flow, dep.id) : n.parent ? null : TRIGGER, home = n.parent && nodeOf(flow, n.parent); let x, y;
  if (prev) { const b = boxOf(flow, prev), outs = outsOf(prev), i = dep ? Math.max(0, outs.findIndex((p) => p.id === dep.port)) : 0; x = b.x + b.w + GAP_X; y = b.y + axisOf(flow, prev) - nodeH(n) / 2 + (outs.length > 1 ? (i - (outs.length - 1) / 2) * (NODE_H + GAP_Y) : 0); } else { x = (home?.x || 0) + LOOP_PAD.x; y = (home?.y || 0) + LOOP_PAD.top; }
  const down = new Set(downstream(flow, id)), others = flow.nodes.filter((o) => o.id !== id && o.x != null && (o.parent || null) === (n.parent || null) && !down.has(o.id)).map((o) => boxOf(flow, o));
  const w = isContainer(n) ? NODE_W + LOOP_PAD.x * 2 : NODE_W, h = isContainer(n) ? LOOP_PAD.top + NODE_H + LOOP_PAD.bottom : nodeH(n), hit = () => others.find((o) => x < o.x + o.w + 12 && x + w + 12 > o.x && y < o.y + o.h + 12 && y + h + 12 > o.y);
  for (let o = hit(), k = 0; o && k < 40; o = hit(), k++) y = o.y + o.h + GAP_Y;
  return setNode(flow, id, { x: round(x), y: round(y) });
}
// 後面的步驟離太近就整串往右讓；旁邊那條路被蓋到就往下讓；裡面變大時，外面的框也要讓
export function makeRoom(flow, id) {
  const n = nodeOf(flow, id); if (!n) return flow;
  const b = boxOf(flow, n), down = new Set(downstream(flow, id)), mates = flow.nodes.filter((x) => x.id !== id && x.x != null && (x.parent || null) === (n.parent || null)), all = (f, list) => list.flatMap((x) => withKids(f, x.id));
  const level = (x) => { const a = boxOf(flow, x); return a.y < b.y + b.h + GAP_Y / 2 && a.y + a.h + GAP_Y / 2 > b.y && a.x + a.w > b.x; };
  let f = flow; const heirs = new Set(edgesOf(flow).filter((e) => e.from === id && e.port !== 'error').map((e) => e.to)), near = mates.filter((x) => down.has(x.id) && (level(x) || (heirs.has(x.id) && x.x < b.x + b.w))).map((x) => x.x), from = Math.min(...near), dx = near.length ? b.x + b.w + GAP_X - from : 0;
  if (dx > 0) f = shift(f, all(f, mates.filter((x) => down.has(x.id) && x.x >= from)), dx, 0);
  const cover = mates.filter((x) => !down.has(x.id)).map((x) => boxOf(f, nodeOf(f, x.id))).filter((a) => a.x < b.x + b.w && a.x + a.w > b.x && a.y >= b.y && a.y < b.y + b.h), top = Math.min(...cover.map((a) => a.y));
  if (cover.length) f = shift(f, all(f, mates.filter((x) => !down.has(x.id) && nodeOf(f, x.id).y >= top)), 0, b.y + b.h + GAP_Y - top);
  return n.parent ? makeRoom(f, n.parent) : f;
}
/** 進場時補齊位置 */
export const seated = (flow) => (needsLayout(flow) ? keep(arranged(flow), flow) : flow);

/** 和前一步對調：兩步之間只有一條線時才行 */
export function canSwap(flow, id) { const n = flow.nodes.find((x) => x.id === id); if (!n || n.dependsOn.length !== 1) return null; const p = parseDep(n.dependsOn[0]).id, prev = flow.nodes.find((x) => x.id === p); return prev && portsOf(prev).length === 1 && portsOf(n).length === 1 && flow.nodes.filter((x) => x.dependsOn.some((d) => parseDep(d).id === p)).length === 1 ? p : null; }
export function swapUp(flow, id) {
  const p = canSwap(flow, id); if (!p) return flow; const n = flow.nodes.find((x) => x.id === id), prev = flow.nodes.find((x) => x.id === p), was = depStr(id, mainPort(n)), now = depStr(p, mainPort(prev));
  return { ...flow, nodes: flow.nodes.map((x) => (x.id === id ? { ...x, x: prev.x, y: prev.y, dependsOn: prev.dependsOn } : x.id === p ? { ...x, x: n.x, y: n.y, dependsOn: [was] } : x.dependsOn.some((d) => parseDep(d).id === id) ? { ...x, dependsOn: x.dependsOn.map((d) => (parseDep(d).id === id ? (parseDep(d).port === 'error' ? depStr(p, 'error') : now) : d)) } : x)) };
}
