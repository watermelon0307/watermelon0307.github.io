// HTML → 區塊：網頁剪藏、從 Google 文件／Word／Notion／聊天軟體／編輯器複製貼上。
//
//   htmlToBlocks(html, opts) → 區塊陣列　　treeToBlocks(解析好的節點, opts)
//     opts.base      相對網址的基準（剪藏的網頁網址）
//     opts.trusted   true：內容是芝芝自己複製出來的，按鈕區塊可以保留要執行的動作
//     opts.skip(節點) → true 就整個略過（抽正文時用）
import { newBlock, MAX_INDENT } from './blocks.mjs';
import { tokensToInline } from './inline-write.mjs';
import { tokensText, parseWiki } from './inline.mjs';
import { parseHtml, find, findAll, textOf, styleOf, hasClass, walkTree } from './html-parse.mjs';
import { isCJK, isSafeSrc } from './chars.mjs';
import { colorName, isColorName } from './palette.mjs';
import { isSize, isFace, lettersOf } from './letters.mjs';
import { safeUrl } from './sanitize.mjs';
import { mathToTex } from './mathml.mjs';
import { fileName, mediaKind } from './media.mjs';

const set = (s) => new Set(s.split(' '));
const SKIP = set('script style head title meta link base template noscript svg canvas object embed applet map area select textarea button datalist input progress meter dialog portal noembed noframes xmp param source track');
const BLOCK = set('address article aside blockquote body center dd details dialog dir div dl dt fieldset figcaption figure footer form header hgroup main menu nav p search section summary legend optgroup caption tr tbody thead tfoot h1 h2 h3 h4 h5 h6 li ul ol pre table hr');
const MARK_TAGS = { b: 'bold', strong: 'bold', i: 'italic', em: 'italic', var: 'italic', s: 'strike', del: 'strike', strike: 'strike', u: 'underline', ins: 'underline', mark: 'mark', sub: 'sub', sup: 'sup', kbd: 'kbd', code: 'code', samp: 'code', tt: 'code' };
const HIDDEN = /(?:^|\s)(?:sr-only|visually-?hidden|screen-reader-text|screenreader|assistive-text|mw-editsection|mw-cite-backlink|navbox|headerlink|anchorjs-link|anchor-link|heading-anchor|footnote-back(?:ref|link)?|data-footnote-backref)(?:\s|$)/i;
const MONO = /(?:^|,)\s*["']?(?:courier|consolas|menlo|monaco|monospace|(?:roboto|ubuntu|sf|fira|jetbrains|ibm plex|dejavu sans|noto sans|cascadia|liberation) ?mono|source code|fira code|cascadia code|inconsolata|andale mono|lucida console)/i;
const LINE_NO = /(?:^|\s)(?:line-?numbers?(?:-rows)?|lineno|linenos|linenumber|gutter|blob-num|hljs-ln-numbers|code-snippet__line-index|copy(?:-btn|-button|btn)?|toolbar|code-header)(?:\s|$)/i;
const EMOJI_ALT = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[#*0-9]\uFE0F?\u20E3)/u;
const PLACEHOLDER = /(?:^|[/_.-])(?:blank|spacer|placeholder|loading|lazy(?:load)?|transparent|pixel|1x1|grey|gray|empty|default[_-]?img)(?:[_.-]|$)/i;
const LAZY = ['data-src', 'data-original', 'data-actualsrc', 'data-lazy-src', 'data-lazy', 'data-original-src', 'data-orig-file', 'data-hi-res-src', 'data-url', 'data-echo'];
const PLAYERS = /(?:^|\.)(?:youtube(?:-nocookie)?\.com|player\.vimeo\.com|bilibili\.com|open\.spotify\.com|soundcloud\.com|codepen\.io|figma\.com|google\.com|docs\.google\.com|v\.qq\.com|dailymotion\.com|facebook\.com|embed\.music\.apple\.com|embed\.podcasts\.apple\.com|player\.soundon\.fm|loom\.com|codesandbox\.io|stackblitz\.com|jsfiddle\.net|geogebra\.org|desmos\.com)$/i;
const NONE = Object.freeze({});

const px = (v) => { const m = /^\s*([\d.]+)\s*(px|pt|em|rem|in|cm)?\s*$/i.exec(v ?? ''); return m ? +m[1] * ({ pt: 4 / 3, em: 16, rem: 16, in: 96, cm: 37.8 }[(m[2] || '').toLowerCase()] || 1) : 0; };
const isHidden = (n) => 'hidden' in n.attrs || HIDDEN.test(n.attrs.class || '') || /^none$/i.test(styleOf(n).display || '') || /^hidden$/i.test(styleOf(n).visibility || '');
const blockish = (n) => BLOCK.has(n.tag) || /^(?:block|flex|grid|table|list-item)$/i.test(styleOf(n).display || '');

export class HtmlReader {
  constructor(opts = {}) {
    this.o = opts; this.out = []; this.buf = [];
    this.para = null;                                 // 目前這段文字要變成什麼（標題）；null＝段落
    this.frame = { indent: 0, item: null, quote: null };
    this.flat = 0;                                    // >0：在標題或儲存格裡，只收行內內容
    this.align = null; this.refs = new Map(); this.defs = new Map(); this.back = new Set();
  }

  // ── 產生區塊 ──
  push(type, fields) { const b = newBlock(type, fields); this.out.push(b); return b; }
  emit(type, fields = {}) { this.flush(); this.settle(); return this.push(type, { ...fields, indent: Math.min(MAX_INDENT, this.frame.indent) }); }
  // 清單項目還沒有字就遇到圖片、表格：先放一個空項目，後面的東西才有地方掛
  settle() {
    const f = this.frame;
    if (f.item) { this.push(f.item.type, { ...f.item.fields, indent: f.item.indent }); f.item = null; }
    f.quote = null;
  }
  flush() {
    const tokens = trimTokens(this.buf);
    this.buf = [];
    if (!tokens.length) return;
    const f = this.frame, align = this.align && this.align !== 'left' ? { align: this.align } : NONE;
    if (this.para?.type === 'heading') { const b = this.emitText('heading', { level: this.para.level, ...align }, allBold(tokens) ? unbold(tokens) : tokens); if (b) return; }
    if (f.item) {
      const { type, fields, indent } = f.item;
      f.item = null;
      this.push(type, { ...fields, indent, content: tokensToInline(type === 'checkbox' && fields.checked ? unstrike(tokens) : tokens) });
      return;
    }
    const content = tokensToInline(tokens);
    if (!content.trim()) return;
    if (f.quote) { f.quote.content += (f.quote.content ? '\n\n' : '') + content; return; }
    this.push('paragraph', { ...align, content, indent: Math.min(MAX_INDENT, f.indent + (this.shift || 0)) });
  }
  emitText(type, fields, tokens) {
    const f = this.frame, content = tokensToInline(tokens).replace(/\s*\n\s*/g, ' ').trim();
    if (!content) return null;
    if (f.item) return null;                          // 清單項目裡的標題：當成項目的文字
    f.quote = null;
    return this.push(type, { ...fields, content, indent: Math.min(MAX_INDENT, f.indent) });
  }
  // 換一層：清單項目、引用、摺疊裡面
  within(frame, fn) {
    this.flush();
    const keep = [this.frame, this.align, this.para]; this.frame = { item: null, quote: null, ...frame }; this.para = null;
    fn();
    this.flush();
    [this.frame, this.align, this.para] = keep;
  }

  // ── 行內 ──
  add(leaf, m) { this.buf.push(wrap(leaf, m)); }
  text(s, m) {
    s = s.replace(/[\u200B\u2060\uFEFF\u00AD]/g, '');
    if (!m.pre) {
      s = s.replace(/[ \t]*\n[ \t\n]*/g, (all, at) => (isCJK(s[at - 1] || '') && isCJK(s[at + all.length] || '') ? '' : ' ')).replace(/[ \t\f]+/g, ' ');     // 原始碼裡的換行夾在中文中間時不該變成空白
      if (s[0] === ' ' && this.endsBlank()) s = s.slice(1);
    }
    s = s.replace(/\u00A0/g, ' ');
    if (s) this.add(m.code ? { t: 'code', text: s } : { t: 'text', text: s }, m);
  }
  endsBlank() { const last = this.buf[this.buf.length - 1]; if (!last) return true; const t = tokensText([last]); return t === '' ? false : /[ \n]$/.test(t); }
  br(m) {
    if (this.flat || m.pre) { this.buf.push({ t: 'text', text: '\n' }); return; }
    // 連續兩個換行就是分段（論壇、部落格常用 <br><br> 當段落）
    let k = this.buf.length - 1;
    while (k >= 0 && this.buf[k].t === 'text' && this.buf[k].text === ' ') k--;
    if (k >= 0 && this.buf[k].t === 'text' && this.buf[k].text === '\n') { this.buf.length = k; this.flush(); return; }
    this.buf.push({ t: 'text', text: '\n' });
  }

  marks(node, m) {
    const css = styleOf(node), a = node.attrs, next = { ...m }, tag = node.tag;
    const own = MARK_TAGS[tag], mine = tag === 'span' && /(?:^|\s)(c|bg|s|f)-([a-z]+)(?:\s|$)/.exec(a.class || '');
    if (mine) { const [, k, v] = mine; if (k === 's') { if (isSize(v)) next.size = v; } else if (k === 'f') { if (isFace(v)) next.font = v; } else if (isColorName(v)) next[k === 'c' ? 'color' : 'bg'] = v; }         // blocksToHtml 匯出的顏色、大小、字體
    const letter = lettersOf(css['font-size'], css['font-family']);
    Object.assign(next, letter);
    if (own && !(own === 'underline' && m.link)) next[own] = true;
    const weight = css['font-weight'];
    if (weight) { const n = /^(?:bold|bolder)$/i.test(weight) ? 700 : /^(?:normal|lighter)$/i.test(weight) ? 400 : +weight; if (n) next.bold = n >= 600; }
    if (css['font-style']) next.italic = /italic|oblique/i.test(css['font-style']);
    const line = (css['text-decoration'] || '') + ' ' + (css['text-decoration-line'] || '');
    if (/line-through/i.test(line)) next.strike = true;
    if (/underline/i.test(line) && !m.link && tag !== 'a') next.underline = true;
    if (/^super$/i.test(css['vertical-align'] || '')) next.sup = true; else if (/^sub$/i.test(css['vertical-align'] || '')) next.sub = true;
    if (/^pre/i.test(css['white-space'] || '') || /^break-spaces/i.test(css['white-space'] || '')) next.pre = true; else if (/^(?:normal|nowrap)$/i.test(css['white-space'] || '')) next.pre = false;
    if (!m.link && tag !== 'a') {
      const color = css.color || (tag === 'font' ? a.color : ''), named = /highlight-(\w+?)(_background)?(?:\s|$)/.exec(a.class || '');
      if (color) next.color = colorName(color);
      if (named) { const c = NOTION[named[1]]; if (c && (named[2] || tag === 'mark')) { if (named[2]) next.bg = c; else next.color = c; next.mark = m.mark; } }
    }
    const bg = css['background-color'] || (/^[#a-z\d(),.%\s]+$/i.test(css.background || '') ? css.background : '');
    if (bg && !blockish(node)) { const c = colorName(bg); if (c) { next.bg = c; if (tag === 'mark') next.mark = m.mark; } }
    if (css['font-family'] && !letter.font && MONO.test(css['font-family']) && !blockish(node)) next.code = true;
    return next;
  }

  // ── 走訪 ──
  children(node, m) { for (const c of node.children) this.walk(c, m); }
  walk(node, m) {
    if (!node.tag) { this.text(node.text, m); return; }
    const tag = node.tag;
    if (tag === 'script') { this.texScript(node, m); return; }
    if (this.back.has(node) || SKIP.has(tag) || this.o.skip?.(node) || isHidden(node)) return;
    if (this.refs.has(node)) { this.add({ t: 'footnote', target: this.refs.get(node) }, NONE); return; }
    if (this.defs.has(node)) { this.footnote(node, m); return; }
    if (node.attrs['data-chizu'] && !this.flat && this.own(node)) return;
    if (this.math(node, m)) return;
    if (node.attrs['aria-hidden'] === 'true') return;
    if (node.attrs['data-wiki']) { this.add({ t: 'wiki', ...parseWiki(node.attrs['data-wiki']) }, m); return; }
    if (tag === 'span' && node.attrs.class === 'tag' && /^#[\p{L}\p{N}/_-]+$/u.test(textOf(node))) { this.add({ t: 'tag', target: textOf(node).slice(1) }, m); return; }
    if (HANDLERS[tag]) { HANDLERS[tag](this, node, m); return; }
    const next = this.marks(node, m);
    if (blockish(node)) this.block(node, next); else this.children(node, next);
  }
  // 一般的區塊容器（div、section、p…）
  block(node, m) {
    const css = styleOf(node), a = node.attrs, cls = a.class || '';
    if (!this.flat) {
      if (/^mso-element:\s*(?:footnote|endnote)-list/i.test(a.style || '')) { this.flush(); this.children(node, m); this.flush(); return; }
      if (node.tag === 'p' && this.wordItem(node, m)) return;
      if (/(?:^|\s)MsoTitle(?:\s|$)/.test(cls)) { this.heading(node, m, 1); return; }
      if (/(?:^|\s)(?:MsoQuote|MsoIntenseQuote)(?:\s|$)/.test(cls)) { this.quote(node, m, 'quote'); return; }
      if (codeDiv(node, css)) { this.emit('code', { lang: '', content: codeText(node) }); return; }
      if (/(?:^|\s)(?:column-list|cols)(?:\s|$)/.test(cls)) { this.columns(node, m); return; }
      if (hasClass(node, CALLOUT_CLASS) && textOf(node).trim().length < 4000) { this.quote(node, m, 'callout'); return; }
    }
    if (this.flat) { this.softBreak(); this.children(node, m); this.softBreak(); return; }
    this.flush();
    const keep = [this.align, this.shift], align = (css['text-align'] || a.align || (node.tag === 'center' ? 'center' : '')).toLowerCase();
    if (/^(?:center|right|left|start|justify|end)$/.test(align)) this.align = align === 'center' ? 'center' : align === 'right' || align === 'end' ? 'right' : null;
    if (this.office && node.tag === 'p') this.shift = Math.min(MAX_INDENT, Math.round(px(css['margin-left']) / 48));     // Google 文件、Word 的縮排一格是半英吋
    this.children(node, m);
    this.flush();
    [this.align, this.shift] = keep;
  }
  softBreak() { if (this.buf.length && !/\n$/.test(tokensText(this.buf.slice(-1)))) this.buf.push({ t: 'text', text: '\n' }); }

  heading(node, m, level) {
    if (this.flat) { this.block(node, { ...m, bold: true }); return; }
    this.flush();
    const keep = [this.align, this.para], css = styleOf(node), align = (css['text-align'] || node.attrs.align || '').toLowerCase();
    this.align = align === 'center' || align === 'right' ? align : null;
    this.para = { type: 'heading', level };
    const media = [];
    this.flat++; this.media = media;
    this.children(node, { ...this.marks(node, m), pre: false });
    this.flat--; this.media = null;
    this.flush();
    [this.align, this.para] = keep;
    for (const f of media) this.emit('image', f);     // 標題裡的圖片接在標題後面
  }

  quote(node, m, type) {
    if (this.flat) { this.block(node, m); return; }
    this.flush(); this.settle();
    const f = this.frame, b = this.push(type, { indent: Math.min(MAX_INDENT, f.indent), ...(type === 'callout' ? calloutTone(node) : {}) }), at = this.out.length;
    const icon = type === 'callout' ? calloutIcon(node) : null;
    this.within({ indent: f.indent + 1, quote: b }, () => { for (const c of node.children) if (c !== icon) this.walk(c, m); });
    if (!b.content && this.out.length === at) this.out.splice(at - 1, 1);
  }

  // ── 清單 ──
  list(node, m) {
    if (this.flat) { this.flatList(node, m); return; }
    this.flush();
    const items = node.children.filter((c) => c.tag === 'li');
    if (items.length && isCards(items)) { for (const li of items) { this.block(li, m); } return; }
    const outer = this.frame, ordered = node.tag === 'ol', base = outer.inList ? outer.indent : outer.item ? outer.item.indent + 1 : outer.indent;
    if (outer.item && !outer.inList) this.settle();
    const start = parseInt(node.attrs.start, 10);
    this.within({ indent: base + 1, inList: true, listIndent: base, ordered, start: Number.isFinite(start) && start !== 1 ? start : null }, () => this.listItems(node, m));
  }
  listItems(node, m) {
    for (const c of node.children) {
      if (!c.tag) { if (c.text.trim()) this.text(c.text, m); continue; }
      if (this.defs.has(c)) this.walk(c, m); else if (c.tag === 'li') this.item(c, m); else if ((c.tag === 'div' || c.tag === 'span') && find(c, 'li')) this.listItems(c, m); else this.walk(c, m);
    }
  }
  item(li, m) {
    const f = this.frame;
    if (!f.inList) { this.block(li, m); return; }     // 沒有包在 ul 裡的 li
    this.flush();
    const box = checkState(li), value = parseInt(li.attrs.value, 10), start = f.start ?? (Number.isFinite(value) ? value : null);
    f.start = null;
    const due = box && find(li, (x) => x.tag === 'time' && x.attrs.class === 'due');
    const numbered = f.ordered || /decimal|roman|alpha|cjk|chinese/i.test(styleOf(li)['list-style-type'] || '');
    const item = { indent: Math.min(MAX_INDENT, f.listIndent), type: box ? 'checkbox' : numbered ? 'numbered' : 'bullet', fields: box ? { checked: box.checked, ...(due ? { due: due.attrs.datetime } : {}) } : numbered && start !== null ? { start } : {} };
    const next = this.marks(li, m), toggle = li.children.filter((c) => c.tag || c.text.trim());
    if (toggle.length === 1 && toggle[0].tag === 'details') { this.within({ indent: f.listIndent }, () => this.walk(toggle[0], next)); return; }     // Notion 的摺疊清單
    this.within({ indent: f.listIndent + 1, item }, () => {
      for (const c of li.children) if (c !== box?.node && c !== due) this.walk(c, next);
      this.flush();
      const last = this.out[this.out.length - 1];
      if (box?.prefix && last?.type === 'checkbox') last.content = last.content.replace(box.prefix, '');
    });
  }
  flatList(node, m) {
    let n = parseInt(node.attrs.start, 10) || 1;
    for (const c of node.children) { if (c.tag !== 'li') { if (c.tag) this.walk(c, m); continue; } this.softBreak(); this.add({ t: 'text', text: node.tag === 'ol' ? n++ + '. ' : '• ' }, NONE); this.children(c, this.marks(c, m)); this.softBreak(); }
  }
  // Word 的清單是一般段落加上 mso-list 樣式，符號是直接寫在字裡的
  wordItem(p, m) {
    const style = p.attrs.style || '', level = /mso-list:\s*l\d+\s+level(\d)/i.exec(style), cls = /(?:^|\s)MsoList/.test(p.attrs.class || '');
    if (!level && !cls) return false;
    let mark = find(p, (x) => /mso-list:\s*Ignore/i.test(x.attrs.style || '')), text = mark ? textOf(mark) : '';
    if (!mark) { const m1 = /^[\s\u00A0]*((?:[·•‧o§Øüv▪◦●○■□➢✓-]|\(?(?:\d+|[a-zA-Z]|[ivxIVX]+|[一二三四五六七八九十]+)[.)、）]))[\s\u00A0]{2,}/.exec(textOf(p)); if (!m1) return false; text = m1[1]; mark = m1[0]; }
    text = text.replace(/[\s\u00A0]+/g, '');
    const num = /^\(?(\d+)/.exec(text), ordered = !!num || /^\(?(?:[a-zA-Z]|[ivxIVX]{1,5}|[一二三四五六七八九十]+)[.)、）]/.test(text), indent = Math.min(MAX_INDENT, this.frame.indent + (level ? +level[1] - 1 : 0));
    const prev = this.out[this.out.length - 1], follows = prev?.type === 'numbered' && prev.indent >= indent;
    this.flush();
    this.within({ indent: indent + 1, item: { type: ordered ? 'numbered' : 'bullet', indent, fields: num && +num[1] !== 1 && !follows ? { start: +num[1] } : {} } }, () => {
      if (typeof mark !== 'string') { const back = this.back; this.back = new Set([...back, mark]); this.children(p, this.marks(p, m)); this.back = back; return; }
      this.children(p, this.marks(p, m));
      let cut = mark.replace(/[\s\u00A0]+/g, '').length;      // 把打在字裡的符號拿掉
      this.buf = this.buf.map((t) => { if (cut <= 0 || t.t !== 'text') return t; let s = t.text; while (s && (cut > 0 || /^\s/.test(s))) { if (!/^\s/.test(s)) cut--; s = s.slice(1); } return { ...t, text: s }; }).filter((t) => t.t !== 'text' || t.text);
    });
    return true;
  }

  // ── 表格 ──
  table(node, m) {
    const rows = tableRows(node);
    if (this.flat) { rows.forEach((r) => { this.softBreak(); r.cells.forEach((c, i) => { if (i) this.add({ t: 'text', text: '　' }, NONE); this.children(c, m); }); }); this.softBreak(); return; }
    const code = codeTable(node);
    if (code) { this.emit('code', code); return; }
    if (!rows.length) return;
    if (isLayout(node, rows)) { for (const r of rows) for (const c of r.cells) this.block(c, this.marks(c, m)); return; }
    const caption = node.children.find((c) => c.tag === 'caption');
    if (caption) this.block(caption, m);
    const grid = [], heads = [];
    rows.forEach((r, y) => {
      grid[y] ||= []; heads[y] = r.head || (r.cells.length > 0 && r.cells.every((c) => c.tag === 'th'));
      let x = 0;
      for (const c of r.cells) {
        while (grid[y][x] !== undefined) x++;
        const w = Math.min(40, Math.max(1, parseInt(c.attrs.colspan, 10) || 1)), h = Math.min(rows.length - y, Math.max(1, parseInt(c.attrs.rowspan, 10) || 1));
        const tokens = this.cell(c, c.tag === 'th' && !heads[y] ? { ...m, bold: true } : m);
        for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) { grid[y + dy] ||= []; grid[y + dy][x + dx] = dy || dx ? EMPTY : { tokens, node: c }; }
        x += w;
      }
    });
    const width = Math.max(...grid.map((r) => r.length)), full = grid.map((r) => Array.from({ length: width }, (_, x) => r[x] || EMPTY));
    if (!full.some((r) => r.some((c) => c.tokens.length))) return;
    const first = full[0].filter((c) => c.tokens.length), boldHead = !heads.some(Boolean) && full.length > 1 && first.length > 0 && first.every((c) => allBold(c.tokens)) && !full[1].every((c) => !c.tokens.length || allBold(c.tokens));
    const header = heads[0] || boldHead, body = full[header && full[1] ? 1 : 0];
    const cellAlign = (c) => { const v = (styleOf(c.node || NO_NODE)['text-align'] || c.node?.attrs.align || '').toLowerCase(); return v === 'center' || v === 'right' ? v : null; };
    this.emit('table', { rows: full.map((r, y) => r.map((c) => tokensToInline(header && y === 0 && allBold(c.tokens) ? unbold(c.tokens) : c.tokens))), header, align: body.map(cellAlign), widths: [] });
  }
  cell(c, m) {
    const keep = [this.buf, this.para, this.media]; this.buf = []; this.para = null; this.media = null; this.flat++;
    this.children(c, { ...this.marks(c, m), pre: false });
    const tokens = trimTokens(this.buf);
    this.flat--; [this.buf, this.para, this.media] = keep;
    return tokens;
  }
  // 只取行內內容（圖說、摺疊標題）
  inline(node, m = NONE) { return tokensToInline(this.cell(node, m)); }

  // ── 圖片與影音 ──
  image(node, m) {
    const alt = (node.attrs.alt || '').trim(), css = styleOf(node), tex = node.attrs['data-tex'] || (node.attrs.eeimg || /equation\?tex=/.test(node.attrs.src || '') || hasClass(node, /(?:^|\s)(?:latex|tex|math)(?:\s|$)/) ? alt : '');
    if (tex) { this.add({ t: 'math', text: tex.replace(/^\$+|\$+$/g, '').replace(/\\\\\s*$/, '').trim() }, m); return; }
    if ((alt && EMOJI_ALT.test(alt) && [...alt].length < 12) || hasClass(node, /(?:^|\s)(?:emoji|emoticon|wp-smiley|twemoji)(?:\s|$)/)) { if (alt) this.text(alt, m); return; }
    const src = imageSrc(node, this.o.base), w = px(node.attrs.width || css.width), h = px(node.attrs.height || css.height);
    if (!src || (w && w <= 2) || (h && h <= 2)) return;
    if (w && w <= 32 && h <= 32) { if (this.flat || this.buf.length) { if (alt) this.text(alt, m); return; } if (!alt) return; }     // 圖示
    const caption = tokensToInline([{ t: 'text', text: alt.replace(/\s+/g, ' ') }]), href = m.link?.href;
    if (this.flat && !this.media) { this.add({ t: 'image', src, text: alt }, m); return; }
    const fields = { url: src, caption, ...(href && href !== src && mediaKind(href) !== 'image' ? { href } : {}), ...(this.align === 'center' || this.align === 'right' ? { align: this.align } : {}) };
    if (this.media) this.media.push(fields); else this.emit('image', fields);
  }
  figure(node, m) {
    if (this.flat) { this.block(node, m); return; }
    const cap = find(node, 'figcaption'), images = findAll(node, 'img').filter((x) => imageSrc(x, this.o.base) && !(cap && inside(x, cap))), rich = find(node, (x) => /^(?:table|pre|blockquote|video|audio|iframe|p|ul|ol)$/.test(x.tag) && !(cap && inside(x, cap)));
    const caption = cap ? this.inline(cap, m) : '';
    this.flush();
    const from = this.out.length;
    if (images.length > 2 && !rich) { this.emit('gallery', { items: images.map((x) => ({ url: imageSrc(x, this.o.base), caption: cleanAlt(x) })), layout: 'grid' }); if (caption) this.push('paragraph', { content: caption, indent: this.frame.indent, align: 'center' }); return; }
    const keep = this.back;
    if (cap) this.back = new Set([...keep, cap]);
    this.children(node, this.marks(node, m)); this.flush();
    this.back = keep;
    if (!caption) return;
    const made = this.out.slice(from), last = made[made.length - 1];
    if (last?.type === 'image') last.caption = caption; else if ((last?.type === 'audio' || last?.type === 'video') && !last.title) last.title = textOf(cap).trim(); else this.push('paragraph', { content: caption, indent: Math.min(MAX_INDENT, this.frame.indent) });
  }
  player(node) {
    const src = safeUrl(node.attrs.src || node.attrs['data-src'] || node.children.find((c) => c.tag === 'source')?.attrs.src, this.o.base);
    if (!/^https?:/i.test(src) || this.flat) return;
    this.emit(node.tag, { url: src, title: node.attrs.title || node.attrs['aria-label'] || '' });
  }
  iframe(node) {
    const src = safeUrl(node.attrs.src || node.attrs['data-src'], this.o.base);
    if (this.flat || !/^https?:/i.test(src)) return;
    let host = ''; try { host = new URL(src).hostname; } catch { return; }
    if (!PLAYERS.test(host) && this.o.embeds !== 'all') return;
    const w = px(node.attrs.width), h = px(node.attrs.height);
    this.emit('embed', { url: src, ...(h >= 80 ? { h: Math.min(900, w > 720 ? Math.round(h * 720 / w) : Math.round(h)) } : {}), ...(node.attrs.title ? { title: node.attrs.title } : {}) });
  }

  // ── 程式碼、數學、其他 ──
  pre(node, m) {
    if (this.flat) { this.add({ t: 'code', text: codeText(node).replace(/\n/g, ' ') }, m); return; }
    const codes = findAll(node, 'code'), inner = codes.length === 1 ? codes[0] : node;
    const content = codes.length > 1 && codes.every((c) => !textOf(c).trim().includes('\n')) ? codes.map((c) => codeText(c)).join('\n') : codeText(inner);
    if (!content.trim()) return;
    if (hasClass(node, /(?:^|\s)terminal(?:\s|$)/)) { this.emit('terminal', { content }); return; }
    this.emit('code', { lang: codeLang(node, codes[0]), content });
  }
  math(node, m) {
    const tag = node.tag, cls = node.attrs.class || '';
    const wrapper = /(?:^|\s)(?:katex(?:-display)?|MathJax(?:_Display)?|mwe-math-element|ztext-math|math)(?:\s|$)/.exec(cls) || tag === 'math' || tag === 'mjx-container';
    if (!wrapper) return false;
    if (/(?:^|\s)MathJax(?:_Preview)?(?:\s|$)/.test(cls) && !find(node, 'math')) return true;        // 旁邊的 <script type="math/tex"> 才是原文
    let tex = node.attrs['data-tex'] || mathToTex(node), display = /display/i.test(cls) || node.attrs.display === 'true' || node.attrs.display === 'block' || !!find(node, (x) => x.tag === 'math' && x.attrs.display === 'block');
    if (!tex) { const t = textOf(node).trim(), mm = /^(?:\\\(([\s\S]*)\\\)|\\\[([\s\S]*)\\\]|\$\$([\s\S]*)\$\$)$/.exec(t); if (!mm) return false; tex = (mm[1] ?? mm[2] ?? mm[3]).trim(); display ||= mm[1] === undefined; }
    this.tex(tex, display, m);
    return true;
  }
  texScript(node, m) { if (/^math\/tex/i.test(node.attrs.type || '')) this.tex(textOf(node).trim(), /mode\s*=\s*display/i.test(node.attrs.type), m); }
  tex(tex, display, m) {
    if (!tex) return;
    if (display && !this.flat && !m.link) this.emit('math', { content: tex }); else this.add({ t: 'math', text: tex.replace(/\s*\n\s*/g, ' '), ...(display ? { display: true } : {}) }, m);
  }
  details(node, m) {
    if (this.flat) { this.block(node, m); return; }
    this.flush(); this.settle();
    const sum = node.children.find((c) => c.tag === 'summary'), indent = Math.min(MAX_INDENT, this.frame.indent);
    this.push('toggle', { content: sum ? this.inline(sum, m).replace(/\s*\n\s*/g, ' ') : '', open: 'open' in node.attrs, indent });
    this.within({ indent: indent + 1 }, () => { for (const c of node.children) if (c !== sum) this.walk(c, m); });
  }
  columns(node, m) {
    const cols = node.children.filter((c) => c.tag === 'div');
    if (cols.length < 2 || cols.length > 6) { this.flush(); this.children(node, m); this.flush(); return; }
    this.flush();
    const made = cols.map((c) => { const r = new HtmlReader(this.o); r.refs = this.refs; r.defs = this.defs; r.office = this.office; r.children(c, m); r.flush(); return { w: Math.round(parseFloat(styleOf(c).width) || 100 / cols.length), blocks: r.out }; });
    this.emit('columns', { cols: made });
  }
  // 芝芝自己匯出、複製的區塊：完整資料在 data-chizu 裡
  own(node) {
    let v; try { v = JSON.parse(node.attrs['data-chizu']); } catch { return false; }
    if (!v || typeof v !== 'object' || Array.isArray(v) || typeof v.type !== 'string') return false;
    const { id, indent, ...fields } = v;
    // 別的網頁也能偽造這個屬性：不收裡面能再藏東西的，按鈕也不能帶動作進來
    if (!this.o.trusted) { if (fields.type === 'columns' || fields.type === 'raw') return false; if (fields.type === 'button') fields.action = null; }
    this.emit(fields.type, fields);
    return true;
  }

  // ── 註腳 ── 先找出「上標的數字連到頁面下方某一段」的成對關係
  findNotes(root) {
    const ids = new Map(), order = new Map(), up = (n) => { let x = n; while (x && !/^(?:li|p|div|aside|dd|td)$/.test(x.tag)) x = x.parent; return x; };
    walkTree(root, (x) => { if (!x.tag) return; order.set(x, order.size); if (x.attrs.id && !ids.has(x.attrs.id)) ids.set(x.attrs.id, x); if (x.tag === 'a' && x.attrs.name && !ids.has(x.attrs.name)) ids.set(x.attrs.name, x); });
    const used = new Map();
    for (const a of findAll(root, (x) => x.tag === 'a' && /^#./.test(x.attrs.href || ''))) {
      const label = textOf(a).trim().replace(/^[[(（【]+|[\])）】]+$/g, '').trim(), key = decode(a.attrs.href.slice(1));
      if (!label || label.length > 12 || /\s/.test(label) || /^[↩⏎^↑⬆⤴]/.test(label)) continue;
      const sup = up2(a, 'sup') || find(a, 'sup'), noted = sup || /noteref/i.test(a.attrs.role || a.attrs['epub:type'] || '') || hasClass(a, /footnote-?ref/i) || 'data-footnote-ref' in a.attrs || /mso-footnote-id/i.test(a.attrs.style || '');
      const hit = ids.get(key), box = hit && up(hit);
      if (!noted || !box || inside(a, box) || order.get(hit) < order.get(a) || textOf(box).length > 3000) continue;
      if (!used.has(box)) { let name = label.replace(/[[\]^\s]/g, '') || String(used.size + 1); while ([...used.values()].includes(name)) name += 'a'; used.set(box, name); }
      this.refs.set(sup && textOf(sup).trim() === textOf(a).trim() ? up2(a, 'sup') || a : a, used.get(box));
    }
    this.defs = used;
    for (const box of used.keys()) for (const a of findAll(box, (x) => x.tag === 'a' && /^#./.test(x.attrs.href || ''))) if (/^\W*(?:[↩⏎^↑⬆⤴a-z\d]\uFE0E?\uFE0F?){0,4}\W*$/i.test(textOf(a).trim())) this.back.add(a);
  }
  footnote(node, m) {
    const name = this.defs.get(node);
    if (this.flat) return;
    this.flush();
    this.within({ indent: 0 }, () => {
      this.defs.delete(node);
      const body = this.cell(node, m);
      this.add({ t: 'footnote', target: name }, NONE); this.add({ t: 'text', text: ': ' }, NONE); this.buf.push(...body);
      this.defs.set(node, name);
    });
  }
}

const HANDLERS = {
  br: (r, n, m) => r.br(m),
  wbr: () => {},
  hr: (r) => { if (!r.flat) { r.flush(); const last = r.out[r.out.length - 1]; if (last?.type !== 'divider') r.emit('divider'); } },
  a: (r, n, m) => {
    const href = unwrapLink(safeUrl(n.attrs.href, r.o.base)), here = href && (href[0] === '#' || (r.o.base && href.split('#')[0] === r.o.base.split('#')[0] && href.includes('#')));
    const next = r.marks(n, m);
    r.children(n, href && !here ? { ...next, link: { href, ...(n.attrs.title && n.attrs.title !== textOf(n).trim() ? { title: n.attrs.title } : {}) }, underline: m.underline, color: m.color } : next);
  },
  q: (r, n, m) => { r.add({ t: 'text', text: '「' }, m); r.children(n, r.marks(n, m)); r.add({ t: 'text', text: '」' }, m); },
  ruby: (r, n, m) => { for (const c of n.children) { if (c.tag === 'rp') continue; if (c.tag === 'rt') { const t = textOf(c).trim(); if (t) r.add({ t: 'text', text: '（' + t + '）' }, m); } else r.walk(c, m); } },
  code: (r, n, m) => { const css = styleOf(n); if (!r.flat && (/^pre/i.test(css['white-space'] || '') || /^block$/i.test(css.display || '')) && /\n|<br/i.test(codeText(n))) r.pre(n, m); else r.children(n, r.marks(n, m)); },
  pre: (r, n, m) => r.pre(n, m),
  ul: (r, n, m) => r.list(n, m), ol: (r, n, m) => r.list(n, m), menu: (r, n, m) => r.list(n, m), dir: (r, n, m) => r.list(n, m),
  li: (r, n, m) => { if (r.flat) { r.softBreak(); r.add({ t: 'text', text: '• ' }, NONE); r.children(n, m); r.softBreak(); } else r.item(n, m); },
  table: (r, n, m) => r.table(n, m),
  img: (r, n, m) => r.image(n, m),
  picture: (r, n, m) => { const img = find(n, 'img'); if (img) r.image(img, m); },
  figure: (r, n, m) => { if (hasClass(n, CALLOUT_CLASS)) r.quote(n, m, 'callout'); else r.figure(n, m); },
  video: (r, n) => r.player(n), audio: (r, n) => r.player(n), iframe: (r, n) => r.iframe(n),
  blockquote: (r, n, m) => r.quote(n, m, 'quote'),
  aside: (r, n, m) => { if (r.o.asides === false || r.flat || textOf(n).trim().length > 2000) r.block(n, m); else r.quote(n, m, 'callout'); },
  details: (r, n, m) => r.details(n, m),
  dt: (r, n, m) => r.block(n, { ...m, bold: true }),
  dd: (r, n, m) => { if (r.flat) { r.block(n, m); return; } const f = r.frame; r.within({ ...f, item: null, quote: null, indent: f.indent + 1 }, () => r.children(n, r.marks(n, m))); }
};
for (let i = 1; i <= 6; i++) HANDLERS['h' + i] = (r, n, m) => r.heading(n, m, i);

// ── 小零件 ──

const NOTION = { red: 'strawberry', orange: 'caramel', yellow: 'cheese', green: 'matcha', teal: 'matcha', blue: 'sea', purple: 'taro', pink: 'strawberry', brown: 'cocoa', gray: null, default: null };
const CALLOUT_CLASS = /(?:^|\s)(?:callout|admonition|alert|notice|tip-?box|info-?box|custom-block|hint-container|markdown-alert|note-box)(?:\s|-|$)/i;
function calloutTone(node) {
  const s = (node.attrs.class || '') + ' ' + (node.attrs.role || '');
  const tone = /warn|caution|danger|error|important-?warning|alert-(?:danger|warning)/i.test(s) ? 'warn' : /tip|success|important|hint(?!-container)/i.test(s) ? 'tip' : /question|idea|faq/i.test(s) ? 'idea' : /quote|cite/i.test(s) ? 'quote' : 'note';
  return { tone };
}
// Notion 的提示框：第一格只有一個表情符號
function calloutIcon(node) { const c = node.children.find((x) => x.tag); return c && c.tag !== 'p' && EMOJI_ALT.test(textOf(c).trim()) && [...textOf(c).trim()].length <= 4 ? c : null; }

// 葉子 token＋樣式 → 一層包一層的 token（docx-read 也用）
export function wrap(leaf, m) {
  let k = leaf;
  if (leaf.t === 'code' || leaf.t === 'math' || leaf.t === 'image') { if (m.bold && leaf.t === 'code') k = { t: 'bold', children: [k] }; } else {
    for (const t of ['kbd', 'sup', 'sub', 'italic', 'bold', 'strike', 'mark', 'underline']) if (m[t]) k = { t, children: [k] };
    if (m.color) k = { t: 'color', color: m.color, children: [k] };
    if (m.bg) k = { t: 'bg', color: m.bg, children: [k] };
    if (m.font) k = { t: 'font', font: m.font, children: [k] };
    if (m.size) k = { t: 'size', size: m.size, children: [k] };
  }
  return m.link && leaf.t !== 'footnote' ? { t: 'link', ...m.link, children: [k] } : k;
}
const leafText = (k) => (k.children ? k.children.map(leafText).join('') : k.t === 'text' ? k.text : '\u0001');
const mapLeaf = (k, fn) => (k.children ? { ...k, children: k.children.map((c) => mapLeaf(c, fn)) } : k.t === 'text' ? { ...k, text: fn(k.text) } : k);
// 頭尾的空白與換行去掉（全形空白是中文段首縮排，也去掉——區塊本身就有間距）
function trimTokens(list) {
  const out = [...list];
  while (out.length && !leafText(out[0]).trim()) out.shift();
  while (out.length && !leafText(out[out.length - 1]).trim()) out.pop();
  if (!out.length) return out;
  out[0] = mapFirst(out[0], (s) => s.replace(/^\s+/, ''));
  out[out.length - 1] = mapLast(out[out.length - 1], (s) => s.replace(/\s+$/, ''));
  return out;
}
const mapFirst = (k, fn) => (k.children ? { ...k, children: k.children.map((c, i) => (i ? c : mapFirst(c, fn))) } : k.t === 'text' ? mapLeaf(k, fn) : k);
const mapLast = (k, fn) => (k.children ? { ...k, children: k.children.map((c, i) => (i < k.children.length - 1 ? c : mapLast(c, fn))) } : k.t === 'text' ? mapLeaf(k, fn) : k);
const hasMark = (k, t) => k.t === t || (k.children?.length === 1 && hasMark(k.children[0], t));
const allMarked = (list, t) => { const seen = list.filter((k) => leafText(k).trim()); return seen.length > 0 && seen.every((k) => hasMark(k, t)); };
const allBold = (list) => allMarked(list, 'bold');
const strip = (k, t) => (k.t === t ? strip(k.children[0], t) : k.children ? { ...k, children: k.children.map((c) => strip(c, t)) } : k);
const unbold = (list) => list.map((k) => strip(k, 'bold'));
// 勾完的待辦常常整行加刪除線，勾選本身就說明了
const unstrike = (list) => (allMarked(list, 'strike') ? list.map((k) => strip(k, 'strike')) : list);

const inside = (n, box) => { for (let x = n; x; x = x.parent) if (x === box) return true; return false; };
const up2 = (n, tag) => { for (let x = n.parent, i = 0; x && i < 3; x = x.parent, i++) if (x.tag === tag) return x; return null; };
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
const EMPTY = { tokens: [], node: null }, NO_NODE = { attrs: {} };

function checkState(li) {
  const input = find(li, (x) => x.tag === 'input' && /^checkbox$/i.test(x.attrs.type || ''));
  if (input && up3(input, 'li') === li) return { checked: 'checked' in input.attrs, node: input };
  if (/^(?:menuitem)?checkbox$/.test(li.attrs.role || '')) return { checked: li.attrs['aria-checked'] === 'true', node: li.children.find((c) => c.tag === 'img') };
  const box = find(li, (x) => /(?:^|\s)checkbox(?:-(?:on|off))?(?:\s|$)/.test(x.attrs.class || '') && !textOf(x).trim());
  if (box && up3(box, 'li') === li) return { checked: /checkbox-on|checked/.test(box.attrs.class), node: box };
  const t = textOf(li).trimStart(), m = /^(?:\[([ xX])\]|([☐☑☒✅]))[\s\u00A0]*/.exec(t);
  return m ? { checked: m[1] ? m[1] !== ' ' : m[2] !== '☐', prefix: m[1] ? /^\\?\[(?: |x|X)\\?\]\s*/ : /^[☐☑☒✅]\s*/ } : null;
}
const up3 = (n, tag) => { let x = n.parent; while (x && x.tag !== tag) x = x.parent; return x; };
// 一格一格的卡片（文章列表、商品）用清單排版，但不是清單
const isCards = (items) => items.some((li) => find(li, (x) => /^h[1-6]$/.test(x.tag))) || items.every((li) => find(li, 'img') && !textOf(li).trim());

function tableRows(table) {
  const out = [], run = (n, head) => { for (const c of n.children) { if (c.tag === 'tr') out.push({ head, cells: c.children.filter((x) => x.tag === 'td' || x.tag === 'th') }); else if (c.tag === 'thead' || c.tag === 'tbody' || c.tag === 'tfoot') run(c, c.tag === 'thead'); } };
  run(table, false);
  return out.filter((r) => r.cells.length);
}
function isLayout(table, rows) {
  const cells = rows.flatMap((r) => r.cells);
  if (/^(?:presentation|none)$/.test(table.attrs.role || '') || cells.length === 1) return true;
  if (cells.some((c) => c.tag === 'th')) return false;
  if (rows.every((r) => r.cells.length === 1) && cells.some((c) => find(c, (x) => /^(?:h[1-6]|p|div|ul|ol|img)$/.test(x.tag)))) return true;
  return cells.some((c) => find(c, (x) => /^(?:h[1-6]|table|pre|blockquote|figure|article|section)$/.test(x.tag)) || textOf(c).length > 1500);
}
// 左邊行號、右邊程式碼的表格
function codeTable(table) {
  const pres = findAll(table, 'pre').filter((x) => !LINE_NO.test(x.attrs.class || '') && !up3(x, 'td')?.attrs.class?.match(LINE_NO) && !/^[\s\d]*$/.test(textOf(x)));
  if (pres.length === 1 && tableRows(table).length === 1 && textOf(pres[0]).trim().length > textOf(table).trim().length * 0.7) return { lang: codeLang(pres[0], find(pres[0], 'code')), content: codeText(pres[0]) };
  if (!hasClass(table, /(?:^|\s)(?:highlight|hljs-ln|rouge-table|js-file-line-container|blob-code|diff-table)(?:\s|$)/)) return null;
  return { lang: codeLang(table), content: tableRows(table).map((r) => r.cells.filter((c) => !LINE_NO.test(c.attrs.class || '')).map((c) => codeText(c)).join('')).join('\n') };
}
// VS Code 之類的編輯器複製出來是 <div style="font-family:等寬; white-space:pre">
const codeDiv = (node, css) => MONO.test(css['font-family'] || '') && /^pre/i.test(css['white-space'] || '') && !find(node, (x) => /^(?:p|h[1-6]|ul|ol|table|img)$/.test(x.tag));

const LANG_NOISE = /^(?:hljs|highlight|code|copy|line-?numbers|prettyprint|linenums|notranslate|wrap|sourceCode|text|plain|none|plaintext|auto|undefined|nohighlight|default|block|brush|toolbar|theme|css-\w+|token|CodeMirror|snippet)$/i;
export function codeLang(pre, code) {
  for (let x = code || pre, i = 0; x && i < 4; x = x === code && code !== pre ? pre : x.parent, i++) {
    const a = x.attrs || {}, cls = a.class || '', own = a['data-lang'] || a['data-language'] || a['data-code-language'];
    if (own && !LANG_NOISE.test(own)) return own.toLowerCase();
    const m = /(?:^|\s)(?:language|lang|highlight-source|highlight-text|brush:\s*|code-block-|enlighter-)-?([\w#+.-]+)/i.exec(cls);
    if (m && !LANG_NOISE.test(m[1])) return m[1].toLowerCase().replace(/^html-basic$/, 'html');
    if (/(?:^|\s)(?:hljs|sourceCode|prettyprint|highlight)(?:\s|$)/.test(cls) && i < 3) { const k = cls.split(/\s+/).find((c) => /^[a-z][\w#+-]{0,14}$/i.test(c) && !LANG_NOISE.test(c)); if (k) return k.toLowerCase(); }
  }
  return '';
}
// 程式碼的原文：<br> 與一行一個的 div 都是換行；行號、複製按鈕不要
export function codeText(node) {
  let out = '';
  const line = () => { if (out && !out.endsWith('\n')) out += '\n'; };
  const run = (n) => {
    if (!n.tag) { out += n.text; return; }
    if (n.tag === 'br') { out += '\n'; return; }
    if (n !== node && (SKIP.has(n.tag) || LINE_NO.test(n.attrs.class || '') || n.attrs['aria-hidden'] === 'true' || /none/i.test(styleOf(n)['user-select'] || styleOf(n)['-webkit-user-select'] || ''))) return;
    const own = n !== node && /^(?:div|p|li|tr)$/.test(n.tag);
    if (own) line();
    n.children.forEach(run);
    if (own) { if (!n.children.length) out += '\n'; else line(); }
  };
  run(node);
  return out.replace(/\u00A0/g, ' ').replace(/[\u200B\uFEFF]/g, '').replace(/^\n+|\s+$/g, '');
}

// 真正的圖片網址：延遲載入的圖 src 常常只是一張灰圖
export function imageSrc(node, base) {
  const a = node.attrs, ok = (u) => { const s = String(u || '').trim(); return s && !(/^data:/i.test(s) ? s.length < 400 || !isSafeSrc(s) : PLACEHOLDER.test(fileName(s))) ? s : ''; };
  let src = '';
  for (const k of LAZY) if ((src = ok(a[k]))) break;
  src ||= ok(a.src) || bestOf(a['data-srcset'] || a.srcset);
  if (!src && node.parent?.tag === 'picture') src = bestOf(node.parent.children.find((c) => c.tag === 'source' && (c.attrs.srcset || c.attrs['data-srcset']))?.attrs.srcset);
  if (!src) { const next = node.parent?.children[node.parent.children.indexOf(node) + 1], real = next?.tag === 'noscript' && find(next, 'img'); if (real) src = ok(real.attrs.src); }
  if (!src) return '';
  if (/^data:/i.test(src)) return src;
  const url = safeUrl(src, base);
  return url && isSafeSrc(url) ? url : '';
}
// srcset 裡挑最大、但不超過 2000 寬的
function bestOf(srcset) {
  let best = '', top = 0;
  for (const m of String(srcset || '').matchAll(/([^\s,]\S*[^\s,])(?:\s+([\d.]+)([wx]))?\s*(?:,|$)/g)) { const n = m[3] === 'x' ? +m[2] * 1000 : +m[2] || 1; if (!best || (n > top && n <= 2400)) { best = m[1]; top = n; } }
  return best;
}
const cleanAlt = (img) => tokensToInline([{ t: 'text', text: (img.attrs.alt || '').replace(/\s+/g, ' ').trim() }]);
// 搜尋結果、社群網站會把連結包一層轉址
function unwrapLink(href) {
  const m = /^https?:\/\/(?:www\.google\.[a-z.]+\/url|l\.facebook\.com\/l\.php|l\.instagram\.com\/|lm\.facebook\.com\/l\.php|link\.zhihu\.com\/|www\.youtube\.com\/redirect|steamcommunity\.com\/linkfilter\/|out\.reddit\.com\/\S*?)\/?\?(.*)$/i.exec(href || '');
  if (!m) return href;
  for (const part of m[1].split('#')[0].split('&')) { const [k, v] = part.split('='); if (/^(?:q|url|u|target)$/.test(k) && /^https?(?::|%3A)/i.test(v || '')) return safeUrl(decode(v)) || href; }
  return href;
}

export function treeToBlocks(root, opts = {}) {
  const r = new HtmlReader(opts);
  r.office = !!find(root, (x) => /^docs-internal-guid/.test(x.attrs.id || '') || /(?:^|\s)Mso[A-Z]/.test(x.attrs.class || ''));
  r.findNotes(root);
  // 自己匯出的整頁：目錄與標題底下那行是排版，不是內容
  if (find(root, (x) => x.tag === 'meta' && x.attrs.name === 'generator' && x.attrs.content === 'CHIZU')) for (const x of findAll(root, (n) => /^(?:toc|meta)$/.test(n.attrs.class || ''))) r.back.add(x);
  if (root.tag === '#root' || !root.tag) r.children(root, NONE); else r.walk(root, NONE);
  r.flush();
  // 註腳前面那條分隔線只是網頁的排版
  const first = r.defs.size ? r.out.findIndex((b) => b.type === 'paragraph' && /^\[\^[^\]]+\]: /.test(b.content)) : -1;
  if (first > 0 && r.out[first - 1].type === 'divider') r.out.splice(first - 1, 1);
  return r.out;
}
export const htmlToBlocks = (html, opts = {}) => treeToBlocks(parseHtml(html), opts);
