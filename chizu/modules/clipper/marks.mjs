// 畫線：記的是「第幾個字到第幾個字」加上那一段字。內容重抓以後字的位置會變，就用那段字找回來。
import { rangeOf, offsetOf } from '../reader/textmap.mjs';

const same = (c) => c.replace(/\s+/g, ' ');
/** 一段話在全文的哪裡 → { from, to } 或 null。空白、換行的差別不管；near：上次的位置，有好幾處一樣時挑最近的 */
export function findQuote(text, quote, near = 0) {
  const q = same(String(quote || '')).trim(); if (!q) return null; let flat = '', pos = [], space = true;
  for (let i = 0; i < text.length; i++) { const w = /\s/.test(text[i]); if (w && space) continue; flat += w ? ' ' : text[i]; pos.push(i); space = w; }
  const scan = (hay, needle) => { let best = -1, i = hay.indexOf(needle); while (i >= 0) { if (best < 0 || Math.abs(pos[i] - near) < Math.abs(pos[best] - near)) best = i; i = hay.indexOf(needle, i + 1); } return best; };
  let i = scan(flat, q); if (i < 0) i = scan(flat.toLowerCase(), q.toLowerCase());
  if (i >= 0) return { from: pos[i], to: pos[i + q.length - 1] + 1 };
  // 區塊之間的換行，在畫面上是連在一起的：連空白都不看再找一次
  const bare = (s) => { let out = ''; const at = []; for (let k = 0; k < s.length; k++) if (!/\s/.test(s[k])) { out += s[k]; at.push(k); } return { out, at }; }, A = bare(text), Q = bare(q).out; if (Q.length < 4) return null; const k = A.out.indexOf(Q); return k < 0 ? null : { from: A.at[k], to: A.at[k + Q.length - 1] + 1 };
}
/** 這一處畫線現在在哪裡 */
export function anchor(text, m) { if (Number.isFinite(m.from) && m.to > m.from && text.slice(m.from, m.to) === m.text) return { from: m.from, to: m.to }; return findQuote(text, m.text, m.from || 0); }

/** 全文的文字節點，跳過翻譯那幾行（那不是原文，不能算進位置裡） */
export function mapArticle(root) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (n) => (n.nodeType === 1 ? (n.hasAttribute('data-tr') || n.nodeName === 'RT' || n.nodeName === 'RP' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP) : n.data ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT)), nodes = [], starts = []; let at = 0, text = '';
  while (walk.nextNode()) { const n = walk.currentNode; nodes.push(n); starts.push(at); at += n.data.length; text += n.data; }
  return { root, nodes, starts, length: at, text };
}
export const clear = (root) => { for (const m of root.querySelectorAll('mark[data-m]')) m.replaceWith(...m.childNodes); root.normalize(); };
/** 把畫線畫上去。文字節點照畫線的邊界切開，重疊的地方後畫的在上面 → 找不到位置的 id */
export function paint(root, marks) {
  clear(root); const map = mapArticle(root), spots = [], lost = []; for (const m of marks) { const at = anchor(map.text, m); if (at) spots.push({ ...at, m }); else lost.push(m.id); } if (!spots.length) return lost;
  map.nodes.forEach((n, i) => {
    const a = map.starts[i], b = a + n.data.length, here = spots.filter((s) => s.from < b && s.to > a); if (!here.length || !n.data.trim()) return;
    const cuts = [...new Set([a, b, ...here.flatMap((s) => [Math.max(a, s.from), Math.min(b, s.to)])])].sort((x, y) => x - y), frag = document.createDocumentFragment();
    for (let k = 0; k + 1 < cuts.length; k++) {
      const piece = n.data.slice(cuts[k] - a, cuts[k + 1] - a), top = here.filter((s) => s.from <= cuts[k] && s.to >= cuts[k + 1]).at(-1); if (!top) { frag.append(piece); continue; }
      const el = document.createElement('mark'); el.dataset.m = top.m.id; el.className = `t-${top.m.color || 'cheese'}${top.m.type === 'underline' ? ' is-u' : ''}${top.m.note ? ' has-note' : ''}`; el.textContent = piece; if (cuts[k] === top.from) { el.tabIndex = 0; el.setAttribute('role', 'button'); el.setAttribute('aria-label', `畫線：${top.m.text.slice(0, 40)}${top.m.note ? '，批註：' + top.m.note.slice(0, 60) : ''}`); } frag.append(el);
    }
    n.replaceWith(frag);
  });
  return lost;
}
/** 選取的範圍 → { from, to, text, rect, sentence }；選到文章外面、選到翻譯都不算 */
export function readSelection(root, sel) {
  const r = sel.getRangeAt(0); if (!root.contains(r.commonAncestorContainer)) return null; const inTr = (n) => (n.nodeType === 1 ? n : n.parentElement)?.closest('[data-tr]'); if (inTr(r.startContainer) || inTr(r.endContainer)) return null;
  const map = mapArticle(root); let from = offsetOf(map, r.startContainer, r.startOffset), to = offsetOf(map, r.endContainer, r.endOffset); while (from < to && /\s/.test(map.text[from])) from++; while (to > from && /\s/.test(map.text[to - 1])) to--; if (to <= from) return null;
  const range = rangeOf(map, from, to), box = range.getBoundingClientRect(), text = map.text.slice(from, to); let a = from, b = to; while (a > 0 && from - a < 200 && !/[。！？!?\n]/.test(map.text[a - 1])) a--; while (b < map.length && b - to < 200 && !/[。！？!?\n]/.test(map.text[b - 1])) b++;
  return { from, to, text, rect: { left: box.left, right: box.right, top: box.top, bottom: box.bottom }, sentence: map.text.slice(a, b).trim() };
}
