// 標籤雲：每個標籤出現幾次、選了幾個之後還剩哪些、改名與合併要寫回什麼。純函式。
export const TAG_TYPES = ['tags', 'multi', 'select', 'status', 'person'];
export const tagField = (source, view) => { const ok = source.fields.filter((f) => TAG_TYPES.includes(f.type) && !f.hidden), id = view?.opts?.tags; return ok.find((f) => f.id === id) || ok.find((f) => f.type === 'tags') || ok.find((f) => f.type === 'multi') || ok[0] || null; };
export const tagsOf = (source, field, item) => [].concat(source.get(item, field.id) ?? []).filter(Boolean);

/** [{ id, name, color, count, all }] 由多到少。count 是同時有 picked 那幾個的筆數 */
export function countTags(source, items, field, picked = []) {
  const all = new Map(), now = new Map(), name = (id) => field.options?.find((o) => o.id === id)?.name ?? (field.type === 'person' ? source.nameOf(id) : null) ?? id;
  for (const o of items) { const list = tagsOf(source, field, o), hit = picked.every((t) => list.includes(t)); for (const t of new Set(list)) { all.set(t, (all.get(t) || 0) + 1); if (hit) now.set(t, (now.get(t) || 0) + 1); } }
  return [...all].map(([id, n]) => ({ id, name: String(name(id)), color: field.options?.find((o) => o.id === id)?.color || null, all: n, count: now.get(id) || 0 })).sort((a, b) => b.all - a.all || a.name.localeCompare(b.name, 'zh-Hant'));
}
/** 字級 1–5：用開根號，不然一個很大的會把其他都壓成一樣小 */
export function sizeOf(n, max, min = 1) { if (max <= min) return 3; return 1 + Math.round((Math.sqrt(n - min + 1) - 1) / (Math.sqrt(max - min + 1) - 1) * 4); }
/** 把 from 換成 to（to 是 null 就拿掉），已經有 to 的不會重複 */
export function swapTag(source, items, field, from, to) {
  return items.filter((o) => tagsOf(source, field, o).includes(from)).map((o) => { const next = [...new Set(tagsOf(source, field, o).flatMap((t) => (t === from ? (to ? [to] : []) : [t])))]; return { id: o.id, field: field.id, value: ['select', 'status'].includes(field.type) ? next[0] ?? null : next }; });
}
