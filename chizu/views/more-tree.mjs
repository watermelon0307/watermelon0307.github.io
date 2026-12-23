// 母項與子項：樹狀、甘特圖、心智圖共用。純函式。
/** 哪一欄是「母項」：指到自己這份資料、只能選一個的關聯欄位 */
export function parentField(source, view) {
  const own = (f) => f.type === 'relation' && f.relation?.many === false && (f.relation.collectionId ? f.relation.collectionId === source.id : f.relation.kind === source.kind);
  const chosen = view?.opts?.parent && source.field(view.opts.parent); if (chosen && own(chosen)) return chosen;
  const list = source.fields.filter(own); return list.find((f) => f.id === 'parent' || /母|父|上層|上一層|上級|屬於|parent/i.test(f.name)) || list[0] || null;
}
export const parentOf = (source, item, field) => (field ? [].concat(source.get(item, field.id) || [])[0] || null : null);

/** { roots, by }。節點 { id, item, kids, up, depth }。母項不在清單裡（被篩掉）就升到最上層；互相指來指去的從中間斷開 */
export function buildTree(source, items, field) {
  const by = new Map(items.map((item) => [item.id, { id: item.id, item, kids: [], up: null, depth: 0 }])), roots = [];
  const loops = (node, up) => { for (let n = up; n; n = n.up) if (n === node) return true; return false; };
  for (const node of by.values()) { const up = by.get(parentOf(source, node.item, field)); if (up && !loops(node, up)) { node.up = up; up.kids.push(node); } else roots.push(node); }
  (function deep(list, depth) { for (const n of list) { n.depth = depth; deep(n.kids, depth + 1); } })(roots, 0);
  return { roots, by };
}
/** 展開的那幾列，由上到下 */
export function rowsOf(roots, folded = new Set()) {
  const out = []; (function go(list) { for (const n of list) { out.push(n); if (!folded.has(n.id)) go(n.kids); } })(roots); return out;
}
export function under(node) { const out = []; (function go(list) { for (const n of list) { out.push(n.id); go(n.kids); } })(node?.kids || []); return out; }

/**
 * 拖到第 index 列前面、想要第 want 層，實際會落在哪裡。rows 是拿掉被拖的那一串之後的列。
 * 回傳 { depth, parent, after, before }：parent 是新母項的 id（null＝最上層），after／before 是放在哪個兄弟旁邊
 */
export function dropSpot(rows, index, want) {
  const prev = rows[index - 1], next = rows[index], depth = Math.max(next?.depth ?? 0, Math.min(prev ? prev.depth + 1 : 0, Math.max(0, want)));
  let up = null, after = null;
  for (let i = index - 1; i >= 0; i--) { if (!after && rows[i].depth === depth) after = rows[i].id; if (rows[i].depth < depth) { up = rows[i]; break; } if (rows[i].depth === depth && depth === 0) break; }
  const mate = !after && next && next.depth === depth ? next.id : null;
  return { depth, parent: up?.id || null, after, before: mate };
}

/** 做完幾成：有子項看子項，沒有就看自己。done(item) → true／false */
export function rolled(node, done) {
  const leaves = []; (function go(n) { if (n.kids.length) n.kids.forEach(go); else leaves.push(n); })(node);
  return leaves.length ? leaves.filter((n) => done(n.item)).length / leaves.length : 0;
}

// ---------- 心智圖改了什麼 ----------
/**
 * 比較改之前和改之後的兩棵樹（{ id, text, children }），列出要對資料做的事：
 * [{ op:'add', id, text, parent, after }, { op:'text', id, text }, { op:'move', id, parent, after }, { op:'del', id }]
 * 還沒打字的新節點先不算；名稱被清空的也不改，免得按錯一下就丟了名字。
 */
export function treeDiff(before, after) {
  const read = (root) => { const m = new Map(); (function go(n, parent, prev) { m.set(n.id, { id: n.id, text: (n.text || '').trim(), parent, after: prev }); let last = null; for (const k of n.children || []) { go(k, n.id, last); last = k.id; } })(root, null, null); return m; };
  const old = read(before), now = read(after), out = [];
  for (const n of now.values()) {
    const o = old.get(n.id);
    if (!o) { if (n.text) out.push({ op: 'add', ...n }); continue; }
    if (n.text && n.text !== o.text) out.push({ op: 'text', id: n.id, text: n.text });
    if (n.parent !== o.parent) out.push({ op: 'move', id: n.id, parent: n.parent, after: n.after });
  }
  // 同一層換位置：只記真的往前後跳過別人的那一個，不把整排都算成動過
  const moved = new Set(out.map((x) => x.id)), kids = (m) => { const g = new Map(); for (const n of m.values()) if (n.parent !== null) (g.get(n.parent) || g.set(n.parent, []).get(n.parent)).push(n.id); return g; };
  const was = kids(old);
  for (const [parent, list] of kids(now)) { const same = list.filter((id) => !moved.has(id) && old.has(id)), from = (was.get(parent) || []).filter((id) => same.includes(id)); const odd = oneMoved(from, same); if (odd) out.push({ op: 'move', id: odd, parent, after: now.get(odd).after }); }
  for (const id of old.keys()) if (!now.has(id)) out.push({ op: 'del', id });
  return out;
}
/** 兩個排法差在哪一個被搬走了（一次只會搬一個） */
function oneMoved(a, b) { if (a.length !== b.length || a.join() === b.join()) return null; return b.find((id) => a.filter((x) => x !== id).join() === b.filter((x) => x !== id).join()) || null; }
