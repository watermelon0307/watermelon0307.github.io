// EPUB 2／3 → 書名、目錄、一章一章的乾淨 HTML。
// 書裡的檔案怎麼切和「章」沒有關係：有的一章拆成好幾個檔，有的整本一個檔，所以照目錄重新分章。
//
//   readEpub(bytes, { newId }) → { meta, toc, chapters, images, media, warnings }
//     meta      { title, subtitle, author, authors[], translators[], language, publisher, published, description, subjects[], isbn, identifier,
//                 series, seriesIndex, cover: 圖片 id 或 null, direction:'ltr'|'rtl', writing:'horizontal'|'vertical', layout:'flow'|'fixed' }
//     toc       [{ title, depth, chapter: 章 id, anchor: 錨點 id 或 '' }]　平的，depth 從 0 開始
//     chapters  [{ id, title, html, text, type? }]　html 已消毒；圖片網址是 chizu:blob/圖片id，跨章連結是 chizu:chapter/章id#錨點
//     images    [{ id, name, path, mime, bytes, w, h }]　只有用到的　media 同樣形狀，是影音
//   txtToChapters(文字或位元組, { name })　TXT 小說自動分章，回一樣的形狀（見 txt.mjs）
//   讀不了的檔案丟 EpubError（白話訊息）
import { unzip, toText, toBytes, ZipError } from './zip.mjs';
import { parseXml, xmlText, joinPath, fileFinder } from './xml.mjs';
import { parseHtml, find, findAll, walkTree } from './html-parse.mjs';
import { sanitizeTree } from './sanitize.mjs';
import { sniffImage, mimeOf, extOf, imageSize, fileName } from './media.mjs';
import { mathToTex } from './mathml.mjs';
import { texToMathML } from './tex-out.mjs';
import { pageLang } from './readable.mjs';
import { escapeText, randomUlid } from './chars.mjs';
import { cssRules, inlineClasses, KEEP } from './epub-css.mjs';
import { chapterTitle } from './txt.mjs';

export { txtToChapters } from './txt.mjs';
export class EpubError extends Error { constructor(message) { super(message); this.name = 'EpubError'; } }
const fail = (m) => { throw new EpubError(m); };

const HTML = /xhtml|html/i, FONT_ONLY = /idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/i;
const LONG = 12000, PAGES = 24;                       // 一個檔案超過這麼多字才照更深一層的目錄切；連續的整頁圖片最多併這麼多頁
const NOT_BODY = /^(?:封面|封底|目錄|目录|目次|版權頁?|版权页?|書名頁|扉頁|扉页|表紙|奥付|cover|contents|table of contents|copyright|colophon|title page)$/i;
const PARTS = [[/^cover/, '封面'], [/title-?page$/, '書名頁'], [/copyright|colophon|imprint/, '版權頁'], [/dedication/, '獻詞'], [/epigraph/, '題詞'], [/^(?:toc|contents)$/, '目錄'], [/^lo[ita]$/, '圖表目錄'], [/foreword/, '推薦序'], [/preface/, '前言'], [/prologue/, '序章'], [/introduction/, '導言'], [/acknowledg/, '致謝'], [/afterword/, '後記'], [/epilogue/, '尾聲'], [/conclusion/, '結語'], [/appendix/, '附錄'], [/glossary/, '詞彙表'], [/bibliography/, '參考書目'], [/^index$/, '索引'], [/notes$/, '註釋']];
const SHELL = /^(?:cover|toc|copyright|title-?page|halftitle)/;      // 這幾頁的大標題通常是書名，用「目錄」「版權頁」比較清楚
const partName = (type) => { for (const t of String(type || '').toLowerCase().split(/\s+/)) for (const [re, name] of PARTS) if (re.test(t)) return name; return ''; };
const local = (n) => n.tag.slice(n.tag.indexOf(':') + 1).toLowerCase();
const byLocal = (node, name) => findAll(node, (n) => local(n) === name);
const clean = (s) => String(s || '').replace(/[\s\u00A0\u3000]+/g, ' ').trim();
const unescape = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
const hashOf = (href) => { const i = String(href || '').indexOf('#'); return i < 0 ? '' : unescape(href.slice(i + 1)); };

export const readEpub = (bytes, opts = {}) => new Book(toBytes(bytes), opts).read();

class Book {
  constructor(bytes, { newId = () => 'blob_' + randomUlid() } = {}) { this.bytes = bytes; this.newId = newId; this.warnings = []; this.assets = new Map(); this.missing = new Set(); this.css = new Map(); }

  read() {
    this.open();
    this.package();
    const toc = this.contents();
    const pages = this.spine.map((s, i) => this.page(s, i)).filter(Boolean);
    if (!pages.length) fail('這本書裡沒有可以閱讀的內容');
    const sections = this.sections(pages, toc), text = sections.map((c) => c.pieces.map((p) => plainText(p.root)).filter(Boolean).join('\n'));
    this.addresses(sections);
    const chapters = sections.map((c, i) => ({ id: c.id, title: c.title, html: c.pieces.map((p, k) => (k ? `<span id="u${p.n}-top"></span>` : '') + this.html(p, c).trim()).join('\n'), text: text[i], ...(c.type && { type: c.type }) }));
    // 轉檔軟體常把語言填成 en 或只寫 zh，這種才看內容判斷；寫明是日文、法文的就照書上寫的
    if (/^(?:en|und|mul|zh|$)/i.test(this.meta.language)) this.meta.language = pageLang(this.meta.language, text.slice(0, 40).join('').slice(0, 20000)) || this.meta.language;
    this.meta.cover = this.cover(pages);
    if (this.missing.size) this.warnings.push(`有 ${this.missing.size} 個圖片或檔案在書裡找不到，已略過：${[...this.missing].slice(0, 5).join('、')}`);
    const list = [...this.assets.values()];
    return { meta: this.meta, toc: this.tocList(toc, sections), chapters, images: list.filter((a) => a.mime.startsWith('image/')), media: list.filter((a) => !a.mime.startsWith('image/')), warnings: this.warnings };
  }

  // ── 打開 ──
  open() {
    const b = this.bytes, head = String.fromCharCode(...b.subarray(0, 80));
    if (head.startsWith('%PDF')) fail('這是 PDF 檔，不是 EPUB，請用 PDF 的方式打開');
    if (head.slice(60, 68) === 'BOOKMOBI' || head.slice(60, 68) === 'TEXtREAd' || head.startsWith('CONTDRM') || head.startsWith('ITOLITLS')) fail('這是 Kindle 的電子書（MOBI／AZW），這裡讀不了，請先轉成 EPUB');
    try { this.zip = unzip(b, { filter: (e) => !e.dir && !/\.(?:ttf|otf|woff2?)$/i.test(e.name), onError: (m) => this.warnings.push(m) }); } catch (e) { if (e instanceof ZipError) fail(/ZIP 格式/.test(e.message) ? '這不是 EPUB 檔' : e.message.replace(/ZIP/g, 'EPUB')); throw e; }
    this.file = fileFinder(this.zip);
  }
  // 防拷的書內容是加密的：先講清楚，不要開出一堆亂碼
  locked(paths) {
    const enc = this.file('META-INF/encryption.xml');
    if (!enc) return false;
    return byLocal(parseXml(enc), 'encrypteddata').some((d) => {
      const how = byLocal(d, 'encryptionmethod')[0]?.attrs.Algorithm || '', uri = byLocal(d, 'cipherreference')[0]?.attrs.URI;
      return !FONT_ONLY.test(how) && uri && paths.has(joinPath('x', uri).toLowerCase());
    });
  }

  package() {
    const box = this.file('META-INF/container.xml'), roots = box ? byLocal(parseXml(box), 'rootfile') : [];
    const path = [...roots.filter((r) => /oebps-package/.test(r.attrs['media-type'] || '')), ...roots].map((r) => joinPath('', r.attrs['full-path'])).find((p) => this.file(p)) || Object.keys(this.zip).find((n) => /\.opf$/i.test(n));
    if (!path) fail('這個檔案裡沒有書的目錄，可能不是 EPUB，或是沒有下載完');
    const opf = parseXml(this.file(path)), meta = byLocal(opf, 'metadata')[0], spine = byLocal(opf, 'spine')[0];
    this.items = new Map(); this.byPath = new Map();
    for (const it of byLocal(opf, 'item')) { const item = { id: it.attrs.id, path: joinPath(path, it.attrs.href), type: it.attrs['media-type'] || '', props: (it.attrs.properties || '').split(/\s+/) }; this.items.set(item.id, item); this.byPath.set(item.path.toLowerCase(), item); }
    if (this.locked(new Set([...this.items.values()].filter((x) => HTML.test(x.type)).map((x) => x.path.toLowerCase())))) fail('這本書有防拷保護（DRM），內容是加密的，只能在原本購買的 App 裡讀');
    const seen = new Set();
    this.spine = byLocal(opf, 'itemref').map((r) => ({ ...this.items.get(r.attrs.idref), linear: r.attrs.linear !== 'no' })).filter((s) => s.path && !seen.has(s.path) && seen.add(s.path));
    if (!this.spine.length) this.spine = [...this.items.values()].filter((x) => HTML.test(x.type));
    if (!this.spine.length) this.spine = Object.keys(this.zip).filter((n) => /\.x?html?$/i.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map((p) => ({ path: p, type: 'application/xhtml+xml' }));
    this.guide = new Map(byLocal(opf, 'reference').map((r) => [joinPath(path, r.attrs.href).toLowerCase(), r.attrs.type]));
    this.ncx = this.items.get(spine?.attrs.toc) || [...this.items.values()].find((x) => /ncx/.test(x.type) || /\.ncx$/i.test(x.path));
    this.nav = [...this.items.values()].find((x) => x.props.includes('nav'));
    this.meta = readMeta(meta, opf);
    this.meta.direction = spine?.attrs['page-progression-direction'] === 'rtl' ? 'rtl' : 'ltr';
  }

  // ── 目錄 ──
  contents() {
    let list = [];
    if (this.nav && this.file(this.nav.path)) {
      const tree = parseHtml(xhtml(toText(this.file(this.nav.path)))), navs = findAll(tree, 'nav'), type = (n) => `${n.attrs['epub:type'] || ''} ${n.attrs.role || ''}`;
      list = navEntries(navs.find((n) => /\btoc\b|doc-toc/.test(type(n))) || navs[0] || tree, this.nav.path);
      const marks = navs.find((n) => /landmarks/.test(type(n)));
      for (const a of marks ? findAll(marks, 'a') : []) this.guide.set(joinPath(this.nav.path, a.attrs.href).toLowerCase(), a.attrs['epub:type']);
    }
    if (list.length < 2 && this.ncx && this.file(this.ncx.path)) { const old = ncxEntries(parseXml(this.file(this.ncx.path)), this.ncx.path); if (old.length > list.length) list = old; }
    return list.filter((e) => e.title || e.path);
  }

  // ── 一個檔案 ──
  page(s, i) {
    const bytes = this.file(s.path);
    if (!bytes) { this.missing.add(fileName(s.path)); return null; }
    if (/^image\//.test(s.type) && !/svg/.test(s.type)) return { ...s, n: i + 1, root: { tag: '#root', attrs: {}, children: [{ tag: 'img', attrs: { src: '/' + s.path }, children: [] }] }, size: 0, pictures: 1 };
    const root = parseHtml(xhtml(toText(bytes))), rules = this.styles(root, s.path);
    const type = [s.path === this.nav?.path && 'toc', root.body?.['epub:type'], root.children.find((n) => n.tag && !SILENT.test(n.tag) && !/^(?:meta|link)$/.test(n.tag))?.attrs['epub:type'], this.guide.get(s.path.toLowerCase())].find((t) => partName(t)) || '';
    if (/vertical-rl|tb-rl/.test(root.body?.style || '') || rules.vertical) this.meta.writing = 'vertical';
    unwrapSvg(root);
    inlineClasses(root, rules);
    const size = plainText(root).replace(/\s/g, '').length;
    return { ...s, n: i + 1, root, size, type, pictures: findAll(root, 'img').length };
  }
  styles(root, path) {
    const list = findAll(root, 'link').filter((l) => /stylesheet/i.test(l.attrs.rel || '') || /\.css$/i.test(l.attrs.href || '')).map((l) => joinPath(path, l.attrs.href));
    const out = { map: new Map(), vertical: false };
    for (const p of list) { if (!this.css.has(p)) { const b = this.file(p); this.css.set(p, cssRules(b ? toText(b) : '')); } const r = this.css.get(p); r.map.forEach((v, k) => out.map.set(k, { ...out.map.get(k), ...v })); out.vertical ||= r.vertical; }
    for (const st of findAll(root, 'style')) { const r = cssRules(st.children.map((c) => c.text || '').join('')); r.map.forEach((v, k) => out.map.set(k, { ...out.map.get(k), ...v })); out.vertical ||= r.vertical; }
    return out;
  }

  // ── 分章 ──
  sections(pages, toc) {
    const inFile = new Map(), out = [];
    for (const e of toc) { const k = (e.path || '').toLowerCase(); if (k) (inFile.get(k) || inFile.set(k, []).get(k)).push(e); }
    const useful = inFile.size >= 2;                    // 目錄只寫一兩個地方（封面、版權頁）的書，不能靠它分章
    for (const p of pages) {
      const entries = inFile.get(p.path.toLowerCase()) || [], cuts = cutPoints(p.root, entries, p.size), part = partName(p.type);
      const pieces = cuts.length ? split(p.root, cuts.map((c) => c.node)).map((root, k) => ({ root, entry: k ? cuts[k - 1].entry : entries.find((e) => !cuts.some((c) => c.entry === e)) })) : [{ root: p.root, entry: entries[0] }];
      for (const { root, entry } of pieces) {
        const own = { root, page: p, n: p.n }, prev = out.at(-1), picture = p.pictures > 0 && p.size < 8, head = heading(root), size = cuts.length ? plainText(root).length : p.size;
        if (!size && !find(root, (n) => /^(?:img|video|audio|table|math)$/.test(n.tag))) continue;
        if (prev && !entry && !head && !part && !prev.type && !NOT_BODY.test(prev.title) && this.continues(prev, own, picture, useful)) { prev.pieces.push(own); prev.size += size; prev.pictures += picture ? 1 : 0; continue; }
        const type = String(p.type || (!out.length && picture && (!entry || NOT_BODY.test(entry.title)) ? 'cover' : '')).toLowerCase().split(/\s+/).find((t) => partName(t)) || '';
        out.push({ id: 'ch' + (out.length + 1), title: entry?.title || (SHELL.test(type) && partName(type)) || head || partName(type), type, pieces: [own], size, pictures: picture ? 1 : 0, solid: !!entry, first: p.n });
      }
    }
    out.forEach((c, i) => { c.title ||= c.pictures && c.pieces.length > 1 ? `第 ${c.first}–${c.pieces.at(-1).n} 頁` : c.pictures ? `第 ${c.first} 頁` : firstLine(c.pieces[0].root) || `第 ${i + 1} 節`; });
    return out;
  }
  // 沒寫在目錄、自己也沒有標題的檔案：是上一章被拆開的後半，還是新的一段
  continues(prev, own, picture, useful) {
    if (picture) return prev.pictures === prev.pieces.length ? prev.pieces.length < (prev.solid ? PAGES * 2 : PAGES) : prev.solid && prev.size > 0 && useful;
    return useful && prev.solid && prev.size < 80000 && !chapterTitle(firstLine(own.root, 60));
  }

  // 每個錨點現在在哪一章：連結、目錄都要靠它
  addresses(sections) {
    this.where = new Map();
    for (const c of sections) for (const piece of c.pieces) {
      const k = piece.page.path.toLowerCase(), at = this.where.get(k) || this.where.set(k, { first: c, n: piece.n, ids: new Map() }).get(k);
      walkTree(piece.root, (x) => { if (!x.tag) return; const id = x.attrs.id || (x.tag === 'a' && x.attrs.name); if (id && !at.ids.has(id)) at.ids.set(id, c); });
    }
  }
  target(path, hash) {
    const at = this.where.get(path.toLowerCase());
    if (!at) return null;
    const chapter = (hash && at.ids.get(hash)) || at.first;
    return { chapter, n: at.n, anchor: hash && at.ids.has(hash) ? `u${at.n}-` + slug(hash) : '' };
  }
  tocList(toc, sections) {
    if (!toc.length) return sections.map((c) => ({ title: c.title, depth: 0, chapter: c.id, anchor: '' }));
    const out = toc.map((e, i) => {
      const next = e.path ? null : toc.slice(i + 1).find((x) => x.depth > e.depth && x.path), to = this.target(e.path || next?.path || '', e.hash), head = to && to.chapter.pieces[0];
      return to && { title: e.title || to.chapter.title, depth: e.depth, chapter: to.chapter.id, anchor: to.anchor && head && startsWith(head.root, e.hash) ? '' : to.anchor };
    }).filter(Boolean);
    return out.length ? out : this.tocList([], sections);
  }

  // ── 輸出 ──
  html(piece, chapter) {
    const path = piece.page.path;
    return sanitizeTree(piece.root, {
      idPrefix: `u${piece.n}-`, style: KEEP, math: (n) => texToMathML(mathToTex(n), { display: n.attrs.display === 'block' }),
      asset: (src) => this.asset(joinPath(path, src), src),
      link: (href) => {
        if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return undefined;
        const to = this.target(href[0] === '#' ? path : joinPath(path, href), hashOf(href)), later = to && !to.anchor && to.chapter.pieces[0].n !== to.n;
        return !to ? null : (to.anchor || later) && to.chapter === chapter ? '#' + (to.anchor || `u${to.n}-top`) : `chizu:chapter/${to.chapter.id}${to.anchor ? '#' + to.anchor : later ? `#u${to.n}-top` : ''}`;
      }
    });
  }
  // 只給檔案代號，不把圖塞進 HTML：一本漫畫有幾百張，要讓畫面一張一張拿
  asset(path, src) {
    if (/^(?:https?:)?\/\//i.test(src)) return null;     // 外面網站的圖不抓：會洩漏正在看哪本書
    if (/^data:/i.test(src)) return undefined;
    const hit = this.keep(path);
    return hit ? 'chizu:blob/' + hit.id : null;
  }
  keep(path) {
    const k = path.toLowerCase();
    if (this.assets.has(k)) return this.assets.get(k);
    const bytes = this.file(path);
    if (!bytes || !bytes.length) { this.missing.add(fileName(path)); return null; }
    const mime = sniffImage(bytes) || this.byPath.get(k)?.type || mimeOf(path);
    if (!/^(?:image|audio|video)\//.test(mime)) return null;
    const a = { id: this.newId('blob'), name: fileName(path), path, mime, bytes, ...(mime.startsWith('image/') && imageSize(bytes)) };
    this.assets.set(k, a);
    return a;
  }
  cover(pages) {
    const all = [...this.items.values()], isImage = (x) => x && (/^image\//.test(x.type) || /^(?:jpe?g|png|gif|webp)$/.test(extOf(x.path))), named = this.meta.coverRef && (this.items.get(this.meta.coverRef) || this.byPath.get(String(this.meta.coverRef).toLowerCase()));
    delete this.meta.coverRef;
    const guide = [...this.guide].find(([, t]) => /^cover/.test(t || ''))?.[0], doc = pages.find((p) => p.path.toLowerCase() === guide) || pages.find((p) => /^cover/.test(p.type || '')) || (pages[0].pictures === 1 && pages[0].size < 40 ? pages[0] : null), img = doc && find(doc.root, 'img');
    const paths = [all.find((x) => x.props.includes('cover-image'))?.path, isImage(named) && named.path, img && joinPath(doc.path, img.attrs.src), all.find((x) => isImage(x) && /cover|封面/i.test(x.id + ' ' + fileName(x.path)))?.path];
    for (const p of paths) { const a = p && this.keep(p); if (a) return a.id; }
    return null;
  }
}

// ── 書的資料 ──
function readMeta(meta, opf) {
  const nodes = meta ? findAll(meta, () => true) : [], dc = (name) => nodes.filter((n) => n.tag.toLowerCase() === 'dc:' + name), said = (name) => dc(name).map((n) => clean(xmlText(n))).filter(Boolean);
  const old = (name) => nodes.find((n) => local(n) === 'meta' && n.attrs.name === name)?.attrs.content || '', more = (prop, id) => clean(xmlText(nodes.find((n) => local(n) === 'meta' && n.attrs.property === prop && (!id || n.attrs.refines === '#' + id))));
  const role = (n) => n.attrs.role || n.attrs['opf:role'] || (n.attrs.id && more('role', n.attrs.id)) || '', who = (people, re) => [...new Set(people.filter((n) => re.test(role(n))).map((n) => clean(xmlText(n))).filter(Boolean))];
  const titles = dc('title'), kind = (n) => (n.attrs.id ? more('title-type', n.attrs.id) : ''), main = titles.find((n) => kind(n) === 'main') || titles.find((n) => kind(n) !== 'subtitle') || titles[0];
  const ids = dc('identifier').map((n) => clean(xmlText(n))), isbn = ids.map((s) => /(?:^|[^\d])(97[89][- \d]{10,14}|\d{9}[\dXx])(?:$|[^\d])/.exec(s)?.[1].replace(/[- ]/g, '')).find((s) => s && (s.length === 13 || s.length === 10)) || '';
  const date = [...dc('date').filter((n) => /publication/.test(n.attrs['opf:event'] || '')), ...dc('date')].map((n) => /^(\d{4})(?:-(\d\d))?(?:-(\d\d))?/.exec(clean(xmlText(n)))?.[0]).find((d) => d && +d.slice(0, 4) >= 1000) || '';
  const authors = who(dc('creator'), /^(?:aut|cre|)$/), series = old('calibre:series') || more('belongs-to-collection'), index = parseFloat(old('calibre:series_index') || more('group-position'));
  const pkg = byLocal(opf, 'package')[0], unique = dc('identifier').find((n) => n.attrs.id && n.attrs.id === pkg?.attrs['unique-identifier']);
  return {
    title: main ? clean(xmlText(main)) : '', subtitle: clean(xmlText(titles.find((n) => kind(n) === 'subtitle'))), author: authors.join('、'), authors, translators: who([...dc('creator'), ...dc('contributor')], /^trl$/),
    language: said('language')[0] || '', publisher: said('publisher')[0] || '', published: date, description: plainText(parseHtml(dc('description').map(xmlText)[0] || '')), subjects: [...new Set(said('subject').flatMap((s) => s.split(/[;；,，]\s*/)).filter(Boolean))], isbn, identifier: unique ? clean(xmlText(unique)) : ids[0] || '',
    series, seriesIndex: Number.isFinite(index) ? index : null, cover: null, coverRef: old('cover'), direction: 'ltr', writing: /vertical/.test(old('primary-writing-mode')) ? 'vertical' : 'horizontal', layout: more('rendition:layout') === 'pre-paginated' || /^(?:true|comic|fixed)$/i.test(old('fixed-layout') || old('book-type')) ? 'fixed' : 'flow'
  };
}
function ncxEntries(tree, base) {
  const out = [], run = (node, depth) => { for (const p of node.children) if (p.tag && local(p) === 'navpoint') { const src = byLocal(p, 'content')[0]?.attrs.src || '', label = p.children.find((c) => c.tag && local(c) === 'navlabel'); out.push({ title: clean(xmlText(label)), depth, path: src ? joinPath(base, src) : '', hash: hashOf(src) }); run(p, depth + 1); } };
  const map = byLocal(tree, 'navmap')[0];
  if (map) run(map, 0);
  return out;
}
function navEntries(nav, base) {
  const out = [], label = (n) => clean(plainText(n) || find(n, 'img')?.attrs.alt);
  const run = (ol, depth) => { for (const li of ol.children) if (li.tag === 'li') { const a = li.children.find((c) => c.tag === 'a') || find({ tag: 'li', children: li.children.filter((c) => c.tag !== 'ol') }, 'a'), sub = li.children.find((c) => c.tag === 'ol' || c.tag === 'ul'), text = a || { tag: 'span', attrs: {}, children: li.children.filter((c) => c !== sub) }, href = a?.attrs.href || ''; out.push({ title: label(text), depth, path: href ? joinPath(base, href[0] === '#' ? '/' + base : href) : '', hash: hashOf(href) }); if (sub) run(sub, depth + 1); } };
  const top = find(nav, (n) => n.tag === 'ol' || n.tag === 'ul');
  if (top) run(top, 0);
  return out;
}

// ── 樹的處理 ──
// XHTML 可以寫 <a id="p3"/>、<title/>；用 HTML 的規則讀會把後面整頁都包進去，所以先補上結尾
const SELF = /<([A-Za-z][\w:-]*)((?:\s+[^\s=>/"']+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*\/>/g, EMPTY = /^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i;
const xhtml = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, t) => escapeText(t)).replace(SELF, (all, tag, attrs) => (EMPTY.test(tag) ? all : `<${tag}${attrs}></${tag}>`));

const BLOCK = /^(?:address|article|aside|blockquote|caption|center|dd|details|div|dl|dt|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|summary|table|tr|ul)$/, SILENT = /^(?:rt|rp|script|style|head|title|template|svg|audio|video|select)$/;
// 注音、假名標音不放進純文字：搜尋「漢字」要找得到
function plainText(root) {
  const lines = [];
  let now = '';
  const line = () => { if (now.trim()) lines.push(now.trimEnd()); now = ''; };
  const run = (n, pre) => {
    if (!n.tag) { const t = pre ? n.text : n.text.replace(/[\s\u00A0]+/g, ' '); now += !pre && t[0] === ' ' && (!now || /\s$/.test(now)) ? t.slice(1) : t; return; }
    if (SILENT.test(n.tag)) return;
    if (n.tag === 'br') { line(); return; }
    if (/\bnoteref\b/.test(n.attrs['epub:type'] || '')) return;
    if (n.tag === 'math') { now += mathToTex(n); return; }
    const block = BLOCK.test(n.tag);
    if (block) line(); else if (/^t[dh]$/.test(n.tag) && now) now = now.trimEnd() + '\t';
    for (const c of n.children) run(c, pre || n.tag === 'pre');
    if (block) line();
  };
  run(root, false);
  line();
  return lines.join('\n').trim();
}
const heading = (root) => { const h = find(root, (n) => /^h[1-4]$/.test(n.tag) && clean(plainText(n))); const t = h ? clean(plainText(h)) : ''; return t.length <= 80 ? t : ''; };
const firstLine = (root, max = 24) => { const s = clean(plainText(root).split('\n').find((l) => l.trim()) || ''); return s.length > max ? s.slice(0, max) + '…' : s; };
const slug = (id) => String(id).trim().replace(/[^\p{L}\p{N}_.:-]+/gu, '-').slice(0, 120);

// 封面常寫成 <svg><image href="cover.jpg"/></svg>：只拿裡面那張圖
function unwrapSvg(root) {
  walkTree(root, (n) => {
    if (!n.tag) return;
    n.children = n.children.map((c) => {
      if (c.tag === 'object' && /^image\//.test(c.attrs.type || '')) return { tag: 'img', attrs: { src: c.attrs.data || '', alt: plainText(c) }, children: [], parent: n };
      if (c.tag !== 'svg') return c;
      const img = find(c, 'image'), src = img && (img.attrs['xlink:href'] || img.attrs.href);
      return src ? { tag: 'img', attrs: { src, alt: c.attrs['aria-label'] || '' }, children: [], parent: n } : c;
    });
  });
}
// 目錄指到的錨點 → 要切開的地方。錨點在章名裡面時，往外退到章名外面才切。
// 最上層一定照目錄切；檔案太長（整本書一個檔）才往下一層找
function cutPoints(root, entries, size) {
  if (!entries.some((e) => e.hash)) return [];
  const ids = new Map();
  walkTree(root, (n) => { if (n.tag) { const id = n.attrs.id || (n.tag === 'a' && n.attrs.name); if (id && !ids.has(id)) ids.set(id, n); } });
  const found = entries.filter((e) => ids.has(e.hash)).map((e) => ({ entry: e, node: outward(ids.get(e.hash)) })), top = Math.min(...entries.map((e) => e.depth));
  for (const d of [...new Set(found.map((f) => f.entry.depth))].sort()) {
    if (d > top && size <= LONG) break;
    const seen = new Set(), list = found.filter((f) => f.entry.depth <= d && !seen.has(f.node) && seen.add(f.node));
    if (size / list.length >= 300 && list.some((f) => !startsWith(root, f.entry.hash))) return order(root, list);
  }
  return [];
}
const blank = (n) => !plainText(n) && !(n.tag && (n.tag === 'img' || find(n, 'img')));
function outward(n) {
  while (n.parent && n.parent.tag !== '#root' && n.parent.children.slice(0, n.parent.children.indexOf(n)).every(blank)) n = n.parent;
  return n;
}
function order(root, list) { const at = new Map(); let i = 0; walkTree(root, (n) => at.set(n, i++)); return list.sort((a, b) => at.get(a.node) - at.get(b.node)); }
// 把一棵樹在幾個節點前面切開；被切過的外層標籤兩邊各留一份
function split(root, nodes) {
  const start = new Map(), end = new Map();
  let i = 0;
  const mark = (n) => { start.set(n, i++); if (n.tag) n.children.forEach(mark); end.set(n, i); };
  mark(root);
  const bounds = [0, ...nodes.map((n) => start.get(n)), Infinity];
  const take = (n, lo, hi) => {
    const copy = { ...n, attrs: lo > start.get(n) ? { ...n.attrs, id: '' } : n.attrs, children: [] };
    for (const c of n.children) { const a = start.get(c), b = end.get(c); if (b <= lo || a >= hi) continue; copy.children.push(a >= lo && b <= hi ? c : take(c, lo, hi)); }
    return copy;
  };
  return bounds.slice(0, -1).map((lo, k) => take(root, lo, bounds[k + 1]));
}
// 目錄的錨點就在這章最前面：不用再捲動
function startsWith(root, id) {
  let hit = false, seen = false;
  const run = (n) => { if (seen || hit || (n.tag && SILENT.test(n.tag))) return; if (n.tag && (n.attrs.id === id || (n.tag === 'a' && n.attrs.name === id))) { hit = true; return; } if (!n.tag ? n.text.trim() : n.tag === 'img') { seen = true; return; } n.children?.forEach(run); };
  run(root);
  return hit;
}
