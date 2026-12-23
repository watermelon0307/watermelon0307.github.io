// 心智圖的編輯動作。全部是純函式：不改原本的樹，回傳新的樹；做不到就原樣回傳（用 === 就知道有沒有變）。
//   find(root, id) → { node, parent, index, depth } | null　　walk(root, fn(node, parent, depth))　　count(root)
//   update(root, id, 欄位)　addChild(root, parentId, node, index?)　addSibling(root, id, node, 'after'|'before')　remove(root, id)
//   move(root, id, parentId, index, { side? })　indent／outdent(root, id)　shiftBy(root, id, ±1)　fold(root, id, 要不要收)　foldTo(root, 層數)
//   newNode(文字, 欄位)　contains(node, id)　nextAfterRemove(root, id)　plain(文字) 去掉行內記號，畫面上顯示用
export function newNode(text = '', more = {}) { return { id: newId(), text, children: [], ...more }; }
function newId() { const b = crypto.getRandomValues(new Uint8Array(8)); return 'm' + Array.from(b, (v) => (v % 36).toString(36)).join(''); }

export function walk(root, fn, parent = null, depth = 0) { fn(root, parent, depth); for (const k of root.children || []) walk(k, fn, root, depth + 1); }
export function count(root) { let n = 0; walk(root, () => n++); return n; }
export function find(root, id) {
  let hit = null; walk(root, (node, parent, depth) => { if (!hit && node.id === id) hit = { node, parent, depth, index: parent ? parent.children.indexOf(node) : 0 }; });
  return hit;
}
export const contains = (node, id) => { let yes = false; walk(node, (n) => { if (n.id === id) yes = true; }); return yes; };

// 只換掉路徑上的節點，其他沿用同一個物件
function edit(node, id, fn) {
  if (node.id === id) return fn(node);
  let changed = false;
  const children = (node.children || []).flatMap((k) => { const next = edit(k, id, fn); if (next !== k) changed = true; return next === null ? [] : [next]; });
  return changed ? { ...node, children } : node;
}
const clean = (node) => { const out = {}; for (const [k, v] of Object.entries(node)) if (v !== undefined && v !== null && v !== '' || k === 'text') out[k] = v; return out; };

export function update(root, id, patch) { return edit(root, id, (n) => (Object.keys(patch).every((k) => (n[k] ?? null) === (patch[k] ?? null)) ? n : clean({ ...n, ...patch }))); }
export function addChild(root, parentId, node, index = Infinity) {
  return edit(root, parentId, (n) => { const list = [...(n.children || [])]; list.splice(Math.max(0, Math.min(list.length, index)), 0, node); return clean({ ...n, collapsed: undefined, children: list }); });
}
export function addSibling(root, id, node, where = 'after') {
  const at = find(root, id); if (!at?.parent) return addChild(root, root.id, node);
  return addChild(root, at.parent.id, at.node.side && !node.side ? { ...node, side: at.node.side } : node, at.index + (where === 'before' ? 0 : 1));
}
export function remove(root, id) { return root.id === id ? root : edit(root, id, () => null); }
// 刪掉之後選誰：下一個 → 上一個 → 父節點
export function nextAfterRemove(root, id) { const at = find(root, id); if (!at?.parent) return root.id; const list = at.parent.children; return (list[at.index + 1] || list[at.index - 1] || at.parent).id; }

// index 是「在現在這棵樹裡」的位置，同一個父節點往後搬會自己修正
export function move(root, id, parentId, index = Infinity, { side } = {}) {
  const at = find(root, id); if (!at?.parent || contains(at.node, parentId) || !find(root, parentId)) return root;
  const same = at.parent.id === parentId, to = Math.min(index === Infinity ? find(root, parentId).node.children.length : index, 1e9), at2 = same && to > at.index ? to - 1 : to;
  const node = clean({ ...at.node, side: parentId === root.id ? side ?? at.node.side : undefined });
  if (same && at2 === at.index && node.side === at.node.side) return root;
  return addChild(remove(root, id), parentId, node, at2);
}
export function indent(root, id) { const at = find(root, id), before = at?.parent?.children[at.index - 1]; return before ? move(root, id, before.id) : root; }
export function outdent(root, id) { const at = find(root, id); if (!at?.parent || at.parent === root) return root; const up = find(root, at.parent.id); return move(root, id, up.parent.id, up.index + 1, { side: up.node.side }); }
export function shiftBy(root, id, step) { const at = find(root, id); if (!at?.parent) return root; const to = at.index + step; return to < 0 || to >= at.parent.children.length ? root : move(root, id, at.parent.id, step > 0 ? to + 1 : to); }

export function fold(root, id, on) { return edit(root, id, (n) => { const want = on ?? !n.collapsed; return !n.children?.length || !!n.collapsed === !!want ? n : clean({ ...n, collapsed: want || undefined }); }); }
// 只展開到第幾層（根是 0）；Infinity 全部展開
export function foldTo(root, level) {
  const go = (n, d) => { const children = (n.children || []).map((k) => go(k, d + 1)), want = d >= level && children.length > 0; return !!n.collapsed === want && children.every((k, i) => k === n.children[i]) ? n : clean({ ...n, children, collapsed: want || undefined }); };
  return go(root, 0);
}

export const plain = (s) => String(s ?? '').replace(/\[\[(?:[^\[\]|]+\|)?([^\[\]]+)\]\]/g, '$1').replace(/\[([^\]]*)\](?:\([^)\s]*\)|\{[^}]*\})/g, '$1').replace(/(\*\*|~~|==)(?=\S)([^\n]*?\S)\1/g, '$2').replace(/`([^`\n]+)`/g, '$1');
