// 一張圖寫成很輕的樹：[標籤, 屬性, 孩子]。同一棵樹可以變成畫面上的節點，也可以變成字串拿去做圖片。
const NS = 'http://www.w3.org/2000/svg';
export function toDOM(t) {
  if (t == null || t === false) return document.createDocumentFragment();
  if (typeof t === 'string') return document.createTextNode(t);
  if (typeof t[0] !== 'string') { const fr = document.createDocumentFragment(); for (const x of t) if (x) fr.append(toDOM(x)); return fr; }
  const el = document.createElementNS(NS, t[0]); if (t[1]) for (const k in t[1]) if (t[1][k] != null && t[1][k] !== false) el.setAttribute(k, t[1][k]);
  if (t[2] != null) for (const x of Array.isArray(t[2]) && typeof t[2][0] !== 'string' ? t[2] : [t[2]]) if (x) el.append(toDOM(x));
  return el;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function toText(t) {
  if (t == null || t === false) return '';
  if (typeof t === 'string') return esc(t);
  if (typeof t[0] !== 'string') return t.map(toText).join('');
  let a = ''; if (t[1]) for (const k in t[1]) if (t[1][k] != null && t[1][k] !== false) a += ' ' + k + '="' + esc(t[1][k]) + '"';
  return '<' + t[0] + a + '>' + (t[2] == null ? '' : Array.isArray(t[2]) && typeof t[2][0] !== 'string' ? t[2].map(toText).join('') : toText(t[2])) + '</' + t[0] + '>';
}
