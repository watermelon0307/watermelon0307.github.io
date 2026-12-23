// 小而快的 XML 讀寫，只給 XLSX 用。不處理 DTD 與自訂實體，所以沒有「實體炸彈」的問題。
import { dict } from './dict.mjs';
const LT = 60, GT = 62, SLASH = 47, EQ = 61;
const isSpace = (c) => c === 32 || c === 10 || c === 13 || c === 9;
const NAMED = dict({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" });

export const unescapeXml = (s) => (s.includes('&') ? s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, k) => {
  if (k[0] !== '#') return NAMED[k] ?? all;
  const n = k[1] === 'x' || k[1] === 'X' ? parseInt(k.slice(2), 16) : +k.slice(1);
  return n > 0 && n <= 0x10FFFF ? String.fromCodePoint(n) : '';
}) : s);
const local = (name) => { const i = name.indexOf(':'); return i < 0 ? name : name.slice(i + 1); };

export const OPEN = 1, CLOSE = 2, TEXT = 3, END = 0;
/** 一個記號一個記號往下讀；自己關起來的標籤（<c/>）會先給 OPEN 再給 CLOSE。名稱不含前綴。 */
export class XmlReader {
  constructor(src) { this.src = src; this.i = 0; this.name = ''; this.text = ''; this.from = this.to = 0; this.pending = false; }
  next() {
    if (this.pending) { this.pending = false; return CLOSE; }
    const { src } = this;
    for (;;) {
      if (this.i >= src.length) return END;
      if (src.charCodeAt(this.i) !== LT) {
        const e = src.indexOf('<', this.i), end = e < 0 ? src.length : e;
        this.text = unescapeXml(src.slice(this.i, end)); this.i = end;
        return TEXT;
      }
      const c = src.charCodeAt(this.i + 1);
      if (c === 63) { this.i = after(src, '?>', this.i); continue; }
      if (c === 33) {
        if (src.startsWith('<![CDATA[', this.i)) { const e = src.indexOf(']]>', this.i); this.text = src.slice(this.i + 9, e < 0 ? src.length : e); this.i = e < 0 ? src.length : e + 3; return TEXT; }
        this.i = src.startsWith('<!--', this.i) ? after(src, '-->', this.i) : after(src, '>', this.i);
        continue;
      }
      return c === SLASH ? this.closeTag() : this.openTag();
    }
  }
  closeTag() { const e = this.src.indexOf('>', this.i); this.name = local(this.src.slice(this.i + 2, e < 0 ? this.src.length : e).trim()); this.i = e < 0 ? this.src.length : e + 1; return CLOSE; }
  openTag() {
    const { src } = this;
    let i = this.i + 1, c = src.charCodeAt(i);
    while (i < src.length && !isSpace(c) && c !== GT && c !== SLASH) c = src.charCodeAt(++i);
    this.name = local(src.slice(this.i + 1, i));
    this.from = i;
    while (i < src.length && c !== GT) { if (c === 34 || c === 39) { i = src.indexOf(c === 34 ? '"' : "'", i + 1); if (i < 0) i = src.length; } c = src.charCodeAt(++i); }
    this.pending = src.charCodeAt(i - 1) === SLASH;
    this.to = this.pending ? i - 1 : i;
    this.i = i + 1;
    return OPEN;
  }
  /** 目前標籤的屬性；沒有就是 undefined。r:id 這種要連前綴一起寫。 */
  attr(name) {
    const { src, to } = this;
    let i = this.from;
    while (i < to) {
      while (i < to && isSpace(src.charCodeAt(i))) i++;
      const start = i;
      while (i < to && src.charCodeAt(i) !== EQ) i++;
      const quote = src[i + 1], end = src.indexOf(quote, i + 2);
      if (end < 0) return undefined;
      if (i - start === name.length && src.startsWith(name, start)) return unescapeXml(src.slice(i + 2, end));
      i = end + 1;
    }
    return undefined;
  }
  attrs() { const out = {}; for (const m of this.src.slice(this.from, this.to).matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[m[1]] = unescapeXml(m[2] ?? m[3]); return out; }
  /** 跳過目前這個標籤的全部內容。 */
  skip() { for (let depth = 1; depth > 0;) { const t = this.next(); if (t === OPEN) depth++; else if (t === CLOSE) depth--; else if (t === END) return; } }
  /** 目前這個標籤變成 { name, attrs, children, text }；小的部分用這個最方便。 */
  node() {
    const out = { name: this.name, attrs: this.attrs(), children: [], text: '' };
    for (;;) {
      const t = this.next();
      if (t === OPEN) out.children.push(this.node()); else if (t === TEXT) out.text += this.text; else return out;
    }
  }
}
const after = (src, mark, from) => { const i = src.indexOf(mark, from); return i < 0 ? src.length : i + mark.length; };

/** 整份小檔案 → 最外層的節點；空的回空節點。 */
export function parseXml(src) {
  const r = new XmlReader(src);
  for (;;) { const t = r.next(); if (t === OPEN) return r.node(); if (t === END) return { name: '', attrs: {}, children: [], text: '' }; }
}
export const child = (node, name) => node?.children.find((c) => c.name === name) || null;
export const childrenOf = (node, name) => (node ? node.children.filter((c) => c.name === name) : []);
/** 是非屬性有四種寫法：1、true、0、false；no 只認得「有寫，而且寫否」。 */
export const yes = (v) => v === '1' || v === 'true' || v === 'TRUE';
export const no = (v) => v === '0' || v === 'false' || v === 'FALSE';
/** 沿著名稱往下走：dig(root, 'fonts', 'font')，找不到回 null。 */
export const dig = (node, ...names) => names.reduce((n, name) => child(n, name), node);

// ── 寫 ──
const RE_BAD = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
export const escapeXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\r/g, '&#13;').replace(RE_BAD, '');
/** 標籤：tag('c', { r:'A1', s:0 }, 內容)。值是 undefined、null、false 的屬性不寫。 */
export function tag(name, attrs = {}, body = '') {
  let head = `<${name}`;
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null && v !== false) head += ` ${k}="${escapeXml(v === true ? 1 : v)}"`;
  return body === '' || body === null ? `${head}/>` : `${head}>${body}</${name}>`;
}
export const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
