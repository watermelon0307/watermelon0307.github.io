// 從整頁網頁抽出文章：去掉導覽、廣告、分享按鈕、相關文章、留言與頁尾，留下標題、作者、日期、正文。
//
//   extractArticle(html, url) → {
//     title, byline, published（'2026-12-24' 或帶時差的 ISO）, lang（'zh-Hant'…）, blocks, text,
//     images:[{ url, alt }], links:[{ url, text }], siteName, excerpt, image（代表圖）, url（標準網址）
//   }
// 做法：先看網頁自己標明的（JSON-LD、og、itemprop），再替每個容器打分數：成段的文字、標點多的加分，
// 連結多的、名字像側欄廣告的扣分；挑出最高分的容器與它旁邊同一篇文章的部分。
import { parseHtml, find, findAll, textOf } from './html-parse.mjs';
import { treeToBlocks } from './html-read.mjs';
import { blocksToText, walk, newBlock } from './blocks.mjs';
import { inlineTokens, tokensText } from './inline.mjs';
import { safeUrl } from './sanitize.mjs';
import { decodeEntities } from './entities.mjs';

const set = (s) => new Set(s.split(' '));
const NOISE_TAG = set('script style noscript template nav form button select option textarea input svg iframe canvas object embed head dialog');
const BAD_WORD = set('comment comments disqus commentlist share sharing sharebar sharethis addthis addtoany social sns related recommend recommended recommendation recommendations promo promotion sponsor sponsored ad ads adv advert advertisement advertising adsbygoogle adsense googleads dfp banner sidebar sidebars footer foot footnav nav navbar navigation navi menu menubar breadcrumb breadcrumbs crumb crumbs pagination pager pagenav popup modal overlay cookie cookies consent gdpr newsletter subscribe subscription login signin signup register widget widgets toolbar tagcloud masthead topbar rating ratings vote votes likes follow rss qrcode outbrain taboola dable popin push polling toc-mobile skiplink skip noprint printonly metaline prevnext adjacent siblings hotnews ranking rank trending popular fbcomments');
const SURE_BAD = set('comment comments disqus commentlist share sharing sharebar addthis addtoany related recommend recommended recommendation recommendations ads adsbygoogle adsense googleads dfp sponsored outbrain taboola dable popin cookie consent breadcrumb breadcrumbs pagination pager push metaline newsletter advertisement noprint');
const GOOD_WORD = set('article articles body content contents entry main page post posts text blog story markdown prose richtext editor column paragraph detail details news doc docs read reader');
const PARA = set('p pre td blockquote');
const CONTENT_TAG = set('p h1 h2 h3 h4 h5 h6 ul ol dl figure table pre blockquote img picture video details');
const SEMANTIC = /(?:^|\s)(?:entry-content|post-content|post-body|article-content|article-body|articlebody|article__body|article__content|story-body|markdown-body|mw-parser-output|rich_media_content|RichText|post__content|content-body|single-content|page-content|theme-doc-markdown)(?:\s|$)/i;

const clean = (s) => String(s ?? '').replace(/[\s\u00A0]+/g, ' ').trim();
// 比對兩段字是不是同一句：不管標點、空白、大小寫
const key = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const metaOf = (root) => {
  const map = new Map();
  for (const m of findAll(root, 'meta')) { const k = (m.attrs.property || m.attrs.name || m.attrs.itemprop || m.attrs['http-equiv'] || '').toLowerCase(), v = clean(m.attrs.content); if (k && v && !map.has(k)) map.set(k, v); }
  return (...names) => { for (const n of names) if (map.has(n)) return map.get(n); return ''; };
};

// ── 網頁自己標明的資料（JSON-LD）──
function structured(root) {
  const items = [], add = (v) => { if (Array.isArray(v)) v.forEach(add); else if (v && typeof v === 'object') { items.push(v); if (v['@graph']) add(v['@graph']); if (v.mainEntity) add(v.mainEntity); } };
  for (const s of findAll(root, (x) => x.tag === 'script' && /ld\+json/i.test(x.attrs.type || ''))) { try { add(JSON.parse(textOf(s).replace(/^\s*(?:\/\/\s*)?<!\[CDATA\[|(?:\/\/\s*)?\]\]>\s*$/g, '').replace(/[\u0000-\u001F]+/g, ' '))); } catch { /* 很多網站的 JSON-LD 是壞的，跳過就好 */ } }
  const isPost = (x) => /Article|BlogPosting|NewsArticle|Report|SocialMediaPosting|TechArticle|Recipe/i.test([].concat(x['@type'] || '').join(' '));
  return items.find(isPost) || {};
}
const nameOf = (v) => (Array.isArray(v) ? v.map(nameOf).filter(Boolean).join('、') : typeof v === 'string' ? v : v && typeof v === 'object' ? clean(v.name) : '');

// ── 每個元素的統計：一次算完，後面查表 ──
function measure(root) {
  const stats = new Map();
  const run = (n, inLink) => {
    if (!n.tag) {
      const t = n.text.trim(), cjk = (t.match(/[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/g) || []).length, len = t.length + cjk * 1.5;     // 一個中文字的份量大約是兩三個英文字母
      return { len, link: inLink ? len : 0, commas: (t.match(/[，。、；！？,;]/g) || []).length, links: 0, own: 0, images: 0 };
    }
    const s = { len: 0, link: 0, commas: 0, links: n.tag === 'a' ? 1 : 0, own: 0, images: n.tag === 'img' ? 1 : 0 };
    if (NOISE_TAG.has(n.tag)) { stats.set(n, s); return s; }
    for (const c of n.children) { const k = run(c, inLink || n.tag === 'a'); s.len += k.len; s.link += k.link; s.commas += k.commas; s.links += k.links; s.images += k.images; if (!c.tag || INLINE.has(c.tag)) s.own += k.len; }
    stats.set(n, s);
    return s;
  };
  run(root, false);
  return stats;
}
const INLINE = set('a b strong i em span font u s small big code mark sub sup br abbr time label q cite del ins kbd');
const density = (s) => (s.len ? s.link / s.len : 0);
const words = (n) => ((n.attrs.class || '') + ' ' + (n.attrs.id || '')).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[\s_\-:/]+/).filter(Boolean);
const has = (list, dict) => list.some((w) => dict.has(w) || (dict !== GOOD_WORD && /^(?:related|recommend|sharedaddy|disqus)/.test(w)));

function isNoise(n, stats) {
  const s = stats.get(n) || { len: 0, link: 0, links: 0, images: 0 };
  if (NOISE_TAG.has(n.tag)) return n.tag !== 'iframe' && n.tag !== 'noscript';
  if (/^(?:navigation|banner|contentinfo|complementary|search|menu|menubar|dialog|alert)$/.test(n.attrs.role || '')) return s.len < 2500;
  if (n.tag === 'footer') return s.len < 1200 || density(s) > 0.3;
  if (!n.attrs.class && !n.attrs.id && n.tag !== 'aside') return false;
  const w = words(n);
  if (n.tag === 'aside') return density(s) > 0.3 || has(w, BAD_WORD) || s.len < 12;
  if (has(w, SURE_BAD) && !/^(?:article|main|body)$/.test(n.tag)) return s.len < 60000 || !has(w, GOOD_WORD);
  if (has(w, BAD_WORD) && !/^(?:article|main|body|h[1-6]|p)$/.test(n.tag)) return s.len < 400 || density(s) > 0.35 || !has(w, GOOD_WORD);
  return false;
}

// ── 找正文 ──
function pickContent(root, stats) {
  const scores = new Map(), bonus = (n) => {
    const w = words(n), cls = n.attrs.class || '';
    return (has(w, GOOD_WORD) ? 15 : 0) - (has(w, BAD_WORD) ? 25 : 0) + (n.tag === 'article' ? 25 : n.tag === 'main' ? 12 : /^(?:div|section|td)$/.test(n.tag) ? 4 : /^(?:ul|ol|dl|form|address|th|h\d)$/.test(n.tag) ? -4 : 0)
      + (/articleBody/i.test(n.attrs.itemprop || '') ? 60 : 0) + (SEMANTIC.test(cls) ? 40 : 0) + (/^(?:js_content|main-content|article-content|articleBody|post-content|content-main)$/i.test(n.attrs.id || '') ? 40 : 0);
  };
  const add = (n, v) => { if (n && n.tag !== '#root') scores.set(n, (scores.get(n) ?? bonus(n)) + v); };
  const visit = (n) => {
    if (!n.tag || isNoise(n, stats)) return;
    const s = stats.get(n);
    if (n.tag === 'td' ? s.len >= 25 && s.own < 60 : PARA.has(n.tag) && s.len >= 25) {
      const v = 1 + s.commas + Math.min(4, s.len / 100);
      let up = n.parent;
      for (let d = 1; up && d <= 5; d++, up = up.parent) add(up, v / d);
    } else if (s.own >= 60 && /^(?:div|section|article|main|td)$/.test(n.tag)) {
      const v = 1 + s.commas + Math.min(12, s.own / 100);      // 不用 <p>、只用 <br> 分段的網頁
      add(n, v); add(n.parent, v / 2);
    }
    n.children.forEach(visit);
  };
  visit(root); root.children.forEach((c) => { if (!scores.has(c)) visit(c); });
  let best = null, top = 0;
  for (const [n, v] of scores) { const real = v * (1 - density(stats.get(n))); if (real > top) { top = real; best = n; } }
  if (!best) return null;
  // 正文被拆成好幾個並排的容器：往上看，旁邊的也是同一篇就一起收
  for (let up = best.parent; up && up.tag !== '#root' && (scores.get(up) || 0) > top * 1.05; up = up.parent) { best = up; top = scores.get(up); }
  const home = best.parent;
  if (!home || best.tag === 'article' || SEMANTIC.test(best.attrs.class || '')) return best;
  const near = home.children.filter((c) => c === best || (c.tag && !isNoise(c, stats) && belongs(c, scores, stats, top)));
  return near.length > 1 ? { tag: 'div', attrs: Object.create(null), children: near, parent: null } : best;
}
function belongs(c, scores, stats, top) {
  const s = stats.get(c), d = density(s);
  if ((scores.get(c) || 0) >= Math.max(10, top * 0.2)) return true;
  if (CONTENT_TAG.has(c.tag)) return s.images > 0 || (d < 0.35 && s.len > 0);
  return s.len > 120 && d < 0.2 && s.commas > 1;
}

// ── 作者、日期、語言、標題 ──
const DATE_NEAR = /(?:date|time|publish|posted|created|日期|時間)/i;
export function readDate(text) {
  const s = String(text ?? '').normalize('NFKC').trim();
  let m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?\s*(Z|[+-]\d\d:?\d\d)$/i.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || '00'}${/z/i.test(m[7]) ? '+00:00' : m[7].replace(/^([+-]\d\d):?(\d\d)$/, '$1:$2')}`;
  const ok = (y, mo, d) => (+y > 1900 && +y < 2200 && +mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31 ? `${y}-${String(+mo).padStart(2, '0')}-${String(+d).padStart(2, '0')}` : '');
  if ((m = /(?:民國|中華民國)\s*(\d{2,3})\s*[年./-]\s*(\d{1,2})\s*[月./-]\s*(\d{1,2})/.exec(s))) return ok(+m[1] + 1911, m[2], m[3]);
  if ((m = /(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/.exec(s))) return ok(m[1], m[2], m[3]);
  if ((m = /(\d{4})(\d\d)(\d\d)(?!\d)/.exec(s))) return ok(m[1], m[2], m[3]);
  const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' '), month = (w) => MONTHS.indexOf(w.slice(0, 3).toLowerCase()) + 1;
  if ((m = /\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/.exec(s)) && month(m[1])) return ok(m[3], month(m[1]), m[2]);
  if ((m = /\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})/.exec(s)) && month(m[2])) return ok(m[3], month(m[2]), m[1]);
  return '';
}
function findDate(root, ld, meta, scope) {
  for (const v of [ld.datePublished, meta('article:published_time', 'og:article:published_time', 'datepublished', 'date', 'pubdate', 'publishdate', 'dc.date', 'dc.date.issued', 'dcterms.created', 'parsely-pub-date', 'article.published', 'sailthru.date'), ld.dateCreated, ld.uploadDate]) { const d = readDate(v); if (d) return d; }
  const times = findAll(root, 'time').filter((t) => !inBad(t));
  for (const t of times) { const d = readDate(t.attrs.datetime) || readDate(textOf(t)); if (d) return d; }
  // 從正文往外找，離得越近越可信
  for (let at = scope || root; at; at = at.parent) for (const el of findAll(at, (x) => DATE_NEAR.test((x.attrs.class || '') + (x.attrs.id || '') + (x.attrs.itemprop || '')) && !inBad(x) && textOf(x).length < 80)) { const d = readDate(el.attrs.content || textOf(el)); if (d) return d; }
  // 標題附近的文字
  const head = clean(textOf(scope || root, ' ')).slice(0, 600), m = /(?:民國\s*\d{2,3}|\d{4})\s*[-/.年]\s*\d{1,2}\s*[-/.月]\s*\d{1,2}|[A-Z][a-z]{2,8}\.? \d{1,2}, \d{4}/.exec(head);
  return m ? readDate(m[0]) : '';
}
const inBad = (n) => { for (let x = n; x; x = x.parent) if (x.tag === 'aside' || x.tag === 'footer' || (x.tag !== '#root' && has(words(x), SURE_BAD))) return true; return false; };
const cleanByline = (s) => { const t = clean(s).replace(/^(?:作者|撰文|文字?|編輯|記者|採訪撰文|原作者|Posted by|Written by|By|Author)\s*[:：／/|｜]?\s*/i, '').replace(/\s*[／/|｜]\s*(?:台北|臺北|綜合|即時|.{2,3})?報導.*$/, '').replace(/[，,|｜／/·•]\s*$/, '').trim(); return t && t.length <= 60 && !/^https?:|[@{}<>]/.test(t) && !readDate(t) ? t : ''; };
function findByline(root, ld, meta, scope) {
  const given = cleanByline(nameOf(ld.author)) || cleanByline(meta('author', 'article:author', 'dc.creator', 'parsely-author', 'twitter:data1'));
  if (given && !/^https?:/.test(given)) return given;
  // 名字可能是整個元素、裡面標了 name 的那一塊、或第一個連結
  const pick = (x) => [find(x, (y) => /name/i.test(y.attrs.itemprop || '')), x, find(x, 'a')].map((y) => (y ? cleanByline(textOf(y)) : '')).find(Boolean) || '';
  const el = find(root, (x) => (/author/i.test(x.attrs.itemprop || '') || /^author$/i.test(x.attrs.rel || '') || /(?:^|[\s_-])(?:author(?:[-_ ]?(?:name|info|link))?|byline(?:[-_ ]\w+)?|writer|reporter|nickname)(?:$|\s)/i.test(x.attrs.class || '') || x.attrs.id === 'js_name') && !inBad(x) && pick(x) !== '');
  if (el) return pick(el);
  const near = clean(textOf(scope || root, '\u2003')).slice(0, 800), m = /(?:^|[\s\u2003])(?:作者|撰文|文|編輯|採訪)\s*[:：／/]\s*([^\s\u2003，,。|｜／/]{2,20})/.exec(near) || /記者\s*([\u4E00-\u9FFF]{2,4})\s*[／/]/.exec(near) || /(?:^|\u2003)\s*By\s+([A-Z][\w.'-]+(?:\s+[A-Z][\w.'-]+){0,3})/.exec(near);
  return m ? cleanByline(m[1]) : '';
}
const SPLIT = /\s+[-–—|｜»·•:]\s+|\s*[｜|»]\s*|\s+[-–—]\s*/;
// 第一段正文前面最近的標題（沒有 h1、網頁標題又只寫單位名稱的網站）
function headingBefore(root, node) {
  const inside = new Set(node ? (node.parent ? [node] : node.children) : []);
  let seen = '', done = false;
  const run = (n, on) => {
    if (done || (n.tag && NOISE_TAG.has(n.tag))) return;
    if (!n.tag) { if (on && n.text.trim().length >= 20) done = true; return; }
    if ((/^h[1-4]$/.test(n.tag) || /(?:^|[\s_-])(?:title|subject|headline)(?:\s|$)/i.test(n.attrs.class || '')) && !inBad(n)) { const t = clean(textOf(n)); if (t.length >= 4 && t.length <= 120) seen = t; if (t) return; }
    for (const c of n.children) run(c, on || inside.has(n));
  };
  if (node) run(root, false);
  return seen;
}
function findTitle(root, ld, meta, node) {
  const raw = clean(textOf(find(root, 'title'))) || '', og = meta('og:title', 'twitter:title') || clean(decodeEntities(typeof ld.headline === 'string' ? ld.headline : '', { html: true })), site = meta('og:site_name');
  const heads = findAll(root, 'h1').filter((h) => !inBad(h)).map((h) => clean(textOf(h))).filter(Boolean);
  let title = og || raw;
  // 「文章標題 - 網站名稱」：頁面上的大標題剛好是其中一段，就用那個大標題
  const parts = title.split(SPLIT).filter(Boolean), hit = heads.find((h) => key(h) && key(h) !== key(site) && (parts.some((x) => key(x) === key(h)) || (h.length > 3 && key(title).includes(key(h)))));
  if (hit) return hit;
  if (!og && !heads.length) { const near = headingBefore(root, node); if (near) return near; }
  if (site && parts.length > 1 && key(parts[parts.length - 1]) === key(site)) title = title.slice(0, title.lastIndexOf(parts[parts.length - 1])).replace(/[\s\-–—|｜»·•:]+$/, '');
  else if (!og && parts.length > 1) { const long = parts.reduce((a, b) => (b.length > a.length ? b : a)); if (long.length > 6) title = long; }
  return title || heads[0] || '';
}
const HANS = /[这为们国说时来对发会过还学样经间问动开关东车业书长门]/g, HANT = /[這為們國說時來對發會過還學樣經間問動開關東車業書長門]/g;
export function pageLang(declared, text) {
  const s = String(text || '').slice(0, 4000), n = (re) => (s.match(re) || []).length, cjk = n(/[\u4E00-\u9FFF]/g), kana = n(/[\u3040-\u30FF]/g), hangul = n(/[\uAC00-\uD7AF]/g), latin = n(/[A-Za-z]/g);
  if (kana > 10 && kana > cjk * 0.1) return 'ja';
  if (hangul > 10 && hangul > cjk) return 'ko';
  if (cjk > 10 && cjk * 3 > latin) return n(HANS) > n(HANT) ? 'zh-Hans' : 'zh-Hant';
  const d = String(declared || '').trim();
  if (/^[a-z]{2,3}(?:[-_]\w+)*$/i.test(d) && !/^zh/i.test(d)) return d.replace(/_/g, '-');
  return latin > 20 ? 'en' : d ? (/hans|cn|sg/i.test(d) ? 'zh-Hans' : /^zh/i.test(d) ? 'zh-Hant' : d) : '';
}

// ── 收尾：抽出來的區塊前後常黏著日期、分享、相關文章 ──
const JUNK = /^(?:廣告|（廣告）|\(廣告\)|advertisement|sponsored|請繼續往下閱讀.*|繼續閱讀|往下滑看.*|閱讀更多|read more|分享(?:到|至)?.*|share(?: this)?.*|複製連結|列印(?:本頁)?|收藏|字級.*|字體大小.*|(?:facebook|line|twitter|x|threads|email|whatsapp|telegram|微信|微博|[\s·|｜/、])+|回(?:到)?(?:頁首|首頁|上一頁|列表).*|(?:上|下)一[篇則頁].*|skip to .*|目錄|\[?編輯\]?|\d+\s*(?:則留言|個讚|次瀏覽|人按讚|comments?|likes?|views?|min read)|(?:閱讀時間|預計閱讀|本文約).{0,20}|訂閱.{0,20}|追蹤我們.*|按讚.{0,30})$/i;
const RELATED = /^(?:【|《|［|\[|■|▍|◎|>|\s)*(?:延伸閱讀|相關(?:文章|新聞|閱讀|報導|連結|$)|推薦(?:閱讀|文章)|你可能(?:也|會|還)(?:喜歡|有興趣|想看)|更多(?:文章|新聞|報導|精彩內容)|熱門(?:文章|新聞)|看更多|猜你喜歡|(?:其他|近期)文章|related(?: (?:posts?|articles?|stories|reading))?|you may also like|more (?:from|stories|to read)|recommended|read next|further reading|leave a (?:reply|comment)|留言|comments?)(?:】|》|］|\]|:|：|\s|$)/i;
// 清除導覽、輸出內文和收集連結會讀到同一段。只在這次擷取內共用解析結果，
// 讓長頁面與大量不同的連結不會無限佔用記憶體。
function articleInlines() {
  const seen = new Map();
  let remaining = 512 * 1024;
  const parse = (source) => {
    const s = String(source ?? '');
    const hit = seen.get(s);
    if (hit) return hit;
    const tokens = inlineTokens(s), entry = { tokens, text: tokensText(tokens) };
    if (s.length <= 4096 && s.length <= remaining && seen.size < 8192) {
      seen.set(s, entry);
      remaining -= s.length;
    }
    return entry;
  };
  return { readInline: (s) => parse(s).text, tokens: (s) => parse(s).tokens };
}
const mostlyLinks = (b, tokens) => { if (!['paragraph', 'bullet', 'numbered', 'heading', 'image'].includes(b.type)) return false; if (b.type === 'image') return !!b.href; let all = 0, inLink = 0; const run = (list, on) => { for (const k of list) { const l = on || k.t === 'link'; if (k.children) run(k.children, l); else { const n = (k.text || '').trim().length; all += n; if (l) inLink += n; } } }; run(tokens(b.content), false); return all > 0 && inLink / all > 0.6; };
function tidy(blocks, { title, byline, published }, { readInline, tokens }) {
  const linky = (b) => mostlyLinks(b, tokens);
  let list = blocks.filter((b) => !(b.type === 'paragraph' || b.type === 'bullet' || b.type === 'heading') || !JUNK.test(clean(readInline(b.content))) || readInline(b.content).length > 60);
  // 相關文章：標題之後只剩連結就整段切掉
  for (let i = list.length - 1; i > 0; i--) {
    const t = clean(readInline(list[i].content || ''));
    if (!/^(?:heading|paragraph|callout|quote)$/.test(list[i].type) || t.length > 40 || !RELATED.test(t)) continue;
    let end = i + 1;
    while (end < list.length && !(list[end].type === 'heading' && list[end].level <= (list[i].level || 9) && !linky(list[end])) && (linky(list[end]) || list[end].type === 'image' || clean(readInline(list[end].content || '')).length < 40)) end++;
    if (end > i + 1 || i === list.length - 1) list = [...list.slice(0, i), ...list.slice(end)];
  }
  const t = key(title), same = (b) => { const k = key(readInline(b.content)); return k && (k === t || (t.length > 6 && k.length > 6 && (k.includes(t) || t.includes(k)) && Math.abs(k.length - t.length) < 12)); };
  const at = list.slice(0, 8).findIndex((b) => b.type === 'heading' && same(b));
  if (at >= 0) list = list.slice(0, at).concat(list.slice(at + 1));
  // 開頭的作者、日期、麵包屑
  const isMeta = (b) => { if (!/^(?:paragraph|bullet|numbered)$/.test(b.type)) return false; const s = clean(readInline(b.content)), rest = key(s.replace(/\d{1,2}:\d\d(?::\d\d)?|(?:上|下)午|(?:AM|PM)\b/g, '')); return s.length < 70 && ((byline && key(byline) && rest.replace(key(byline), '').replace(/^(?:作者|文|撰文|by|記者|編輯)+|(?:報導|臺北|台北|綜合)+$/g, '').replace(/\d{4,8}年?\d{0,2}月?\d{0,2}日?/, '').length < 5) || (published && readDate(s) && s.length < 40) || (b.type !== 'paragraph' && linky(b) && s.length < 16)); };
  let i = 0;
  while (i < Math.min(list.length, 8)) { if (isMeta(list[i])) list.splice(i, 1); else if (list[i].type === 'image' || list[i].type === 'divider') i++; else break; }
  while (list.length && (list[0].type === 'divider')) list.shift();
  while (list.length > 1) { const b = list[list.length - 1]; if (b.type === 'divider' || (linky(b) && clean(readInline(b.content)).length < 20 && !/^\[\^/.test(b.content))) list.pop(); else break; }
  return list;
}

export function extractArticle(html, url = '') {
  const root = parseHtml(html), meta = metaOf(root), ld = structured(root), baseTag = find(root, 'base')?.attrs.href, base = baseTag ? safeUrl(baseTag, url) || url : url;
  const stats = measure(root), node = pickContent(root, stats), title = findTitle(root, ld, meta, node);
  const scope = node?.parent?.tag !== '#root' && node?.parent ? node.parent : null, byline = findByline(root, ld, meta, scope), published = findDate(root, ld, meta, scope);
  const inner = node ? { tag: 'div', attrs: Object.create(null), children: node.children, parent: null } : root;       // 有些網站先把正文設成隱藏、等程式打開，所以不看它自己的樣式
  const inline = articleInlines();
  let blocks = tidy(treeToBlocks(inner, { base, asides: false, skip: (n) => n !== inner && isNoise(n, stats) }), { title, byline, published }, inline);
  let text = blocksToText(blocks, inline);
  // 內容要跑程式才會出現的網頁：退回網頁自己附的全文
  const body = typeof ld.articleBody === 'string' ? decodeEntities(ld.articleBody, { html: true }).trim() : '';
  if (body.length > 80 && text.length < body.length * 0.4) { blocks = body.split(/\n+/).map((s) => s.trim()).filter(Boolean).map((s) => newBlock('paragraph', { content: s.replace(/([\\`*_[\]<>#$~=])/g, '\\$1') })); text = blocksToText(blocks, inline); }
  const canonical = safeUrl(find(root, (x) => x.tag === 'link' && /(?:^|\s)canonical(?:\s|$)/i.test(x.attrs.rel || ''))?.attrs.href || meta('og:url'), base);
  return {
    title, byline, published, lang: pageLang(root.attrs.lang || meta('og:locale', 'content-language'), text || title), blocks, text, ...collect(blocks, inline),
    siteName: meta('og:site_name', 'application-name') || nameOf(ld.publisher), excerpt: meta('og:description', 'description', 'twitter:description') || clean(typeof ld.description === 'string' ? ld.description : ''),
    image: safeUrl(meta('og:image', 'og:image:url', 'twitter:image', 'twitter:image:src'), base), url: /^https?:/i.test(canonical) ? canonical : url
  };
}
function collect(blocks, { readInline, tokens }) {
  const images = new Map(), links = new Map(), run = (list) => { for (const k of list) { if (k.t === 'link' && /^https?:/i.test(k.href) && !links.has(k.href)) links.set(k.href, { url: k.href, text: k.text.trim() }); if (k.t === 'image') images.set(k.src, { url: k.src, alt: k.text }); if (k.children) run(k.children); } };
  walk(blocks, (b) => {
    if (b.type === 'image' && b.url) images.set(b.url, { url: b.url, alt: readInline(b.caption) });
    if (b.type === 'gallery') for (const x of b.items) if (x.url) images.set(x.url, { url: x.url, alt: readInline(x.caption) });
    if (b.type === 'table') b.rows.forEach((r) => r.forEach((c) => run(tokens(c)))); else if (typeof b.content === 'string' && !/^(?:code|terminal|json|math|calc|mindmap|diagram|raw)$/.test(b.type)) run(tokens(b.content));
  });
  return { images: [...images.values()], links: [...links.values()] };
}
