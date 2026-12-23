// 畫布文件的小工具（純函式）：比對差異、排順序、找字。
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const SPLIT = new Set(['data', 'style']);

function changes(a, b) {
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (k === 'id' || same(a[k], b[k])) continue;
    if (SPLIT.has(k)) { const x = a[k] || {}, y = b[k] || {}; for (const f of new Set([...Object.keys(x), ...Object.keys(y)])) if (!same(x[f], y[f])) out[`${k}.${f}`] = y[f] ?? null; } else out[k] = b[k] ?? null;
  }
  return out;
}
/** 從 a 變成 b 要做哪些改動。別的視窗、芝芝改了同一張畫布時，只把差異套進來，這裡還沒存的不會不見 */
export function diffDocs(a, b) {
  const out = [];
  for (const [kind, list] of [['node', 'nodes'], ['edge', 'edges']]) {
    const was = new Map((a?.[list] || []).map((x) => [x.id, x])), now = new Map((b?.[list] || []).map((x) => [x.id, x]));
    for (const id of was.keys()) if (!now.has(id)) out.push({ op: 'del', kind, id });
    for (const [id, x] of now) { const o = was.get(id); if (!o) out.push({ op: 'add', kind, id, value: x }); else if (o !== x) { const value = changes(o, x); if (Object.keys(value).length) out.push({ op: 'set', kind, id, value }); } }
  }
  return out;
}
/** 套用別處來的改動之前，先對照這裡現在有的：已經有的不重複新增，不見的不去改 */
export function fitPatches(patches, { node, edge }) {
  return patches.flatMap((p) => { const o = (p.kind === 'node' ? node : edge)(p.id); if (p.op === 'add') { if (!o) return [p]; const value = changes(o, p.value); return Object.keys(value).length ? [{ op: 'set', kind: p.kind, id: p.id, value }] : []; } return o ? [p] : []; });
}

/** 由上到下一列一列、列裡由左到右。分鏡編號、簡報頁序、報讀都照這個 */
export function readingOrder(nodes) {
  const rows = [];
  for (const n of [...nodes].sort((a, b) => a.y - b.y || a.x - b.x)) { const mid = n.y + n.h / 2, row = rows.find((r) => mid > r.top && mid < r.bottom); if (row) row.list.push(n); else rows.push({ top: n.y, bottom: n.y + n.h, list: [n] }); }
  return rows.flatMap((r) => r.list.sort((a, b) => a.x - b.x));
}
export const shotNumbers = (doc) => new Map(readingOrder(doc.nodes.filter((n) => n.type === 'shot' && !n.hidden)).map((n, i) => [n.id, i + 1]));
export const framesOf = (doc) => readingOrder(doc.nodes.filter((n) => n.type === 'frame' && !n.hidden && !n.parentId));

/** 一個物件上看得到、找得到的字 */
export function wordsOf(n) { const d = n.data || {}; return [d.text, d.title, d.alt, d.code, d.url, d.name, ...(d.rows || []).flat()].filter((v) => typeof v === 'string' && v.trim()).join('\n'); }
export const docText = (doc) => [...(doc?.nodes || []).map(wordsOf), ...(doc?.edges || []).map((e) => e.label)].filter(Boolean).join('\n');
/** 每一層由上（最前面）到下；底下的跟在後面，depth 給縮排用 */
export function layersOf(doc) {
  const kids = new Map(), ids = new Set(doc.nodes.map((n) => n.id));
  for (const n of doc.nodes) { const up = ids.has(n.groupId) ? n.groupId : ids.has(n.parentId) ? n.parentId : null; if (!kids.has(up)) kids.set(up, []); kids.get(up).push(n); }
  const walk = (up, depth) => (kids.get(up) || []).slice().sort((a, b) => (b.z || 0) - (a.z || 0)).flatMap((n) => [{ n, depth, kids: kids.get(n.id)?.length || 0 }, ...walk(n.id, depth + 1)]);
  return walk(null, 0);
}
/** 一個外框（或群組）底下的全部，連線只留兩端都在裡面的 */
export function subtree(doc, id) {
  const keep = new Set([id]); let grew = true;
  while (grew) { grew = false; for (const n of doc.nodes) if (!keep.has(n.id) && (keep.has(n.parentId) || keep.has(n.groupId))) { keep.add(n.id); grew = true; } }
  return { nodes: doc.nodes.filter((n) => keep.has(n.id)), edges: doc.edges.filter((e) => (!e.from.node || keep.has(e.from.node)) && (!e.to.node || keep.has(e.to.node)) && (e.from.node || e.to.node)) };
}
