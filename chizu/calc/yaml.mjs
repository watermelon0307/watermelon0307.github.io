// YAML 常用子集 ↔ JSON 資料。
// 看得懂：巢狀的鍵值與清單、[a, b] 與 {a: 1}、單雙引號、| 和 > 多行文字、註解、&錨點 *別名 <<: 合併、--- 分隔的多份文件。
// 不支援（會說是哪一行）：「? 」開頭的複雜鍵、!自訂標籤。日期、12:30、yes／no、前面有 0 的數字（電話、郵遞區號）都保留成文字，不會被偷偷改掉。

import { put } from './records.mjs';

/** 寫法有錯：message 是白話（已含行號），line 從 1 開始。 */
export class YamlError extends Error { constructor(message, line) { super(`第 ${line} 行${message}`); this.name = 'YamlError'; this.line = line; } }

const MAX_COPY = 200000, MAX_DEPTH = 200;
const RE_INT = /^[-+]?(?:0|[1-9]\d*)$/, RE_FLOAT = /^[-+]?(?:\.\d+|(?:0|[1-9]\d*)(?:\.\d*)?)(?:[eE][-+]?\d+)?$/, RE_BASE = /^0(?:x[0-9a-fA-F]+|o[0-7]+)$/;

/** 沒加引號的文字 → 值。太大的整數保留文字，免得後面幾位變成 0。 */
function resolvePlain(s) {
  if (s === '' || s === '~' || /^(?:null|Null|NULL)$/.test(s)) return null;
  if (/^(?:true|True|TRUE)$/.test(s)) return true;
  if (/^(?:false|False|FALSE)$/.test(s)) return false;
  if (RE_INT.test(s) || RE_BASE.test(s)) { const n = Number(s); return Number.isSafeInteger(n) ? n || 0 : s; }
  return RE_FLOAT.test(s) && Number.isFinite(Number(s)) ? Number(s) : s;
}
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const indentOf = (s) => { let i = 0; while (s[i] === ' ') i++; return i; };
const ESCAPES = { 0: '\0', a: '\x07', b: '\b', t: '\t', '\t': '\t', n: '\n', v: '\v', f: '\f', r: '\r', e: '\x1b', ' ': ' ', '"': '"', '/': '/', '\\': '\\', N: '\x85', _: '\xa0', L: '\u2028', P: '\u2029' };

/** !!str 5 是文字，!!int '5' 是數字；其他標籤不影響結果。 */
const CORE_TAG = /^!!(?:str|int|float|bool|null|map|seq)$/;
const tagged = (tag, v) => (tag === '!!str' ? (typeof v === 'object' ? (v === null ? '' : v) : String(v)) : /^!!(?:int|float|bool|null)$/.test(tag || '') && typeof v === 'string' ? resolvePlain(v) : v);

class Reader {
  constructor(lines, first) { this.lines = lines; this.first = first; this.i = 0; this.anchors = new Map(); this.copied = 0; this.depth = 0; this.keyLines = new WeakMap(); }
  fail(message, i = this.i) { return new YamlError(message, this.first + Math.min(i, this.lines.length - 1) + 1); }
  get line() { return this.lines[this.i]; }
  /** 跳過空白行與註解，停在下一個有內容的行。 */
  next() {
    for (; this.i < this.lines.length; this.i++) {
      const s = this.line.trim();
      if (!s || s[0] === '#') continue;
      if (/^ *\t/.test(this.line)) throw this.fail('用了 Tab 縮排，YAML 只能用空格。');
      return true;
    }
    return false;
  }

  document() {
    if (!this.next()) return null;
    const v = this.block(indentOf(this.line), -1);
    if (this.next()) throw this.fail('的縮排和上面對不起來。');
    return v;
  }
  /** 從目前這一行開始的一塊內容，縮排是 ind；parent 是上一層的縮排，續行只要比它深就可以。 */
  block(ind, parent) {
    if (++this.depth > MAX_DEPTH) throw this.fail('層級太深了。');
    const text = this.line.slice(ind);
    this.refuseComplexKey(text);
    const v = /^-(?:\s|$)/.test(text) ? this.sequence(ind, parent) : this.keyEnd(text) ? this.mapping(ind) : this.value(text, ind, parent);
    this.depth--;
    return v;
  }
  refuseComplexKey(text) { if (/^\?(?:\s|$)/.test(text)) throw this.fail('用了「? 」複雜鍵，這裡不支援。'); }
  /** 清單可以和上一層的鍵對齊（parent 等於 ind），這時同一層的下一行是別的鍵，不是寫錯。 */
  sequence(ind, parent) {
    const out = [];
    while (this.next() && indentOf(this.line) === ind && /^-(?:\s|$)/.test(this.line.slice(ind))) {
      const rest = this.line.slice(ind + 1), gap = rest.length - rest.trimStart().length;
      if (!rest.trim() || rest.trimStart()[0] === '#') { this.i++; out.push(this.nested(ind)); continue; }
      this.lines[this.i] = ' '.repeat(ind + 1 + gap) + rest.trimStart(); // 「- 」後面當成縮排更深的一塊
      out.push(this.block(ind + 1 + gap, ind));
    }
    if (this.next() && indentOf(this.line) > ind) throw this.fail('的縮排和上面的清單對不起來。');
    if (this.i < this.lines.length && indentOf(this.line) === ind && parent < ind) throw this.fail('和上面的清單在同一層，前面少了「- 」。');
    return out;
  }
  /** 鍵或「-」後面空著：內容在下面縮排更深的地方，沒有就是 null。 */
  nested(ind, sameList = false) {
    if (!this.next()) return null;
    const deep = indentOf(this.line);
    return deep > ind || (sameList && deep === ind && /^-(?:\s|$)/.test(this.line.slice(ind))) ? this.block(deep, ind) : null;
  }
  mapping(ind) {
    const out = {}, seen = new Map(), merges = [];
    while (this.next() && indentOf(this.line) === ind) {
      const text = this.line.slice(ind), at = this.i, hit = this.keyEnd(text);
      if (!hit) { this.refuseComplexKey(text); if (/^-(?:\s|$)/.test(text)) throw this.fail('把清單和鍵值寫在同一層了。'); throw this.fail(`「${text.trim().slice(0, 30)}」少了冒號，要寫成「名稱: 內容」，冒號後面要空一格。`); }
      if (seen.has(hit.key)) throw this.fail(`的「${hit.key}」重複了，第 ${this.first + seen.get(hit.key) + 1} 行已經寫過。`);
      const rest = text.slice(hit.end), v = rest.trim() && rest.trim()[0] !== '#' ? this.value(rest.trimStart(), text.length - rest.trimStart().length + ind, ind) : (this.i++, this.nested(ind, true));
      if (hit.key === '<<' && !hit.quoted) merges.push([v, at]); else { seen.set(hit.key, at); put(out, hit.key, v); }
    }
    if (this.i < this.lines.length && this.next() && indentOf(this.line) > ind) throw this.fail('的縮排和上面對不起來。');
    for (const [v, at] of merges) for (const m of [v].flat()) { if (!m || typeof m !== 'object') throw this.fail('的 <<: 後面要是別名，例如 <<: *base。', at); for (const k of Object.keys(m)) if (!has(out, k)) put(out, k, m[k]); }
    return out;
  }
  /** 這一行是不是「鍵: 」開頭 → { key, end, quoted }；冒號後面要是空白或行尾。 */
  keyEnd(text) {
    const q = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)')\s*:(?=\s|$)/.exec(text);
    if (q) return { key: q[1] !== undefined ? this.unescape(q[1]) : q[2].replace(/''/g, "'"), end: q[0].length, quoted: true };
    if (/^[[\]{}"'#&*!|>%@`,]/.test(text) && !/^\*\S+\s+:/.test(text)) return null;
    if (/^[?-](?:\s|$)/.test(text)) return null;
    const note = text.search(/\s#/);
    for (let i = text.indexOf(':'); i >= 0; i = text.indexOf(':', i + 1)) {
      if (note >= 0 && note < i) return null;
      if (i + 1 >= text.length || /\s/.test(text[i + 1])) { const key = text.slice(0, i).trim(); return { key: key === '~' ? 'null' : key, end: i + 1, quoted: false }; }
    }
    return null;
  }

  /** 一個值，從目前這一行的 text 開始。parent 是上一層的縮排，續行要比它深。 */
  value(text, col, parent) {
    const props = /^((?:[&!][^\s,[\]{}]*(?:\s+|$))+)/.exec(text), at = this.i;
    if (!props) return this.bare(text, col, parent);
    const anchor = /&(\S+)/.exec(props[1])?.[1], tag = /(?:^|\s)(!\S*)/.exec(props[1])?.[1], rest = text.slice(props[0].length);
    if (tag && !CORE_TAG.test(tag)) throw this.fail(`的「${tag}」是自訂標籤，這裡不支援。`);
    let v;
    if (!rest || rest[0] === '#') { this.i++; v = this.nested(parent, true); } else if (this.keyEnd(rest)) { this.lines[this.i] = ' '.repeat(col + props[0].length) + rest; v = this.block(col + props[0].length, parent); } else v = tag === '!!str' && !/^["'|>]/.test(rest) ? this.plain(rest, parent) : this.bare(rest, col, parent);
    v = tagged(tag, v);
    if (anchor) this.anchors.set(anchor, { v, at });
    return v;
  }
  bare(text, col, parent) {
    const c = text[0];
    if (c === '|' || c === '>') return this.literal(text, parent);
    if (c === '"' || c === "'" || c === '[' || c === '{') return this.inline(text, col);
    if (c === '*') { const m = /^\*(\S+)\s*(?:#.*)?$/.exec(text); if (!m) throw this.fail('的別名後面不能再接別的內容。'); const v = this.alias(m[1]); this.i++; return v; }
    if (/^[%@`]/.test(text)) throw this.fail(`的內容不能用 ${c} 開頭，請用引號包起來。`);
    if (/^[\]},]/.test(text)) throw this.fail(`多了一個「${c}」。`);
    return resolvePlain(this.plain(text, parent));
  }
  /** 沒加引號的文字可以接到下一行（縮排更深）：換行變成空格，空白行變成換行。 */
  plain(text, parent) {
    const cut = (s) => { const k = s.search(/(?:^|\s)#/); return (k >= 0 ? s.slice(0, k) : s).trim(); }, commented = (s) => /(?:^|\s)#/.test(s);
    let out = cut(text), stop = commented(text), blank = 0, first = this.i;
    if (/:(?:\s|$)/.test(out) && !/^\S+:$/.test(text) && this.keyEnd(out)) throw this.fail(`「${out.slice(0, 30)}」裡面有兩個冒號，請用引號把內容包起來。`);
    for (this.i++; !stop && this.i < this.lines.length; this.i++) {
      const s = this.line;
      if (!s.trim()) { blank++; continue; }
      if (indentOf(s) <= parent || s.trim()[0] === '#') break;
      if (this.keyEnd(s.trim())) throw this.fail(first === this.i - 1 ? '的縮排不對：上面那一行已經有內容了，下面不能再接一層。' : '的縮排和上面對不起來。');
      out += (blank ? '\n'.repeat(blank) : ' ') + cut(s); blank = 0; stop = commented(s.trim());
    }
    return out;
  }
  alias(name) {
    const hit = this.anchors.get(name);
    if (!hit) throw this.fail(`用到「*${name}」，但前面沒有「&${name}」。`);
    return this.copy(hit.v);
  }
  /** 別名要複製一份。層層別名會以倍數變大（故意做壞的檔案），所以總數有上限。 */
  copy(v) {
    if (++this.copied > MAX_COPY) throw this.fail('的別名展開之後太大了。');
    if (Array.isArray(v)) return v.map((x) => this.copy(x));
    if (!v || typeof v !== 'object') return v;
    const out = {};
    for (const k of Object.keys(v)) put(out, k, this.copy(v[k]));
    return out;
  }

  /** | 保留換行、> 把換行變空格；後面的 - 去掉結尾換行、+ 全部保留。 */
  literal(text, parent) {
    const m = /^([|>])(?:([-+])([1-9])?|([1-9])([-+])?)?\s*(?:\s#.*)?$/.exec(text);
    if (!m) throw this.fail(`的「${text.slice(0, 10)}」後面不能接文字，內容要從下一行開始。`);
    const fold = m[1] === '>', keep = m[2] || m[5], fixed = +(m[3] || m[4] || 0), rows = [];
    let ind = fixed ? Math.max(0, parent) + fixed : 0;
    for (this.i++; this.i < this.lines.length; this.i++) {
      const s = this.line;
      if (s.trim() === '' && (!ind || s.length <= ind)) { rows.push(''); continue; }
      if (!ind) { ind = indentOf(s); if (ind <= parent) break; }
      if (indentOf(s) < ind) break;
      rows.push(s.slice(ind));
    }
    let tail = 0;
    while (rows.length && rows[rows.length - 1] === '') { rows.pop(); tail++; }
    const body = fold ? foldLines(rows) : rows.join('\n');
    return body + (keep === '-' ? '' : keep === '+' ? '\n'.repeat(tail + (rows.length ? 1 : 0)) : rows.length ? '\n' : '');
  }

  // ── 引號與 [ ] { }，可以跨好幾行 ──
  inline(text, col) {
    const start = this.i;
    this.s = [' '.repeat(col) + text, ...this.lines.slice(this.i + 1)].join('\n'); this.p = col;
    const v = this.flow(), from = this.s.indexOf('\n', this.p), tail = this.s.slice(this.p, from < 0 ? undefined : from);
    if (tail.trim() && !/^\s+#|^\s*$/.test(tail)) throw this.at(`後面多了「${tail.trim().slice(0, 20)}」。`);
    this.i = start + this.s.slice(0, this.p).split('\n').length;
    return v;
  }
  /** inline 裡的錯誤要算出是第幾行。 */
  at(message) { return this.fail(message, this.i + this.s.slice(0, this.p).split('\n').length - 1); }
  blank() { for (;;) { while (/\s/.test(this.s[this.p] || '')) this.p++; if (this.s[this.p] !== '#') return; while (this.p < this.s.length && this.s[this.p] !== '\n') this.p++; } }
  flow() {
    if (++this.depth > MAX_DEPTH) throw this.at('層級太深了。');
    this.blank();
    const c = this.s[this.p];
    let v;
    if (c === '[') v = this.flowList(); else if (c === '{') v = this.flowMap(); else if (c === '"' || c === "'") v = this.quoted(c); else v = this.flowPlain();
    this.depth--;
    return v;
  }
  flowList() {
    const out = [];
    for (this.p++; ;) {
      this.blank();
      if (this.p >= this.s.length) throw this.at('的 [ 沒有對應的 ]。');
      if (this.s[this.p] === ']') { this.p++; return out; }
      const v = this.flow();
      this.blank();
      if (this.s[this.p] === ':' && /[\s,\]]/.test(this.s[this.p + 1] || ' ')) { this.p++; const one = {}; put(one, String(v), this.flowValue()); out.push(one); this.blank(); } else out.push(v); // [a: 1] 是一個小物件
      if (this.s[this.p] === ',') this.p++; else if (this.s[this.p] !== ']') throw this.at(this.p >= this.s.length ? '的 [ 沒有對應的 ]。' : '的清單裡少了逗號。');
    }
  }
  flowMap() {
    const out = {};
    for (this.p++; ;) {
      this.blank();
      if (this.p >= this.s.length) throw this.at('的 { 沒有對應的 }。');
      if (this.s[this.p] === '}') { this.p++; return out; }
      if (this.s[this.p] === '?' && /\s/.test(this.s[this.p + 1])) { this.p++; this.blank(); }
      const quoted = /["']/.test(this.s[this.p]), key = quoted ? this.quoted(this.s[this.p]) : this.flowText();
      this.blank();
      let v = null;
      if (this.s[this.p] === ':') { this.p++; v = this.flowValue(); }
      if (has(out, key)) throw this.at(`的「${key}」重複了。`);
      if (key === '<<' && !quoted && v && typeof v === 'object') { for (const k of Object.keys(v)) if (!has(out, k)) put(out, k, v[k]); } else put(out, key, v);
      this.blank();
      if (this.s[this.p] === ',') this.p++; else if (this.s[this.p] !== '}') throw this.at(this.p >= this.s.length ? '的 { 沒有對應的 }。' : '的 { } 裡少了逗號。');
    }
  }
  flowValue() { this.blank(); return /[,}\]]/.test(this.s[this.p] || '') ? null : this.flow(); }
  flowText() {
    let out = '';
    for (; this.p < this.s.length; this.p++) {
      const c = this.s[this.p], n = this.s[this.p + 1];
      if (/[,[\]{}]/.test(c) || (c === ':' && (n === undefined || /[\s,[\]{}]/.test(n))) || (c === '#' && /\s$/.test(out))) break;
      out += c === '\n' ? ' ' : c;
    }
    return out.trim().replace(/\s+/g, ' ');
  }
  flowPlain() {
    const m = /^([&*!])([^\s,[\]{}]+)/.exec(this.s.slice(this.p, this.p + 200));
    if (!m) { const t = this.flowText(); if (!t && !/[,\]}]/.test(this.s[this.p] || '')) throw this.at('的 [ ] 或 { } 裡有看不懂的地方。'); return resolvePlain(t); }
    this.p += m[0].length;
    if (m[1] === '*') return this.alias(m[2]);
    if (m[1] === '!' && !CORE_TAG.test(m[0])) throw this.at(`的「${m[0]}」是自訂標籤，這裡不支援。`);
    const v = this.flowValue();
    if (m[1] === '&') this.anchors.set(m[2], { v });
    return m[1] === '!' ? tagged(m[0], v) : v;
  }
  quoted(q) {
    const start = this.p;
    let end = start + 1;
    for (; ; end++) {
      if (end >= this.s.length) throw this.at('的引號沒有關起來。');
      if (this.s[end] === '\\' && q === '"') { end++; continue; }
      if (this.s[end] !== q) continue;
      if (q === "'" && this.s[end + 1] === "'") { end++; continue; }
      break;
    }
    const body = this.s.slice(start + 1, end), flat = body.replace(/(\\?)[ \t]*\n[ \t]*((?:\n[ \t]*)*)/g, (_, slash, more) => (q === '"' && slash ? '' : more ? '\n'.repeat(more.split('\n').length - 1) : ' ')); // 引號裡換行等於一個空格，空白行才是換行
    this.p = end + 1;
    return q === "'" ? flat.replace(/''/g, "'") : this.unescape(flat);
  }
  unescape(s) {
    return s.replace(/\\(?:x([0-9a-fA-F]{2})|u([0-9a-fA-F]{4})|U([0-9a-fA-F]{8})|([\s\S]))/g, (all, x, u, U, c) => {
      const code = x || u || U;
      if (code) return parseInt(code, 16) <= 0x10ffff ? String.fromCodePoint(parseInt(code, 16)) : '\ufffd';
      if (!(c in ESCAPES)) throw this.fail(`的雙引號裡有看不懂的「\\${c}」。要寫反斜線本身，請寫兩個 \\\\，或改用單引號。`);
      return ESCAPES[c];
    });
  }
}
/** > 的規則：一般的換行變空格，空白行變換行，縮排更深的行原樣保留。 */
function foldLines(rows) {
  let out = '', blank = 0, deep = true;
  rows.forEach((r, i) => {
    if (r === '') { blank++; return; }
    const now = /^[ \t]/.test(r);
    out += i === blank && !out ? '\n'.repeat(blank) : deep || now ? '\n'.repeat(blank + 1) : blank ? '\n'.repeat(blank) : ' ';
    out += r; blank = 0; deep = now;
  });
  return out;
}

/** 照 --- 切成好幾份；%YAML 這種指令行略過。 */
function splitDocuments(text) {
  const lines = String(text).replace(/^\ufeff/, '').split(/\r\n?|\n/), docs = [{ first: 0, lines: [] }];
  if (lines[lines.length - 1] === '') lines.pop(); // 檔尾的換行不是多一行
  lines.forEach((s, i) => {
    const m = /^(---|\.\.\.)(?:\s+(.*))?$/.exec(s), last = docs[docs.length - 1];
    if (!m) { last.lines.push(/^%/.test(s) && !last.lines.some((x) => x.trim()) ? '' : s); return; }
    if (m[1] === '...') docs.push({ first: i + 1, lines: [] }); else docs.push({ first: i, lines: [m[2] && !/^#/.test(m[2]) ? m[2] : ''], started: true });
  });
  return docs.filter((d) => d.lines.some((s) => s.trim() && s.trim()[0] !== '#'));
}

/** YAML 文字 → 資料。只有一份就直接回那一份，有好幾份（用 --- 分開）回陣列；空的回 null。寫法有錯丟 YamlError。 */
export function yamlToJson(text) {
  const docs = splitDocuments(text).map((d) => new Reader(d.lines, d.first).document());
  return docs.length > 1 ? docs : docs[0] ?? null;
}

// ── 寫 ──────────────────────────────────────────────────────
/** 不加引號會被當成別的意思（包含舊版 YAML 的 yes／no／on、六十進位和日期）。 */
const RISKY = /^(?:[-+]?(?:[\d.][\d_.,]*(?:e[-+]?\d*)?|\.(?:inf|nan)|0[xob][\da-f_]+)|~|null|true|false|yes|no|on|off|y|n|<<|=|[-+]?\d+(?::[0-5]?\d)+(?:\.\d*)?|\d{4}-\d{1,2}-\d{1,2}(?:[Tt\s].*)?)$/i;
const needsQuotes = (s) => s === '' || s !== s.trim() || RISKY.test(s) || /^[-?:](?:\s|$)|^[[\]{},#&*!|>'"%@`]|:(?:\s|$)|\s#|^(?:---|\.\.\.)/.test(s);
const CONTROL = /[\0-\x08\x0b-\x1f\x7f-\x9f\u2028\u2029\ufeff\ud800-\udfff\ufffe\uffff]/;
const lone = (s) => /[\ud800-\udbff](?![\udc00-\udfff])|(?:^|[^\ud800-\udbff])[\udc00-\udfff]/.test(s);
const control = (s) => CONTROL.test(s.replace(/[\ud800-\udbff][\udc00-\udfff]/g, '')) || lone(s);
const escaped = (s) => JSON.stringify(s).replace(/[\x7f-\x9f\u2028\u2029\ufeff\ufffe\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const word = (s) => (control(s) || /[\n\t]/.test(s) ? escaped(s) : needsQuotes(s) ? `'${s.replace(/'/g, "''")}'` : s);

function writeText(s, pad) {
  if (!s.includes('\n') || control(s) || /\t/.test(s) || /^\s*$/.test(s) || /^[ \n]/.test(s) || /[ \t]\n|[ \t]$/.test(s)) return word(s);
  const body = s.replace(/\n+$/, ''), tail = s.length - body.length;
  return `|${tail === 0 ? '-' : tail === 1 ? '' : '+'}\n${body.split('\n').map((l) => (l ? pad + l : '')).join('\n')}${'\n'.repeat(Math.max(0, tail - 1))}`;
}
/** 資料 → YAML。會被看成別種意思的文字自動加引號；資料先照 JSON 的規則整理（undefined 會略過）。 */
export function jsonToYaml(value, { indent = 2 } = {}) {
  const json = JSON.stringify(value);
  if (json === undefined) return '';
  const step = ' '.repeat(Math.max(2, Math.min(8, Math.trunc(indent)))), leaf = (v, pad) => (typeof v === 'string' ? writeText(v, pad) : Array.isArray(v) ? '[]' : v && typeof v === 'object' ? '{}' : String(v));
  const nested = (v) => v !== null && typeof v === 'object' && Object.keys(v).length > 0;
  const lines = (v, pad) => (Array.isArray(v) ? v.map((x) => `${pad}-${nested(x) ? step.slice(1) + lines(x, pad + step).slice(pad.length + step.length) : ` ${leaf(x, pad + step)}`}`) : Object.keys(v).map((k) => `${pad}${word(k)}:${nested(v[k]) ? `\n${lines(v[k], pad + step)}` : ` ${leaf(v[k], pad + step)}`}`)).join('\n');
  const data = JSON.parse(json);
  return `${nested(data) ? lines(data, '') : leaf(data, step)}\n`;
}
