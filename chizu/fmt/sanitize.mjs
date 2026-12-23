// 外來 HTML 消毒：先解析成樹，再只用白名單裡的標籤與屬性「重新寫一份」。
// 不是在原字串上刪東西：輸出裡的每個標籤、每個屬性都是這裡產生的，文字一律跳脫，所以拆開再拼、
// 錯位巢狀、瀏覽器二次解析（mutation XSS）都沒有空間。svg、math、style、template 這些解析規則特別的整個不要。
//
//   sanitize(html, opts) → 乾淨的 HTML 字串
//     opts.base        相對網址的基準（剪藏的網頁網址）
//     opts.idPrefix    id 前綴，預設 'u-'（不讓內容的 id 蓋掉程式要用的名字）；頁內連結 #id 會一起改
//     opts.images      false：圖片只留替代文字（不讓郵件、網頁知道你看了）
//     opts.style       false：不保留任何 style；給陣列：只留這幾種（例如 ['font-weight', 'text-align']）
//     opts.asset(src)  把圖片、影音網址換掉（例如 EPUB 裡的相對路徑 → blob:）；回 null 表示不要
//     opts.link(href)  換掉連結（例如書裡的「第三章.xhtml#註1」）；回 null 只留文字，回 undefined 照原本的
//     opts.math(節點)  <math> 標籤 → 可信任的 HTML；沒給就整個不要
//     opts.rel         外部連結的 rel，預設 'noopener noreferrer nofollow'
//   sanitizeTree(節點, opts)　同上，直接給解析好的樹
//   safeUrl(網址, base)　連結可以用就回完整網址，不行回 ''
import { parseHtml, VOID } from './html-parse.mjs';
import { escapeHtml, escapeText, isSafeSrc, urlScheme } from './chars.mjs';

const set = (s) => new Set(s.split(' '));
const ALLOW = set('a abbr address article aside audio b bdi bdo big blockquote br caption center cite code col colgroup dd del details dfn div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hgroup hr i img input ins kbd li main mark ol p pre q rp rt ruby s samp section small span strike strong sub summary sup table tbody td tfoot th thead time tr tt u ul var video wbr');
// 連裡面的東西一起丟；其他沒列到的標籤（font、label、自訂標籤…）只拿掉標籤、留下內容
const DROP = set('script style svg math template iframe object embed applet noscript noembed noframes xmp plaintext textarea select title head meta link base canvas frame frameset audio-player dialog param source track map area portal');
// 舊標籤換成意思一樣的
const RENAME = { font: 'span', nav: 'div', hgroup: 'div', menu: 'ul', dir: 'ul', listing: 'pre', search: 'div' };
const LINK_SCHEMES = set('http https mailto tel sms geo maps facetime webcal chizu obsidian');
const NUMBER = /^\s*\d{1,5}\s*(?:%|px)?\s*$/;
const enumOf = (s) => { const ok = set(s); return (v) => (ok.has(v.trim().toLowerCase()) ? v.trim().toLowerCase() : null); };
const number = (v) => (NUMBER.test(v) ? v.trim() : null), integer = (v) => (/^\s*-?\d{1,6}\s*$/.test(v) ? v.trim() : null), flag = () => '', plain = (v) => v;

// 屬性白名單：值要過得了檢查才留（回 null 就不要）
const GLOBAL = { title: plain, lang: (v) => (/^[A-Za-z0-9-]{1,35}$/.test(v) ? v : null), dir: enumOf('ltr rtl auto') };
const ALIGN = { align: enumOf('left right center justify'), valign: enumOf('top middle bottom baseline') };
const OWN = {
  ol: { start: integer, reversed: flag, type: (v) => (/^[1aAiI]$/.test(v) ? v : null) }, li: { value: integer }, details: { open: flag }, time: { datetime: (v) => (/^[\w:.+\- ]{1,40}$/.test(v) ? v : null) },
  td: { ...ALIGN, colspan: number, rowspan: number, width: number }, th: { ...ALIGN, colspan: number, rowspan: number, width: number, scope: enumOf('row col rowgroup colgroup') }, tr: ALIGN, thead: ALIGN, tbody: ALIGN, tfoot: ALIGN,
  table: { align: ALIGN.align, width: number, border: (v) => (/^\d$/.test(v) ? v : null) }, col: { span: number, width: number }, colgroup: { span: number }, p: { align: ALIGN.align }, div: { align: ALIGN.align }, caption: { align: ALIGN.align }, hr: { width: number }, bdo: GLOBAL,
  img: { alt: plain, width: number, height: number }, video: { width: number, height: number, loop: flag, muted: flag }, audio: { loop: flag }, h1: { align: ALIGN.align }, h2: { align: ALIGN.align }, h3: { align: ALIGN.align }, h4: { align: ALIGN.align }
};
const STYLE_OK = set('color background-color background font-weight font-style font-size font-variant text-decoration text-decoration-line text-decoration-color text-decoration-style text-align text-indent vertical-align white-space word-break letter-spacing line-height list-style-type direction writing-mode ruby-position width height max-width min-width margin margin-left margin-right margin-top margin-bottom padding padding-left padding-right padding-top padding-bottom border border-left border-right border-top border-bottom border-color border-style border-width border-collapse border-radius float clear display text-emphasis text-transform');
// 值只收字母數字與顏色函式：url()、expression()、var()、反斜線跳脫、@ 全部不合格
const STYLE_VALUE = /^(?:[-#%.,\w\s]|(?:rgb|hsl)a?\([\d\s.,%/deg-]*\))+$/i;
const DISPLAY = set('block inline inline-block none table table-row table-cell list-item flex');

export function cleanStyle(src, only) {
  const out = [];
  for (const part of String(src ?? '').split(';')) {
    const at = part.indexOf(':'), name = part.slice(0, at).trim().toLowerCase(), value = part.slice(at + 1).replace(/!\s*important/i, '').trim();
    if (at < 1 || !STYLE_OK.has(name) || (only && !only.includes(name)) || !value || value.length > 120 || !STYLE_VALUE.test(value)) continue;
    if (name === 'display' && !DISPLAY.has(value.toLowerCase())) continue;
    if (/^margin|^text-indent|^letter/.test(name) && /-\s*\d{3,}/.test(value)) continue;      // 把字推到畫面外藏起來
    out.push(name + ':' + value);
  }
  return out.join(';');
}

const absolute = (url, base) => { if (!base || /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('#')) return url; try { return new URL(url, base).href; } catch { return url; } };
export function safeUrl(url, base) {
  const full = absolute(String(url ?? '').replace(/[\u0000-\u001F\u007F]/g, '').trim(), base), scheme = urlScheme(full);
  return !full || (scheme && !LINK_SCHEMES.has(scheme)) ? '' : full;
}
const safeSource = (src, base) => { const full = absolute(String(src ?? '').replace(/[\u0000-\u001F\u007F]/g, '').trim(), base); return full && isSafeSrc(full) ? full : ''; };

class Cleaner {
  constructor(opts) { this.o = { idPrefix: 'u-', images: true, style: true, rel: 'noopener noreferrer nofollow', ...opts }; this.out = ''; }
  id(v) { const s = String(v).trim().replace(/[^\p{L}\p{N}_.:-]+/gu, '-').slice(0, 120); return s ? this.o.idPrefix + s : ''; }

  attrs(node, tag) {
    const a = node.attrs, own = OWN[tag] || {};
    let out = '';
    const put = (k, v) => { out += ' ' + k + (v === '' && FLAGS.has(k) ? '' : '="' + escapeHtml(v) + '"'); };
    for (const k in a) {
      const check = Object.hasOwn(own, k) ? own[k] : Object.hasOwn(GLOBAL, k) ? GLOBAL[k] : null, v = check && check(a[k]);
      if (v != null) put(k, v);
    }
    const id = a.id || (tag === 'a' ? a.name : ''), code = tag === 'code' || tag === 'pre' ? /(?:^|\s)(?:lang|language)-([\w#+.-]{1,30})/i.exec(a.class || '') : null;
    if (id && this.id(id)) put('id', this.id(id));
    if (code) put('class', 'language-' + code[1]);
    const style = this.o.style ? cleanStyle((node.tag === 'font' && a.color ? 'color:' + a.color + ';' : '') + (a.style || ''), Array.isArray(this.o.style) ? this.o.style : undefined) : '';
    if (style) put('style', style);
    return out;
  }
  link(node) {
    const own = this.o.link?.(node.attrs.href || ''), href = own === null ? '' : safeUrl(own ?? node.attrs.href, this.o.base);
    if (!href) return '';
    if (href[0] === '#') return ` href="${escapeHtml(own ? href : '#' + this.id(decode(href.slice(1))))}"`;
    if (urlScheme(href) === 'chizu') return ` href="${escapeHtml(href)}"`;      // App 自己處理的連結，不開新分頁
    return ` href="${escapeHtml(href)}" target="_blank" rel="${escapeHtml(this.o.rel)}"`;
  }
  source(src) {
    if (this.o.asset) { const got = this.o.asset(src); if (got === null) return ''; if (got !== undefined) return safeSource(got); }
    return safeSource(src, this.o.base);
  }

  node(node, depth) {
    if (!node.tag) { this.out += escapeText(node.text); return; }
    if (node.tag === 'math' && this.o.math) { this.out += this.o.math(node) || ''; return; }
    if (DROP.has(node.tag)) return;
    const tag = RENAME[node.tag] || node.tag;
    if (!ALLOW.has(tag) || depth > 400) { this.children(node, depth); return; }
    if (tag === 'img') { this.image(node); return; }
    if (tag === 'video' || tag === 'audio') { this.media(node, tag); return; }
    if (tag === 'input') { if (/^checkbox$/i.test(node.attrs.type || '')) this.out += `<input type="checkbox" disabled${'checked' in node.attrs ? ' checked' : ''}>`; return; }
    const at = this.attrs(node, tag) + (tag === 'a' ? this.link(node) : '');
    if (tag === 'a' && !at) { this.children(node, depth + 1); return; }      // 沒有網址也沒有錨點的 <a> 只是文字
    this.out += '<' + tag + at + '>';
    if (VOID.has(tag)) return;
    if (tag === 'pre' && node.children[0]?.text?.[0] === '\n') this.out += '\n';      // 瀏覽器會吃掉 <pre> 後面第一個換行
    this.children(node, depth + 1);
    this.out += '</' + tag + '>';
  }
  children(node, depth) { for (const c of node.children) this.node(c, depth); }
  image(node) {
    const src = this.o.images ? this.source(node.attrs.src || '') : '';
    if (!src) { if (node.attrs.alt) this.out += escapeText(node.attrs.alt); return; }
    this.out += `<img src="${escapeHtml(src)}"${this.attrs(node, 'img')} loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
  }
  media(node, tag) {
    const src = this.source(node.attrs.src || node.children.find((c) => c.tag === 'source')?.attrs.src || '');
    if (!src) return;
    const poster = tag === 'video' && node.attrs.poster && this.o.images ? this.source(node.attrs.poster) : '';
    this.out += `<${tag} src="${escapeHtml(src)}"${this.attrs(node, tag)}${poster ? ` poster="${escapeHtml(poster)}"` : ''} controls preload="metadata"></${tag}>`;
  }
}
const FLAGS = set('open reversed loop muted');
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

export function sanitizeTree(node, opts = {}) {
  const c = new Cleaner(opts);
  if (node.tag === '#root' || !node.tag) c.children(node.tag ? node : { children: [node] }, 0); else c.node(node, 0);
  return c.out;
}
export const sanitize = (html, opts = {}) => sanitizeTree(parseHtml(html), opts);
