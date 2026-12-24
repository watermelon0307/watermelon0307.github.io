// 內容與畫面的對照：把 runs 畫成 DOM、從 DOM 讀回 runs、游標位置互換。
// 樣式都寫在標籤與 data- 屬性上，瀏覽器自己複製、切開節點之後仍然讀得回來。
import { ZW, stripZW, marksOf, withMark, NONE, piecesOf, joinRuns, okHref } from './inline.mjs';
import { SPRITE } from '../core/ui/base.mjs';
import { ensureFont } from '../core/fonts.mjs';

const SVG = 'http://www.w3.org/2000/svg';
export function make(tag, cls, attrs) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
  return n;
}
export function iconEl(name) {
  const s = document.createElementNS(SVG, 'svg'), u = document.createElementNS(SVG, 'use');
  s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true');
  u.setAttribute('href', SPRITE + '#' + name);
  s.append(u);
  return s;
}

// ── 樣式 ↔ 標籤 ──
const TAGS = { bold: 'strong', italic: 'em', strike: 's', underline: 'u', mark: 'mark', code: 'code', sub: 'sub', sup: 'sup', kbd: 'kbd' };
const BY_TAG = { STRONG: 'bold', B: 'bold', EM: 'italic', I: 'italic', S: 'strike', DEL: 'strike', STRIKE: 'strike', U: 'underline', MARK: 'mark', CODE: 'code', SUB: 'sub', SUP: 'sup', KBD: 'kbd' };
const ORDER = ['link', 'html', 'size', 'font', 'bg', 'color', 'mark', 'underline', 'strike', 'bold', 'italic', 'sup', 'sub', 'kbd', 'code', 'lit'];       // 外層到內層
const anchor = (href, attrs) => make('a', 'ed-a', { href: okHref(href) || null, rel: 'noopener noreferrer', target: '_blank', ...attrs });
function wrapper(key, v) {
  switch (key) {
    case 'link': return anchor(v.href, { 'data-href': v.href, title: v.title });
    case 'color': return make('span', 'ed-c t-' + v, { 'data-c': v });
    case 'bg': return make('span', 'ed-bg t-' + v, { 'data-bg': v });
    case 'size': return make('span', 'ed-s s-' + v, { 'data-s': v });
    case 'font': if (v === 'kai') ensureFont('hand'); return make('span', 'ed-f f-' + v, { 'data-f': v });         // 裝置上沒有楷體時用站上的那一套
    case 'html': return make('span', 'ed-ht', { 'data-html': JSON.stringify(v) });
    case 'lit': return make('span', '', { 'data-lit': '' });
    default: return make(TAGS[key]);
  }
}
function wrapEl(inner, marks) {
  let out = inner;
  for (let i = ORDER.length - 1; i >= 0; i--) if (marks[ORDER[i]]) { const w = wrapper(ORDER[i], marks[ORDER[i]]); w.append(out); out = w; }
  return out;
}
function marksFrom(el, marks) {
  const d = el.dataset || {}, key = BY_TAG[el.nodeName];
  if (key) return withMark(marks, key, true);
  if (d.href !== undefined) return withMark(marks, 'link', { href: d.href, ...(el.title ? { title: el.title } : {}) });
  if (d.c) return withMark(marks, 'color', d.c);
  if (d.bg) return withMark(marks, 'bg', d.bg);
  if (d.s) return withMark(marks, 'size', d.s);
  if (d.f) return withMark(marks, 'font', d.f);
  if (d.html) return withMark(marks, 'html', JSON.parse(d.html));
  if (d.lit !== undefined) return withMark(marks, 'lit', true);
  return marks;
}

// ── 畫 ──
export const isAtom = (n) => n.nodeType === 1 && n.hasAttribute('data-tok');
const isFiller = (n) => n.nodeType === 1 && (n.classList.contains('ed-fill') || n.classList.contains('ed-sep'));
const filler = () => make('br', 'ed-fill');
function pieceEl(p) {
  const text = document.createTextNode(p.host ? ZW : p.text);
  let inner = text;
  if (p.host) { inner = make('span', '', { 'data-host': '' }); inner.append(text); }
  else if (p.kind === 'tag') { inner = make('span', 'ed-tag', { 'data-d': 'tag' }); inner.append(text); }
  else if (p.kind === 'link') { inner = anchor(p.href, { 'data-d': 'link' }); inner.append(text); }
  return wrapEl(inner, p.marks);
}
function atomBox(atom, draw) {
  const el = make('span', 'ed-atom', { contenteditable: 'false', 'data-tok': JSON.stringify(atom) });
  el._atom = atom;
  draw(el, atom);
  return el;
}
// host：{ off, marks }，在游標處放一個零寬字帶著接下來要用的樣式，輸入法才會打進對的標籤裡
export function drawRuns(txt, runs, { host, atom }) {
  const frag = document.createDocumentFragment();
  let pieces = piecesOf(runs);
  if (host) pieces = withHost(pieces, host);
  for (const p of pieces) frag.append(p.atom ? wrapEl(atomBox(p.atom, atom), p.marks) : pieceEl(p));
  const last = pieces[pieces.length - 1];
  if (last?.atom) frag.append(make('img', 'ed-sep', { alt: '' }));            // 沒有它，Safari 與 Chrome 在最後一個不可編輯的東西後面畫不出游標
  if (needsFill(last)) frag.append(filler());
  txt.replaceChildren(frag);
  txt.classList.toggle('is-empty', !runs.length);
}
const needsFill = (last) => !last || !!last.atom || !!last.host || last.text.endsWith('\n');
function withHost(pieces, { off, marks }) {
  const out = [];
  let at = 0, done = false;
  for (const p of pieces) {
    const n = p.atom ? 1 : p.text.length;
    if (!done && off <= at + n && (off > at || !at)) {
      const k = off - at;
      if (p.atom || k === 0 || k === n) out.push(...(k === 0 ? [{ host: true, text: '', marks }, p] : [p, { host: true, text: '', marks }]));
      else out.push({ ...p, text: p.text.slice(0, k) }, { host: true, text: '', marks }, { ...p, text: p.text.slice(k) });
      done = true;
    } else out.push(p);
    at += n;
  }
  if (!done) out.push({ host: true, text: '', marks });
  return out;
}

// ── 讀 ──
export function readRuns(txt) {
  const out = [];
  const visit = (parent, marks) => {
    for (let n = parent.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3) { const text = stripZW(n.data); if (text) out.push({ text, marks }); }
      else if (n.nodeType !== 1 || isFiller(n)) continue;
      else if (isAtom(n)) out.push({ atom: n._atom || JSON.parse(n.dataset.tok), marks });
      else if (n.nodeName === 'BR') { if (n.nextSibling || parent !== txt) out.push({ text: '\n', marks }); }       // 清空後瀏覽器自己補的那個不算
      else visit(n, marksFrom(n, marks));
    }
  };
  visit(txt, NONE);
  return joinRuns(out);
}
// 畫面是不是已經跟「重新畫一次」一樣；一樣就不動它，打字時游標與輸入法才不會被打斷
export function isDrawn(txt, runs) {
  const want = [], have = [];
  for (const p of piecesOf(runs)) want.push(p.atom ? '\u0001' + p.atom.t : (p.kind || '') + '\u0002' + keyOf(p.marks) + '\u0002' + p.text);
  let clean = true, fill = false, last = null;
  const visit = (parent, marks, kind) => {
    for (let n = parent.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3) {
        if (n.data.includes(ZW)) clean = false;
        if (!n.data) continue;
        const head = kind + '\u0002' + keyOf(marks) + '\u0002';
        if (last === parent) have[have.length - 1] += n.data; else have.push(head + n.data);
        last = parent;
      } else if (n.nodeType === 1) {
        if (isFiller(n)) { fill = fill || n.nodeName === 'BR'; continue; }
        if (isAtom(n)) have.push('\u0001' + n._atom?.t);
        else if (n.nodeName === 'BR') { if (n.nextSibling || parent !== txt) clean = false; else fill = true; }
        else visit(n, marksFrom(n, marks), n.dataset.d || kind);
        last = null;
      }
    }
  };
  visit(txt, NONE, '');
  const tail = runs[runs.length - 1];
  if (needsFill(tail && (tail.atom ? tail : { text: tail.text })) && !fill) return false;
  return clean && want.length === have.length && want.every((w, i) => w === have[i]);
}
const keys = new WeakMap();
const keyOf = (marks) => { let k = keys.get(marks); if (k === undefined) keys.set(marks, (k = JSON.stringify(marks))); return k; };

// ── 位置互換 ──
// DOM 的（節點, 偏移）→ 第幾個字
export function offsetIn(txt, node, offset) {
  let n = 0;
  const walk = (el) => {
    let i = 0;
    for (let c = el.firstChild; c; c = c.nextSibling, i++) {
      if (el === node && i >= offset) return true;
      if (c.nodeType === 3) { if (c === node) { n += stripZW(c.data.slice(0, offset)).length; return true; } n += stripZW(c.data).length; }
      else if (c.nodeType !== 1 || isFiller(c)) { if (c === node) return true; }
      else if (isAtom(c)) { if (c.contains(node)) { n += offset ? 1 : 0; return true; } n++; }
      else if (c.nodeName === 'BR') { if (c.nextSibling || el !== txt) n++; }
      else if (walk(c)) return true;
    }
    return el === node;
  };
  walk(txt);
  return n;
}
// 第幾個字 → DOM 的（節點, 偏移）。剛好在兩段中間時停在前一段的尾巴
export function pointAt(txt, off) {
  const host = txt.querySelector('[data-host]');
  if (host && offsetIn(txt, host, 0) === off) return [host.firstChild, host.firstChild.length];
  let at = 0, hit = null, tail = null;
  const walk = (el) => {
    let i = 0;
    for (let c = el.firstChild; c; c = c.nextSibling, i++) {
      if (c.nodeType === 3) {
        const n = stripZW(c.data).length;
        if (off <= at + n && (n || off === at)) { hit = [c, rawIndex(c.data, off - at)]; return true; }
        at += n; tail = [c, c.data.length];
      } else if (c.nodeType !== 1) continue;
      else if (isFiller(c)) { if (c.nodeName === 'BR' && off === at) { hit = [el, i]; return true; } }
      else if (isAtom(c)) {
        if (off === at) { hit = [el, i]; return true; }
        at++; tail = [el, i + 1];
      } else if (c.nodeName === 'BR') { if (off === at) { hit = [el, i]; return true; } at++; }
      else if (walk(c)) return true;
    }
    return false;
  };
  walk(txt);
  return hit || tail || [txt, 0];
}
function rawIndex(data, n) {
  let i = 0;
  while (i < data.length && (n > 0 || data[i] === ZW)) { if (data[i] !== ZW) n--; i++; }
  return i;
}
// 這個文字節點裡打字會帶上什麼樣式
export function marksOfNode(txt, node) {
  const path = [];
  for (let n = node.parentNode; n && n !== txt; n = n.parentNode) path.unshift(n);
  return path.reduce((m, el) => marksFrom(el, m), marksOf({}));
}
