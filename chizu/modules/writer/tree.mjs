// 大綱的樹：卷 → 章 → 場景。純函式，輸入輸出都是 [{ id, type, parentId, order }]，拖曳、上移下移都回傳要改的那幾筆。
const RANK = { volume: 0, chapter: 1, scene: 2 };
export const isInside = (child, parent) => RANK[child] > RANK[parent] && !(child === 'scene' && parent === 'volume');
const byOrder = (a, b) => (a.order || 0) - (b.order || 0) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || (a.id < b.id ? -1 : 1);

export function childrenOf(parts, parentId) { return parts.filter((p) => (p.parentId || null) === (parentId || null)).sort(byOrder); }
/** 攤平成畫面上的順序：[{ part, depth, no, kids }]。no 是同一種裡的第幾個；上層不見了的（被刪掉）放到最外面，不會消失 */
export function flat(parts, { shut } = {}) {
  const ids = new Set(parts.map((p) => p.id)), kids = new Map(), out = [], no = { volume: 0, chapter: 0 };
  for (const p of parts) { const at = p.parentId && ids.has(p.parentId) ? p.parentId : null; if (!kids.has(at)) kids.set(at, []); kids.get(at).push(p); }
  for (const list of kids.values()) list.sort(byOrder);
  const visit = (list, depth, hidden) => (list || []).forEach((p, i) => {
    const under = kids.get(p.id) || [], n = p.type === 'scene' ? i + 1 : ++no[p.type];
    if (!hidden) out.push({ part: p, depth, no: n, kids: under.length });
    visit(under, depth + 1, hidden || shut?.has(p.id));
  });
  visit(kids.get(null), 0, false);
  return out;
}
/** 這個節點底下的全部（含自己） */
export function under(parts, id) {
  const out = [id];
  for (let i = 0; i < out.length; i++) for (const p of parts) if (p.parentId === out[i] && !out.includes(p.id)) out.push(p.id);
  return out;
}
const reorder = (list, parentId) => list.map((p, order) => ({ id: p.id, parentId: parentId || null, order })).filter((x, i) => (list[i].parentId || null) !== x.parentId || list[i].order !== x.order);
/** 放到某個上層的第 index 個（index 不算自己）。回傳要改的那幾筆，沒有變就是空的 */
export function place(parts, id, parentId, index = Infinity) {
  const me = parts.find((p) => p.id === id); if (!me || under(parts, id).includes(parentId)) return [];
  const list = childrenOf(parts, parentId).filter((p) => p.id !== id); list.splice(Math.max(0, Math.min(index, list.length)), 0, me);
  return reorder(list, parentId);
}
/** 拖曳：rows 是畫面上的順序（flat 的結果），把 id 放到「拿掉自己之後」的第 index 列前面 */
export function dropAt(parts, rows, id, index) {
  const me = parts.find((p) => p.id === id), mine = new Set(under(parts, id)); if (!me) return [];
  const rest = rows.map((r) => r.part).filter((p) => p.id !== id), before = rest.slice(0, index).filter((p) => !mine.has(p.id)), prev = before[before.length - 1];
  const after = (parentId, sibling) => { const list = childrenOf(parts, parentId).filter((p) => p.id !== id); return place(parts, id, parentId, sibling ? list.findIndex((p) => p.id === sibling.id) + 1 : 0); };
  const up = (p, type) => { for (let x = p; x; x = parts.find((q) => q.id === x.parentId)) if (x.type === type) return x; return null; };
  if (!prev) return me.type === 'scene' ? [] : after(null, null);
  if (me.type === 'volume') { let top = prev; while (top.parentId && parts.some((p) => p.id === top.parentId)) top = parts.find((p) => p.id === top.parentId); return after(null, top); }
  if (me.type === 'chapter') { const v = up(prev, 'volume'), c = up(prev, 'chapter'); return after(v?.id || null, c || null); }
  const c = up(prev, 'chapter'); return c ? after(c.id, prev.type === 'scene' ? prev : null) : [];
}
/** 上移、下移：在同一層裡換位子；到頭了就搬進隔壁的卷（場景搬進隔壁的章） */
export function nudge(parts, id, dir) {
  const me = parts.find((p) => p.id === id); if (!me) return [];
  const list = childrenOf(parts, me.parentId), i = list.findIndex((p) => p.id === id), to = i + dir;
  if (to >= 0 && to < list.length) return place(parts, id, me.parentId, to);
  if (!me.parentId) return [];
  const type = parts.find((p) => p.id === me.parentId)?.type, homes = flat(parts).map((r) => r.part).filter((p) => p.type === type), next = homes[homes.findIndex((p) => p.id === me.parentId) + dir];
  return next ? place(parts, id, next.id, dir > 0 ? 0 : Infinity) : [];
}
