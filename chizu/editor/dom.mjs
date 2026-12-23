// 行內內容 ↔ 畫面：把 content 畫成可以打字的節點、從節點讀回來、游標位置互換。
// 打字時讓瀏覽器自己改節點（輸入法才不會被打斷），改完再讀回來；只有「長相要變」時才重畫。
import { inlineTokens } from '../fmt/blocks.mjs';
import { wikiLabel } from '../fmt/inline.mjs';
import { texToMathML } from '../fmt/tex-out.mjs';
import { runsOf, live, toContent } from './inline.mjs';
import { SPRITE } from '../core/ui/base.mjs';

// 看不見的守位字：不能編輯的小方塊旁邊、剛結束的粗體後面，要有一個地方讓游標停。讀回來時一律拿掉
export const ZW = '\u200B';
const ZWS = /[\u200B\uFEFF]/g;
const el = (tag, cls, attrs) => { const n = document.createElement(tag); if (cls) n.className = cls; for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]); return n; };
const icon = (n) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', `${SPRITE}#${n}`); s.append(u); return s; };
const TAG = { bold: 'strong', italic: 'em', strike: 's', mark: 'mark', underline: 'u', sub: 'sub', sup: 'sup', kbd: 'kbd' };
const MARK = { STRONG: 'bold', B: 'bold', EM: 'italic', I: 'italic', S: 'strike', STRIKE: 'strike', DEL: 'strike', MARK: 'mark', U: 'underline', INS: 'underline', SUB: 'sub', SUP: 'sup', KBD: 'kbd' };

// ── 畫 ──
// look(token) → { icon, title, missing }：連結到的東西長什麼樣（由呼叫端查資料庫）
function atom(k, look) {
  const { from, to, ...keep } = k, s = el('span', 'ed-x ed-x-' + k.t, { contenteditable: 'false', 'data-x': JSON.stringify(keep) });
  if (k.t === 'wiki' || k.t === 'embed') { const i = look?.(k) || {}; s.append(icon(i.icon || 'file-text'), k.alias || (k.block || k.heading ? wikiLabel(k) : i.title || k.target)); if (i.missing) s.classList.add('is-none'); if (i.title) s.title = i.title; }
  else if (k.t === 'math') { s.innerHTML = texToMathML(k.text, { display: !!k.display }); s.title = k.text; }                 // 產生的是自己組的 MathML，原文已跳脫
  else if (k.t === 'footnote') { const p = el('sup'); p.textContent = k.inline ? '註' : k.target; s.append(p); if (k.inline) s.title = k.text; }
  else if (k.t === 'blockref') { s.append(icon('corner-down-right'), look?.(k)?.title || '引用的段落'); }
  else if (k.t === 'image') { const g = el('img', '', { src: k.src, alt: k.text || '', loading: 'lazy' }); if (k.w) g.width = k.w; s.append(g); }
  else { s.append(icon('message-square')); s.title = '註解：' + String(k.raw || '').replace(/^<!--|-->$|%%/g, '').trim(); }
  return s;
}
function build(tokens, parent, look) {
  for (const k of tokens) {
    if (k.t === 'text') { if (k.text) parent.append(document.createTextNode(k.text)); continue; }
    if (k.t === 'br') { parent.append(el('br', '', { 'data-n': '' })); continue; }
    if (k.t === 'code') { const c = el('code'); c.textContent = k.text; parent.append(c); continue; }
    if (k.t === 'tag') { const s = el('span', 'ed-tag', { 'data-tag': '' }); s.textContent = '#' + k.target; parent.append(s); continue; }
    if (!k.children) { parent.append(atom(k, look)); continue; }
    if (k.t === 'footnote') { parent.append(atom(k, look)); continue; }
    let n;
    if (k.t === 'link') n = el('a', 'ed-a', { href: k.href, 'data-href': k.auto ? null : k.href, 'data-auto': k.auto ? '' : null, title: k.title || null, rel: 'noopener noreferrer', target: '_blank' });
    else if (k.t === 'color') n = el('span', 'ed-c c-' + k.color, { 'data-c': k.color });
    else if (k.t === 'bg') n = el('span', 'ed-bg c-' + k.color, { 'data-bg': k.color });
    else if (k.t === 'html') n = el('span', '', { 'data-html': JSON.stringify({ open: k.open, close: k.close, tag: k.tag }) });
    else n = el(TAG[k.t] || 'span');
    build(k.children, n, look); parent.append(n);
  }
}
const isAtom = (n) => n?.nodeType === 1 && n.hasAttribute('data-x');
const isTextNode = (n) => n?.nodeType === 3;
function guard(box) {
  for (const x of box.querySelectorAll('[data-x]')) { if (!isTextNode(x.nextSibling) || !x.nextSibling.data) x.after(ZW); if (!isTextNode(x.previousSibling) || !x.previousSibling.data) x.before(ZW); }
}
// 有「逃脫過」的字（\#不是標籤）時不能只靠解析器的結果畫，要包起來記著
const rawParts = (content) => runsOf(content).some((r) => r.keep);
export function draw(box, content, look) {
  box.textContent = '';
  build(inlineTokens(content), box, look);
  if (rawParts(content)) wrapRaw(box);
  guard(box);
  const last = box.lastChild;
  if (!last || (last.nodeName === 'BR')) box.append(el('br', '', { 'data-f': '' }));
  box.__c = content; mark(box, content);
}
function wrapRaw(box) {
  const w = document.createTreeWalker(box, 4), list = []; while (w.nextNode()) if (!w.currentNode.parentElement.closest('[data-x],code,[data-tag],a')) list.push(w.currentNode);
  for (const n of list) if (live([{ t: 'text', text: n.data, marks: new Map() }]).changed) { const s = el('span', '', { 'data-raw': '' }); n.replaceWith(s); s.append(n); }
}
export const mark = (box, content) => { const e = !content; if (box.hasAttribute('data-empty') !== e) box.toggleAttribute('data-empty', e); };

// ── 讀 ──
// → { runs, dirty }：dirty 代表節點和該有的長相不同（剛打出一個標籤、瀏覽器塞了奇怪的標籤），要重畫
export function read(box) {
  const runs = []; let dirty = false;
  const text = (s, marks, extra) => { const t = s.replace(ZWS, ''); if (t) t.split('\n').forEach((p, i) => { if (i) runs.push({ t: 'br', text: '\n', marks }); if (p) runs.push({ t: 'text', text: p, marks, ...extra }); }); };
  const go = (node, marks) => {
    for (const n of [...node.childNodes]) {
      if (n.nodeType === 3) { text(n.data, marks); continue; }
      if (n.nodeType !== 1) continue;
      if (n.nodeName === 'BR') { if (realBr(n, box)) runs.push({ t: 'br', text: '\n', marks }); continue; }
      const d = n.dataset;
      if (d.x) { try { runs.push({ ...JSON.parse(d.x), marks }); } catch { dirty = true; } continue; }
      if (n.nodeName === 'CODE') { const t = n.textContent.replace(ZWS, ''); if (t) runs.push({ t: 'code', text: t.replace(/\n/g, ' '), marks }); else dirty = dirty || !n.textContent; if (n.children.length) dirty = true; continue; }
      if (d.raw !== undefined) { text(n.textContent, marks, { keep: true }); continue; }
      if (d.tag !== undefined) { const t = n.textContent.replace(ZWS, ''), k = live([{ t: 'text', text: t, marks }]).runs; if (k.length !== 1 || k[0].t !== 'tag') dirty = true; text(t, marks); continue; }
      if (d.auto !== undefined) { const t = n.textContent.replace(ZWS, ''), k = live([{ t: 'text', text: t, marks }]).runs; if (k.length !== 1 || !k[0].marks.has('link')) dirty = true; else if (n.getAttribute('href') !== k[0].marks.get('link').href) n.setAttribute('href', k[0].marks.get('link').href); text(t, marks); continue; }
      const add = (k, v) => go(n, new Map(marks).set(k, v));
      if (d.href !== undefined) add('link', { href: d.href, ...(n.title ? { title: n.title } : {}) });
      else if (d.c) add('color', d.c); else if (d.bg) add('bg', d.bg);
      else if (d.html) { try { add('html', [...(marks.get('html') || []), JSON.parse(d.html)]); } catch { go(n, marks); } }
      else if (MARK[n.nodeName]) { if (n.nodeName === 'B' || n.nodeName === 'I') dirty = true; add(MARK[n.nodeName], true); }
      else { dirty = true; if (/^(DIV|P|LI|H\d|BLOCKQUOTE)$/.test(n.nodeName) && runs.length && runs[runs.length - 1].t !== 'br') runs.push({ t: 'br', text: '\n', marks }); go(n, marks); }
    }
  };
  go(box, new Map());
  const out = live(runs);
  // 該是標籤／網址的地方，畫面上還是一般文字
  if (!dirty && out.changed) { const want = out.runs.filter((r) => r.t === 'tag' || r.marks.get('link')?.auto).length; if (want !== box.querySelectorAll('[data-tag],[data-auto]').length) dirty = true; }
  return { runs: out.runs, dirty };
}
export const readContent = (box) => { const { runs, dirty } = read(box); return { content: toContent(runs), dirty }; };
// 瀏覽器自己補在最後面、只是撐高度的 <br> 不算換行
function realBr(n, box) {
  if (n.hasAttribute('data-n')) return true;
  if (n.hasAttribute('data-f')) return false;
  for (let k = n; k && k !== box; k = k.parentNode) for (let s = k.nextSibling; s; s = s.nextSibling) if (s.nodeType === 3 ? s.data.replace(ZWS, '') : s.nodeName !== 'BR' || s.hasAttribute('data-n')) return true;
  return false;
}

// ── 位置 ↔ 節點 ──
const textSize = (s) => s.replace(ZWS, '').length;
function count(n, box) {
  if (n.nodeType === 3) return textSize(n.data);
  if (n.nodeType !== 1) return 0;
  if (n.nodeName === 'BR') return realBr(n, box) ? 1 : 0;
  if (isAtom(n)) return 1;
  let t = 0; for (const c of n.childNodes) t += count(c, box); return t;
}
export function offsetOf(box, node, off) {
  const inside = node.nodeType === 1 ? node.closest?.('[data-x]') : node.parentElement?.closest('[data-x]');
  if (inside && box.contains(inside) && inside !== box) { const p = inside.parentNode; return offsetOf(box, p, [...p.childNodes].indexOf(inside) + (off ? 1 : 0)); }
  let t = 0;
  if (node.nodeType === 3) t = textSize(node.data.slice(0, off)); else for (let i = 0; i < off && i < node.childNodes.length; i++) t += count(node.childNodes[i], box);
  for (let n = node; n !== box && n; n = n.parentNode) for (let s = n.previousSibling; s; s = s.previousSibling) t += count(s, box);
  return t;
}
function* leaves(n, box) {
  for (const c of n.childNodes) {
    if (c.nodeType === 3) yield { node: c, size: textSize(c.data), text: true };
    else if (c.nodeType === 1) { if (c.nodeName === 'BR' || isAtom(c)) yield { node: c, size: count(c, box) }; else yield* leaves(c, box); }
  }
}
// 第 o 個位置在哪個節點的哪裡。剛好在兩段的交界時算前一段（接著打的字沿用前面的樣式）；
// out：停在樣式外面（剛打完 **粗體** 之後，接著打的字不要也是粗體）
export function pointOf(box, o, { out = false } = {}) {
  let t = 0, last = null;
  for (const l of leaves(box, box)) {
    if (l.text ? (l.size ? o <= t + l.size : o === t) : o === t && l.size) {
      if (!l.text) return { node: l.node.parentNode, offset: [...l.node.parentNode.childNodes].indexOf(l.node) };
      if (out && l.size && o === t + l.size && l.node.parentNode !== box) return outside(box, l.node);
      return { node: l.node, offset: rawIndex(l.node.data, o - t) };
    }
    t += l.size; last = l;
  }
  if (last && !last.text && !last.size) return { node: last.node.parentNode, offset: [...last.node.parentNode.childNodes].indexOf(last.node) };      // 只撐高度的 <br> 前面
  return { node: box, offset: box.childNodes.length };
}
// 第 k 個看得到的字前面；有守位字就停在守位字後面
function rawIndex(data, k) { let n = 0, i = 0; for (; i < data.length; i++) { if (data[i] === ZW || data[i] === '\uFEFF') continue; if (n === k) break; n++; } return i; }
function outside(box, node) {
  let top = node; while (top.parentNode !== box) top = top.parentNode;
  let n = top.nextSibling; if (!isTextNode(n)) { n = document.createTextNode(ZW); top.after(n); } else if (n.data[0] !== ZW) n.data = ZW + n.data;
  return { node: n, offset: 1 };
}
export const boxSize = (box) => count(box, box);

// 游標在這段字的第一行／最後一行嗎（上下鍵要不要跳到別的區塊）
export function atEdge(box, dir) {
  const s = getSelection(); if (!s.rangeCount) return true;
  const r = s.getRangeAt(0).cloneRange(); r.collapse(dir < 0);
  const b = box.getBoundingClientRect(); let c = [...r.getClientRects()].pop();
  if (!c || (!c.height && !c.top)) { const o = offsetOf(box, r.startContainer, r.startOffset); return dir < 0 ? !o : o >= boxSize(box); }
  const cs = getComputedStyle(box), lh = parseFloat(cs.lineHeight) || c.height * 1.5;
  return dir < 0 ? c.top - b.top - parseFloat(cs.paddingTop) < lh * 0.9 : b.bottom - parseFloat(cs.paddingBottom) - c.bottom < lh * 0.9;
}
export function caretRect() {
  const s = getSelection(); if (!s.rangeCount) return null;
  const r = s.getRangeAt(0), list = r.getClientRects(); if (list.length) { const c = s.isCollapsed ? list[list.length - 1] : r.getBoundingClientRect(); if (c.height) return c; }
  const n = r.startContainer.nodeType === 1 ? r.startContainer.childNodes[r.startOffset] || r.startContainer : r.startContainer.parentElement, b = (n.getBoundingClientRect ? n : n.parentElement).getBoundingClientRect();
  return { left: b.left, right: b.left, top: b.top, bottom: b.bottom || b.top + 20, width: 0, height: b.height || 20 };
}
export function pointAt(x, y) {
  if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); return p && { node: p.offsetNode, offset: p.offset }; }
  const r = document.caretRangeFromPoint?.(x, y); return r && { node: r.startContainer, offset: r.startOffset };
}
