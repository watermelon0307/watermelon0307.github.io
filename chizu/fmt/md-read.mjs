// Markdown → 區塊。照 CommonMark／GFM／Obsidian 的寫法，縮排放寬一點（很多人用兩格縮排接在 1. 底下）。
// 看不懂的（沒見過的 HTML、註解、沒用到的參照定義…）收成 raw 區塊，原文一字不改。
import { newBlock, newBlockId, MAX_INDENT } from './blocks.mjs';
import { inlineTokens, linkDest, mathAt, normRef, tagAttrs, tokensText, isTagName } from './inline.mjs';
import { tokensToInline, sameInline } from './inline-write.mjs';
import { trimEndSp, isSafeSrc } from './chars.mjs';
import { parseYaml, YamlError } from './yaml.mjs';
import { mediaKind, fileName } from './media.mjs';
import { typedFallback } from './md-typed.mjs';

const LIST = /^(?:([-*+])|(\d{1,9})([.)]))(?:([ \t]+)|$)/;
const FENCE = /^(?:(`{3,})([^`]*)|(~{3,})(.*))$/;             // 反引號圍欄的說明裡不能再有反引號，那是行內程式碼
const HR = /^(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const TABLE_RULE = /^[ \t]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
const TASK = /^\[([^\]\n])\](?:[ \t]+|$)/;
const CALLOUT = /^\[!([^\]\n]+)\]([+-]?)(?:[ \t]+(.*))?$/;
const FOOT_DEF = /^\[\^([^\s[\]^]+)\]:[ \t]*/;
const REF_DEF = /^\[((?:\\.|[^[\]\\]){1,999})\]:[ \t]*(?=\S)/;
const ATTR = /[ \t]*<!-- chizu (\{.*\}) -->[ \t]*$/;
const MARKER = /^<!-- chizu:(columns|col|end)(?: (\{.*\}))? -->$/;
const HTML_BLOCK = new Set('address article aside base basefont blockquote body caption center col colgroup dd details dialog dir div dl dt fieldset figcaption figure footer form frame frameset h1 h2 h3 h4 h5 h6 head header hr html iframe legend li link main menu menuitem nav noframes ol optgroup option p param search section summary table tbody td tfoot th thead title tr track ul'.split(' '));
const HTML_KNOWN = new Set([...HTML_BLOCK, ...'a abbr audio b bdi bdo big br button canvas cite code data datalist del dfn em embed font i img input ins kbd label map mark meter noscript object output picture pre progress q rp rt ruby s samp script select slot small source span strike strong style sub sup svg template textarea time tt u var video wbr'.split(' ')]);
const MATH_LINE = /^\$\$(?:[ \t]*$|[^$]*\$\$[ \t]*$|[^$]+$)/;               // 整行數學，或一段數學的開頭
const OWN_KEYS = new Set(['id', 'type', 'content', 'rows', 'cols', '__proto__']);      // 註解不能改內容，只能補屬性
const DEEP = 40;                                          // 引用裡的引用…超過這麼多層就當文字，不然會塞爆呼叫堆疊
const CAN_START = new Set('`~#>$<|-*_+[:%\\0123456789'.split(''));       // 段落中間，只有這些字開頭的行才可能是新區塊

// 縮排幾格（Tab 補到 4 的倍數）與第一個字的位置
function indentOf(line) {
  let col = 0, i = 0;
  for (; i < line.length; i++) { const c = line.charCodeAt(i); if (c === 32) col++; else if (c === 9) col += 4 - (col % 4); else break; }
  return { ind: col, at: i };
}
function dedent(line, cols) {
  let col = 0, i = 0;
  while (i < line.length && col < cols) { const c = line.charCodeAt(i); if (c === 32) col++; else if (c === 9) col += 4 - (col % 4); else break; i++; }
  return (col > cols ? ' '.repeat(col - cols) : '') + line.slice(i);
}
const isBlank = (line) => { for (let i = 0; i < line.length; i++) { const c = line.charCodeAt(i); if (c !== 32 && c !== 9) return false; } return true; };

// 表格一列切成格子；\| 是格子裡的直線
export function splitRow(line) {
  const s = line.trim(), cells = [];
  let start = s[0] === '|' ? 1 : 0;
  const end = s.endsWith('|') && !s.endsWith('\\|') ? s.length - 1 : s.length;
  // 以位置切片，只解開格子裡的 \|。保留全形空格等原文，長空白不必反覆回頭找結尾。
  let escaped = false;
  for (let i = start; i <= end; i++) {
    if (i < end) {
      if (s.charCodeAt(i) !== 124) continue;
      if (s.charCodeAt(i-1) === 92) { escaped = true; continue; }
    }
    let stop = i;
    while (start < stop && (s[start] === ' ' || s[start] === '\t')) start++;
    while (stop > start && (s[stop-1] === ' ' || s[stop-1] === '\t')) stop--;
    const cell = s.slice(start, stop);
    cells.push(escaped ? cell.replaceAll('\\|', '|') : cell);
    escaped = false;
    start = i + 1;
  }
  return cells.length ? cells : [''];
}

const MAY_CHANGE = /[\[&\\<^*_]/;

// Obsidian 的提示框種類 → 我們的五種語氣
export const TONE = { note: 'note', info: 'note', todo: 'note', abstract: 'note', summary: 'note', tldr: 'note', example: 'note', tip: 'tip', hint: 'tip', important: 'tip', success: 'tip', check: 'tip', done: 'tip', idea: 'idea', question: 'idea', help: 'idea', faq: 'idea', warning: 'warn', caution: 'warn', attention: 'warn', danger: 'warn', error: 'warn', bug: 'warn', failure: 'warn', fail: 'warn', missing: 'warn', warn: 'warn', quote: 'quote', cite: 'quote' };
export const TONE_NAME = { note: 'note', tip: 'tip', warn: 'warning', idea: 'idea', quote: 'quote' };
const calloutFields = (type) => {
  const tone = TONE[type.split('|')[0].trim().toLowerCase()] || 'note';
  return { tone, ...(TONE_NAME[tone] === type ? {} : { callout: type }) };
};

// 這個清單記號是不是在上一項的「裡面」
const inside = (t, ind, m) => ind >= t.offset || (ind >= t.ind + 2 && (t.ordered !== (m[2] !== undefined) || (m[2] !== undefined && +m[2] === 1)));

class MdReader {
  constructor(opts) {
    this.out = []; this.refs = new Map(); this.later = []; this.warnings = [];
    this.vault = opts.vault || null; this.segments = opts.segments ? [] : null;
    this.depth = 0;
    this.swap = new Map();                            // 最後要換掉的區塊 → 換成哪些
    this.pendingAttrs = null; this.fixed = new WeakSet();     // fixed：前面有註解標明的區塊，不併進引用
  }

  add(type, fields, indent) {
    // 各種語法只傳進本次新建的欄位，縮排一併交給 newBlock 限制。
    fields.indent = indent;
    const b = newBlock(type, fields);
    if (this.pendingAttrs) { this.apply(b, this.pendingAttrs); this.fixed.add(b); this.pendingAttrs = null; }
    this.out.push(b);
    return b;
  }
  // 參照式連結可能寫在後面，引用的第一段則會合併到上層。單純的文字可以直接填入。
  text(b, key, raw, opts) {
    if ((this.mergeLevel != null && b.type === 'paragraph') || opts?.title ||
        (opts?.task && raw.includes('📅')) || MAY_CHANGE.test(raw)) {
      this.later.push({ b, key, raw, opts });
    } else b[key] = raw;
    return b;
  }
  apply(b, attrs) {
    for (const [k, v] of Object.entries(attrs)) if (!OWN_KEYS.has(k)) b[k] = v;
    b.indent = Math.max(0, Math.min(MAX_INDENT, Math.round(+b.indent) || 0));
  }

  // ── 主迴圈 ── lines 已經去掉外層的 > 或縮排；base 是這一段的縮排層級
  run(lines, base, root = false) {
    const stack = [], outer = this.recent;            // stack：目前在哪幾層清單項目裡 { ind, offset, ordered, delim }
    let i = 0, seg = null;
    this.depth++;
    this.recent = [];                                 // 每一層最近的那個區塊：獨立一行的 ^代號 要認得它在說誰
    while (i < lines.length) {
      if (isBlank(lines[i])) { i++; continue; }
      const { ind, at } = indentOf(lines[i]), s = lines[i].slice(at), m = this.itemMarker(s, ind, stack);
      if (!m) while (stack.length && ind < Math.min(top(stack).offset, top(stack).ind + 2)) stack.pop();
      if (root && (m ? !stack.some((t) => inside(t, ind, m)) : !stack.length)) { this.closeSegment(seg); seg = { from: i, blocks: this.out.length }; }
      const count = this.out.length;
      if (m) i = this.item(lines, i, ind, s, m, stack, base);
      else i = this.block(lines, i, s, ind, stack.length ? Math.min(top(stack).offset, ind) : 0, base + stack.length, stack);
      if (this.out.length > count) { const depth = m ? stack.length - 1 : stack.length; this.recent.length = depth; this.recent[depth] = this.out[count]; }
      if (seg) seg.to = i;
    }
    this.recent = outer; this.depth--;
    this.closeSegment(seg);
  }
  closeSegment(seg) {
    if (seg && this.segments) this.segments.push({ from: seg.from, to: seg.to, blocks: this.out.slice(seg.blocks) });
  }
  itemMarker(s, ind, stack) {
    if (!LIST.test(s) || HR.test(s)) return null;
    return stack.length || ind < 4 ? LIST.exec(s) : null;
  }

  // ── 清單項目 ──
  item(lines, i, ind, s, m, stack, base) {
    const ordered = m[2] !== undefined, n = +m[2], width = m[0].length - (m[4]?.length || 0);
    let before = null;
    while (stack.length && !inside(top(stack), ind, m)) before = stack.pop();
    const gap = m[4] ? indentOf(m[4]).ind : 1, offset = ind + width + (gap > 4 ? 1 : gap);
    let rest = s.slice(m[0].length);
    if (gap > 4) rest = ' '.repeat(gap - 1) + rest;
    const type = ordered ? 'numbered' : 'bullet', fields = {};
    if (ordered) {
      const same = before && before.ordered && before.delim === m[3];
      if (!same && (n !== 1 || before?.ordered)) fields.start = n;
    }
    stack.push({ ind, offset, ordered, delim: m[3] });
    const level = base + stack.length - 1, task = TASK.exec(rest);
    if (task) {
      const mark = task[1], box = { checked: /[xX]/.test(mark), ...(/[ xX]/.test(mark) ? {} : { mark }), ...(ordered ? { ordered: n } : {}) };
      const b = this.add('checkbox', box, level);
      const [text, next] = this.gather(lines, i, rest.slice(task[0].length), stack);
      this.text(b, 'content', text, { task: true });
      return next;
    }
    const b = this.add(type, fields, level);
    if (this.startsBlock(rest, lines[i + 1])) { lines[i] = ' '.repeat(offset) + rest; return i; }     // - # 標題、- - 巢狀
    const [text, next] = this.gather(lines, i, rest, stack);
    this.text(b, 'content', text);
    return next;
  }
  startsBlock(rest, next) {
    if (!rest || !CAN_START.has(rest[0])) return false;
    return LIST.test(rest) || HR.test(rest) || FENCE.test(rest) || /^#{1,6}(?:[ \t]|$)/.test(rest) || rest[0] === '>' || MATH_LINE.test(rest) || (rest.includes('|') && next !== undefined && this.isTable(rest, next));
  }

  // 一段文字延伸到哪裡：遇到空行或新區塊為止。回 [文字, 下一行]
  gather(lines, i, first, stack) {
    const rows = [first], bare = stack.length > 0 && (!first || /^<!-- chizu \{.*\} -->[ \t]*$/.test(first));
    let j = i + 1;
    for (; j < lines.length; j++) {
      if (isBlank(lines[j])) break;
      const { ind, at } = indentOf(lines[j]), s = lines[j].slice(at);
      // 項目本身還沒有字：縮進來的那一行是它的內容，沒縮進來的跟它無關
      if (bare && rows.length === 1 && (ind < top(stack).offset || this.startsBlock(s, lines[j + 1]))) break;
      if (CAN_START.has(s[0]) && this.interrupts(s, ind, stack, lines[j + 1])) break;
      rows.push(s);
    }
    if (!first && rows.length > 1) rows.shift();
    return [joinLines(rows), j];
  }
  interrupts(s, ind, stack, next) {
    const list = LIST.exec(s), rel = ind - (stack.length ? Math.min(top(stack).offset, ind) : 0);
    // 縮排比目前的項目淺，就是外層清單的下一項；同一層的「2.」不能打斷段落（避免把「2026. 」這種句子當清單）
    if (list) return HR.test(s) || (!!stack.length && ind < top(stack).offset) || (rel < 4 && list[0].length < s.length && (list[1] !== undefined || +list[2] === 1));
    if (rel >= 4) return false;
    switch (s[0]) {
      case '`': case '~': return FENCE.test(s);
      case '#': return /^#{1,6}(?:[ \t]|$)/.test(s);
      case '>': return true;
      case '$': return MATH_LINE.test(s);
      case '<': return /^<!-- chizu/.test(s) || (htmlKind(s) > 0 && htmlKind(s) < 7);
      case '-': case '*': case '_': return HR.test(s);
      case '[': return FOOT_DEF.test(s);
      case ':': return /^:::+[ \t]*\S/.test(s);
      case '%': return /^%%/.test(s) && !/%%.*%%/.test(s);
      case '\\': return /^\\\[/.test(s) && looksMath(s);
      default: return s.includes('|') && next !== undefined && this.isTable(s, next);
    }
  }
  isTable(head, rule) {
    if (!rule.includes('-') || !TABLE_RULE.test(rule) || !head.includes('|') || (!rule.includes('|') && !/:/.test(rule))) return false;
    return Math.abs(splitRow(head).length - splitRow(rule).length) <= (rule.includes('|') ? 1 : 0);
  }

  untilBlank(lines, i) { let j = i; while (j < lines.length && !isBlank(lines[j])) j++; return lines.slice(i, j).join('\n'); }

  // ── 各種區塊。strip：這一層清單吃掉的縮排；回下一行的位置 ──
  block(lines, i, s, ind, strip, level, stack) {
    const rel = ind - strip;
    if (rel >= 4) return this.indentedCode(lines, i, strip, level);
    switch (s[0]) {
      case '`': case '~': { const m = FENCE.exec(s); if (m) return this.fence(lines, i, m[1] || m[3], m[2] ?? m[4], ind, level); break; }
      case '#': if (/^#{1,6}(?:[ \t]|$)/.test(s)) return this.heading(s, i, level); break;
      case '>': if (this.depth <= DEEP) return this.quote(lines, i, strip, level, stack); break;
      case '$': if (s.startsWith('$$')) { const n = this.math(lines, i, s, strip, level, '$$', '$$'); if (n) return n; } break;
      case '\\': if (s.startsWith('\\[') && looksMath(this.untilBlank(lines, i))) { const n = this.math(lines, i, s, strip, level, '\\[', '\\]'); if (n) return n; } break;
      case '<': { const n = this.html(lines, i, s, strip, level); if (n) return n; break; }
      case '[': { const n = this.definition(lines, i, s, strip, level, stack); if (n) return n; break; }
      case ':': { const n = this.directive(lines, i, s, strip, level); if (n) return n; break; }
      case '%': if (s.startsWith('%%')) { const n = this.percent(lines, i, s, strip, level); if (n) return n; } break;
      case '-': case '*': case '_': if (HR.test(s)) { this.add('divider', {}, level); return i + 1; } break;
    }
    if (s.includes('|') && i + 1 < lines.length && this.isTable(s, lines[i + 1])) return this.table(lines, i, level);
    return this.paragraph(lines, i, s, level, stack);
  }

  heading(s, i, level) {
    const m = /^#+/.exec(s), text = s.slice(m[0].length).replace(/^[ \t]+/, '').replace(/(?:^|[ \t]+)#+[ \t]*$/, '');
    this.text(this.add('heading', { level: m[0].length }, level), 'content', trimEndSp(text));
    return i + 1;
  }

  paragraph(lines, i, s, level, stack) {
    const rows = [s];
    let j = i + 1;
    for (; j < lines.length; j++) {
      if (isBlank(lines[j])) break;
      const { ind, at } = indentOf(lines[j]), t = lines[j].slice(at);
      const under = ind >= (stack.length ? Math.min(top(stack).offset, top(stack).ind + 2) : 0) && ind - (stack.length ? top(stack).offset : 0) < 4 && /^(=+|-+)[ \t]*$/.exec(t);
      if (under) {
        this.text(this.add('heading', { level: t[0] === '=' ? 1 : 2 }, level), 'content', trimEndSp(joinLines(rows)));
        return j + 1;
      }
      if (CAN_START.has(t[0]) && this.interrupts(t, ind, stack, lines[j + 1])) break;
      rows.push(t);
    }
    const text = joinLines(rows);
    // 單獨一行的 ^代號：是前面那整個區塊（表格、引用、程式碼）的代號
    const owner = /^\^[A-Za-z0-9_-]+$/.test(text) && (this.recent[stack.length] || this.recent[stack.length - 1]);
    if (owner) { setAnchor(owner, text.slice(1)); return j; }
    // 只有 <br> 的幾行是空行：引用裡要併成一段（才數得對），其他地方是幾個空段落
    if (/^(?:<br\s*\/?>)?\s*$/i.test(text)) {
      if (level === this.mergeLevel) this.text(this.add('paragraph', {}, level), 'content', '\n'.repeat(rows.length - 1));
      else for (const _ of rows) this.add('paragraph', {}, level);
      return j;
    }
    if (!this.media(text, level)) this.text(this.add('paragraph', {}, level), 'content', text);
    return j;
  }

  // 整段只有圖片或嵌入：變成圖片、影音、引用區塊；夾在文字裡的留在行內
  media(text, level) {
    if (!/^\[?!\[/.test(text)) return false;
    const anchor = /\s\^([A-Za-z0-9_-]+)$/.exec(text), attr = text.includes('<!-- chizu ') && ATTR.exec(text);
    const list = this.mediaBlocks(text.slice(0, (attr || anchor || { index: text.length }).index), level);
    if (!list) return false;
    list.forEach((b, i) => { if (!i && this.pendingAttrs) { this.apply(b, this.pendingAttrs); this.fixed.add(b); this.pendingAttrs = null; } this.out.push(b); });
    const last = list[list.length - 1], a = attr && readAttrs(attr[1]);
    if (a) this.apply(last, a);
    if (anchor) setAnchor(last, anchor[1]);
    return true;
  }
  mediaBlocks(text, level) {
    const items = inlineTokens(text, { dialect: 'md' }).filter((k) => !(k.t === 'br' || (k.t === 'text' && !k.text.trim())));
    const found = items.map((k) => {
      const inner = k.t === 'link' && k.children.length === 1 ? k.children[0] : k, b = inner.t === 'image' || inner.t === 'embed' ? mediaBlock(inner, this.vault) : null;
      return b && inner !== k ? { ...b, href: k.href } : b;
    });
    return found.length && !found.includes(null) ? found.map(({ type, ...f }) => newBlock(type, { ...f, indent: Math.min(MAX_INDENT, level) })) : null;
  }

  fence(lines, i, mark, info, ind, level) {
    const close = new RegExp('^ {0,3}' + mark[0] + '{' + mark.length + ',}[ \\t]*$'), body = [];
    let j = i + 1;
    for (; j < lines.length; j++) { const l = dedent(lines[j], ind); if (close.test(l)) { j++; break; } body.push(l); }
    this.codeBlock(info.trim(), body.join('\n'), level);
    return j;
  }
  codeBlock(info, content, level) {
    const typed = /(?:^|\s)chizu:([a-z0-9]+)(?:\s+(\S.*))?$/.exec(info), lang = info.split(/\s+/)[0];
    if (typed) {
      const type = typed[1];
      if (type === 'raw') { this.add('raw', { format: typed[2] || '', content }, level); return; }
      if (type === 'code') { this.add('code', { lang: lang.startsWith('chizu:') ? '' : lang, content, ...(typed[2] ? { meta: typed[2] } : {}) }, level); return; }
      if (['terminal', 'json', 'calc', 'mindmap', 'diagram', 'math'].includes(type)) { this.add(type, { content }, level); return; }
    }
    if (lang === 'calc' || lang === 'mindmap' || lang === 'diagram') { this.add(lang, { content }, level); return; }
    if (lang === 'mermaid' && info === lang && /^\s*(?:graph|flowchart)\b/.test(content)) { this.add('diagram', { content }, level); return; }
    const meta = info.slice(lang.length).trim();
    this.add('code', { lang, content, ...(meta ? { meta } : {}) }, level);
  }
  indentedCode(lines, i, strip, level) {
    const body = [];
    let j = i;
    for (; j < lines.length; j++) { if (isBlank(lines[j])) body.push(''); else if (indentOf(lines[j]).ind - strip >= 4) body.push(dedent(lines[j], strip + 4)); else break; }
    // 進入和離開都按相同的空行定義。若 trim() 把全形空格或不換行空格也吃掉，
    // 只有那些字元的縮排行就會退回原位置，讓整篇筆記讀不完。
    while (body.length && isBlank(body[body.length - 1])) { body.pop(); j--; }
    // 中文文章常用四個空白當段首縮排，那是段落不是程式碼
    if (body.every((l) => !l || isProse(l))) { for (const l of body) if (l.trim()) this.text(this.add('paragraph', {}, level), 'content', trimEndSp(l.replace(/^[ \t]+/, ''))); return j; }
    this.add('code', { lang: '', content: body.join('\n') }, level);
    return j;
  }

  math(lines, i, s, strip, level, open, close) {
    const one = s.trimEnd();
    if (one.length > open.length + close.length && one.endsWith(close) && !one.slice(open.length, -close.length).includes(close)) {
      this.add('math', { content: one.slice(open.length, -close.length).trim() }, level);
      return i + 1;
    }
    const head = one.slice(open.length);
    if (head.includes(close)) return 0;               // $$x$$ 後面還有字：是行內的
    const body = head.trim() ? [head.trim()] : [];
    for (let j = i + 1; j < lines.length; j++) {
      const l = dedent(lines[j], strip), e = l.trimEnd();
      if (open === '\\[' && !e) return 0;             // \[ 只是跳脫的中括號，跟後面那段的 \] 沒關係
      if (e.endsWith(close)) { const rest = e.slice(0, -close.length); if (rest.trim()) body.push(rest.trimEnd()); this.add('math', { content: body.join('\n') }, level); return j + 1; }
      body.push(l);
    }
    return 0;                                         // 沒有結尾：不要把後面整份筆記吃掉
  }

  // ── 引用與提示框 ──
  quote(lines, i, strip, level, stack) {
    const rows = [];
    let j = i, open = true, fence = null;
    for (; j < lines.length; j++) {
      const { ind, at } = indentOf(lines[j]), s = lines[j].slice(at);
      if (ind - strip < 4 && (j === i || ind >= strip) && s[0] === '>') {
        const body = s[1] === ' ' ? s.slice(2) : s[1] === '\t' ? '  ' + s.slice(2) : s.slice(1);
        rows.push(body);
        fence = fenceAfter(body, fence);
        open = !fence && !isBlank(body) && !/^\s*(?:#{1,6}\s|\|)/.test(body);
      } else if (!open || !s || (CAN_START.has(s[0]) && this.interrupts(s, ind, stack, lines[j + 1]))) break;
      else rows.push(s);                              // 沒寫 > 但接在引用段落後面的一行
    }
    const m = CALLOUT.exec(rows[0].trim());
    if (m) this.callout(m, rows.slice(1), level);
    else this.quoteBody(this.add('quote', {}, level), rows, level, []);
    return j;
  }
  // 開頭連續的段落收進這個區塊的 content，其他（清單、程式碼、巢狀引用）放在底下縮一層
  quoteBody(b, rows, level, lead) {
    const at0 = this.out.length, late = this.later.length, outer = this.mergeLevel;
    this.mergeLevel = Math.min(MAX_INDENT, level + 1);
    this.run(rows, level + 1);
    this.mergeLevel = outer;
    const texts = [...lead];
    let count = 0;
    // 引用裡的段落依序保留原文。合併後一次移除，長引用不必每讀一行就搬動整張清單。
    while (at0 + count < this.out.length) {
      const p = this.out[at0 + count], item = this.later[late + count];
      if (p.type !== 'paragraph' || p.indent !== Math.min(MAX_INDENT, level + 1) || item?.b !== p || this.fixed.has(p)) break;
      texts.push(item.raw);
      if (p.anchor) b.anchor = p.anchor;
      count++;
    }
    if (count) {
      this.out.splice(at0, count);
      this.later.splice(late, count);
    }
    this.text(b, 'content', texts.join('\n\n'), { title: lead.length > 0, joined: true });
  }
  callout(m, rows, level) {
    const type = m[1].trim(), title = trimEndSp(m[3] || '');
    if (m[2] || type === 'toggle') {
      const b = this.add('toggle', { open: m[2] !== '-', ...(type === 'toggle' ? {} : { callout: type }) }, level);
      this.text(b, 'content', title);
      this.run(rows, level + 1);
      return;
    }
    this.quoteBody(this.add('callout', calloutFields(type), level), rows, level, title ? [title] : []);
  }
  // HackMD、Docusaurus 的 :::info … :::
  directive(lines, i, s, strip, level) {
    const m = /^(:{3,})[ \t]*([A-Za-z]+)(?:[ \t]+(.*))?$/.exec(s);
    if (!m) return 0;
    let depth = 1, j = i + 1;
    for (; j < lines.length; j++) { const l = lines[j].trim(); if (/^:{3,}$/.test(l)) { if (!--depth) break; } else if (/^:{3,}[ \t]*[A-Za-z]/.test(l)) depth++; }
    if (j >= lines.length) return 0;
    const rows = lines.slice(i + 1, j).map((l) => dedent(l, strip)), type = m[2].toLowerCase(), title = (m[3] || '').replace(/^\[(.*)\]$/, '$1');
    if (type === 'spoiler' || type === 'details') this.callout([0, 'toggle', '-', title], rows, level);
    else this.callout([0, type, '', title], rows, level);
    return j + 1;
  }

  // ── 表格 ──
  table(lines, i, level) {
    const head = splitRow(lines[i]);
    const align = splitRow(lines[i + 1]).map(c => {
      if (c.startsWith(':')) return c.endsWith(':') ? 'center' : 'left';
      return c.endsWith(':') ? 'right' : null;
    });
    const header = this.pendingAttrs?.header === true || head.some(c => c !== '');
    const rows = header ? [head] : [];
    let width = head.length, j = i + 2;
    for (; j < lines.length; j++) {
      const { ind, at } = indentOf(lines[j]), s = lines[j].slice(at);
      if (!s || !s.includes('|') || (s[0] !== '|' && this.interrupts(s, ind, [], undefined))) break;
      const row = splitRow(s);
      width = Math.max(width, row.length);
      rows.push(row);
    }
    if (align.length > width) align.length = width;
    while (align.length < width) align.push(null);
    const b = this.add('table', { header, align }, level);
    if (!rows.length) rows.push([]);
    b.rows = rows;
    // 沿用切好的格子，只為可能依賴後文或含特殊標記的內容保存位置。
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        if (MAY_CHANGE.test(row[x])) this.later.push({b, key:[y,x], raw:row[x]});
      }
      while (row.length < width) row.push('');
    }
    return j;
  }

  // ── [^1]: 註腳　[id]: 網址 ──
  definition(lines, i, s, strip, level, stack) {
    const foot = FOOT_DEF.exec(s);
    if (foot) {
      const [text, next] = this.gather(lines, i, s, stack);
      this.text(this.add('paragraph', {}, level), 'content', text, { foot: true });
      // 註腳的第二段以後縮排在底下
      let j = next, end = next;
      for (; j < lines.length; j++) { if (isBlank(lines[j])) continue; if (indentOf(lines[j]).ind - strip < 2) break; end = j + 1; }
      if (end > next) this.run(lines.slice(next, end).map((l) => dedent(l, strip + 4)), level + 1);
      return end;
    }
    const m = REF_DEF.exec(s);
    if (!m) return 0;
    const dest = linkDest('(' + trimEndSp(s.slice(m[0].length)) + ')', 0, true);
    if (!dest || dest.end !== trimEndSp(s.slice(m[0].length)).length + 2 || !m[1].trim()) return 0;
    const key = normRef(m[1]), b = this.add('raw', { format: 'markdown', content: trimEndSp(s) }, level);
    if (!this.refs.has(key)) this.refs.set(key, { href: dest.href, title: dest.title, block: b });
    return i + 1;
  }

  percent(lines, i, s, strip, level) {
    if (/^%%[^%]*%%\s*\S/.test(s)) return 0;          // 一行裡的註解後面還有字：交給行內
    let j = i;
    const rest = s.slice(2);
    if (!rest.includes('%%')) { for (j = i + 1; j < lines.length && !lines[j].includes('%%'); j++); if (j >= lines.length) return 0; }
    return this.raw(lines, i, j + 1, strip, level, 'markdown');
  }
  raw(lines, i, end, strip, level, format) {
    this.add('raw', { format, content: lines.slice(i, end).map((l) => dedent(l, strip)).join('\n') }, level);
    return end;
  }

  // ── HTML ──
  html(lines, i, s, strip, level) {
    const kind = htmlKind(s);
    if (!kind) return 0;
    const marker = MARKER.exec(s.trimEnd());
    if (marker) return marker[1] === 'columns' && this.depth <= DEEP ? this.columns(lines, i, marker[2], strip, level) : i + 1;
    const attr = /^<!-- chizu (\{.*\}) -->$/.exec(s.trimEnd());
    if (attr) return this.attrLine(lines, i, attr[1], strip, level);
    if (/^<details\b/i.test(s) && this.depth <= DEEP) { const n = this.details(lines, i, strip, level); if (n) return n; }
    let j = i;
    const ends = { 1: /<\/(?:script|pre|style|textarea)>/i, 2: /-->/, 3: /\?>/, 4: />/, 5: /\]\]>/ }[kind];
    if (ends) {
      while (j < lines.length && !ends.test(lines[j])) j++;
      if (j < lines.length) j++; else while (isBlank(lines[j - 1])) j--;       // 沒有結尾標籤：一路到最後，但不含結尾的空行
    } else while (j < lines.length && !isBlank(lines[j])) j++;
    const src = lines.slice(i, j).map((l) => dedent(l, strip)).join('\n'), media = htmlMedia(src.trim());
    if (kind === 7 && !media && (/^<br\b/i.test(s) || inlineOnly(src))) return 0;   // <b>粗體</b> 開頭的一般段落
    if (media) for (const { type, ...f } of media) this.add(type, f, level); else this.add('raw', { format: 'html', content: src }, level);
    return j;
  }
  details(lines, i, strip, level) {
    let depth = 0, j = i;
    for (; j < lines.length; j++) { depth += (lines[j].match(/<details\b/gi) || []).length - (lines[j].match(/<\/details>/gi) || []).length; if (depth <= 0) break; }
    if (j >= lines.length) return 0;
    const src = lines.slice(i, j + 1).map((l) => dedent(l, strip)).join('\n');
    const m = /^<details\b([^>]*)>\s*(?:<summary\b[^>]*>([\s\S]*?)<\/summary>)?([\s\S]*)<\/details>\s*$/i.exec(src);
    if (!m) return 0;
    const b = this.add('toggle', { open: /\bopen\b/i.test(m[1]) }, level);
    this.text(b, 'content', joinLines((m[2] || '').trim().split('\n').map((l) => l.trim())));
    this.run(m[3].replace(/^\s*\n/, '').split('\n'), level + 1);
    return j + 1;
  }
  columns(lines, i, json, strip, level) {
    const parts = [[]];
    let depth = 1, j = i + 1, fence = null;
    for (; j < lines.length; j++) {
      const l = dedent(lines[j], strip);
      fence = fenceAfter(l, fence);
      const m = fence ? null : MARKER.exec(l.trim());      // 程式碼裡剛好有這行字的不算
      if (m?.[1] === 'columns') depth++;
      if (m?.[1] === 'end' && --depth === 0) break;
      if (m?.[1] === 'col' && depth === 1) parts.push([]); else parts[parts.length - 1].push(l);
    }
    const cfg = readAttrs(json || '{}') || {}, w = Array.isArray(cfg.w) ? cfg.w : [], more = Array.isArray(cfg.cols) ? cfg.cols : [], keep = this.out, segs = this.segments, attrs = this.pendingAttrs;
    this.pendingAttrs = null;
    this.segments = null;
    const cols = parts.map((rows, k) => { this.out = []; this.run(rows, 0); return { ...more[k], w: +w[k] || Math.round(100 / parts.length), blocks: this.out }; });
    this.out = keep; this.segments = segs; this.pendingAttrs = attrs;
    this.add('columns', { cols }, level);
    return Math.min(lines.length, j + 1);
  }
  // <!-- chizu {…} --> 單獨一行：沒有 type 的是下一個區塊的屬性；有 type 的是整個區塊，底下那段是給別的軟體看的替代文字
  attrLine(lines, i, json, strip, level) {
    const a = readAttrs(json);
    if (!a) return this.raw(lines, i, i + 1, strip, level, 'html');
    if (!a.type) { this.pendingAttrs = a; return i + 1; }
    let j = i + 1;
    while (j < lines.length && !isBlank(lines[j])) j++;
    const { type, ...fields } = a, b = newBlock(type, { indent: Math.min(MAX_INDENT, level), ...fields });
    const seen = lines.slice(i + 1, j).map((l) => dedent(l, strip).trimEnd()).join('\n');
    // 替代文字被別的軟體改過：以改過的文字為準，不要默默蓋掉
    if (seen && seen !== typedFallback(b).trimEnd()) { this.warnings.push(`「${seen.split('\n')[0].slice(0, 30)}」在別的地方改過，已照改過的內容讀入`); return i + 1; }
    this.out.push(b); this.fixed.add(b);
    return j;
  }

  // ── 行內文字：檔案的寫法 → content 的寫法 ──
  finish() {
    for (const { b, key, raw, opts = {} } of this.later) {
      let text = raw, attrs = null;
      const m = text.includes('<!-- chizu ') && ATTR.exec(text);
      if (m && (attrs = readAttrs(m[1]))) text = text.slice(0, m.index);
      if (typeof key === 'string') {
        const a = /(?:^|[ \t\n])\^([A-Za-z0-9_-]+)$/.exec(text);
        if (a && (/[A-Za-z-]/.test(a[1]) || a[1].length > 3) && (a.index > 0 || b.type !== 'paragraph')) { setAnchor(b, a[1]); text = trimEndSp(text.slice(0, a.index)); }
      }
      if (opts.task && text.includes('📅')) { const d = [...text.matchAll(/(?:^|\s)📅\uFE0F?\s*(\d{4}-\d\d-\d\d)/g)].pop(); if (d) { b.due = d[1]; text = trimEndSp(text.slice(0, d.index) + text.slice(d.index + d[0].length)); } }
      let content;
      if (opts.title) { const [head, ...rest] = text.split('\n\n'); content = [boldTitle(this.inline(head)), ...(rest.length ? [this.inline(rest.join('\n\n'))] : [])].join('\n'); } else content = this.inline(text);
      if (typeof key === 'string') b[key] = content; else b.rows[key[0]][key[1]] = content;
      if (attrs) this.apply(b, attrs);
      // 參照式的圖片（![說明][代號]）要等定義讀完才知道是圖片
      if (b.type === 'paragraph' && this.refs.size && /^\[?!\[/.test(content) && !b.anchor && !attrs) { const list = this.mediaBlocks(content, b.indent); if (list) this.swap.set(b, list); }
    }
    // 有被用到的參照定義已經寫進連結裡了，不用再留一份
    for (const r of this.refs.values()) if (r.used) this.swap.set(r.block, []);
    if (!this.swap.size) return this.out;
    const change = (list) => list.flatMap((b) => { const now = this.swap.get(b) || [b]; for (const x of now) if (x.type === 'columns') x.cols.forEach((c) => { c.blocks = change(c.blocks); }); return now; });
    if (this.segments) for (const g of this.segments) g.blocks = change(g.blocks);
    return change(this.out);
  }
  inline(text) {
    if (!text) return '';
    text = text.replace(/^&#32;(?=\$\$.+\$\$$)/gm, '');        // 寫檔時為了不讓數學自成一塊而墊的空白
    const refs = this.refs.size && text.includes('[') ? this.refs : null;
    if (!refs && !DIFFERS.test(text) && !(text.includes('_') && EMPHASIS.test(text))) return text;
    text = text.replace(BR, (all, keep) => (keep ? all : '\n'));                 // <br> 前後的空白沒有意義
    const track = refs && { get: (k) => { const r = refs.get(k); if (r) r.used = true; return r; } };
    const tokens = inlineTokens(text, { dialect: 'md', refs: track });
    if (sameInline(tokens, inlineTokens(text))) return text;    // 兩種寫法意思一樣就原樣留著
    return tokensToInline(tokens.flatMap(literalDunder));
  }
}

// 檔案寫法與 content 寫法可能不同的地方；沒有這些就整段照抄（大檔案快在這裡）
const EMPHASIS = /(?:^|[^\p{L}\p{N}])_/u;
const DIFFERS = /&(?:#\d|#[xX]|[A-Za-z])|\\\(|[A-Za-z]\*+[A-Za-z]|<br/;
// 前面那一組是為了跳過程式碼與跳脫：`<br>`、\<br> 是在講這個標籤，不是換行
export const BR = /((`+)[^`][\s\S]*?\2(?!`)|\\[^\n])|[ \t]*<br\s*\/?>[ \t]*/gi;
// __init__.py 這類程式名稱不是粗體
const DUNDER = /^(?:init|main|name|file|dict|doc|all|call|repr|str|len|iter|next|enter|exit|new|del|getattr|setattr|getitem|setitem|slots|version|author|pycache|dirname|filename|proto|typename|class|module|import|eq|lt|gt|add|hash|bool|future|builtins|path|package|spec|loader)$/;
const literalDunder = (k) => (k.t === 'bold' && !k.open && DUNDER.test(k.text) && k.children.length === 1 ? [{ t: 'text', text: '__' + k.text + '__' }] : [k]);

// 讀完這一行之後，還在哪個程式碼圍欄裡（null：不在）
function fenceAfter(line, fence) {
  const m = FENCE.exec(line.trimStart()), mark = m && (m[1] || m[3]);
  if (!mark) return fence;
  if (!fence) return mark;
  return mark[0] === fence[0] && mark.length >= fence.length && !(m[2] || m[4] || '').trim() ? null : fence;
}
const top = (stack) => stack[stack.length - 1];
const isProse = (l) => /[\u4E00-\u9FFF]/.test(l) && !/[{};=<>]\s*$|^\s*(?:\/\/|#|\/\*|\$ )/.test(l) && /[\u4E00-\u9FFF]{4}/.test(l) && (/[，。！？；：、」]/.test(l) || l.length > 12);
const looksMath = (s) => /\\\][ \t]*(?:\n|$)/.test(s) && /[\\^_=+<>]/.test(s.replace(/^\\\[|\\\][ \t]*$/g, ''));
const setAnchor = (b, id) => { const own = /^b[_-]([A-Za-z0-9_-]+)$/.exec(id); if (own) b.id = 'b_' + own[1]; else b.anchor = id; };
const boldTitle = (s) => { const inner = inlineTokens(s); return tokensToInline([{ t: 'bold', text: s, children: inner }]); };
function readAttrs(json) { try { const v = JSON.parse(json); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; } }

// 多行接起來：行尾兩個空白或反斜線都是換行，去掉記號只留 \n；整行只有 <br> 是空一行
function joinLines(rows) {
  if (rows.length === 1) return trimEndSp(rows[0]);
  return rows.map((r, i) => {
    let t = trimEndSp(r);
    if (i < rows.length - 1 && /(?:^|[^\\])(?:\\\\)*\\$/.test(t)) t = t.slice(0, -1);
    return trimEndSp(t.replace(/<br\s*\/?>$/i, ''));      // 換行記號前面的空白看不見
  }).join('\n');
}

// CommonMark 的七種 HTML 區塊；0 表示不是
function htmlKind(s) {
  if (/^<(?:script|pre|style|textarea)(?:[\s>]|$)/i.test(s)) return 1;
  if (s.startsWith('<!--')) return 2;
  if (s.startsWith('<?')) return 3;
  if (/^<!\[CDATA\[/.test(s)) return 5;
  if (/^<![A-Za-z]/.test(s)) return 4;
  const m = /^<\/?([A-Za-z][A-Za-z0-9-]*)(?=[\s/>]|$)/.exec(s);
  if (!m) return 0;
  const name = m[1].toLowerCase();
  if (HTML_BLOCK.has(name)) return 6;
  return HTML_KNOWN.has(name) || name.includes('-') ? (/^<(?:\/[A-Za-z][\w-]*\s*|[A-Za-z][\w-]*(?:\s+[A-Za-z_:][\w:.-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?)>\s*$/.test(s) ? 7 : /^<(?:video|audio|svg|picture|object|canvas)\b/i.test(name.length ? s : '') ? 6 : 0) : 0;
}
const INLINE_TAG = /^(?:a|abbr|b|bdi|bdo|big|br|cite|code|data|del|dfn|em|font|i|img|ins|kbd|label|mark|q|s|samp|small|span|strike|strong|sub|sup|time|tt|u|var|wbr)$/i;
const inlineOnly = (src) => [...src.matchAll(/<\/?([A-Za-z][A-Za-z0-9-]*)(?=[^<>]*>)/g)].every((m) => INLINE_TAG.test(m[1])) && src.replace(/<\/?[A-Za-z][^>]*>/g, '').trim() !== '';

// ── 寫檔時用 ──

const reader = () => new MdReader({});
// 這一行寫進檔案會不會被讀成別的東西；會的話補一個反斜線。
// at：start 段落開頭、item 清單項目、box 待辦、quote 引用開頭、'' 段落中間　alone：整段就這一行
export function guardLine(s, { prev, at = '', alone = false } = {}) {
  if (/^[ \t]/.test(s)) return (s[0] === ' ' ? '&#32;' : '&#9;') + s.slice(1);       // 行首空白會被吃掉，用實體留住
  if (prev !== undefined && ((/^(?:=+|-+)$/.test(s) && !at) || (prev.includes('|') && reader().isTable(prev, s)))) return '\\' + s;
  if (!CAN_START.has(s[0])) return s;
  if (at === 'box') return s;
  const list = LIST.exec(s);
  if (list) return list[1] ? '\\' + s : list[2] + '\\' + s.slice(list[2].length);
  if (/^#{1,6}(?:[ \t]|$)/.test(s) || s[0] === '>' || HR.test(s) || (at === 'item' && /^--[-\s]*$/.test(s)) || /^:{3,}[ \t]*[A-Za-z]/.test(s)) return '\\' + s;
  if (FENCE.test(s)) return s.replace(/^(?:`+|~+)/, (r) => ('\\' + r[0]).repeat(r.length));      // 只跳脫第一個的話，剩下的會和後面的配成對
  // 一行只有 $$數學$$ 會自成一塊；夾在多行文字裡時前面墊一個空白，留在原本那段
  if (s[0] === '$' && s[1] === '$') { const m = mathAt(s, 0); return !m ? s.replace(/^\$+/, (r) => '\\$'.repeat(r.length)) : m.end === s.length && !alone ? '&#32;' + s : s; }
  if (s[0] === '%' && s[1] === '%' && !/^%%[^%]+%%/.test(s)) return '\\' + s;
  if (s[0] === '[') {
    if (!at && FOOT_DEF.test(s)) return s.replace(']:', ']&#58;');                    // 是註腳的記號，不是註腳的內容
    if ((at === 'quote' && CALLOUT.test(s)) || (at === 'item' && TASK.test(s)) || (at ? REF_DEF.test(s) && !FOOT_DEF.test(s) : /^\[[^\]]+\]:/.test(s))) return guardLine('\\' + s, { prev, at, alone });
  }
  if (s[0] === '\\' && s[1] === '[' && at !== 'item' && looksMath(s)) return '&#91;' + s.slice(2);
  const kind = s[0] === '<' ? htmlKind(s) : 0;
  if (kind > 0 && kind < 7 && at !== 'item' && inlineTokens(s, { dialect: 'md' })[0].t === 'text') return '\\' + s;
  // 註解放在行首會把後面的字一起吃掉，換到後面去（看起來一樣）
  const note = /^(<!--(?!-?>)[\s\S]*?-->)[ \t]*(\S.*)$/.exec(s);
  return note && at !== 'item' ? guardLine(note[2] + note[1], { prev, at, alone }) : s;
}

// 整塊 HTML 其實只是一張圖、一段影音或分隔線：轉成對應的區塊；其他回 null（保留原文）
function htmlMedia(src) {
  if (/^<hr\b[^>]*>$/i.test(src)) return [{ type: 'divider' }];
  let m = /^<iframe\b([^>]*)>\s*<\/iframe>$/i.exec(src);
  if (m) { const a = tagAttrs(m[1]); return a.src && /^(?:https?:)?\/\//i.test(a.src) ? [{ type: 'embed', url: a.src.replace(/^\/\//, 'https://'), ...(parseInt(a.height, 10) ? { h: parseInt(a.height, 10) } : {}), ...(a.title ? { title: a.title } : {}) }] : null; }
  m = /^<(video|audio)\b([^>]*)>([\s\S]*)<\/\1>$/i.exec(src);
  if (m) { const a = tagAttrs(m[2]), s = a.src || tagAttrs(/<source\b([^>]*)>/i.exec(m[3])?.[1] || '').src; return s && isSafeSrc(s) ? [{ type: m[1].toLowerCase(), ...ownSrc(s), ...(a.title ? { title: a.title } : {}) }] : null; }
  m = /^(?:<(p|div|center|figure)((?:\s+align\s*=\s*["']?(?:center|left|right)["']?)?)\s*>\s*)?(?:<a\b([^>]*)>\s*)?<img\b([^>]*?)\/?>\s*(?:<\/a>\s*)?(?:<figcaption>([^<]*)<\/figcaption>\s*)?(?:<\/(?:p|div|center|figure)>)?$/i.exec(src);
  if (!m) return null;
  const a = tagAttrs(m[4]);
  if (!a.src || !isSafeSrc(a.src)) return null;
  const align = m[1]?.toLowerCase() === 'center' ? 'center' : /align\s*=\s*["']?(\w+)/i.exec(m[2] || '')?.[1]?.toLowerCase(), href = tagAttrs(m[3] || '').href;
  return [{ type: 'image', ...ownSrc(a.src), caption: tokensToInline([{ t: 'text', text: (m[5] || a.alt || '').trim() }]), ...widthFields(a.width), ...(align ? { align } : {}), ...(href ? { href } : {}) }];
}

// 圖片寬度：檔案裡是像素（或 %），區塊的 w 是百分比；像素另外記著，寫回去才不會差一點
export const PAGE_WIDTH = 720;
export function widthFields(v) {
  if (v == null || v === '') return {};
  const pct = /^\s*(\d{1,3})\s*%\s*$/.exec(v);
  if (pct) return { w: Math.max(5, Math.min(100, +pct[1])) };
  const px = parseInt(v, 10);
  return px > 0 ? { w: Math.max(5, Math.min(100, Math.round(px / PAGE_WIDTH * 100))), px } : {};
}

const ownSrc = (src) => { const m = /^chizu:blob\/(.+)$/.exec(src); return m ? { blobId: m[1] } : { url: src }; };

// 圖片、嵌入 token → 區塊欄位
function mediaBlock(k, vault) {
  if (k.t === 'image') {
    const own = ownSrc(k.src), pct = /\|\s*(\d{1,3}%)\s*$/.exec(k.text), alt = pct ? k.text.slice(0, pct.index) : k.text;
    const kind = mediaKind(k.src), type = kind === 'audio' || kind === 'video' ? kind : 'image', plain = (s) => tokensToInline([{ t: 'text', text: s }]);
    const hit = !own.blobId && vault?.resolve?.(decodePath(k.src), { embed: true });
    const src = hit?.kind === 'file' ? { ...(hit.blobId ? { blobId: hit.blobId } : { url: hit.url }) } : own;
    if (type !== 'image') return { type, ...src, title: k.title || alt || fileName(k.src) };
    return { type, ...src, caption: plain(k.title || alt), ...(k.title && alt && alt !== k.title ? { alt } : {}), ...widthFields(pct ? pct[1] : k.w), ...(k.h ? { ph: k.h } : {}) };
  }
  // ![[檔案]]、![[筆記#^區塊]]
  const hit = vault?.resolve?.(k.target, { embed: true }), kind = mediaKind(k.target);
  if (hit?.kind === 'note' && hit.id) return k.block ? { type: 'synced', to: hit.id, blockId: k.block, target: k.target } : { type: 'ref', to: hit.id, view: 'full', target: k.target, ...(k.heading ? { heading: k.heading } : {}), ...(k.alias ? { alias: k.alias } : {}) };
  if (!kind || k.heading || k.block) return null;     // 筆記嵌入但沒有筆記庫可查：留在行內，文字不變
  const src = hit?.kind === 'file' ? (hit.blobId ? { blobId: hit.blobId } : { url: hit.url }) : { url: k.target };
  if (kind === 'image') {
    const m = /^(?:(.*)\|)?\s*(\d{1,5}(?:x\d{1,5})?|\d{1,3}%)\s*$/.exec(k.alias || ''), alias = m ? (m[1] || '').trim() : k.alias, [w, h] = m ? m[2].split('x') : [k.w, k.h];   // ![[圖|說明|300]]
    return { type: 'image', ...src, caption: alias ? tokensToInline([{ t: 'text', text: alias }]) : '', ...widthFields(w), ...(h ? { ph: +h } : {}), wiki: true };
  }
  if (kind === 'audio' || kind === 'video') return { type: kind, ...src, title: k.alias || fileName(k.target), wiki: true };
  return { type: 'file', ...src, name: fileName(k.target), wiki: true };
}
const decodePath = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

// ── 對外 ──

// 開頭的 frontmatter。回 { data, text, rest, warning }；不是 frontmatter 時 text 是 null
export function splitFrontmatter(md) {
  const m = /^---[ \t]*\n(?:([\s\S]*?)\n)?(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(md), yaml = m?.[1] ?? '';
  if (!m) return { data: {}, text: null, rest: md };
  try {
    const data = parseYaml(yaml);
    if (data && typeof data === 'object' && !Array.isArray(data)) return { data, text: yaml, rest: md.slice(m[0].length) };
  } catch (e) {
    if (!(e instanceof YamlError)) throw e;
    if (/^[^\s#:][^:\n]*:(?:\s|$)/m.test(yaml)) return { data: {}, text: yaml, rest: md.slice(m[0].length), warning: '開頭的屬性（YAML）有一段看不懂，已原樣保留：' + e.message };
  }
  return { data: {}, text: null, rest: md };          // 只是兩條分隔線
}

// AI 的回答、論文常把數學寫成 \( … \) 與 \[ … \]，換成 $ 的寫法。程式碼與本來就是 $$ 的不動
const TEX_BRACKET = /^[ \t>]*(`{3,}|~{3,})[^\n]*(?:\n[\s\S]*?(?:^[ \t>]*\1[`~]*[ \t]*$|(?![\s\S]))|$)|(`+)[^`][\s\S]*?\2(?!`)|\$\$[\s\S]*?\$\$|\\\\|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/gm;
function texBrackets(md) {
  return md.replace(TEX_BRACKET, (all, fence, tick, block, inline, at) => {
    const body = block ?? inline;
    if (body === undefined || !body.trim() || body.includes('$') || /\n[ \t]*\n/.test(body)) return all;
    const flat = body.trim().replace(/\s*\n[ \t>]*/g, ' ');
    if (block === undefined) return /^[\d.,%\s+-]+$/.test(flat) ? flat : '$' + flat + '$';      // 只有數字的不必當數學，$100$元 反而會看錯
    const head = md.slice(md.lastIndexOf('\n', at - 1) + 1, at), after = md.slice(at + all.length, at + all.length + 200);
    if (!/^[ \t>]*$/.test(head) || !/^[ \t]*(?:\n|$)/.test(after)) return '$$' + flat + '$$';
    const quote = head.includes('>'), rows = (quote ? body.replace(/\n[ \t>]*/g, '\n') : body).trim().split('\n');      // 引用裡每一行前面都有 >
    return ['$$', ...rows.map((l, i) => (i && !quote ? l : head + l)), head + '$$'].join('\n');
  });
}

export function mdToBlocks(md, opts = {}) {
  let src = String(md ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\u0000/g, '\uFFFD');
  if (opts.tex && src.includes('\\')) src = texBrackets(src);
  const fm = splitFrontmatter(src), r = new MdReader(opts);
  if (fm.warning) r.warnings.push(fm.warning);
  const lines = fm.rest.split('\n');
  r.run(lines, 0, !!opts.segments);
  let blocks = r.finish(), title = '';
  if (typeof fm.data.title === 'string' || typeof fm.data.title === 'number') title = String(fm.data.title);
  else if (!opts.keepTitle) ({ title, blocks } = takeTitle(blocks));
  dedupeIds(blocks);
  const out = { frontmatter: fm.data, frontmatterText: fm.text, title, blocks, warnings: r.warnings };
  if (opts.segments) out.segments = { lines, head: src.length - fm.rest.length, list: r.segments };
  return out;
}
// 第一個區塊是大標題就當筆記標題；標題裡有連結、圖片的留在內文，免得弄丟
function takeTitle(blocks) {
  const h = blocks[0];
  if (h?.type !== 'heading' || h.level !== 1) return { title: '', blocks };
  const tokens = inlineTokens(h.content), title = tokensText(tokens).replace(/\s*\n\s*/g, ' ').trim();
  const simple = !tokens.some((k) => ['link', 'image', 'embed', 'wiki', 'footnote', 'math', 'tag'].includes(k.t)) && !h.anchor && !h.folded;
  return { title, blocks: simple ? blocks.slice(1) : blocks };
}
function dedupeIds(blocks) {
  const seen = new Set();
  const run = (list) => { for (const b of list) { if (seen.has(b.id)) b.id = newBlockId(); seen.add(b.id); if (b.type === 'columns') b.cols.forEach((c) => run(c.blocks)); } };
  run(blocks);
}

export { isTagName };
