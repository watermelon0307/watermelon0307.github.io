// 畫面上的字 ↔「這一章的第幾個字」。注音（rt、rp）不算字，才會和 pack.mjs 的 textOf 對得起來。
const skip = (n) => { const p = n.parentNode?.nodeName; return p === 'RT' || p === 'RP'; };

export function mapText(root) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [], starts = []; let at = 0, text = '';
  while (walk.nextNode()) { const n = walk.currentNode; if (skip(n) || !n.data) continue; nodes.push(n); starts.push(at); at += n.data.length; text += n.data; }
  return { root, nodes, starts, length: at, text };
}
/** 第 o 個字在哪個文字節點（二分搜尋） */
export function nodeAt(map, o) { let a = 0, b = map.nodes.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (map.starts[m] <= o) a = m; else b = m - 1; } return a; }

/** 反過來：選取範圍的端點 → 第幾個字。端點可能落在元素上（例如選到整段），往後找第一個字 */
export function offsetOf(map, node, off) {
  if (node?.nodeType === 3) { const i = map.nodes.indexOf(node); if (i >= 0) return map.starts[i] + off; }
  const spot = document.createRange(); try { spot.setStart(node, off); } catch { return 0; }
  let a = 0, b = map.nodes.length; while (a < b) { const m = (a + b) >> 1; if (spot.comparePoint(map.nodes[m], 0) < 0) a = m + 1; else b = m; }
  return a < map.nodes.length ? map.starts[a] : map.length;
}
export function rangeOf(map, from, to) {
  const r = document.createRange(), i = nodeAt(map, from), k = nodeAt(map, Math.max(from, to - 1));
  r.setStart(map.nodes[i], Math.min(from - map.starts[i], map.nodes[i].data.length)); r.setEnd(map.nodes[k], Math.min(to - map.starts[k], map.nodes[k].data.length)); return r;
}
/** 一個字的位置。排版收掉的空白沒有位置，就看後面的字，再沒有就看前面 */
export function charRect(map, o) {
  const r = document.createRange(); if (!map.nodes.length) return null;
  const look = (at) => { const i = nodeAt(map, at), n = map.nodes[i], k = at - map.starts[i]; if (k < 0 || k >= n.data.length || /\s/.test(n.data[k])) return null; r.setStart(n, k); r.setEnd(n, k + 1); return r.getClientRects()[0] || null; };
  for (let d = 0; d < 400 && o + d < map.length; d++) { const b = look(o + d); if (b) return b; }
  for (let d = 1; d < 400 && o - d >= 0; d++) { const b = look(o - d); if (b) return b; }
  return null;
}
/** 一段字在畫面上的色塊。一個文字節點一個文字節點量：整段一起量會多出段落本身的大方塊 */
export function rectsOf(map, from, to) {
  const out = [], r = document.createRange(); if (!(to > from) || !map.nodes.length) return out;
  for (let i = nodeAt(map, from); i < map.nodes.length && map.starts[i] < to; i++) {
    const n = map.nodes[i], a = Math.max(0, from - map.starts[i]), b = Math.min(n.data.length, to - map.starts[i]); if (b <= a || !n.data.slice(a, b).trim()) continue;
    r.setStart(n, a); r.setEnd(n, b); for (const x of r.getClientRects()) if (x.width > .5 && x.height > .5) out.push(x);
  }
  return joinRects(out);
}
// 同一行裡被粗體、注音切開的幾塊接成一塊，顏色才不會疊深
export function joinRects(list) {
  const out = [];
  for (const x of list) {
    const p = out.at(-1), row = p && Math.abs(x.top - p.top) < 3 && Math.abs(x.bottom - p.bottom) < 3 && x.left - p.right < 3 && x.left >= p.left - 1, col = p && !row && Math.abs(x.left - p.left) < 3 && Math.abs(x.right - p.right) < 3 && x.top - p.bottom < 3 && x.top >= p.top - 1;
    if (row) p.right = Math.max(p.right, x.right); else if (col) p.bottom = Math.max(p.bottom, x.bottom); else out.push({ left: x.left, top: x.top, right: x.right, bottom: x.bottom });
  }
  return out;
}
/** 畫面上一點是第幾個字；不在字上回 -1 */
export function offsetAtPoint(map, x, y) {
  const p = document.caretPositionFromPoint?.(x, y), r = p ? { n: p.offsetNode, o: p.offset } : (() => { const c = document.caretRangeFromPoint?.(x, y); return c ? { n: c.startContainer, o: c.startOffset } : null; })();
  if (!r || r.n.nodeType !== 3) return -1; const i = map.nodes.indexOf(r.n); return i < 0 ? -1 : map.starts[i] + r.o;
}
