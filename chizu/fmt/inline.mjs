// 行內 Markdown 的解析器。content 字串 → 有巢狀的 token；反向（tokensToInline）在 inline-write.mjs。
//
// 語法
//   **粗體** *斜體* ~~刪除~~ ==螢光== `程式碼` $數學$ $$置中數學$$
//   [文字](網址 "說明")　![說明|寬](圖片網址)　<https://…>、直接貼的 https://…、www.…、a@b.com
//   [[筆記]] [[筆記#標題|顯示文字]] [[筆記#^區塊]]　![[嵌入|寬]]　((b_區塊id))　#標籤　[^註腳] ^[直接寫的註腳]
//   [文字]{u} [文字]{c=taro} [文字]{bg=matcha}，可合寫 [文字]{u c=taro bg=matcha}
//   <u> <b> <i> <s> <mark> <sub> <sup> <kbd> <br> <span style> 等成對的 HTML；沒有成對、不認得的一律是文字
//   反斜線＋半形標點＝那個標點本身；換行＝換行
//
// 規則（跟 CommonMark 不同的地方，都是為了中文與「不亂吃使用者打的字」）
//   1. 粗斜體等符號旁邊只要有一邊是中文或全形標點，就不管標點規則：這是**「引號」**後面 會是粗體。
//   2. 底線不是語法：my_file_name、__init__ 原樣顯示。（讀 Markdown 檔時才認 _斜體_，見 dialect:'md'）
//   3. 兩邊都是數字的星號、~~、== 是文字：2*3*4。夾在英數字中間的單一星號也是文字：a*b*c；~~、== 頭尾都夾在英數字中間時同樣是文字：a==b||c==d。
//   4. 路徑與萬用字元 src/*.js、顏文字 (*^▽^*)、只有符號沒有字的單星號是文字。
//   5. $ 後面接數字＋中文（$100元）、NT$100、$PATH:$HOME 不是數學。
//   6. #標籤 前面要是開頭、空白或標點，而且不能全是數字：C#、#1、#FFD66B 都不是標籤。
//
// token：{ t, text, children?, …欄位 }，text 一律是看得到的純文字。
//   容器（有 children）：bold italic strike mark underline sub sup kbd、color bg（color:'taro'）、link（href, title?, auto?）、html（tag, open, close）
//   葉子：text br code math（display?）tag（target）wiki／embed（target, heading?, block?, alias?, w?, h?）
//         blockref（target）image（src, title?, w?, h?）footnote（target 或 inline＋children）comment（raw）
import { isSpace, isPunct, isCJK, isWord, isDigit, isAsciiWord, isAsciiPunct, charBefore, charAfter, isSafeHref, isSafeSrc } from './chars.mjs';
import { colorName, isColorName } from './palette.mjs';
import { isSize, isFace, lettersOf } from './letters.mjs';
import { decodeEntities } from './entities.mjs';

const SPECIAL = new Uint8Array(128);
for (const c of '\\`*~=$[]<#(!%^@\n') SPECIAL[c.charCodeAt(0)] = 1;
const SPECIAL_MD = SPECIAL.slice();
for (const c of '_&') SPECIAL_MD[c.charCodeAt(0)] = 1;
const QUICK = /[\\`*~=$[<#(%^@\n]|https?:\/\/|www\./i;
const QUICK_MD = /[\\`*~=$[<#(%^@\n_&]|https?:\/\/|www\./i;

// 成對的行內 HTML → token 種類；其他認得的標籤保留原樣（只顯示裡面的字）
const HTML_MARK = { b: 'bold', strong: 'bold', i: 'italic', em: 'italic', s: 'strike', del: 'strike', strike: 'strike', mark: 'mark', u: 'underline', ins: 'underline', sub: 'sub', sup: 'sup', kbd: 'kbd' };
const HTML_PLAIN = new Set('a abbr acronym bdi bdo big center cite code data dfn font label nobr output q rb rp rt ruby samp small span time tt var'.split(' '));
const HTML_VOID = new Set(['br', 'img', 'wbr']);
const OPEN_TAG = /<([A-Za-z][A-Za-z0-9-]*)((?:\s+[A-Za-z_:][\w:.-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/y;
const CLOSE_TAG = /<\/([A-Za-z][A-Za-z0-9-]*)\s*>/y;
const COMMENT = /<!--(?!-?>)([\s\S]*?)-->/y;
const DECLARATION = /<(?:\?[\s\S]*?\?|![A-Za-z][^>]*|!\[CDATA\[[\s\S]*?\]\])>/y;
const AUTOLINK = /<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>\u0000-\u0020]*)>/y;
const AUTOMAIL = /<([A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*)>/y;
const WIKI = /\[\[([^[\]\n]+)\]\]/y;
const FOOTNOTE = /\[\^([^\s[\]^]+)\]/y;
const BLOCKREF = /\(\((b_[A-Za-z0-9_-]{1,64})\)\)/y;
const PERCENT = /%%([\s\S]*?)%%/y;
const TAG = /#([\p{L}\p{N}\p{M}\p{Extended_Pictographic}\u200D\uFE0F_/-]+)/uy;
const SPAN = /\{([^{}\n]{1,60})\}/y;
const ENTITY = /&(?:#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{1,31});/y;
const URL_START = /https?:\/\/|www\./gi;
const MAIL_HEAD = /[A-Za-z0-9._%+-]+$/;
const MAIL_TAIL = /[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}(?![A-Za-z0-9-])/y;

const at = (re, s, i) => { re.lastIndex = i; return re.exec(s); };

// ── 對外 ──

// opts.dialect 'md'：讀 Markdown 檔用，多認 _斜體_、&實體;、參照式連結（opts.refs）
// opts.pos：token 附上 from、to（在 content 裡的位置）
// opts.strict：不套規則 3–5 的保護，沒成對的 HTML 也算標籤；opts.cjk false：不套規則 1。這兩個是檢查「別的 Markdown 軟體會怎麼看」用的
export function inlineTokens(content, opts = {}) {
  const s = String(content ?? '');
  if (!s) return [];
  if (!(opts.dialect === 'md' ? QUICK_MD : QUICK).test(s)) return [opts.pos ? { t: 'text', text: s, from: 0, to: s.length } : { t: 'text', text: s }];
  return new Parser(s, opts).run();
}

// 看得到的純文字（搜尋、字數、標題用）：註腳記號、註解、區塊引用不算內容
export function inlineText(content) {
  const s = String(content ?? '');
  return QUICK.test(s) ? tokensText(inlineTokens(s)) : s;
}
export function tokensText(tokens) {
  let out = '';
  for (const k of tokens) {
    if (k.t === 'footnote' || k.t === 'comment' || k.t === 'blockref') continue;
    out += k.children ? tokensText(k.children) : k.text;
  }
  return out;
}

// '筆記#標題|顯示' → { target, heading?, block?, alias? }
export function parseWiki(inner) {
  const bar = inner.search(/\\?\|/), head = bar < 0 ? inner : inner.slice(0, bar), out = {};
  const hash = head.indexOf('#');
  out.target = (hash < 0 ? head : head.slice(0, hash)).trim();
  const sub = hash < 0 ? '' : head.slice(hash + 1).trim();
  if (sub.startsWith('^')) out.block = sub.slice(1); else if (sub) out.heading = sub;
  if (bar >= 0) out.alias = inner.slice(bar + (inner[bar] === '\\' ? 2 : 1)).trim();
  return out;
}
export const wikiLabel = (w) => w.alias || (w.target && w.heading ? `${w.target} > ${w.heading.replace(/#/g, ' > ')}` : w.target || w.heading?.replace(/#/g, ' > ') || '');
// '300'、'300x200' → 尺寸
export function parseSize(s) {
  const m = /^\s*(\d{1,5})(?:x(\d{1,5}))?\s*$/.exec(s || '');
  return m ? { w: +m[1], ...(m[2] ? { h: +m[2] } : {}) } : null;
}
export const normRef = (label) => label.trim().replace(/\s+/g, ' ').toLowerCase().toUpperCase();

// 夾住的字左右是什麼，決定這串符號能不能當開頭／結尾
export function flank(prev, next, cjkFriendly = true) {
  const sp = isSpace(prev), sn = isSpace(next);
  if (sp || sn) return { open: !sn, close: !sp };
  const pp = isPunct(prev), pn = isPunct(next), cjk = cjkFriendly && (isCJK(prev) || isCJK(next));
  return { open: pp || cjk || !pn, close: pn || cjk || !pp };
}

// 直接貼在文字裡的網址到哪裡結束。中文文章常常網址後面不空格就接中文，全形標點一定不屬於網址；
// 中文字只有緊接在 / = # 這類分隔後面（例如 /wiki/起司）才算網址的一部分。
// strict 是 GitHub 的規則：到空白或 < 為止，後面緊接的中文也會被算進去
export function urlEnd(s, from, strict = false) {
  let i = from, cjkRun = false;
  if (strict) while (i < s.length && !/[\s<]/.test(s[i])) i++;
  else for (; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c <= 32 || c === 34 || c === 60 || c === 62 || c === 91 || c === 93 || c === 92 || c === 94 || c === 96 || (c >= 123 && c <= 125)) break;
    if (c < 128) { cjkRun = false; continue; }
    const ch = charAfter(s, i);
    if (isSpace(ch) || (isPunct(ch) && isCJK(ch))) break;
    if (isCJK(ch) && !cjkRun) { if (!/[/=#_\-%&?+.,:]/.test(s[i - 1])) break; cjkRun = true; }
    i += ch.length - 1;
  }
  for (;;) {                                         // 句尾的標點、沒成對的右括號不算
    const c = s[i - 1];
    if (/[?!.,:;*_~'"]/.test(c)) i--;
    else if (c === ')' && unbalanced(s, from, i)) i--;
    else break;
  }
  if (s.slice(from - 2, from) === '==' && s.slice(i - 2, i) === '==') i -= 2;
  return i;
}
function unbalanced(s, from, to) {
  let n = 0;
  for (let i = from; i < to; i++) { if (s[i] === '(') n++; else if (s[i] === ')') n--; }
  return n < 0;
}

export function isTagName(name) {
  return /[^\d/_-]/.test(name) && !isHexColor(name);
}
// #FFD66B、#fff 是色碼；#abc、#cafe 這種像英文字的當標籤
function isHexColor(s) {
  if (!/^(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return false;
  return /\d/.test(s) || /^(.)\1+$/.test(s) || (s.length >= 6 && /^[A-F]+$/.test(s));
}
const TAG_BEFORE = /[\s([{)\]}>*~|`,:;!?，。、；：！？…—（［｛【〔「『《〈“‘）］｝】〕」』》〉”’·]/;
export const tagCanStart = (s, i) => i === 0 || TAG_BEFORE.test(s[i - 1]);
export const TAG_CHAR = /[\p{L}\p{N}\p{M}\p{Extended_Pictographic}\u200D\uFE0F_/-]/u;

const MONEY = /\$\d[\d,]*(?:\.\d+)?\s?(?:[\u4E00-\u9FFF\u3000-\u303F\uFF00-\uFFEF])/y;
const SHELL_VAR = /^\{?[A-Za-z_]\w+\}?[^\w\s\\^{}]*$/;
// 從 i 開始是不是一段數學；是就回 { text, end, display? }
export function mathAt(s, i, strict = false) {
  if (s[i + 1] === '$') {
    const end = s.indexOf('$$', i + 2), text = end < 0 ? '' : s.slice(i + 2, end).trim();
    return text && s[i + 2] !== '$' ? { text, end: end + 2, display: true } : null;
  }
  const next = s[i + 1], prev = s[i - 1] || '';
  if (!next || isSpace(next)) return null;
  if (!strict && isDigit(next) && isAsciiWord(prev)) return null;   // US$5
  if (!strict && at(MONEY, s, i)) return null;                      // $100元
  for (let j = i + 1; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') { j++; continue; }
    if (c !== '$') continue;
    const after = s[j + 1] || '', text = s.slice(i + 1, j);
    if (after === '$' || isSpace(s[j - 1]) || (isDigit(after) && !/[\\^_{]/.test(text))) return null;
    if (!strict && /[A-Za-z_{(]/.test(after) && (SHELL_VAR.test(text) || (after === '(' && text[0] === '('))) return null;
    return { text, end: j + 1 };
  }
  return null;
}

// 萬用字元與註解符號：src/*.js、/**/、lib/* 裡的星號不是強調
function isGlob(s, from, n, next) {
  if (s[from - 1] !== '/') return false;
  return n === 1 ? !isWord(next) : n === 2 && next === '/';
}
const KAOMOJI = /^[^A-Za-z0-9\s]{1,9}$/;
const FACE = /[´`'ˊˋ゜ﾟ°≧≦^＾￣•･・∀▽ω◕｡‿≖⊙><_＿\-－━╯╰◡³]/;
// 符號對得起來，但其實是使用者打的字：a==b||c==d、*_*、*.*、(*^▽^*)、/*註解*/
function isPlainPair(s, op, cl) {
  if (op.ch === '~' || op.ch === '=') return op.wordy && cl.wordy;
  if (op.orig > 1 || cl.orig > 1) return false;
  if (op.prev === '/' && cl.next === '/') return true;
  if (cl.from - op.to > 12) return false;
  const text = s.slice(op.to, cl.from);
  if (!/[\p{L}\p{N}\p{Extended_Pictographic}`\]>]/u.test(text)) return true;
  return /[(（]/.test(op.prev) && /[)）]/.test(cl.next) && KAOMOJI.test(text) && FACE.test(text);
}

// ── 解析 ──
class Parser {
  constructor(src, opts) {
    this.s = src; this.i = 0;
    this.md = opts.dialect === 'md'; this.refs = opts.refs || null; this.pos = !!opts.pos; this.cjk = opts.cjk !== false; this.strict = !!opts.strict;
    this.special = this.md ? SPECIAL_MD : SPECIAL;
    this.first = this.last = null;                   // 節點串列；還沒配對的符號也先當節點放著
    this.delim = null; this.bracket = null;          // 強調符號堆疊、括號與 HTML 開標籤堆疊
    this.buf = ''; this.bufFrom = 0; this.rawFrom = 0;
    this.urlAt = -1;
  }

  run() {
    const s = this.s, n = s.length, special = this.special;
    this.findUrl(0);
    while (this.i < n) {
      let j = this.i;
      while (j < n && j !== this.urlAt) { const c = s.charCodeAt(j); if (c < 128 && special[c]) break; j++; }
      if (j > this.i) this.literal(s.slice(this.i, j), j);
      if (j >= n) break;
      if (j === this.urlAt) { this.bareUrl(); continue; }
      this.step(s[j]);
    }
    this.flush();
    this.emphasis(null);
    return this.collect(this.first);
  }

  step(ch) {
    switch (ch) {
      case '\\': return this.backslash();
      case '\n': return this.leaf({ t: 'br', text: '\n' }, this.i + 1);
      case '`': return this.code();
      case '$': return this.math();
      case '[': return this.openBracket();
      case ']': return this.closeBracket();
      case '<': return this.angle();
      case '!': return this.bang();
      case '(': return this.blockref();
      case '#': return this.tag();
      case '%': return this.percent();
      case '^': return this.caret();
      case '@': return this.mail();
      case '&': return this.entity();
      default: return this.delimiter(ch);
    }
  }

  // ── 節點 ──
  literal(text, end) {
    if (!this.buf) { this.bufFrom = this.i; this.rawFrom = this.i; }
    this.buf += text; this.i = end;
  }
  // 跳脫過的字：顯示的字和原文長度不一樣，要位置資訊時得自成一段
  decoded(text, end) {
    if (this.pos) this.flush();
    if (!this.buf) this.bufFrom = this.i;
    this.buf += text; this.i = end; this.rawFrom = end;
    if (this.pos) this.flush();
  }
  flush() {
    if (!this.buf) return;
    this.append({ t: 'text', text: this.buf }, this.bufFrom, this.i);
    this.buf = '';
  }
  append(tok, from, to) {
    const node = { tok, from, to, prev: this.last, next: null };
    if (this.last) this.last.next = node; else this.first = node;
    return (this.last = node);
  }
  leaf(tok, end) { this.flush(); this.append(tok, this.i, end); this.i = end; }
  one() { this.literal(this.s[this.i], this.i + 1); }

  collect(node) {
    const out = [];
    for (; node; node = node.next) {
      const k = node.tok, last = out[out.length - 1];
      if (k.t === 'text' && last?.t === 'text' && !this.pos) { last.text += k.text; continue; }
      if (k.t === 'text' && !k.text) continue;
      if (this.pos) { k.from = node.from; k.to = node.to; }
      out.push(k);
    }
    return out;
  }
  // open 之後的節點全部收成 children，換成一個容器 token
  wrap(open, make) {
    const inner = open.next;
    if (inner) inner.prev = null;
    open.next = null; this.last = open; open.to = this.i;
    const children = this.collect(inner);
    open.tok = make(children, tokensText(children));
  }

  // ── 各種語法 ──
  backslash() {
    const s = this.s, next = s[this.i + 1];
    if (next === '\n') return this.leaf({ t: 'br', text: '\n' }, this.i + 2);
    if (this.md && next === '(') {                   // AI 常用 \( … \) 寫數學
      const end = s.indexOf('\\)', this.i + 2), text = end < 0 ? '' : s.slice(this.i + 2, end).trim();
      if (text && !text.includes('\n') && /[\\^_=+<>]|^[A-Za-z]$|\d\s*[-*/]\s*\w/.test(text)) return this.leaf({ t: 'math', text }, end + 2);
    }
    if (isAsciiPunct(next)) return this.decoded(next, this.i + 2);
    return this.one();
  }

  code() {
    const s = this.s, from = this.i;
    let n = 1; while (s[from + n] === '`') n++;
    const end = this.closeTicks(from + n, n);
    if (end < 0) return this.literal('`'.repeat(n), from + n);
    let text = s.slice(from + n, end).replace(/\n/g, ' ');
    if (text.length > 2 && text[0] === ' ' && text[text.length - 1] === ' ' && /[^ ]/.test(text)) text = text.slice(1, -1);
    return this.leaf({ t: 'code', text }, end + n);
  }
  // 反引號一次全部記下來，否則很多沒成對的會變成平方時間
  closeTicks(from, n) {
    if (!this.ticks) {
      this.ticks = new Map();
      for (const m of this.s.matchAll(/`+/g)) { const l = m[0].length; if (!this.ticks.has(l)) this.ticks.set(l, { list: [], k: 0 }); this.ticks.get(l).list.push(m.index); }
    }
    const e = this.ticks.get(n);
    if (!e) return -1;
    while (e.k < e.list.length && e.list[e.k] < from) e.k++;
    return e.k < e.list.length ? e.list[e.k] : -1;
  }

  math() {
    const m = mathAt(this.s, this.i, this.strict);
    if (m) return this.leaf(m.display ? { t: 'math', text: m.text, display: true } : { t: 'math', text: m.text }, m.end);
    let n = 1; while (this.s[this.i + n] === '$') n++;
    return this.literal('$'.repeat(n), this.i + n);
  }

  tag() {
    const s = this.s, i = this.i, m = tagCanStart(s, i) || s.slice(i - 2, i) === '==' ? at(TAG, s, i) : null;
    const name = m ? m[1].replace(/[/-]+$/, '') : '';
    if (!name || !isTagName(name)) { let n = 1; while (s[i + n] === '#') n++; return this.literal('#'.repeat(n), i + n); }
    return this.leaf({ t: 'tag', text: '#' + name, target: name }, i + 1 + name.length);
  }

  blockref() {
    const m = at(BLOCKREF, this.s, this.i);
    return m ? this.leaf({ t: 'blockref', text: m[0], target: m[1] }, this.i + m[0].length) : this.one();
  }

  // Obsidian 的註解 %%…%%；「100%% 真的」這種前面緊貼英數字的不算
  percent() {
    const m = this.s[this.i + 1] === '%' && !isAsciiWord(charBefore(this.s, this.i)) ? at(PERCENT, this.s, this.i) : null;
    if (m && m[1].trim()) return this.leaf({ t: 'comment', text: '', raw: m[0] }, this.i + m[0].length);
    let n = 1; while (this.s[this.i + n] === '%') n++;
    return this.literal('%'.repeat(n), this.i + n);
  }

  entity() {
    const m = at(ENTITY, this.s, this.i);
    const text = m ? decodeEntities(m[0]) : '';
    return m && text !== m[0] ? this.decoded(text, this.i + m[0].length) : this.one();
  }

  // ── 網址與信箱 ──
  findUrl(from) {
    URL_START.lastIndex = from;
    for (let m; (m = URL_START.exec(this.s));) if (!/[A-Za-z0-9/]/.test(this.s[m.index - 1] || '')) { this.urlAt = m.index; return; }
    this.urlAt = -1;
  }
  bareUrl() {
    const s = this.s, from = this.i, www = /w/i.test(s[from]), end = urlEnd(s, from, this.strict), text = s.slice(from, end);
    this.findUrl(Math.max(end, from + 1));
    if (www ? !/^www\.[^\s./]+\.[^\s.]/i.test(text) : !/^https?:\/\/[^\s/?#.]/i.test(text)) return this.one();
    return this.leaf({ t: 'link', text, href: www ? 'https://' + text : text, auto: true, children: [{ t: 'text', text }] }, end);
  }
  mail() {
    const s = this.s, i = this.i;
    const head = this.buf ? MAIL_HEAD.exec(s.slice(Math.max(this.rawFrom, i - 64), i)) : null, tail = head ? at(MAIL_TAIL, s, i + 1) : null;
    if (!tail || /[/\w]/.test(s[i - head[0].length - 1] || '')) return this.one();
    const text = head[0] + '@' + tail[0], from = i - head[0].length;
    this.buf = this.buf.slice(0, this.buf.length - head[0].length); this.i = from;
    return this.leaf({ t: 'link', text, href: 'mailto:' + text, auto: true, children: [{ t: 'text', text }] }, from + text.length);
  }

  // ── 角括號：自動連結、註解、HTML ──
  angle() {
    const s = this.s, i = this.i;
    let m = at(AUTOLINK, s, i);
    if (m && isSafeHref(m[1])) return this.leaf({ t: 'link', text: m[1], href: m[1], auto: true, children: [{ t: 'text', text: m[1] }] }, i + m[0].length);
    if ((m = at(AUTOMAIL, s, i))) return this.leaf({ t: 'link', text: m[1], href: 'mailto:' + m[1], auto: true, children: [{ t: 'text', text: m[1] }] }, i + m[0].length);
    if ((m = at(COMMENT, s, i))) return this.leaf({ t: 'comment', text: '', raw: m[0] }, i + m[0].length);
    if ((m = at(CLOSE_TAG, s, i))) return this.closeTag(m);
    if ((m = at(OPEN_TAG, s, i))) return this.openTag(m);
    return this.strict && (m = at(DECLARATION, s, i)) ? this.stray(m) : this.one();
  }
  // 用不上的標籤：我們當文字顯示，別的軟體會當成 HTML 藏起來
  stray(m) { return this.strict ? this.leaf({ t: 'comment', text: '', raw: m[0] }, this.i + m[0].length) : this.one(); }
  openTag(m) {
    const name = m[1].toLowerCase(), end = this.i + m[0].length;
    if (HTML_VOID.has(name)) {
      if (name === 'br') return this.leaf({ t: 'br', text: '\n', raw: m[0] }, end);
      if (name === 'wbr') return this.leaf({ t: 'comment', text: '', raw: m[0] }, end);
      const a = tagAttrs(m[2]), src = a.src || '';
      if (!src || !isSafeSrc(src)) return this.stray(m);
      return this.leaf({ t: 'image', text: a.alt || '', src, ...(a.title ? { title: a.title } : {}), ...(parseSize(a.width) || {}), raw: m[0] }, end);
    }
    if ((!HTML_MARK[name] && !HTML_PLAIN.has(name)) || m[3]) return this.stray(m);
    // 後面根本沒有結尾標籤的就是文字，不用進堆疊（List<b>、a<i 之類）
    if (!this.closers) { this.closers = new Map(); for (const c of this.s.matchAll(/<\/([A-Za-z][A-Za-z0-9-]*)\s*>/g)) this.closers.set(c[1].toLowerCase(), c.index); }
    if (!(this.closers.get(name) >= end)) return this.stray(m);
    this.flush();
    const node = this.append({ t: 'text', text: m[0] }, this.i, end);
    this.i = end;
    this.bracket = { kind: 'html', name, attrs: m[2], raw: m[0], node, delim: this.delim, below: this.bracket };
  }
  closeTag(m) {
    const name = m[1].toLowerCase(), end = this.i + m[0].length;
    let op = this.bracket;
    while (op && !(op.kind === 'html' && op.name === name)) op = op.below;
    if (!op) return this.stray(m);
    this.flush(); this.emphasis(op.delim);
    this.i = end;
    this.wrap(op.node, (children, text) => htmlToken(op, m[0], children, text));
    this.bracket = op.below;
  }

  // ── 方括號 ──
  push(kind, len) {
    this.flush();
    const node = this.append({ t: 'text', text: this.s.slice(this.i, this.i + len) }, this.i, this.i + len);
    this.i += len;
    this.bracket = { kind, node, active: true, from: this.i, delim: this.delim, below: this.bracket };
  }
  openBracket() {
    const s = this.s, i = this.i;
    let m;
    if (s[i + 1] === '[' && (m = at(WIKI, s, i)) && m[1].trim() && m[1][0] !== '^' && !endsEscaped(m[1])) {
      const w = parseWiki(m[1]);
      if (w.target || w.heading || w.block) return this.leaf({ t: 'wiki', text: wikiLabel(w) || m[1], ...w }, i + m[0].length);
    }
    if (s[i + 1] === '^' && (m = at(FOOTNOTE, s, i))) return this.leaf({ t: 'footnote', text: `[${m[1]}]`, target: m[1] }, i + m[0].length);
    return this.push('link', 1);
  }
  bang() {
    const s = this.s, i = this.i;
    if (s[i + 1] !== '[') return this.one();
    const m = s[i + 2] === '[' ? at(WIKI, s, i + 1) : null;
    if (m && !endsEscaped(m[1])) {
      const w = parseWiki(m[1]), size = parseSize(w.alias);
      if (w.target || w.heading) { if (size) delete w.alias; return this.leaf({ t: 'embed', text: wikiLabel(w), ...w, ...size }, i + 1 + m[0].length); }
    }
    return this.push('image', 2);
  }
  caret() { return this.s[this.i + 1] === '[' ? this.push('note', 2) : this.one(); }

  closeBracket() {
    let op = this.bracket;
    while (op && op.kind === 'html') op = op.below;
    if (!op) return this.one();
    this.flush();
    const s = this.s, i = this.i, make = op.kind === 'note' ? noteMaker(s.slice(op.from, i), i + 1) : this.target(op, i + 1);
    if (!make) { this.dropBracket(op); return this.one(); }
    this.emphasis(op.delim);
    this.i = make.end;
    this.wrap(op.node, make.token);
    this.bracket = op.below;
    // 連結裡面不能再有連結
    if (op.kind === 'link' && make.link) for (let b = op.below; b; b = b.below) if (b.kind === 'link') b.active = false;
  }
  dropBracket(op) {
    if (this.bracket === op) { this.bracket = op.below; return; }
    for (let b = this.bracket; b; b = b.below) if (b.below === op) { b.below = op.below; return; }
  }
  // ] 後面接的是網址、{樣式} 還是參照；都不是就回 null（方括號是文字）
  target(op, i) {
    const s = this.s;
    let dest = s[i] === '(' ? linkDest(s, i, this.md) : null;
    if (!dest && s[i] === '{' && op.kind === 'link') { const m = at(SPAN, s, i), spans = m && parseSpan(m[1]); if (spans) return { end: i + m[0].length, token: (c, text) => spans.reduceRight((inner, k) => [{ ...k, text, children: inner }], c)[0] }; }
    if (!dest && this.refs) dest = this.reference(op, i);
    if (!dest || (op.kind === 'link' && !op.active)) return null;
    if (op.kind === 'image') { if (!dest.href || !isSafeSrc(dest.href)) return null; return { end: dest.end, token: (c, text) => imageToken(dest, text) }; }
    if (!isSafeHref(dest.href)) return null;
    return { end: dest.end, link: true, token: (c, text) => ({ t: 'link', text, href: dest.href, ...(dest.title ? { title: dest.title } : {}), children: unlink(c) }) };
  }
  reference(op, i) {
    const m = at(/\[((?:\\.|[^[\]\\]){0,999})\]/y, this.s, i), own = this.s.slice(op.from, this.i);
    const def = this.refs.get(normRef(m && m[1].trim() ? m[1] : own));
    return def ? { href: def.href, title: def.title, end: m ? i + m[0].length : i } : null;
  }

  // ── 強調符號（CommonMark 的分隔符號堆疊，配對條件換成上面的規則） ──
  delimiter(ch) {
    const s = this.s, from = this.i;
    let n = 1; while (s[from + n] === ch) n++;
    const to = from + n, prev = charBefore(s, from), next = charAfter(s, to);
    if ((ch === '~' || ch === '=') && n !== 2) return this.literal(s.slice(from, to), to);
    const f = ch === '_' ? flank(prev, next, false) : flank(prev, next, this.cjk);
    let { open, close } = f;
    if (ch === '_') { const o = open, c = close; open = o && (!c || isPunct(prev)); close = c && (!o || isPunct(next)); }
    const wordy = isAsciiWord(prev) && isAsciiWord(next);
    if (!this.strict && ((isDigit(prev) && isDigit(next)) || (ch === '*' && (isGlob(s, from, n, next) || (wordy && n === 1 && !this.md))))) open = close = false;
    if (!open && !close) return this.literal(s.slice(from, to), to);
    this.flush();
    const node = this.append({ t: 'text', text: s.slice(from, to) }, from, to);
    this.i = to;
    const d = { ch, n, orig: n, open, close, prev, next, from, to, node, below: this.delim, above: null, wordy };
    if (this.delim) this.delim.above = d;
    this.delim = d;
  }

  emphasis(bottom) {
    const floor = new Map();
    let cl = this.delim;
    while (cl && cl.below !== bottom) cl = cl.below;
    while (cl) {
      if (!cl.close) { cl = cl.above; continue; }
      const key = cl.ch + (cl.open ? 1 : 0) + (cl.orig % 3) + (cl.wordy ? 1 : 0), stop = floor.has(key) ? floor.get(key) : bottom;
      let op = cl.below;
      while (op && op !== bottom && op !== stop && !matches(op, cl)) op = op.below;
      const above = cl.above;
      if (!op || op === bottom || op === stop) {
        floor.set(key, cl.below);
        if (!cl.open) this.dropDelim(cl);
        cl = above; continue;
      }
      if (!this.strict && isPlainPair(this.s, op, cl)) { this.dropDelim(op); this.dropDelim(cl); cl = above; continue; }
      cl = this.pair(op, cl);
    }
    while (this.delim && this.delim !== bottom) this.dropDelim(this.delim);
  }
  pair(op, cl) {
    const ch = op.ch, use = ch === '~' || ch === '=' ? 2 : op.n >= 2 && cl.n >= 2 ? 2 : 1;
    const t = ch === '~' ? 'strike' : ch === '=' ? 'mark' : use === 2 ? 'bold' : 'italic';
    while (cl.below !== op) this.dropDelim(cl.below);
    op.n -= use; cl.n -= use;
    op.node.tok.text = op.node.tok.text.slice(use); cl.node.tok.text = cl.node.tok.text.slice(use);
    op.node.to -= use; cl.node.from += use;
    // op.node 與 cl.node 之間的節點收成一個容器
    const a = op.node.next === cl.node ? null : op.node.next, b = cl.node.prev;
    const node = { tok: null, from: op.node.to, to: cl.node.from, prev: op.node, next: cl.node };
    if (a) { a.prev = null; b.next = null; }
    const children = this.collect(a);
    node.tok = { t, text: tokensText(children), children };
    op.node.next = node; cl.node.prev = node;
    if (!op.n) { this.unlink(op.node); this.dropDelim(op); }
    if (cl.n) return cl;
    const above = cl.above;
    this.unlink(cl.node); this.dropDelim(cl);
    return above;
  }
  dropDelim(d) {
    if (d.below) d.below.above = d.above;
    if (d.above) d.above.below = d.below; else this.delim = d.below;
  }
  unlink(node) {
    if (node.prev) node.prev.next = node.next; else this.first = node.next;
    if (node.next) node.next.prev = node.prev; else this.last = node.prev;
  }
}

// ── 小零件 ──
// CommonMark 的「三的倍數」規則：避免 **粗*斜*粗** 的中間那顆星去配外層
const matches = (op, cl) => op.ch === cl.ch && op.open
  && !((cl.ch === '*' || cl.ch === '_') && (cl.open || op.close) && cl.orig % 3 !== 0 && (op.orig + cl.orig) % 3 === 0);
const endsEscaped = (s) => /\\*$/.exec(s)[0].length % 2 === 1;    // [[文字\]] 的右括號是文字
const noteMaker = (raw, end) => (raw.trim() ? { end, token: (children, text) => ({ t: 'footnote', text, inline: true, children }) } : null);
const imageToken = (dest, text) => {
  const m = /^(.*?)\|\s*(\d{1,5}(?:x\d{1,5})?)\s*$/s.exec(text), size = m ? parseSize(m[2]) : parseSize(text);
  return { t: 'image', text: m ? m[1] : size ? '' : text, src: dest.href, ...(dest.title ? { title: dest.title } : {}), ...size };
};
// 連結文字裡自動認出來的網址要退回文字
const unlink = (tokens) => tokens.flatMap((k) => (k.t === 'link' ? k.children : k.children ? [{ ...k, children: unlink(k.children) }] : [k]))
  .reduce((out, k) => { const last = out[out.length - 1]; if (k.t === 'text' && last?.t === 'text' && last.to === k.from) { out[out.length - 1] = { ...last, text: last.text + k.text, ...(k.to !== undefined ? { to: k.to } : {}) }; } else out.push(k); return out; }, []);

// {u c=taro bg=matcha size=l font=kai} → 由外到內的容器；有任何一個不認得就整個當文字
export function parseSpan(str) {
  const out = [], seen = new Set();
  for (const part of str.trim().split(/\s+/)) {
    const [k, v] = part.split('=');
    if (seen.has(k)) return null;
    seen.add(k);
    if (k === 'u' && v === undefined) out.push({ t: 'underline' });
    else if (k === 'c' && isColorName(v)) out.push({ t: 'color', color: v });
    else if (k === 'bg' && isColorName(v)) out.push({ t: 'bg', color: v });
    else if (k === 'size' && isSize(v)) out.push({ t: 'size', size: v });
    else if (k === 'font' && isFace(v)) out.push({ t: 'font', font: v });
    else return null;
  }
  // 大小、字體放在最外層：底色和底線才會跟著字的高度
  const outer = (k) => k.t === 'size' || k.t === 'font';
  return out.length ? [...out.filter(outer), ...out.filter((k) => !outer(k))] : null;
}

export function tagAttrs(src) {
  const out = {};
  for (const m of src.matchAll(/([A-Za-z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) out[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  return out;
}
function htmlToken(op, close, children, text) {
  const mark = HTML_MARK[op.name], a = tagAttrs(op.attrs), style = a.style || '';
  const css = (p) => { const m = new RegExp(`(?:^|;)\\s*${p}\\s*:\\s*([^;]+)`, 'i').exec(style); return m ? m[1].trim() : ''; };
  const raw = { open: op.raw, close };
  const bg = colorName(css('background-color') || css('background'));
  if (op.name === 'mark' && bg && bg !== 'cheese') return { t: 'bg', color: bg, text, children, ...raw };
  if (mark) return { t: mark, text, children, ...raw };
  if (op.name === 'a' && a.href && isSafeHref(a.href)) return { t: 'link', text, href: a.href, ...(a.title ? { title: a.title } : {}), children: unlink(children), ...raw };
  if (op.name === 'code' || op.name === 'tt' || op.name === 'samp') return { t: 'code', text, ...raw };
  let inner = children;
  const fg = colorName(css('color') || a.color);
  if (/underline/i.test(css('text-decoration'))) inner = [{ t: 'underline', text, children: inner }];
  if (bg) inner = [{ t: 'bg', color: bg, text, children: inner }];
  if (fg) inner = [{ t: 'color', color: fg, text, children: inner }];
  const letter = lettersOf(css('font-size'), css('font-family'));
  if (letter.size) inner = [{ t: 'size', size: letter.size, text, children: inner }];
  if (letter.font) inner = [{ t: 'font', font: letter.font, text, children: inner }];
  return inner !== children ? { ...inner[0], ...raw } : { t: 'html', tag: op.name, text, children, ...raw };
}

// (網址 "說明")；網址有空白時要用 <> 包起來，括號要成對
export function linkDest(s, i, md) {
  const un = (x) => { const y = x.replace(/\\([!-/:-@[-`{-~])/g, '$1'); return md ? decodeEntities(y) : y; };
  const skip = (j) => { while (s[j] === ' ' || s[j] === '\t' || s[j] === '\n') j++; return j; };
  let j = skip(i + 1), href;
  if (s[j] === '<') {
    const m = at(/<((?:\\.|[^<>\\\n])*)>/y, s, j);
    if (!m) return null;
    href = un(m[1]); j += m[0].length;
  } else {
    const from = j;
    let depth = 0;
    for (; j < s.length; j++) {
      const c = s[j];
      if (c === '\\' && isAsciiPunct(s[j + 1])) { j++; continue; }
      if (c.charCodeAt(0) <= 32 || c === '\u3000') break;
      if (c === '(') { if (++depth > 32) return null; } else if (c === ')') { if (!depth) break; depth--; }
    }
    if (depth) return null;
    href = un(s.slice(from, j));
  }
  const gap = skip(j);
  let title;
  if (gap > j) {
    const m = at(/"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|\(((?:\\.|[^()\\])*)\)/y, s, gap);
    if (m) { title = un(m[1] ?? m[2] ?? m[3]); j = skip(gap + m[0].length); } else j = gap;
  }
  return s[j] === ')' ? { href, title, end: j + 1 } : null;
}
