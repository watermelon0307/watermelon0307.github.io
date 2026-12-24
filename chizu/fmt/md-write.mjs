// 區塊 → Markdown（mdToBlocks 的反向）。
// 原則：別的軟體打得開、看得懂；芝芝自己讀回來一樣不少。Markdown 沒有的東西（文字以外的區塊、
// 區塊顏色、對齊…）寫進 <!-- chizu {…} --> 註解，別的軟體不會顯示。
import { childEnd, walk, MAX_INDENT, RICH_TYPES } from './blocks.mjs';
import { inlineTokens, tokensText, parseSize } from './inline.mjs';
import { tokensToInline, sameInline, linkTarget } from './inline-write.mjs';
import { escapeHtml, trimSp, trimEndSp } from './chars.mjs';
import { toYaml, patchYaml } from './yaml.mjs';
import { typedText, spokenText, changedFields, commentJson } from './md-typed.mjs';
import { mdToBlocks, guardLine, TONE, TONE_NAME, PAGE_WIDTH, widthFields, BR } from './md-read.mjs';
import { mediaKind, fileName } from './media.mjs';

const ITEMS = new Set(['bullet', 'numbered', 'checkbox']);
const QUOTES = new Set(['quote', 'callout', 'toggle']);
// 行內文字含這些字才需要檢查，其他整段照抄
const SPECIAL = /[\\`*_~=$[\]<&#!^%@:]|www\./i;
// 每種區塊已經用 Markdown 寫出來的欄位；剩下的才進註解
const OWN = {
  paragraph: ['content'], heading: ['content', 'level'], quote: ['content'], callout: ['content', 'tone', 'callout'], divider: [],
  checkbox: ['content', 'checked', 'due', 'mark', 'ordered'], bullet: ['content'], numbered: ['content', 'start'], toggle: ['content', 'open', 'callout'],
  code: ['content', 'lang', 'meta'], terminal: ['content'], json: ['content'], math: ['content'], calc: ['content'], mindmap: ['content'], diagram: ['content'],
  table: ['rows', 'header', 'align'], image: ['blobId', 'url', 'caption', 'alt', 'w', 'px', 'ph', 'wiki', 'href'], embed: ['url', 'h', 'title'],
  audio: ['blobId', 'url', 'title', 'wiki'], video: ['blobId', 'url', 'title', 'wiki'], file: ['blobId', 'url', 'name', 'size', 'mime', 'wiki'], raw: ['format', 'content'], columns: ['cols']
};
const isBlankText = (s) => !String(s ?? '').replace(/<br\s*\/?>/gi, '').trim();
const longestRun = (s, ch) => Math.max(0, ...(String(s).match(ch === '`' ? /`+/g : /~+/g) || []).map((x) => x.length));

export class MdWriter {
  // opts.bullet、opts.delim、opts.indent：清單用哪個符號、編號後面是 . 還是 )、縮排用什麼（接在別人寫的檔案中間時照原檔的習慣）　opts.after：前一項的編號 { ordered, n, delim }
  // opts.flavor 'plain'：貼給別人看的字。不寫註解和代號，只有芝芝看得懂的連結換成看得懂的字；opts.textOf(區塊 id)：引用的那一段寫了什麼
  // opts.asset(blobId, block)：附件在哪個路徑　opts.nameOf(物件 id)：筆記叫什麼　opts.blockHome(區塊 id)：那個區塊在哪則筆記
  constructor(opts = {}) {
    this.obs = opts.flavor === 'obsidian'; this.bare = opts.flavor === 'plain'; this.textOf = opts.textOf || (() => null); this.bullet = opts.bullet || '-'; this.delim = opts.delim || '.'; this.indent = opts.indent || '';
    this.asset = opts.asset || (() => null);
    this.nameOf = opts.nameOf || (() => null);
    this.blockHome = opts.blockHome || (() => null);
    this.anchors = new Set(opts.anchors || []);
    this.inlineOpts = { dialect: 'md', strict: true, strictMarks: this.obs, spans: this.obs ? 'html' : 'content' };
  }

  // 被 ((區塊)) 或同步區塊用到的，要在檔案裡留代號，讀回來才連得上
  collectAnchors(blocks) {
    if (this.bare) return;
    const scan = (s) => { for (const m of String(s ?? '').matchAll(/\(\((b_[A-Za-z0-9_-]{1,64})\)\)/g)) this.anchors.add(m[1]); };
    walk(blocks, (b) => { if (RICH_TYPES.has(b.type)) scan(b.content); else if (b.type === 'table') b.rows?.forEach((r) => r.forEach(scan)); else if (b.type === 'synced' && b.blockId) this.anchors.add(b.blockId); });
  }

  // ── 一串同層的區塊 → [{ lines, item, tight, from, to }]。level：讀的時候會被算成第幾層
  pieces(blocks, from, to, level, { ownFirst = false, after = null } = {}) {
    const out = [];
    let prev = after;                                 // 前一個清單項目的編號與符號
    for (let i = from; i < to;) {
      const b = blocks[i], nested = ITEMS.has(b.type) || QUOTES.has(b.type), end = nested ? Math.min(to, childEnd(blocks, i)) : i + 1;
      const kids = [blocks, i + 1, end], at = { level, force: ownFirst && i === from && b.type === 'paragraph' };
      const p = ITEMS.has(b.type) ? this.item(b, kids, at, prev) : { lines: this.block(b, kids, at), item: false, tight: false };
      prev = p.item ? p : null;
      out.push({ ...p, from: i, to: end });
      i = end;
    }
    return out;
  }
  join(pieces) {
    const out = [];
    pieces.forEach((p, i) => { if (i && !(p.item && pieces[i - 1].tight)) out.push(''); for (const l of p.lines) out.push(l); });
    return out;
  }
  children([blocks, from, to], level, opts) { return this.join(this.pieces(blocks, from, to, level, opts)); }

  // ── 附加資訊 ──
  attrs(b, at, extra) {
    if (this.bare) return null;
    const out = { ...changedFields(b, [...(OWN[b.type] || []), 'anchor']), ...extra };
    if (this.obs && RICH_TYPES.has(b.type)) { delete out.color; delete out.bg; }     // 已經寫成看得見的 <span>
    if (at.force || b.indent !== Math.min(MAX_INDENT, at.level)) out.indent = b.indent;
    return Object.keys(out).length ? out : null;
  }
  anchor(b) { return this.bare ? '' : b.anchor || (this.anchors.has(b.id) ? b.id.replace(/^b_/, 'b-') : ''); }
  // 非文字的區塊：註解放在前一行，代號放在後面獨立一行
  around(b, at, lines, extra) {
    const a = this.attrs(b, at, extra), id = this.anchor(b);
    return [...(a ? [`<!-- chizu ${commentJson(a)} -->`] : []), ...lines, ...(id ? ['', '^' + id] : [])];
  }

  // ── 行內文字 ──
  inline(content, oneLine = false) {
    let s = String(content ?? '').replace(/\r\n?/g, '\n');
    if (/<br/i.test(s)) s = s.replace(BR, (all, keep) => (keep ? all : '\n'));
    s = s.replace(/[ \t\n]+$/, '');                    // 結尾的空行、空白看不見，不寫
    if (!s) return '';
    let text = SPECIAL.test(s) ? this.convert(s, oneLine) : s;
    if (!oneLine) return text;
    if (text.includes('\n')) text = text.split('\n').map((l, i, all) => (i < all.length - 1 ? dropHardBreak(trimSp(l)) : trimSp(l))).join('<br>');
    return keepCaret(text);
  }
  convert(s, oneLine) {
    const tokens = inlineTokens(s), out = this.obs ? this.forObsidian(tokens) : this.bare ? this.forPeople(tokens) : tokens;
    // 跨行的 ``` 行內程式碼寫在行首會變成圍欄，先接成一行
    if ((oneLine || /(?:^|\n)[ \t]*```/.test(s)) && s.includes('`') && s.includes('\n')) return tokensToInline(out.map((k) => oneLineLeaf(k, true)), this.inlineOpts);
    if (out === tokens && !(this.obs && /\]\{/.test(s)) && !/<[A-Za-z!][^>]*\n|%%[^%]*\n|\$[^$]*\n/.test(s) && this.reads(s, tokens)) return s;
    return tokensToInline(out.map((k) => oneLineLeaf(k)), this.inlineOpts);
  }
  // 照抄出去，芝芝自己、別的軟體讀起來是不是都一樣
  reads(s, tokens) {
    return sameInline(tokens, inlineTokens(s, { dialect: 'md' })) && sameInline(tokens, inlineTokens(s, { dialect: 'md', strict: true }))
      && (!this.obs || sameInline(tokens, inlineTokens(s, { dialect: 'md', strict: true, cjk: false })));
  }
  forPeople(tokens) {
    return tokens.flatMap((k) => {
      if (k.t === 'wiki' || k.t === 'embed') return [{ t: 'text', text: k.alias || k.target || '' }];
      if (k.t === 'blockref') return [{ t: 'text', text: this.textOf(k.target) || '' }];
      if (k.t === 'comment') return [];
      if (k.t === 'image' && /^chizu:/.test(k.src || '')) return [{ t: 'text', text: `（圖片${k.title ? '：' + k.title : ''}）` }];
      if (!k.children) return [k];
      const inner = this.forPeople(k.children);
      return ['color', 'bg', 'size', 'font', 'underline', 'html'].includes(k.t) || (k.t === 'link' && /^(?:#|chizu:)/.test(k.href || '')) ? inner : [{ ...k, children: inner }];
    });
  }
  forObsidian(tokens) {
    let changed = false;
    const out = tokens.map((k) => {
      if (k.t === 'blockref') { changed = true; return { t: 'wiki', target: this.blockHome(k.target) || '', block: k.target.replace(/^b_/, 'b-') }; }
      if (!k.children) return k;
      const inner = this.forObsidian(k.children);
      if (inner === k.children) return k;
      changed = true;
      return { ...k, children: inner };
    });
    return changed ? out : tokens;
  }

  // 多行文字 → 檔案裡的行。blankAs：空的一行怎麼寫　at0：第一行的位置（item、box、quote 各有不同的地雷）
  textLines(content, b, at, { blankAs = '<br>', item = '', quote = false, tail = true } = {}) {
    const text = this.inline(this.obs ? withBlockColor(content, b) : content), all = text.split('\n');
    const rows = all.map((l, i) => { const t = trimEndSp(l); return i < all.length - 1 ? dropHardBreak(t) : t; }), last = rows.length - 1;
    const lines = rows.map((l, i) => (l === '' ? (last ? blankAs : '') : guardLine(l, { prev: rows[i - 1], at: i ? '' : item || (quote ? 'quote' : 'start'), alone: !last && b.type === 'paragraph' })));
    if (blankAs === '') spreadBlanks(lines);
    lines[last] = keepCaret(lines[last]);
    if (tail) lines[last] += this.tail(b, at);
    return lines;
  }
  tail(b, at, extra) {
    const a = this.attrs(b, at, extra), id = this.anchor(b);
    return (id ? ' ^' + id : '') + (a ? ` <!-- chizu ${commentJson(a)} -->` : '');
  }

  // ── 清單項目 ──
  item(b, kids, at, prev) {
    const ordered = b.type === 'numbered' || (b.type === 'checkbox' && b.ordered != null), { n, delim } = ordered ? numberOf(b, prev, this.delim) : { n: 0, delim: '.' };
    const mark = ordered ? n + delim : this.bullet, box = b.type === 'checkbox' ? `[${b.checked ? 'x' : b.mark || ' '}]` : '', pad = this.indent && mark.length < 4 ? this.indent : ' '.repeat(mark.length + 1);
    const hasDate = /^\d{4}-\d\d-\d\d$/.test(b.due || ''), late = b.type === 'checkbox' && b.due && !hasDate ? { due: b.due } : null;
    const text = this.textLines(b.content, b, at, { item: box ? 'box' : 'item', tail: false }), last = text.length - 1;
    text[last] += (box && hasDate ? ' 📅 ' + b.due : '') + this.tail(b, at, late);
    if (!last) text[0] = text[0].replace(/^ +/, '');
    const lines = text.map((l, i) => (i ? pad + l : [mark, box, l].filter(Boolean).join(' ')));
    const inner = this.pieces(...kids, at.level + 1);
    // 項目底下第一個東西：不是清單、空的項目（單獨一個 - 會被當成標題底線）、不是從 1 開始的編號，都要隔一行
    if (inner.length) { if (!inner[0].item || /^(?:-|\d+[.)])$|^(?!1[.)])\d+[.)]/.test(inner[0].lines[0])) lines.push(''); for (const l of this.join(inner)) lines.push(l ? pad + l : ''); }
    const end = inner[inner.length - 1];
    return { lines, item: true, tight: !end || (end.item && end.tight), ordered, n, delim };
  }

  // ── 其他區塊 ──
  block(b, kids, at) {
    switch (b.type) {
      case 'paragraph': return this.paragraph(b, at);
      case 'heading': return [('#'.repeat(b.level) + ' ' + this.heading(b) + this.tail(b, at)).trimEnd()];
      case 'quote': return this.around(b, at, quoted([...this.quoteLines(b, at), ...this.under(b, kids, at)]));
      case 'callout': return this.around(b, at, quoted([...this.calloutLines(b, at), ...this.under(b, kids, at)]));
      case 'toggle': if (this.bare) return quoted([`**${this.inline(b.content, true)}**`, ...this.under(b, kids, at)]); return this.around(b, at, quoted([`[!${b.callout || 'toggle'}]${b.open === false ? '-' : '+'} ${this.inline(this.obs ? withBlockColor(b.content, b) : b.content, true)}`.trimEnd(), ...this.under(b, kids, at)]));
      case 'divider': return this.around(b, at, ['---']);
      case 'code': return this.around(b, at, fence(b.content, codeInfo(b)));
      case 'terminal': return this.around(b, at, fence(b.content, this.bare ? 'bash' : 'bash chizu:terminal'));
      case 'json': return this.around(b, at, fence(b.content, this.bare ? 'json' : 'json chizu:json'));
      case 'calc': case 'mindmap': return this.around(b, at, fence(b.content, b.type));
      case 'diagram': return this.around(b, at, fence(b.content, /^\s*(?:graph|flowchart)\b/.test(b.content) ? 'mermaid' : 'diagram'));
      case 'math': return this.around(b, at, mathLines(b.content));
      case 'table': return this.table(b, at);
      case 'image': return this.image(b, at);
      case 'audio': case 'video': case 'file': return this.media(b, at);
      case 'embed': return this.embed(b, at);
      case 'ref': case 'synced': return this.reference(b, at);
      case 'columns': return this.columns(b, at);
      case 'raw': return this.around(b, at, rawLines(b));
      default: return this.typed(b, at);
    }
  }
  under(b, kids, at) {
    const lines = this.children(kids, at.level + 1, { ownFirst: b.type !== 'toggle' });
    return !lines.length ? [] : b.type === 'toggle' ? lines : ['', ...lines];          // 收合的標題只有一行，內容直接接在下面
  }

  paragraph(b, at) {
    if (isBlankText(b.content)) return this.around(b, at, ['<br>']);
    if (/^\s*(?:<!--|%%)/.test(b.content) && inlineTokens(b.content).every((k) => k.t === 'comment' || (k.t === 'text' && !k.text.trim()))) return this.around(b, at, [this.inline(b.content, true)]);
    const lines = this.textLines(b.content, b, at, { tail: !at.force });
    return at.force ? this.around(b, at, lines) : lines;                         // 引用底下的第一段：註解要在前面，不然會被併進引用
  }
  heading(b) {
    const text = trimEndSp(this.inline(this.obs ? withBlockColor(b.content, b) : b.content, true)).replace(/^[ \t]+/, '');
    return text.replace(/(^|[ \t])(#+)$/, (m, sp, h) => sp + '\\' + h);           // 結尾的 # 會被當成標題記號
  }
  quoteLines(b, at) { return isBlankText(b.content) ? [''] : this.textLines(b.content, b, at, { blankAs: '', quote: true, tail: false }); }
  // 第一行整行粗體就是標題（Obsidian 的寫法是 > [!tip] 標題）
  calloutLines(b, at) {
    if (this.bare) return this.quoteLines(b, at);
    const name = b.callout && TONE[String(b.callout).split('|')[0].trim().toLowerCase()] === b.tone ? b.callout : TONE_NAME[b.tone] || 'note';
    const [head, ...rest] = String(b.content ?? '').split('\n'), k = inlineTokens(head), title = k.length === 1 && k[0].t === 'bold' && !(this.obs && (b.color || b.bg)) ? k[0].children : null;
    const body = title ? rest.join('\n') : b.content, first = `[!${name}]` + (title ? ' ' + this.inline(tokensToInline(title), true) : '');
    if (title && !rest.length) return [first];
    if (isBlankText(body) && !title) return [first];
    return [first, ...this.textLines(body, b, at, { blankAs: '', tail: false })];
  }

  table(b, at) {
    const rows = b.rows || [], width = Math.max(0, ...rows.map((r) => r.length));
    if (!width) return this.typed(b, at);
    const row = (r) => '| ' + Array.from({ length: width }, (_, i) => trimSp(this.inline(r[i] ?? '', true).replace(/\|/g, '\\|'))).join(' | ') + ' |';
    const rule = '|' + Array.from({ length: width }, (_, i) => ({ left: ' :--- |', center: ' :---: |', right: ' ---: |' }[b.align?.[i]] || ' --- |')).join('');
    const head = b.header === false ? Array(width).fill('') : rows[0], body = b.header === false ? rows : rows.slice(1);
    const emptyHead = b.header !== false && head.every(isBlankText);                // 第一列全空會被當成「沒有標題列」
    return this.around(b, at, [row(head), rule, ...body.map(row)], emptyHead ? { header: true } : null);
  }

  // ── 圖片與附件 ──
  path(b) { return b.blobId ? this.asset(b.blobId, b) || (this.bare ? '' : 'chizu:blob/' + b.blobId) : b.url || ''; }
  image(b, at) {
    const src = this.path(b);
    if (!src) return this.typed(b, at);
    const tokens = inlineTokens(b.caption), text = tokensText(tokens).replace(/\s*\n\s*/g, ' ').trim(), alt = b.alt || text, wiki = this.wikiPath(b, src);
    const unsafe = /[|[\]]/.test(alt) || parseSize(alt), shown = alt.replace(/\|/g, '／').replace(/[[\]]/g, wiki ? ' ' : '$&').replace(/^(\d+(?:x\d+)?)$/, '圖 $1');
    const size = this.sizeOf(b), line = wiki ? `![[${src}${shown ? '|' + shown : ''}${size}]]`
      : `![${this.label(shown)}${size}]${linkTarget(src, b.alt ? text : '')}`;
    const lossy = unsafe || tokens.some((k) => k.t !== 'text');                      // 說明有粗體、連結：圖片語法放不下
    return this.around(b, at, [b.href ? `[${line}]${linkTarget(b.href)}` : line], lossy ? { caption: b.caption } : null);
  }
  label(text) { return tokensToInline([{ t: 'text', text }], { ...this.inlineOpts, inBracket: true, nested: true }); }     // 方括號裡的說明文字
  wikiPath(b, src) { return (b.wiki || (this.obs && b.blobId)) && !/^[a-z][a-z0-9+.-]*:|^\/\/|[|[\]#^]/i.test(src) && !b.alt; }
  // Obsidian 的寬度是像素；我們的是百分比，原本就是像素的照原樣寫回去
  sizeOf(b) {
    if (b.px && widthFields(b.px).w === b.w) return '|' + b.px + (b.ph ? 'x' + b.ph : '');
    if (!(b.w > 0) || b.w >= 100) return '';
    return this.obs ? '|' + Math.round(b.w / 100 * PAGE_WIDTH) : `|${Math.round(b.w)}%`;
  }
  media(b, at) {
    const src = this.path(b), title = b.type === 'file' ? b.name : b.title;
    if (!src) return this.typed(b, at);
    if (this.wikiPath(b, src) && (b.type === 'file' || mediaKind(src) === b.type)) return this.around(b, at, [`![[${src}${title && title !== fileName(src) ? '|' + title.replace(/[|[\]\n]/g, ' ') : ''}]]`]);
    if (b.type !== 'file' && mediaKind(src) === b.type && !/[\n|]/.test(title || '')) return this.around(b, at, [`![${title === fileName(src) ? '' : this.label(title || '')}]${linkTarget(src)}`]);
    return this.typed(b.blobId && this.asset(b.blobId, b) ? { ...b, blobId: undefined, url: src } : b, at);
  }
  embed(b, at) {
    if (!/^(?:https?:)?\/\/[^\s]/i.test(b.url || '')) return this.typed(b, at);
    return this.around(b, at, [`<iframe src="${escapeHtml(b.url)}"${b.h && b.h !== 360 ? ` height="${Math.round(b.h)}"` : ''}${b.title ? ` title="${escapeHtml(b.title).replace(/\n/g, ' ')}"` : ''}></iframe>`]);
  }
  reference(b, at) {
    const name = b.target || this.nameOf(b.to), safe = name && !/[|[\]\n]/.test(name);
    if (this.obs && safe && (b.type === 'synced' || b.view === 'full')) {
      const part = b.type === 'synced' && b.blockId ? '#^' + b.blockId.replace(/^b_/, 'b-') : b.heading ? '#' + b.heading : '';
      return this.around({ ...b, to: undefined, target: undefined, heading: undefined, alias: undefined, blockId: undefined, view: undefined }, at, [`![[${name}${part}${b.alias ? '|' + b.alias : ''}]]`]);
    }
    return this.typed(safe ? { ...b, target: name } : b, at);
  }

  typed(b, at) {
    if (this.bare) return spokenText(b.to && !b.target ? { ...b, target: this.nameOf(b.to) } : b).split('\n');
    const id = this.anchor(b), moved = at.force || b.indent !== Math.min(MAX_INDENT, at.level);
    const lines = typedText(b, { ...(id && !b.anchor ? { id: b.id } : {}), ...(moved ? { indent: b.indent } : {}) }).split('\n');
    return [...lines, ...(b.anchor ? ['', '^' + b.anchor] : [])];
  }
  columns(b, at) {
    const cols = b.cols || [];
    if (!cols.length) return this.typed(b, at);
    if (this.bare) return cols.flatMap((c, i) => [...(i ? [''] : []), ...this.children([c.blocks || [], 0, (c.blocks || []).length], 0)]);
    const extra = cols.map(({ w, blocks, ...rest }) => rest), head = { w: cols.map((c) => c.w), ...(extra.some((x) => Object.keys(x).length) ? { cols: extra } : {}) };
    const body = cols.flatMap((c, i) => [...(i ? ['', '<!-- chizu:col -->'] : []), '', ...this.children([c.blocks || [], 0, (c.blocks || []).length], 0)]);
    return this.around(b, at, [`<!-- chizu:columns ${commentJson(head)} -->`, ...body, '', '<!-- chizu:end -->']);
  }
}

// ── 小零件 ──

// 有編號的項目是第幾個。中途重新編號時換一種符號（. 與 ）），別的軟體才不會接著數
function numberOf(b, prev, usual = '.') {
  const follows = !!prev?.ordered, own = b.type === 'checkbox' ? b.ordered : b.start, fixed = own != null && Number.isFinite(+own);
  const n = fixed ? Math.min(999999999, Math.max(0, Math.round(+own))) : follows ? prev.n + 1 : 1, delim = follows ? prev.delim : usual;
  return { n, delim: follows && fixed && b.type === 'numbered' ? (delim === '.' ? ')' : '.') : delim };
}
// 結尾的 ^字 會被當成區塊代號
const keepCaret = (l) => l.replace(/(^|[ \t])\^(?=[A-Za-z0-9_-]+$)/, '$1\\^');
const quoted = (lines) => lines.map((l) => (l ? '> ' + l : '>'));
const dropHardBreak = (l) => (/\\$/.test(l) && /\\+$/.exec(l)[0].length % 2 ? l.slice(0, -1) : l);
// 引用裡一個空行就是分段；連續兩個以上的空行要用 <br> 撐開，否則會被併掉
function spreadBlanks(lines) {
  for (let i = 0; i < lines.length; i++) if (lines[i] === '' && (i === 0 || i === lines.length - 1 || lines[i + 1] === '')) lines[i] = '<br>';
}
function fence(content, info) {
  const s = String(content ?? '').replace(/\r\n?/g, '\n'), ch = info.includes('`') ? '~' : '`', mark = ch.repeat(Math.max(3, longestRun(s, ch) + 1));
  return [mark + info, ...(s === '' ? [] : s.split('\n')), mark];
}
// 語言名稱剛好和我們自己的區塊同名（calc、diagram…）時註明「這是程式碼」
const RESERVED = /^(?:calc|mindmap|diagram)$/;
function codeInfo(b) {
  const lang = String(b.lang || '').trim().replace(/\s+/g, '-'), meta = String(b.meta || '').replace(/\s*\n\s*/g, ' ').trim();
  const clash = RESERVED.test(lang) || /(?:^|\s)chizu:/.test(lang + ' ' + meta) || (lang === 'mermaid' && !meta && /^\s*(?:graph|flowchart)\b/.test(b.content)) || (!lang && meta);
  return [lang, ...(clash ? ['chizu:code'] : []), meta].filter(Boolean).join(' ');
}
function mathLines(content) {
  const s = String(content ?? '').replace(/\r\n?/g, '\n');
  if (!s.trim() || s.includes('$$') || s !== trimEndSp(s) || /^\n/.test(s) || s.split('\n').some((l) => l !== trimEndSp(l))) return fence(s, 'math chizu:math');
  return ['$$', ...s.split('\n'), '$$'];
}
// 看不懂而保留的原文：直接寫回去；萬一讀回來不是同一塊（例如中間有空行的 HTML），才包進圍欄
function rawLines(b) {
  const s = String(b.content ?? '').replace(/\r\n?/g, '\n');
  if (b.format === 'html' || b.format === 'markdown') {
    const back = mdToBlocks(s, { keepTitle: true, plain: true }).blocks;
    if (back.length === 1 && back[0].type === 'raw' && back[0].format === b.format && back[0].content === s) return s.split('\n');
  }
  return fence(s, 'chizu:raw' + (b.format ? ' ' + String(b.format).replace(/\s+/g, ' ') : ''));
}
// 區塊顏色在別的軟體看不到，寫成整段的 <span>
function withBlockColor(content, b) {
  if ((!b.color && !b.bg) || isBlankText(content)) return content;
  let k = inlineTokens(content);
  if (b.bg) k = [{ t: 'bg', color: b.bg, children: k }];
  if (b.color) k = [{ t: 'color', color: b.color, children: k }];
  return tokensToInline(k);
}
// 註解、HTML 標籤、數學裡的換行會讓一段被拆成兩塊，先接成一行
function oneLineLeaf(k, code = false) {
  const flat = (s) => s.replace(/\s*\n\s*/g, ' ');
  if (k.t === 'math' || (code && k.t === 'code')) return { ...k, text: flat(k.text) };
  if (k.t === 'comment') return { ...k, raw: flat(k.raw) };
  if (!k.children) return k;
  return { ...k, ...(k.open ? { open: flat(k.open), close: flat(k.close) } : {}), children: k.children.map((x) => oneLineLeaf(x, code)) };
}

// ── 整則筆記 ──

const isMap = (v) => v && typeof v === 'object' && !Array.isArray(v);
const plainTitle = (s) => tokensText(inlineTokens(s)).replace(/\s*\n\s*/g, ' ').trim();

// 開頭的屬性：讀進來的 frontmatter 為底；直接拿筆記物件來匯出時，標籤與自訂欄位也寫進去
export function noteFrontmatter(note) {
  if (isMap(note.frontmatter)) return note.frontmatter;
  const props = { ...(isMap(note.props) ? note.props : {}), ...(isMap(note.customProperties) ? note.customProperties : {}) };
  return { ...(note.tags?.length ? { tags: note.tags } : {}), ...props };
}
export function frontmatterText(note, fm = noteFrontmatter(note)) {
  const own = typeof note.frontmatterText === 'string' ? note.frontmatterText : null;
  if (!Object.keys(fm).length) return own !== null && !Object.keys(note.frontmatter || {}).length ? `---\n${own}${own && !own.endsWith('\n') ? '\n' : ''}---\n` : '';
  const text = own === null ? toYaml(fm) : patchYaml(own, fm);
  return `---\n${text}${text.endsWith('\n') ? '' : '\n'}---\n`;
}

// note 可以是 { title, blocks, frontmatter? }、筆記物件，或直接給區塊陣列
export function blocksToMd(note, opts = {}) {
  const n = Array.isArray(note) ? { blocks: note } : note || {}, blocks = n.blocks || [], w = new MdWriter(opts);
  w.collectAnchors(blocks);
  if (w.bare) opts = { ...opts, frontmatter: false };
  let fm = opts.frontmatter === false ? {} : noteFrontmatter(n);
  const title = String(n.title ?? '').replace(/\s*\n\s*/g, ' ').trim(), inFm = typeof fm.title === 'string' || typeof fm.title === 'number';
  if (title && inFm && String(fm.title) !== title) fm = { ...fm, title };
  const lines = w.join(w.pieces(blocks, 0, blocks.length, 0, { after: opts.after }));
  if (lines[0] === '---') lines[0] = '***';            // 檔案開頭的 --- 會被當成 frontmatter
  if (title && !inFm && opts.title !== false && !titleInBody(blocks[0], title)) lines.unshift(('# ' + w.heading({ content: tokensToInline([{ t: 'text', text: title }]) })), ...(lines.length ? [''] : []));
  const head = opts.frontmatter === false ? '' : frontmatterText(n, fm);
  const body = lines.join('\n');
  return head + (head && body ? '\n' : '') + (body ? body + '\n' : '');
}
// 標題裡有連結或圖片時，大標題留在內文裡（讀的時候 takeTitle 也是這樣分），不要再寫一次
function titleInBody(b, title) {
  if (b?.type !== 'heading' || b.level !== 1 || plainTitle(b.content) !== title) return false;
  return !!b.anchor || !!b.folded || inlineTokens(b.content).some((k) => ['link', 'image', 'embed', 'wiki', 'footnote', 'math', 'tag'].includes(k.t));
}
