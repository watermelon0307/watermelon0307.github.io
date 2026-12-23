// 容錯的 HTML 解析器：網頁、剪貼簿、Word 貼來的髒 HTML → 一棵樹。
// Node 沒有 DOM，瀏覽器的 DOMParser 又可能跟 Node 的結果不同，所以兩邊共用這一份。
// 建樹規則照 HTML 標準（自動補上結尾、錯位的粗斜體、表格裡跑出來的字），只省略 frameset 等現在沒人用的部分。
//
//   parseHtml(html) → 根節點。元素 { tag, attrs, children, parent }；文字 { text, parent }
//     <html>、<head>、<body> 不會變成節點，屬性在 root.attrs 與 root.body；註解一律丟掉
//   walkTree(node, fn)　find(node, 條件)　findAll(node, 條件)　textOf(node)　styleOf(node)　hasClass(node, 正規式)
import { decodeEntities } from './entities.mjs';

const set = (s) => new Set(s.split(' '));
export const VOID = set('area base basefont bgsound br col embed frame hr img input keygen link meta param source track wbr');
const RAW = set('script style xmp iframe noembed noframes plaintext'), RCDATA = set('textarea title');
const CLOSES_P = set('address article aside blockquote center details dialog dir div dl fieldset figcaption figure footer header hgroup main menu nav ol p search section summary ul h1 h2 h3 h4 h5 h6 pre listing form table hr xmp plaintext li dd dt');
const HEADING = /^h[1-6]$/;
const FORMAT = set('a b big code em font i nobr s small strike strong tt u');
const IMPLIED = set('dd dt li optgroup option p rb rp rt rtc');
const SPECIAL = set('address applet area article aside base basefont bgsound blockquote body br button caption center col colgroup dd details dir div dl dt embed fieldset figcaption figure footer form frame frameset h1 h2 h3 h4 h5 h6 head header hgroup hr html iframe img input keygen li link listing main marquee menu meta nav noembed noframes noscript object ol p param plaintext pre script search section select source style summary table tbody td template textarea tfoot th thead title tr track ul wbr xmp #root');
const SCOPE = set('#root applet caption table td th marquee object template svg math foreignObject');
const LIST_SCOPE = new Set([...SCOPE, 'ol', 'ul']), BUTTON_SCOPE = new Set([...SCOPE, 'button']), TABLE_SCOPE = set('#root table template');
const TABLE_PART = set('table tbody thead tfoot tr'), SECTION = set('tbody thead tfoot');
// svg、math 裡面遇到這些標籤，表示作者忘了關，瀏覽器會直接跳出來
const BREAKOUT = set('b big blockquote body br center code dd div dl dt em embed h1 h2 h3 h4 h5 h6 head hr i img li listing menu meta nobr ol p pre ruby s small span strong strike sub sup table tt u ul var');
const TEXT_POINT = set('foreignobject desc title mi mo mn ms mtext annotation-xml');
const MAX_DEPTH = 500;                               // 惡意的一萬層巢狀會讓後面的遞迴爆掉

const element = (tag, attrs) => ({ tag, attrs, children: [], parent: null });

class Builder {
  constructor() { this.root = element('#root', Object.create(null)); this.root.body = Object.create(null); this.stack = [this.root]; this.format = []; this.foster = false; this.form = null; }
  get top() { return this.stack[this.stack.length - 1]; }

  // ── 放節點 ──
  place(node, target = this.top) {
    if (node.parent) detach(node);
    if (this.foster && TABLE_PART.has(target.tag)) {   // 表格裡不該有的東西，放到表格前面
      const table = this.lastOpen('table'), home = table?.parent;
      if (home) { const at = home.children.indexOf(table); putText(home, at, node) || (node.parent = home, home.children.splice(at, 0, node)); return; }
      target = this.stack[this.stack.indexOf(table) - 1] || this.root;
    }
    if (putText(target, target.children.length, node)) return;
    node.parent = target; target.children.push(node);
  }
  open(tag, attrs, push = true) {
    const el = element(tag, attrs);
    this.place(el);
    if (push && this.stack.length < MAX_DEPTH) this.stack.push(el);
    return el;
  }
  lastOpen(tag) { for (let i = this.stack.length - 1; i >= 0; i--) if (this.stack[i].tag === tag) return this.stack[i]; return null; }
  inScope(test, scope = SCOPE) {
    for (let i = this.stack.length - 1; i >= 0; i--) { const t = this.stack[i].tag; if (test === t || (test instanceof RegExp && test.test(t))) return true; if (scope.has(t)) return false; }
    return false;
  }
  popTo(test) { while (this.stack.length > 1) { const t = this.stack.pop().tag; if (test === t || (test instanceof RegExp && test.test(t)) || (test instanceof Set && test.has(t))) return; } }
  imply(except) { while (IMPLIED.has(this.top.tag) && this.top.tag !== except) this.stack.pop(); }
  closeP() { if (this.inScope('p', BUTTON_SCOPE)) { this.imply('p'); this.popTo('p'); } }

  // ── 粗斜體這類「格式標籤」：跨區塊錯位時要能延續 ──
  marker() { this.format.push(null); }
  clearToMarker() { while (this.format.length && this.format.pop() !== null); }
  pushFormat(el) {
    let same = 0;
    for (let i = this.format.length - 1; i >= 0 && this.format[i]; i--) if (this.format[i].tag === el.tag && sameAttrs(this.format[i].attrs, el.attrs) && ++same === 3) { this.format.splice(i, 1); break; }
    this.format.push(el);
  }
  reconstruct() {
    const f = this.format;
    let i = f.length - 1;
    if (i < 0 || !f[i] || this.stack.includes(f[i])) return;
    while (i > 0 && f[i - 1] && !this.stack.includes(f[i - 1])) i--;
    for (; i < f.length; i++) f[i] = this.open(f[i].tag, f[i].attrs);
  }
  findFormat(tag) { for (let i = this.format.length - 1; i >= 0 && this.format[i]; i--) if (this.format[i].tag === tag) return this.format[i]; return null; }
  // HTML 標準的 adoption agency：<b><p>甲</b>乙</p> → 甲是粗體、乙不是，段落不會被切開
  adopt(tag) {
    if (this.top.tag === tag && !this.format.includes(this.top)) { this.stack.pop(); return; }
    for (let round = 0; round < 8; round++) {
      const el = this.findFormat(tag);
      if (!el) { this.endOther(tag); return; }
      const at = this.stack.indexOf(el);
      if (at < 0) { drop(this.format, el); return; }
      if (!this.elInScope(el)) return;
      let far = -1;
      for (let i = at + 1; i < this.stack.length; i++) if (SPECIAL.has(this.stack[i].tag)) { far = i; break; }
      if (far < 0) { this.stack.length = at; drop(this.format, el); return; }
      const block = this.stack[far], home = this.stack[at - 1];
      let mark = this.format.indexOf(el), last = block, i = far;
      for (let n = 1; ; n++) {
        let node = this.stack[--i];
        if (node === el) break;
        const f = this.format.indexOf(node);
        if (n > 3 && f >= 0) { this.format.splice(f, 1); if (f < mark) mark--; }
        if (!this.format.includes(node)) { this.stack.splice(i, 1); continue; }
        const copy = element(node.tag, node.attrs), k = this.format.indexOf(node);
        this.format[k] = copy; this.stack[i] = copy; node = copy;
        if (last === block) mark = k + 1;
        append(node, last);
        last = node;
      }
      detach(last);
      const foster = this.foster; this.foster = TABLE_PART.has(home.tag); this.place(last, home); this.foster = foster;
      const copy = element(el.tag, el.attrs);
      for (const c of block.children) { c.parent = copy; copy.children.push(c); }
      block.children = []; append(block, copy);
      const was = this.format.indexOf(el);
      this.format.splice(was, 1); if (was < mark) mark--;
      this.format.splice(mark, 0, copy);
      this.stack.splice(this.stack.indexOf(el), 1);
      this.stack.splice(this.stack.indexOf(block) + 1, 0, copy);
    }
  }
  elInScope(el) { for (let i = this.stack.length - 1; i >= 0; i--) { if (this.stack[i] === el) return true; if (SCOPE.has(this.stack[i].tag)) return false; } return false; }

  // ── 表格 ──
  // 目前在表格的哪個部分；在儲存格、標題裡面（或不在表格裡）回 null，照一般規則走
  tablePart() { for (let i = this.stack.length - 1; i > 0; i--) { const t = this.stack[i].tag; if (TABLE_PART.has(t) || t === 'colgroup') return t; if (t === 'td' || t === 'th' || t === 'caption' || SCOPE.has(t)) return null; } return null; }
  closeCell() {
    for (const t of ['td', 'th', 'caption']) if (this.inScope(t, TABLE_SCOPE)) { this.imply(); this.popTo(t); this.clearToMarker(); return; }
  }
  backTo(tags) { while (this.stack.length > 1 && !tags.has(this.top.tag)) this.stack.pop(); }
  tableStart(tag, attrs) {
    if (!this.inScope('table', TABLE_SCOPE)) return;   // 不在表格裡的 <tr>、<td>：標籤忽略，內容留著
    this.closeCell();
    if (tag === 'td' || tag === 'th') {
      if (!this.inScope('tr', TABLE_SCOPE)) this.tableStart('tr', Object.create(null));
      this.backTo(TR); this.open(tag, attrs); this.marker();
    } else if (tag === 'tr') {
      if (![...SECTION].some((t) => this.inScope(t, TABLE_SCOPE))) { this.backTo(TABLE); this.open('tbody', Object.create(null)); }
      this.backTo(SECTION); this.open('tr', attrs);
    } else if (tag === 'col') { if (this.top.tag !== 'colgroup') { this.backTo(TABLE); this.open('colgroup', Object.create(null)); } this.open('col', attrs, false); } else {
      this.backTo(TABLE); this.open(tag, attrs);
      if (tag === 'caption') this.marker();
    }
  }
  tableEnd(tag) {
    if (!this.inScope(tag, TABLE_SCOPE)) return;
    if (tag === 'td' || tag === 'th' || tag === 'caption') { this.imply(); this.popTo(tag); this.clearToMarker(); return; }
    this.closeCell();
    this.popTo(tag);
  }

  // ── 開始標籤 ──
  start(tag, attrs, selfClose) {
    const at = this.foreign();
    if (at) {
      if (!BREAKOUT.has(tag) && !(tag === 'font' && (attrs.color || attrs.face || attrs.size))) { this.open(tag, attrs, !selfClose); return; }
      while (this.foreign()) this.stack.pop();
    }
    if (tag === 'html' || tag === 'head') { merge(this.root.attrs, attrs, tag === 'html'); return; }
    if (tag === 'body') { merge(this.root.body, attrs, true); return; }
    if (tag === 'frameset' || tag === 'frame') return;
    if (tag === 'caption' || tag === 'colgroup' || tag === 'col' || tag === 'tr' || tag === 'td' || tag === 'th' || SECTION.has(tag)) { this.tableStart(tag, attrs); return; }
    const part = this.tablePart();
    if (part && tag === 'table') { this.tableEnd('table'); this.start(tag, attrs, selfClose); return; }
    if (part && tag !== 'script' && tag !== 'style' && tag !== 'template' && !(tag === 'input' && /^hidden$/i.test(attrs.type || ''))) {
      if (part === 'colgroup') this.stack.pop();
      if (tag === 'form') { if (!this.form) this.form = this.open(tag, attrs, false); return; }
      this.foster = true; this.startBody(tag, attrs); this.foster = false;
      return;
    }
    this.startBody(tag, attrs);
  }
  startBody(tag, attrs) {
    if (this.inSelect()) {
      if (tag === 'option' || tag === 'optgroup') { if (this.top.tag === 'option') this.stack.pop(); if (tag === 'optgroup' && this.top.tag === 'optgroup') this.stack.pop(); this.open(tag, attrs); return; }
      if (tag === 'select') { this.popTo('select'); return; }
      if (tag !== 'input' && tag !== 'textarea' && tag !== 'keygen') { if (tag === 'script' || tag === 'template') this.open(tag, attrs); return; }
      this.popTo('select');
    }
    if (CLOSES_P.has(tag)) {
      if (tag === 'form' && this.form) return;         // 表單不能包表單
      if (tag === 'li') this.closeItem(LI); else if (tag === 'dd' || tag === 'dt') this.closeItem(DD);
      this.closeP();
      if (HEADING.test(tag) && HEADING.test(this.top.tag)) this.stack.pop();
      const el = this.open(tag, attrs, !VOID.has(tag));
      if (tag === 'form') this.form = el;
      return;
    }
    if (FORMAT.has(tag)) {
      if (tag === 'a') { const old = this.findFormat('a'); if (old) { this.adopt('a'); drop(this.format, old); drop(this.stack, old); } }
      this.reconstruct();
      if (tag === 'nobr' && this.inScope('nobr')) { this.adopt('nobr'); this.reconstruct(); }
      this.pushFormat(this.open(tag, attrs));
      return;
    }
    if (HEAD_ONLY.has(tag)) { this.open(tag, attrs, !VOID.has(tag)); return; }
    if (tag === 'button' && this.inScope('button')) { this.imply(); this.popTo('button'); }
    if (tag === 'option' || tag === 'optgroup') { if (this.top.tag === 'option') this.stack.pop(); }
    if (tag === 'rb' || tag === 'rtc') { if (this.inScope('ruby')) this.imply(); } else if (tag === 'rp' || tag === 'rt') { if (this.inScope('ruby')) this.imply('rtc'); } else this.reconstruct();
    if (tag === 'image') tag = 'img';
    this.open(tag, attrs, !VOID.has(tag));
    if (tag === 'applet' || tag === 'marquee' || tag === 'object') this.marker();
  }
  closeItem(tags) {
    for (let i = this.stack.length - 1; i > 0; i--) {
      const t = this.stack[i].tag;
      if (tags.has(t)) { this.imply(t); this.popTo(t); return; }
      if (SPECIAL.has(t) && t !== 'address' && t !== 'div' && t !== 'p') return;
    }
  }
  inSelect() { for (let i = this.stack.length - 1; i > 0; i--) { const t = this.stack[i].tag; if (t === 'select') return true; if (t !== 'option' && t !== 'optgroup') return false; } return false; }
  // 目前在 svg／math 裡（而且不是可以放一般 HTML 的位置）
  foreign() {
    if (this.stack.length < 2 || TEXT_POINT.has(this.top.tag)) return false;
    for (let i = this.stack.length - 1; i > 0; i--) { const t = this.stack[i].tag; if (t === 'svg' || t === 'math') return true; if (SPECIAL.has(t) || TEXT_POINT.has(t)) return false; }
    return false;
  }

  // ── 結尾標籤 ──
  end(tag) {
    if (this.foreign()) {
      for (let i = this.stack.length - 1; i > 0; i--) { if (this.stack[i].tag === tag) { this.stack.length = i; return; } if (!this.foreignAt(i)) break; }
    }
    if (tag === 'html' || tag === 'body' || tag === 'head') return;
    if (TABLE_PART.has(tag) || tag === 'td' || tag === 'th' || tag === 'caption') { this.tableEnd(tag); return; }
    if (tag === 'colgroup') { if (this.top.tag === 'colgroup') this.stack.pop(); return; }
    const part = this.tablePart();
    if (part === 'colgroup') this.stack.pop();
    this.foster = !!part;
    this.endBody(tag);
    this.foster = false;
  }
  foreignAt(i) { for (; i > 0; i--) { const t = this.stack[i].tag; if (t === 'svg' || t === 'math') return true; } return false; }
  endBody(tag) {
    if (tag === 'p') { if (!this.inScope('p', BUTTON_SCOPE)) this.startBody('p', Object.create(null)); this.closeP(); return; }
    if (tag === 'br') { this.startBody('br', Object.create(null)); return; }
    if (tag === 'li') { if (this.inScope('li', LIST_SCOPE)) { this.imply('li'); this.popTo('li'); } return; }
    if (tag === 'dd' || tag === 'dt') { if (this.inScope(tag)) { this.imply(tag); this.popTo(tag); } return; }
    if (HEADING.test(tag)) { if (this.inScope(HEADING)) { this.imply(); this.popTo(HEADING); } return; }
    if (FORMAT.has(tag)) { this.adopt(tag); return; }
    if (tag === 'select') { if (this.inSelect()) this.popTo('select'); return; }
    if (tag === 'form') { const el = this.form; this.form = null; if (el && this.elInScope(el)) { this.imply(); drop(this.stack, el); } return; }
    if (BLOCK_END.has(tag)) { if (this.inScope(tag)) { this.imply(); this.popTo(tag); if (tag === 'applet' || tag === 'marquee' || tag === 'object') this.clearToMarker(); } return; }
    if (!VOID.has(tag)) this.endOther(tag);
  }
  endOther(tag) {
    for (let i = this.stack.length - 1; i > 0; i--) {
      if (this.stack[i].tag === tag) { this.imply(tag); this.popTo(tag); return; }
      if (SPECIAL.has(this.stack[i].tag)) return;
    }
  }

  text(s) {
    if (!s) return;
    if (this.foreign()) { this.place({ text: s, parent: null }); return; }
    const part = this.tablePart();
    if (part && /[^ \t\n\f\r]/.test(s)) { if (part === 'colgroup') this.stack.pop(); this.foster = true; this.reconstruct(); this.place({ text: s, parent: null }); this.foster = false; return; }
    if (!part && !this.inSelect()) this.reconstruct();
    this.place({ text: s, parent: null });
  }
  raw(tag, attrs, s) { this.start(tag, attrs, false); if (this.top.tag === tag) { if (s) this.place({ text: s, parent: null }); this.stack.pop(); } }
}
const TR = set('tr table template #root'), TABLE = set('table template #root'), LI = set('li'), DD = set('dd dt');
const HEAD_ONLY = set('base basefont bgsound link meta script style title template noframes');
const BLOCK_END = set('address article aside blockquote button center details dialog dir div dl fieldset figcaption figure footer form header hgroup listing main menu nav ol pre search section summary ul applet marquee object');

const drop = (list, x) => { const i = list.indexOf(x); if (i >= 0) list.splice(i, 1); };
function detach(node) { if (node.parent) { drop(node.parent.children, node); node.parent = null; } }
function append(parent, node) { detach(node); node.parent = parent; parent.children.push(node); }
// 相鄰的文字接在一起
function putText(home, at, node) {
  const prev = home.children[at - 1];
  if (node.tag || !prev || prev.tag) return false;
  prev.text += node.text;
  return true;
}
function merge(into, attrs, all) { if (all) for (const k in attrs) if (!(k in into)) into[k] = attrs[k]; }
function sameAttrs(a, b) { const x = Object.keys(a); return x.length === Object.keys(b).length && x.every((k) => a[k] === b[k]); }

// ── 切標籤 ──

const NAME = /[A-Za-z][^\s/>]*/y;
const ATTR = /[\s/]*(=?[^\s/>=]+|=)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/y;
const at = (re, s, i) => { re.lastIndex = i; return re.exec(s); };

export function parseHtml(html) {
  const s = String(html ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\u0000/g, ''), b = new Builder(), n = s.length;
  let i = 0, skipLine = false;
  const text = (from, to) => {
    if (to <= from) return;
    let t = decodeEntities(s.slice(from, to), { html: true });
    if (skipLine && t[0] === '\n') t = t.slice(1);   // <pre> 後面的第一個換行不算內容
    skipLine = false;
    b.text(t);
  };
  let from = 0;
  while (i < n) {
    const lt = s.indexOf('<', i);
    if (lt < 0) break;
    const c = s[lt + 1], letter = c === '/' ? s[lt + 2] : c;
    if (c === '!' || c === '?') {
      text(from, lt);
      i = from = endOfBang(s, lt, b);
      continue;
    }
    if (!letter || !/[A-Za-z]/.test(letter)) {
      if (c === '/' && letter) { text(from, lt); const gt = s.indexOf('>', lt); i = from = gt < 0 ? n : gt + 1; } else i = lt + 1;     // </ 後面不是字母：當成壞掉的註解
      continue;
    }
    text(from, lt);
    skipLine = false;
    const name = at(NAME, s, lt + (c === '/' ? 2 : 1))[0], attrs = Object.create(null);
    let j = lt + (c === '/' ? 2 : 1) + name.length, m;
    while ((m = at(ATTR, s, j))) { const k = m[1].toLowerCase(); if (!(k in attrs)) attrs[k] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '', { html: true, attr: true }); j = ATTR.lastIndex; }
    const gt = s.indexOf('>', j);
    if (gt < 0) { from = i = n; break; }              // 標籤沒寫完就結束：瀏覽器也是整個丟掉
    const selfClose = s[gt - 1] === '/' && !/[^\s/]/.test(s.slice(j, gt)), tag = name.toLowerCase();
    i = from = gt + 1;
    if (c === '/') { b.end(tag); continue; }
    if ((RAW.has(tag) || RCDATA.has(tag)) && !b.foreign()) {
      const stop = tag === 'plaintext' ? n : closeAt(s, tag, i), body = s.slice(i, stop);
      b.raw(tag, attrs, RCDATA.has(tag) ? decodeEntities(tag === 'textarea' ? body.replace(/^\n/, '') : body, { html: true }) : body);
      const end = s.indexOf('>', stop);
      i = from = stop >= n || end < 0 ? n : end + 1;
      continue;
    }
    b.start(tag, attrs, selfClose);
    skipLine = tag === 'pre' || tag === 'listing';
  }
  text(from, n);
  return b.root;
}
function closeAt(s, tag, from) { const re = new RegExp('</' + tag + '(?=[\\s/>])', 'gi'); re.lastIndex = from; const m = re.exec(s); return m ? m.index : s.length; }
// <!-- 註解 -->、<!doctype>、<![if …]>、<?xml …>、svg 裡的 CDATA：回結束的位置
function endOfBang(s, lt, b) {
  if (s.startsWith('<!--', lt)) {
    if (s[lt + 4] === '>') return lt + 5;
    if (s.startsWith('->', lt + 4)) return lt + 6;
    const re = /--!?>/g; re.lastIndex = lt + 4;
    const m = re.exec(s);
    return m ? m.index + m[0].length : s.length;
  }
  if (s.startsWith('<![CDATA[', lt) && b.foreign()) { const e = s.indexOf(']]>', lt); b.text(s.slice(lt + 9, e < 0 ? s.length : e)); return e < 0 ? s.length : e + 3; }
  const gt = s.indexOf('>', lt);
  return gt < 0 ? s.length : gt + 1;
}

// ── 走訪與查詢 ──

// fn(node) 回 false 就不進去裡面
export function walkTree(node, fn) {
  const stack = [node];
  while (stack.length) {
    const x = stack.pop();
    if (fn(x) === false || !x.children) continue;
    for (let i = x.children.length - 1; i >= 0; i--) stack.push(x.children[i]);
  }
}
const matcher = (test) => (typeof test === 'string' ? (x) => x.tag === test : test);
export function findAll(node, test) { const out = [], ok = matcher(test); walkTree(node, (x) => { if (x.tag && x !== node && ok(x)) out.push(x); }); return out; }
export function find(node, test) {
  const ok = matcher(test);
  let hit = null;
  walkTree(node, (x) => { if (hit) return false; if (x.tag && x !== node && ok(x)) hit = x; });
  return hit;
}
const SILENT = set('script style template noscript iframe xmp noembed noframes textarea select title');
// 元素裡的文字（不含程式與樣式）。sep：區塊之間塞什麼
export function textOf(node, sep = '') {
  if (!node) return '';
  if (!node.tag) return node.text;
  let out = '', fresh = true;      // fresh：剛塞過分隔（不用 endsWith，長文章每次檢查都要把整串攤平）
  walkTree(node, (x) => {
    if (!x.tag) { if (x.text) { out += x.text; fresh = false; } return true; }
    if (x !== node && SILENT.has(x.tag)) return false;
    if (sep && !fresh && (CLOSES_P.has(x.tag) || x.tag === 'br' || x.tag === 'tr' || x.tag === 'td' || x.tag === 'th')) { out += sep; fresh = true; }
    return true;
  });
  return out;
}
export const attr = (node, name) => node?.attrs?.[name] ?? '';
export const hasClass = (node, re) => !!node?.attrs?.class && re.test(node.attrs.class);
// style="…" → { 屬性: 值 }，名稱小寫、去掉 !important
export function styleOf(node) {
  const src = node?.attrs?.style;
  if (!src) return NONE;
  if (node.css) return node.css;
  const out = Object.create(null);
  for (const m of src.matchAll(/([-\w]+)\s*:\s*((?:"[^"]*"|'[^']*'|\([^)]*\)|[^;"'(])+)/g)) out[m[1].toLowerCase()] = m[2].replace(/\s*!important\s*$/i, '').trim();
  Object.defineProperty(node, 'css', { value: out });
  return out;
}
const NONE = Object.freeze(Object.create(null));
