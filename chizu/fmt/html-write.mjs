// 區塊 → HTML。片段（複製貼到 Word、Gmail、部落格）或整頁（單一檔案的網頁，也拿來列印）。
//
//   blocksToHtml(note, opts) → string　　note：{ title, blocks }、筆記物件，或區塊陣列
//     opts.standalone      true：完整網頁（自帶樣式、目錄、深淺色、列印）；false：只有內容，樣式寫在標籤上
//     opts.theme           'auto'（跟著系統）｜'light'｜'dark'
//     opts.asset(blobId, 區塊) → 附件網址（通常是 data:）；回 null 就顯示檔名
//     opts.nameOf(物件 id) → 名稱　　opts.noteHref(筆記名稱, 標題) → [[連結]] 要連去哪（沒給就只顯示名稱）
//     opts.render(區塊) → HTML 字串或 null：圖表、心智圖、流程圖、手寫、算式…由畫面那邊畫好交進來
//     opts.math(LaTeX, 是否獨立一行) → HTML 或 null：自訂算式排版；沒給就用瀏覽器內建的 MathML
//     opts.toc / opts.title / opts.meta    false 就不要；meta 可以給字串陣列（日期、標籤）顯示在標題底下
//     opts.data            true：附上 data-chizu，貼回芝芝時特殊區塊不會變成文字
//   inlineToHtml(content, opts) → string
import { inlineTokens, inlineText } from './inline.mjs';
import { childEnd, listNumbers, outline, walk } from './blocks.mjs';
import { escapeHtml, escapeText, isSafeHref, isSafeSrc } from './chars.mjs';
import { PALETTE } from './palette.mjs';
import { sanitize } from './sanitize.mjs';
import { texToMathML } from './tex-out.mjs';
import { PAGE_STYLE, TONE_ICON } from './html-style.mjs';
import { letterCss } from './letters.mjs';
import { mediaKind } from './media.mjs';
import { clock, hostOf, plainBlocks } from './simple.mjs';

const TAG = { bold: 'strong', italic: 'em', strike: 's', mark: 'mark', underline: 'u', sub: 'sub', sup: 'sup', kbd: 'kbd' };
const LISTS = { bullet: 'ul', numbered: 'ol', checkbox: 'tasks' };
const NEST = new Set(['bullet', 'numbered', 'checkbox', 'quote', 'callout', 'toggle']);

class HtmlWriter {
  constructor(opts, blocks) {
    this.o = opts; this.page = !!opts.standalone; this.blocks = blocks;
    this.notes = new Map(); this.defs = new Map();    // 註腳：名稱 → 第幾個；名稱 → 內容
    this.nums = listNumbers(blocks); this.byId = null;
  }

  // ── 行內 ──
  inline(content) { return this.tokens(inlineTokens(content)); }
  tokens(list) { return list.map((k) => this.token(k)).join(''); }
  token(k) {
    const kids = () => (k.children ? this.tokens(k.children) : escapeText(k.text));
    if (TAG[k.t]) return `<${TAG[k.t]}>${kids()}</${TAG[k.t]}>`;
    switch (k.t) {
      case 'text': return escapeText(k.text).replace(/\n/g, '<br>');
      case 'br': return '<br>';
      case 'code': return `<code${this.page ? '' : ' style="font-family:Consolas,Menlo,monospace"'}>${escapeText(k.text)}</code>`;
      case 'color': case 'bg': return this.colored(k.t, k.color, kids());
      case 'size': case 'font': { const css = letterCss(k); return css ? `<span ${this.page ? `class="${k.t[0]}-${k[k.t]}"` : `style="${css}"`}>${kids()}</span>` : kids(); }
      case 'link': return this.anchor(k.href, kids(), k.title);
      case 'math': return this.mathHtml(k.text, !!k.display);
      case 'tag': return `<span class="tag">#${escapeText(k.target)}</span>`;
      case 'wiki': return this.wiki(k);
      case 'embed': case 'image': return this.inlineImage(k);
      case 'blockref': { const hit = this.find(k.target); return hit ? `<a class="ref" href="#${escapeHtml(k.target)}">${escapeText(inlineText(hit.content).slice(0, 80) || '引用的區塊')}</a>` : '<span class="ref">引用的區塊</span>'; }
      case 'footnote': return this.noteRef(k);
      case 'html': { const [open, close] = sanitize(k.open + '\u2063' + k.close).split('\u2063'); return (open || '') + kids() + (close || ''); }
      case 'comment': return '';
      default: return kids();
    }
  }
  // data-wiki：貼回芝芝時還是 [[雙向連結]]
  wiki(k) {
    const href = this.o.noteHref?.(k.target, k.heading || k.block || ''), own = k.target + (k.block ? '#^' + k.block : k.heading ? '#' + k.heading : '') + (k.alias ? '|' + k.alias : ''), at = ` class="wiki" data-wiki="${escapeHtml(own)}"`;
    return href && isSafeHref(href) ? `<a${at} href="${escapeHtml(href)}">${escapeText(k.text)}</a>` : `<span${at}>${escapeText(k.text)}</span>`;
  }
  colored(kind, name, html) {
    const p = PALETTE[name];
    if (!p) return html;
    return this.page ? `<span class="${kind === 'color' ? 'c' : 'bg'}-${name}">${html}</span>` : `<span style="${kind === 'color' ? 'color:' + p.text : 'background-color:' + p.bg}">${html}</span>`;
  }
  anchor(href, html, title) {
    if (!href || !isSafeHref(href)) return html;
    const out = /^https?:/i.test(href);
    return `<a href="${escapeHtml(href)}"${title ? ` title="${escapeHtml(title)}"` : ''}${out ? ' target="_blank" rel="noopener noreferrer"' : ''}>${html}</a>`;
  }
  mathHtml(tex, display) { return this.o.math?.(tex, display) || texToMathML(tex, { display }); }
  inlineImage(k) {
    const id = /^chizu:blob\/(.+)$/.exec(k.src || '')?.[1] || (!k.src && mediaKind(k.target) === 'image' ? k.target : ''), url = k.src || k.target || '';
    const src = (id && this.asset(id, k)) || (isSafeSrc(url) && !url.startsWith('chizu:') && (k.src || id) ? url : '');
    if (!src) return escapeText(k.text || k.target || '圖片');
    return `<img src="${escapeHtml(src)}" alt="${escapeHtml(k.text || '')}"${k.w ? ` width="${+k.w}"` : ''}>`;
  }
  find(id) { if (!this.byId) { this.byId = new Map(); walk(this.blocks, (b) => { this.byId.set(b.id, b); }); } return this.byId.get(id); }

  // ── 註腳 ──
  noteRef(k) {
    const name = k.inline ? '\u0000' + this.notes.size : k.target;
    if (k.inline) this.defs.set(name, this.tokens(k.children || []));
    const again = this.notes.has(name);
    if (!again) this.notes.set(name, this.notes.size + 1);
    const n = this.notes.get(name);
    return `<sup><a class="footnote-ref" href="#fn-${n}"${again ? '' : ` id="fnref-${n}"`}>${n}</a></sup>`;
  }
  // 段落開頭是 [^1]: 的是註腳內容，集中放到最後
  isNote(b) { return b.type === 'paragraph' && /^\[\^[^\s[\]^]+\]:/.test(b.content); }
  footnotes() {
    if (!this.notes.size) return '';
    const items = [];
    for (const [name, n] of this.notes) items.push(`<li id="fn-${n}">${this.defs.get(name) ?? ''} <a class="footnote-backref" href="#fnref-${n}" aria-label="回到內文">↩</a></li>`);
    return `<section class="footnotes"><ol>${items.join('')}</ol></section>`;
  }

  // ── 區塊 ──
  run(list, from = 0, to = list.length, base = 0) {
    const out = [];
    for (let i = from; i < to;) {
      const b = list[i];
      if (LISTS[b.type]) { const [html, next] = this.list(list, i, to, base); out.push(html); i = next; continue; }
      const end = NEST.has(b.type) ? Math.min(to, childEnd(list, i)) : i + 1, inner = end > i + 1 ? () => this.run(list, i + 1, end, b.indent + 1) : () => '';
      const html = this.isNote(b) ? '' : this.block(b, inner, Math.max(0, b.indent - base));
      if (html) out.push(html);
      i = end;
    }
    return out.join('\n');
  }
  list(list, i, to, base) {
    const first = list[i], kind = LISTS[first.type], pad = first.indent - base, items = [];
    let expect = this.nums.get(first.id) ?? 1, end = i;
    while (end < to && list[end].type === first.type && list[end].indent === first.indent) {
      const b = list[end], stop = Math.min(to, childEnd(list, end)), kids = stop > end + 1 ? '\n' + this.run(list, end + 1, stop, b.indent + 1) + '\n' : '', n = this.nums.get(b.id) ?? expect;
      const text = this.text(b);
      if (kind === 'tasks') items.push(`<li${this.attrs(b, 'task' + (b.checked ? ' done' : ''))}><input type="checkbox" disabled${b.checked ? ' checked' : ''}> <span class="t">${text}</span>${b.due ? ` <time class="due" datetime="${escapeHtml(b.due)}">${escapeText(b.due)}</time>` : ''}${kids}</li>`);
      else items.push(`<li${this.attrs(b)}${kind === 'ol' && end > i && n !== expect ? ` value="${n}"` : ''}>${text}${kids}</li>`);
      expect = n + 1; end = stop;
    }
    const start = kind === 'ol' && (this.nums.get(first.id) ?? 1) !== 1 ? ` start="${this.nums.get(first.id)}"` : '', style = pad > 0 ? ` style="margin-left:${pad * 1.6}em"` : '';
    return [`<${kind === 'ol' ? 'ol' : 'ul'}${kind === 'tasks' ? ' class="tasks"' : ''}${start}${style}>\n${items.join('\n')}\n</${kind === 'ol' ? 'ol' : 'ul'}>`, end];
  }
  text(b) {
    let html = this.inline(b.content);
    if (b.color) html = this.colored('color', b.color, html);
    if (b.bg) html = this.colored('bg', b.bg, html);
    return html;
  }
  attrs(b, cls = '', pad = 0, extra = '') {
    const style = [pad > 0 ? `margin-left:${pad * 1.6}em` : '', b.align && b.align !== 'left' && typeof b.align === 'string' ? 'text-align:' + (/^(?:center|right|justify)$/.test(b.align) ? b.align : 'left') : '', extra].filter(Boolean).join(';');
    return ` id="${escapeHtml(b.id)}"${cls ? ` class="${cls}"` : ''}${style ? ` style="${style}"` : ''}`;
  }
  // 引用、提示框的內容：空一行就是分段
  paras(b) { return String(b.content || '').split(/\n{2,}/).filter((s) => s.trim()).map((s) => `<p>${this.text({ ...b, content: s })}</p>`).join('\n'); }

  block(b, inner, pad) {
    const made = this.o.render?.(b);
    if (made) return this.packed(b, `<figure${this.attrs(b, '', pad)}>${made}</figure>`);
    const at = this.attrs(b, '', pad), pre = this.page ? '' : ' style="font-family:Consolas,Menlo,monospace;white-space:pre-wrap"';
    switch (b.type) {
      case 'paragraph': return b.content.trim() ? `<p${at}>${this.text(b)}</p>` : '<p><br></p>';
      case 'heading': return `<h${b.level}${at}>${this.text(b)}</h${b.level}>`;
      case 'quote': return `<blockquote${at}>${[this.paras(b), inner()].filter(Boolean).join('\n')}</blockquote>`;
      case 'callout': return `<div${this.attrs(b, 'callout ' + (b.tone || 'note'), pad)} role="note">${this.page ? TONE_ICON[b.tone] || TONE_ICON.note : ''}${[this.paras(b), inner()].filter(Boolean).join('\n')}</div>`;
      case 'toggle': return `<details${at}${b.open === false && !this.o.print ? '' : ' open'}><summary>${this.text(b)}</summary>\n${inner()}</details>`;
      case 'divider': return `<hr${b.style === 'dots' ? ' class="dots"' : ''}>`;
      case 'code': return `<pre${at}${pre}><code${b.lang ? ` class="language-${escapeHtml(b.lang.replace(/\s+/g, '-'))}"` : ''}>${escapeText(b.content)}\n</code></pre>`;
      case 'terminal': return `<pre${this.attrs(b, 'terminal', pad)}${pre}><code>${escapeText(b.content)}\n</code></pre>`;
      case 'json': return `<pre${at}${pre}><code class="language-json">${escapeText(b.content)}\n</code></pre>`;
      case 'math': return `<div${this.attrs(b, 'math-block', pad)}>${this.mathHtml(b.content, true)}</div>`;
      case 'table': return this.table(b, pad);
      case 'image': return this.image(b, pad);
      case 'gallery': return this.gallery(b, pad);
      case 'audio': case 'video': return this.media(b, pad);
      case 'file': { const src = this.src(b); return `<p${at}>${src ? `<a href="${escapeHtml(src)}" download="${escapeHtml(b.name)}">${escapeText(b.name || '附件')}</a>` : escapeText(b.name || '附件')}</p>`; }
      case 'embed': return this.packed(b, this.card(b.url, b.title || hostOf(b.url), b.url, at));
      case 'columns': return `<div${this.attrs(b, 'cols', pad, this.page ? '' : 'display:flex;gap:24px')}>${(b.cols || []).map((c) => `<div style="flex:${+c.w || 50} 1 0">${this.run(c.blocks || [])}</div>`).join('')}</div>`;
      case 'raw': return this.raw(b, at);
      default: return this.packed(b, this.special(b, at));
    }
  }
  // 特殊區塊的完整資料跟著走，貼回芝芝才不會只剩文字
  packed(b, html) {
    if (!this.o.data) return html;
    const { id, indent, ...rest } = b;
    return `<div data-chizu="${escapeHtml(JSON.stringify(rest))}">${html}</div>`;
  }
  // 自己的附件是畫面那邊交進來的，什麼種類的 data: 都可以用；外來的網址才要挑
  asset(id, b) { const s = this.o.asset?.(id, b); return s && (isSafeHref(s) || /^(?:data|blob):/i.test(s)) ? s : ''; }
  src(b) { return (b.blobId && this.asset(b.blobId, b)) || (b.url && isSafeSrc(b.url) ? b.url : ''); }
  card(href, title, sub, at) { return href && isSafeHref(href) ? `<p${at}><a class="card" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeText(title || href)}${this.page ? `<small>${escapeText(sub)}</small>` : ''}</a></p>` : ''; }

  table(b, pad) {
    const align = (i) => (/^(?:left|center|right)$/.test(b.align?.[i] || '') ? ` style="text-align:${b.align[i]}"` : ''), total = (b.widths || []).reduce((a, w) => a + (+w || 0), 0);
    const row = (r, tag) => `<tr>${r.map((c, i) => `<${tag}${align(i)}>${this.inline(c)}</${tag}>`).join('')}</tr>`, rows = b.rows || [], head = b.header !== false && rows.length > 0;
    const cols = total > 0 && b.widths.every((w) => +w > 0) ? `<colgroup>${b.widths.map((w) => `<col style="width:${(w / total * 100).toFixed(1)}%">`).join('')}</colgroup>` : '';
    const html = `<table${this.attrs(b.align?.length ? { ...b, align: null } : b, '', pad)}${this.page ? '' : ' border="1" cellpadding="6"'}>${cols}${head ? `<thead>${row(rows[0], 'th')}</thead>` : ''}<tbody>${rows.slice(head ? 1 : 0).map((r) => row(r, 'td')).join('\n')}</tbody></table>`;
    return this.page ? `<div class="tbl">${html}</div>` : html;
  }
  image(b, pad) {
    const src = this.src(b), cap = this.inline(b.caption);
    if (!src) return `<p${this.attrs(b, '', pad)}>${cap || '（圖片）'}</p>`;
    const width = b.w > 0 && b.w < 100 ? ` style="width:${b.w}%"` : '', side = b.align === 'left' ? 'text-align:left' : b.align === 'right' ? 'text-align:right' : '', img = `<img src="${escapeHtml(src)}" alt="${escapeHtml(b.alt || inlineText(b.caption))}"${width}>`;
    return `<figure id="${escapeHtml(b.id)}"${pad || side ? ` style="${[pad ? `margin-left:${pad * 1.6}em` : '', side].filter(Boolean).join(';')}"` : ''}>${b.href && isSafeHref(b.href) ? `<a href="${escapeHtml(b.href)}" target="_blank" rel="noopener noreferrer">${img}</a>` : img}${cap ? `<figcaption>${cap}</figcaption>` : ''}</figure>`;
  }
  gallery(b, pad) {
    const items = (b.items || []).map((x) => { const src = this.src(x), cap = this.inline(x.caption); return src ? `<figure><img src="${escapeHtml(src)}" alt="${escapeHtml(inlineText(x.caption))}"${this.page ? '' : ' width="240"'}>${cap ? `<figcaption>${cap}</figcaption>` : ''}</figure>` : ''; }).join('');
    return items ? this.packed(b, `<div${this.attrs(b, 'gallery', pad)}>${items}</div>`) : '';
  }
  media(b, pad) {
    const src = this.src(b), name = b.title || (b.type === 'audio' ? '錄音' : '影片');
    const marks = (b.marks || []).filter((m) => m.text).map((m) => `<li>${clock(m.t)}　${escapeText(m.text)}</li>`).join('');
    if (!src) return `<p${this.attrs(b, '', pad)}>${escapeText(name)}</p>`;
    return `<figure${this.attrs(b, '', pad)}><${b.type} controls preload="metadata" src="${escapeHtml(src)}"></${b.type}>${b.title ? `<figcaption>${escapeText(b.title)}</figcaption>` : ''}</figure>${marks ? `<ul>${marks}</ul>` : ''}`;
  }
  raw(b, at) {
    if (/html/i.test(b.format)) return sanitize(b.content, { idPrefix: 'u-' });
    return this.special(b, at);
  }
  special(b, at) {
    const list = plainBlocks(b, this.o);
    if (!list.length) return '';
    const html = new HtmlWriter({ ...this.o, data: false }, list).run(list);
    return b.type === 'ai' ? `<blockquote${at}>${html}</blockquote>` : list.length === 1 ? html : `<div${at}>${html}</div>`;
  }
  collect(blocks) {
    walk(blocks, (b) => {
      if (!this.isNote(b)) return;
      const m = /^\[\^([^\s[\]^]+)\]:\s*/.exec(b.content);
      this.defs.set(m[1], () => this.inline(b.content.slice(m[0].length)));
    });
  }
  // 註腳內容裡可能又有註腳，所以輸出到最後才展開
  finish(html) {
    for (const name of this.notes.keys()) { const d = this.defs.get(name); if (typeof d === 'function') this.defs.set(name, d()); }
    return html + (this.notes.size ? '\n' + this.footnotes() : '');
  }
}

const fragmentOf = (note, opts) => {
  const blocks = Array.isArray(note) ? note : note?.blocks || [], w = new HtmlWriter(opts, blocks);
  w.collect(blocks);
  return { blocks, html: w.finish(w.run(blocks)) };
};
export const inlineToHtml = (content, opts = {}) => new HtmlWriter(opts, []).inline(content);

export function blocksToHtml(note, opts = {}) {
  const { blocks, html } = fragmentOf(note, opts), title = Array.isArray(note) || opts.title === false ? '' : String(note?.title ?? '').trim();
  if (!opts.standalone) return (title ? `<h1>${escapeText(title)}</h1>\n` : '') + html;
  const theme = ['light', 'dark'].includes(opts.theme) ? opts.theme : 'auto', meta = Array.isArray(opts.meta) ? opts.meta.filter(Boolean) : opts.meta === false ? [] : (note?.tags || []).map((t) => '#' + t);
  const heads = opts.toc === false ? [] : outline(blocks).filter((h) => h.text), top = Math.min(6, ...heads.map((h) => h.level)), show = heads.filter((h) => h.level < top + 3), toc = show.length >= 3 ? show : [];
  const nav = toc.length ? `<nav class="toc" aria-label="目錄"><details open><summary>目錄</summary><ul>${toc.map((h) => `<li class="l${h.level - top + 1}"><a href="#${escapeHtml(h.id)}">${escapeText(h.text)}</a></li>`).join('')}</ul></details></nav>\n` : '';
  // 沒有任何程式能跑：就算附件網址有問題，存下來的檔案也不會執行東西
  const csp = "default-src 'none'; img-src https: http: data: blob:; media-src https: http: data: blob:; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'";
  return `<!DOCTYPE html>
<html lang="${escapeHtml(opts.lang || note?.lang || 'zh-Hant-TW')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="generator" content="CHIZU">
<title>${escapeText(title || '未命名')}</title>
<style>${PAGE_STYLE(theme)}</style>
</head>
<body${toc.length ? ' class="has-toc"' : ''}>
<div class="page">
${title || meta.length ? `<header class="head">${title ? `<h1>${escapeText(title)}</h1>` : ''}${meta.length ? `<p class="meta">${meta.map((m) => `<span>${escapeText(m)}</span>`).join('')}</p>` : ''}</header>\n` : ''}${nav}<main>
${html}
</main>
</div>
</body>
</html>
`;
}
