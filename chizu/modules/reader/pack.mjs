// 書 → 一章一章的 HTML（純函式，背景工作和 Node 都能跑）。
//   makePack(位元組, { format:'epub'|'txt'|'md'|'html', name }) → { v, meta, toc:[{ title, depth, c, anchor }], chapters:[{ id, title, len, html }], images:{ 編號:{ path, mime, w, h } }, cover, how }
//   textOf(html) 這一章的純文字：和畫面上的文字節點一個字一個字對得起來（不含注音），畫線的位置就用它算
const VERSION = 3, LONG = 60000, PART = 20000;
const BLOCK_END = /<\/(?:p|h[1-6]|div|li|blockquote|tr|figcaption|dd|dt|pre|section)>(?!\n)/g;
const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };

const decode = (s) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (all, hex, dec, name) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(+dec) : ENTITY[name] ?? all));
export const textOf = (html) => decode(html.replace(/<(rt|rp)\b[^>]*>[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, ''));
export const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// 段落之間補一個換行：畫面上看不出來，但切句子、搜尋時兩段才不會黏在一起
const withBreaks = (html) => html.replace(/<br\s*\/?>(?!\n)/g, '<br>\n').replace(BLOCK_END, '$&\n');

/** 一章太長就從段落之間切開；外層的標籤在每一段都補齊，不會切出壞掉的 HTML */
export function cutLong(html, part = PART) {
  const out = [], open = [], tag = /<(\/?)([a-z][a-z0-9-]*)\b[^>]*?(\/?)>/gi;
  const VOID = /^(?:br|hr|img|wbr|col|source|track|input)$/, BLOCK = /^(?:p|h[1-6]|div|li|blockquote|figure|table|pre|hr|section)$/;
  let from = 0, size = 0, last = 0, head = '';
  for (const m of html.matchAll(tag)) {
    const name = m[2].toLowerCase(), end = m.index + m[0].length;
    size += m.index - last; last = end;
    if (m[1]) { const i = open.map((x) => x.name).lastIndexOf(name); if (i >= 0) open.length = i; } else if (!m[3] && !VOID.test(name)) open.push({ name, raw: m[0] });
    const inTable = open.some((x) => /^(?:table|ruby|pre)$/.test(x.name));
    if (size < part || inTable || !BLOCK.test(name) || (!m[1] && name !== 'hr')) continue;
    out.push(head + html.slice(from, end) + open.map((x) => `</${x.name}>`).reverse().join(''));
    head = open.map((x) => x.raw).join(''); from = end; size = 0;
  }
  const rest = head + html.slice(from) ; if (textOf(rest).trim() || /<img/.test(rest) || !out.length) out.push(rest);
  return out;
}

/** 整篇 HTML 照大標題分章 */
export function splitByHeading(html, title) {
  const at = [...html.matchAll(/<h([12])\b[^>]*>([\s\S]*?)<\/h\1>/g)], heads = at.filter((m) => textOf(m[2]).trim());
  if (heads.length < 2) return [{ id: 'c1', title: title || '全文', html }];
  const top = Math.min(...heads.map((m) => +m[1])), many = heads.filter((m) => +m[1] === top).length > 1, use = many ? heads.filter((m) => +m[1] === top) : heads, out = [];
  const lead = html.slice(0, use[0].index); if (textOf(lead).trim()) out.push({ id: 'c0', title: title || '開頭', html: lead });
  use.forEach((m, i) => out.push({ id: 'c' + (i + 1), title: textOf(m[2]).trim(), html: html.slice(m.index, use[i + 1]?.index) }));
  return out;
}

/** 文章、筆記、Markdown：短的整篇連著讀，標題只當目錄；一節一頁會空掉一大片。長的才照標題分章 */
function article(html, title) {
  if (textOf(html).length > 12000) return { chapters: splitByHeading(html, title) }; let n = 0; const toc = [], body = html.replace(/<h([1-3])\b([^>]*)>([\s\S]*?)<\/h\1>/g, (all, d, attr, inner) => { const t = textOf(inner).trim(); if (!t) return all; const id = 'h' + ++n; toc.push({ title: t, depth: +d - 1, chapter: 'c1', anchor: id }); return `<h${d}${attr.replace(/\sid="[^"]*"/, '')} id="${id}">${inner}</h${d}>`; }), top = Math.min(...toc.map((t) => t.depth));
  return { chapters: [{ id: 'c1', title: title || '全文', html: body }], toc: toc.length > 1 ? toc.map((t) => ({ ...t, depth: t.depth - top })) : undefined };
}

/** 分好章之後的共同收尾：切長章、算字數、把目錄對到章的順序 */
export function finish({ meta = {}, toc, chapters, images = [], how = '' }) {
  const list = [], first = new Map();
  for (const c of chapters) {
    const html = withBreaks(c.html || ''), text = textOf(html), parts = text.length > LONG ? cutLong(html) : [html]; first.set(c.id, list.length);
    parts.forEach((h, k) => list.push({ id: k ? `${c.id}~${k + 1}` : c.id, title: (c.title || '').trim() + (parts.length > 1 ? `（${k + 1}）` : ''), len: parts.length > 1 ? textOf(h).length : text.length, html: h }));
  }
  const place = (id, anchor) => { const i = first.get(id); if (i === undefined) return -1; if (anchor) for (let k = i; k < list.length && (k === i || list[k].id.startsWith(id + '~')); k++) if (list[k].html.includes(`id="${anchor}"`)) return k; return i; };
  const map = (toc || []).map((t) => ({ title: String(t.title || '').trim(), depth: t.depth || 0, c: place(t.chapter, t.anchor), anchor: t.anchor || '' })).filter((t) => t.c >= 0 && t.title);
  return { v: VERSION, meta, toc: map.length ? map : list.map((c, i) => ({ title: c.title, depth: 0, c: i, anchor: '' })), chapters: list, images: Object.fromEntries(images.map((i) => [i.id, { path: i.path, mime: i.mime, w: i.w || 0, h: i.h || 0 }])), how };
}

const bare = (name) => String(name || '').replace(/\.[^.]+$/, '').replace(/_+/g, ' ').trim();
async function fromEpub(bytes) {
  const { readEpub } = await import('../../fmt/epub.mjs'), b = readEpub(bytes), cover = b.images.find((i) => i.id === b.meta.cover);
  return { ...finish({ meta: { ...b.meta, cover: undefined }, toc: b.toc, chapters: b.chapters, images: b.images }), cover: cover ? { bytes: cover.bytes, mime: cover.mime } : null };
}
async function fromTxt(bytes, name) {
  const { txtToChapters } = await import('../../fmt/txt.mjs'), b = txtToChapters(bytes, { name }), [first, next] = b.chapters;
  if (next && first.title === '開頭' && first.text.length < 80) { next.html = first.html + next.html; b.chapters.shift(); b.toc = b.toc.filter((t) => t.chapter !== first.id); }      // 只有書名和作者的那幾行，不必自己佔一章
  return finish({ meta: { ...b.meta, title: b.meta.title || bare(name) }, toc: b.toc, chapters: b.chapters, how: b.how });
}
async function fromMd(bytes, name) {
  const [{ toText }, { mdToBlocks }, { blocksToHtml }] = await Promise.all([import('../../fmt/zip.mjs'), import('../../fmt/md.mjs'), import('../../fmt/html.mjs')]);
  const m = mdToBlocks(toText(bytes)), title = m.title || m.frontmatter?.title || bare(name);
  return finish({ meta: { title, author: String(m.frontmatter?.author || '') }, ...article((m.title && !m.frontmatter?.title ? `<h1>${escapeHtml(m.title)}</h1>` : '') + blocksToHtml({ title: '', blocks: m.blocks }), title) });
}
async function fromHtml(bytes, name) {
  const [{ toText }, { extractArticle }, { blocksToHtml, sanitize }] = await Promise.all([import('../../fmt/zip.mjs'), import('../../fmt/readable.mjs'), import('../../fmt/html.mjs')]);
  const raw = toText(bytes), a = extractArticle(raw, ''), title = a.title || bare(name), body = a.text?.length > 200 ? blocksToHtml({ title: '', blocks: a.blocks }) : sanitize(raw);
  return finish({ meta: { title, author: a.byline || '', language: a.lang || '' }, ...article(body, title) });
}
/** 已經是區塊的內容（筆記、存下來的網頁） */
export async function packBlocks({ title = '', author = '', blocks = [], html, text, asset }) {
  let body = html; if (!body && blocks.length) body = (await import('../../fmt/html.mjs')).blocksToHtml({ title: '', blocks }, asset ? { asset } : {}); if (!body) body = String(text || '').split(/\n+/).filter((l) => l.trim()).map((l) => `<p>${escapeHtml(l.trim())}</p>`).join('');
  else if (html) body = (await import('../../fmt/html.mjs')).sanitize(html);
  return finish({ meta: { title, author }, ...article(body, title) });
}

export async function makePack(bytes, { format, name = '' } = {}) {
  const read = { epub: fromEpub, txt: fromTxt, md: fromMd, html: fromHtml }[format]; if (!read) throw new Error('這種檔案還不能在這裡讀。');
  const p = await read(bytes, name); if (!p.chapters.some((c) => c.len || /<img/.test(c.html))) throw new Error('這個檔案裡沒有可以讀的內容。');
  return p;
}
export const packOk = (p) => p?.v === VERSION && Array.isArray(p.chapters);
