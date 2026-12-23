// 電子書 EPUB 3（附 EPUB 2 的目錄，舊的閱讀器也打得開）。封面、目錄、一章一檔，可以直排（翻頁方向由右往左）。
//   bookEpub(book, sections, { author, cover:{ bytes, mime }, images:Map(blobId→{ bytes, mime }), vertical, now, uid }) → Uint8Array
import { zip, toText } from '../../../fmt/zip.mjs';
import { escapeXml } from '../../../fmt/chars.mjs';
import { blocksToHtml } from '../../../fmt/html.mjs';
import { parseHtml, VOID } from '../../../fmt/html-parse.mjs';

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/webp': 'webp' };
const KEEP = new Set('p br hr h1 h2 h3 h4 h5 h6 ul ol li dl dt dd blockquote strong em b i u s del ins mark sub sup code pre kbd a img figure figcaption table thead tbody tr th td caption section div span ruby rt rp'.split(' ')), INLINE = new Set(['a', 'img', 'span', 'strong', 'em', 'code', 'br', 'sub', 'sup', 'u', 's', 'del', 'mark', 'b', 'i', 'kbd', 'ruby', 'rt', 'rp']);
const BAD = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, text = (s) => escapeXml(String(s).replace(BAD, ''));
// 閱讀器用嚴格的 XML 讀，標籤要全部關好、只留它認得的
function xhtml(node, ctx) {
  if (node.text != null) return text(node.text);
  const kids = () => (node.children || []).map((c) => xhtml(c, ctx)).join('');
  if (node.tag === '#root' || node.tag === 'html' || node.tag === 'body' || node.tag === 'main') return kids();
  if (/^(?:script|style|template|iframe|svg|math|button|input|select|audio|video)$/.test(node.tag)) return '';
  const tag = node.tag === 'details' || node.tag === 'summary' || node.tag === 'aside' || node.tag === 'article' ? 'div' : node.tag; if (!KEEP.has(tag)) return kids();
  const a = node.attrs || {}, out = []; let href = a.href || '';
  if (tag === 'img') { const src = ctx.image(a.src || ''); if (!src) return a.alt ? text(a.alt) : ''; return `<img src="${text(src)}" alt="${text(a.alt || '')}"/>`; }
  if (tag === 'a' && !/^(?:https?:|mailto:|#)/i.test(href)) href = '';
  if (tag === 'a' && href) out.push(`href="${text(href)}"`); if (a.id && /^[A-Za-z_][\w.-]*$/.test(a.id) && !ctx.ids.has(a.id)) { ctx.ids.add(a.id); out.push(`id="${a.id}"`); }
  const cls = [/text-align:\s*(center|right)/.exec(a.style || '')?.[1], (a.class || '').split(/\s+/).find((c) => /^(?:footnotes|footnote-ref)$/.test(c))].filter(Boolean).join(' '); if (cls) out.push(`class="${cls}"`);
  if ((tag === 'td' || tag === 'th') && +a.colspan > 1) out.push(`colspan="${+a.colspan}"`); if ((tag === 'td' || tag === 'th') && +a.rowspan > 1) out.push(`rowspan="${+a.rowspan}"`);
  const open = `<${tag}${out.length ? ' ' + out.join(' ') : ''}`; return VOID.has(tag) ? open + '/>' : `${open}>${kids()}</${tag}>`;
}
const CSS = (vertical) => `${vertical ? 'html { -epub-writing-mode: vertical-rl; -webkit-writing-mode: vertical-rl; writing-mode: vertical-rl; }\n' : ''}body { margin: 0; line-height: 1.8; text-align: justify; }
p { margin: 0; text-indent: 2em; }
h1 { margin: ${vertical ? '0 2em 0 3em' : '3em 0 2em'}; font-size: 1.4em; font-weight: bold; text-align: ${vertical ? 'start' : 'center'}; text-indent: 0; }
h2, h3, h4, h5, h6 { margin: 1.6em 0 .8em; font-size: 1.1em; text-indent: 0; }
.center { margin: 1.2em 0; text-align: center; text-indent: 0; } .right { text-align: right; text-indent: 0; }
blockquote { margin: 1em 0 1em 2em; } blockquote p { text-indent: 0; }
img { max-width: 100%; max-height: 100%; } figure { margin: 1em 0; text-align: center; } figcaption { font-size: .85em; }
table { border-collapse: collapse; } th, td { padding: .3em .6em; border: 1px solid #999; } td p, th p, li p { text-indent: 0; }
.cover { margin: 0; text-align: center; text-indent: 0; } .cover img { max-width: 100%; max-height: 100%; }
.title-page { padding-top: 30%; text-align: center; } .title-page h1 { margin: 0 0 1em; text-align: center; } .title-page p, .refs p { text-indent: 0; }
nav ol { list-style: none; padding-left: 1em; }
`;
const page = (title, body, vertical) => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="zh-Hant" xml:lang="zh-Hant">\n<head>\n<meta charset="UTF-8"/>\n<title>${text(title)}</title>\n<link rel="stylesheet" type="text/css" href="style.css"/>\n</head>\n<body${vertical ? ' class="vrtl"' : ''}>\n${body}\n</body>\n</html>\n`;

export function bookEpub(book, sections, { author = '', cover = null, images = new Map(), vertical = false, now = new Date(), uid } = {}) {
  const title = book.title || '未命名', id = uid || `urn:chizu:${book.id || 'book'}`, files = {}, items = [], used = new Map(), stamp = new Date(now).toISOString().replace(/\.\d+Z$/, 'Z'), lang = 'zh-TW';
  const put = (name, data, mime, more = '') => { files['OEBPS/' + name] = data; items.push({ id: name.replace(/[^\w]/g, '-').replace(/^(\d)/, 'x$1'), name, mime, more }); return items[items.length - 1].id; };
  const image = (src) => { const key = src.replace(/^blob:/, ''), f = images.get(key); if (!f || !EXT[f.mime]) return ''; if (!used.has(key)) { const name = `images/i${used.size + 1}.${EXT[f.mime]}`; used.set(key, name); put(name, f.bytes, f.mime); } return used.get(key); };
  const spine = [], nav = []; put('style.css', CSS(vertical), 'text/css');
  if (cover && EXT[cover.mime]) { const name = `cover.${EXT[cover.mime]}`; put(name, cover.bytes, cover.mime, ' properties="cover-image"'); spine.push(put('cover.xhtml', page('封面', `<section epub:type="cover"><p class="cover"><img src="${name}" alt="${text(title)}"/></p></section>`, vertical), 'application/xhtml+xml')); }
  spine.push(put('title.xhtml', page(title, `<section epub:type="titlepage" class="title-page"><h1>${text(title)}</h1>${author ? `<p>${text(author)}</p>` : ''}</section>`, vertical), 'application/xhtml+xml'));
  sections.forEach((s, i) => {
    const name = `c${String(i + 1).padStart(3, '0')}.xhtml`, ctx = { ids: new Set(), image }, html = blocksToHtml({ blocks: s.blocks.map((b) => (b.type === 'heading' ? { ...b, level: Math.min(6, (b.level || 1) + 1) } : b)) }, { asset: (k) => k }), body = xhtml(parseHtml(html), ctx).trim();
    const type = s.type === 'refs' ? 'bibliography' : s.type === 'volume' ? 'part' : 'chapter', head = s.title ? `<h1>${text(s.title)}</h1>\n` : '';
    spine.push(put(name, page(s.title || title, `<section epub:type="${type}"${s.type === 'refs' ? ' class="refs"' : ''}>\n${head}${body || (head ? '' : '<p></p>')}\n</section>`, vertical), 'application/xhtml+xml')); nav.push({ name, level: s.level, title: s.title || title });
  });
  const tree = []; for (const n of nav) { const last = tree[tree.length - 1]; if (n.level > 0 && last && last.level === 0) last.kids.push(n); else tree.push({ ...n, kids: [] }); }
  const li = (n) => `<li><a href="${n.name}">${text(n.title)}</a>${n.kids?.length ? `<ol>${n.kids.map(li).join('')}</ol>` : ''}</li>`;
  put('nav.xhtml', page('目錄', `<nav epub:type="toc" id="toc"><h1>目錄</h1><ol>${tree.map(li).join('')}</ol></nav>`), 'application/xhtml+xml', ' properties="nav"');
  let order = 0; const point = (n) => { const k = ++order; return `<navPoint id="n${k}" playOrder="${k}"><navLabel><text>${text(n.title)}</text></navLabel><content src="${n.name}"/>${(n.kids || []).map(point).join('')}</navPoint>`; };
  put('toc.ncx', `<?xml version="1.0" encoding="UTF-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${text(id)}"/><meta name="dtb:depth" content="${tree.some((n) => n.kids.length) ? 2 : 1}"/><meta name="dtb:totalPageCount" content="0"/><meta name="dtb:maxPageNumber" content="0"/></head><docTitle><text>${text(title)}</text></docTitle><navMap>${tree.map(point).join('')}</navMap></ncx>`, 'application/x-dtbncx+xml');
  const ncx = items[items.length - 1].id, front = items.find((x) => x.more.includes('cover-image'));
  const opf = `<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${lang}">\n<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n<dc:identifier id="uid">${text(id)}</dc:identifier>\n<dc:title>${text(title)}</dc:title>\n<dc:language>${lang}</dc:language>\n${author ? `<dc:creator>${text(author)}</dc:creator>\n` : ''}${book.line ? `<dc:description>${text(book.line)}</dc:description>\n` : ''}<meta property="dcterms:modified">${stamp}</meta>\n${front ? `<meta name="cover" content="${front.id}"/>\n` : ''}</metadata>\n<manifest>\n${items.map((x) => `<item id="${x.id}" href="${x.name}" media-type="${x.mime}"${x.more}/>`).join('\n')}\n</manifest>\n<spine toc="${ncx}"${vertical ? ' page-progression-direction="rtl"' : ''}>\n${spine.map((s) => `<itemref idref="${s}"/>`).join('\n')}\n</spine>\n</package>\n`;
  const box = '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>\n';
  return zip({ mimetype: { data: 'application/epub+zip', level: 0 }, 'META-INF/container.xml': box, 'OEBPS/content.opf': opf, ...files }, { now });
}
/** 自己先檢查一遍：回傳看得懂的問題清單，空的就是沒問題 */
export function lintEpub(files) {
  const bad = [], names = Object.keys(files), get = (n) => (files[n] == null ? '' : toText(files[n]));
  if (names[0] !== 'mimetype' || get('mimetype') !== 'application/epub+zip') bad.push('mimetype 要是第一個檔案');
  const opf = get('OEBPS/content.opf'), ids = [...opf.matchAll(/<item id="([^"]+)" href="([^"]+)"/g)];
  if (new Set(ids.map((m) => m[1])).size !== ids.length) bad.push('manifest 有重複的 id'); for (const [, , href] of ids) if (!files['OEBPS/' + href]) bad.push('少了檔案 ' + href);
  for (const [, ref] of opf.matchAll(/<itemref idref="([^"]+)"/g)) if (!ids.some((m) => m[1] === ref)) bad.push('spine 指到不存在的 ' + ref);
  for (const n of names.filter((x) => x.startsWith('OEBPS/') && x !== 'OEBPS/content.opf')) if (!ids.some((m) => 'OEBPS/' + m[2] === n)) bad.push('沒有列在 manifest：' + n);
  for (const need of ['dc:identifier', 'dc:title', 'dc:language', 'dcterms:modified', 'properties="nav"']) if (!opf.includes(need)) bad.push('少了 ' + need);
  return bad;
}
