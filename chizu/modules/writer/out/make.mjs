// 匯出：把整本（或其中一章）做成檔案。畫面上的匯出和芝芝的工具都走這裡。
import { blobs } from '../../../core/blobs.mjs';
import { partsOf, bookName } from '../data.mjs';
import { sectionsOf, joined, fileName } from './sections.mjs';

export const FORMATS = [
  { id: 'docx', name: 'Word', icon: 'file-text', sub: '可以繼續改', ext: 'docx' }, { id: 'pdf', name: 'PDF', icon: 'printer', sub: '印出來或存檔', ext: 'pdf' }, { id: 'epub', name: 'EPUB', icon: 'book-open', sub: '電子書', ext: 'epub' },
  { id: 'txt', name: '純文字', icon: 'text-align-start', sub: '貼到哪裡都行', ext: 'txt' }, { id: 'md', name: 'Markdown', icon: 'hash', sub: '其他筆記軟體', ext: 'md' }, { id: 'fountain', name: 'Fountain', icon: 'clapperboard', sub: '編劇軟體', ext: 'fountain', form: 'script' },
  { id: 'html', name: '網頁', icon: 'globe', sub: '一個檔案', ext: 'html', form: 'article' }, { id: 'json', name: '完整備份', icon: 'archive', sub: '可以再匯進來', ext: 'json' }
];
export const formatsFor = (book) => FORMATS.filter((f) => (!f.form || f.form === book.form) && !(f.id === 'fountain' && book.style === 'short'));
const MIME = { docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', epub: 'application/epub+zip', txt: 'text/plain;charset=utf-8', md: 'text/markdown;charset=utf-8', fountain: 'text/plain;charset=utf-8', html: 'text/html;charset=utf-8', json: 'application/json' };
const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer()), dataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('圖片讀不出來')); r.readAsDataURL(blob); });
const pictures = (sections, book) => [...new Set([book.cover, ...sections.flatMap((s) => s.blocks.flatMap((b) => [b.blobId, ...(b.items || []).map((x) => x.blobId)]))].filter(Boolean))];
// Word 和電子書閱讀器不一定認得 WebP，先轉成 PNG
async function plainImage(f) {
  if (/image\/(?:png|jpe?g|gif)/.test(f.mime)) return { bytes: await bytesOf(f.blob), mime: f.mime.replace('jpg', 'jpeg') }; const url = URL.createObjectURL(f.blob);
  try { const img = new Image(); img.src = url; await img.decode(); const c = document.createElement('canvas'), k = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight)); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return { bytes: await bytesOf(await new Promise((ok) => c.toBlob(ok, 'image/png'))), mime: 'image/png' }; } finally { URL.revokeObjectURL(url); }
}
/** 圖片先讀好：按「存成 PDF」的當下就要叫出列印視窗，不能再等 */
export async function loadPictures(book, sections) { const files = new Map(), urls = new Map(); for (const id of pictures(sections, book)) { const f = await blobs.get(id).catch(() => null); if (!f || !/^image\//.test(f.mime || f.blob?.type || '')) continue; try { files.set(id, await plainImage({ ...f, mime: f.mime || f.blob.type })); urls.set(id, await dataUrl(f.blob)); } catch { /* 這張讀不出來就略過 */ } } return { files, urls }; }

export const defaultsFor = (book) => ({ cover: book.form !== 'article', contents: true, breaks: book.form !== 'article', indent: book.form === 'novel', vertical: book.form === 'novel' && !!book.vertical, layout: 'tw', way: book.form === 'novel' ? 'paper' : 'web', chars: 500, numbered: true, author: book.author || '' });
export const partsFor = (book, partId, opt) => sectionsOf(book, partsOf(book.id), { only: partId ? new Set([partId]) : null, layout: opt.layout, numbered: opt.numbered });
/** → { data, name, mime }。PDF 不在這裡（要在按下去的當下叫列印視窗，見 sheet.mjs） */
export async function makeFile(book, format, { partId, pics, ...o } = {}) {
  const opt = { ...defaultsFor(book), ...o }, sections = partsFor(book, partId, opt), title = bookName(book), named = { ...book, title }, name = fileName(partId && sections[0]?.title ? `${title} ${sections[0].title}` : title) + '.' + (FORMATS.find((f) => f.id === format)?.ext || format), pic = pics || (['docx', 'epub', 'html'].includes(format) ? await loadPictures(book, sections) : null); let data;
  if (!sections.some((s) => s.blocks.some((b) => (b.content || '').trim() || b.blobId || b.rows)) && format !== 'json') throw new Error('還沒有內容可以匯出。');
  if (format === 'docx') { const { bookDocx } = await import('./docx.mjs'); data = bookDocx(named, sections, { ...opt, ...opt.sheet, images: Object.fromEntries(pic.files) }); }
  else if (format === 'epub') { const { bookEpub } = await import('./epub.mjs'); data = bookEpub(named, sections, { author: opt.author, vertical: opt.vertical, cover: pic.files.get(book.cover) || await paintCover(named), images: pic.files }); }
  else if (format === 'txt') { const { toPlain, cutPosts, WAYS } = await import('./text.mjs'), way = WAYS.find((w) => w.id === opt.way) || WAYS[0], t = toPlain(sections, way.opts); data = way.opts.cut ? cutPosts(t, opt.chars || way.opts.cut).join('\n\n──────\n\n') : t; }
  else if (format === 'md') { const { blocksToMd } = await import('../../../fmt/md.mjs'); data = blocksToMd({ title, blocks: joined(sections) }); }
  else if (format === 'html') { const { blocksToHtml } = await import('../../../fmt/html.mjs'); data = blocksToHtml({ title, blocks: joined(sections) }, { standalone: true, toc: opt.contents, asset: (id) => pic.urls.get(id) || '' }); }
  else if (format === 'fountain') { const [{ toFountain }, { flat }, { partName }] = await Promise.all([import('../script/fountain.mjs'), import('../tree.mjs'), import('../data.mjs')]), all = partsOf(book.id); data = toFountain({ title, author: opt.author, parts: flat(all).map((r) => r.part).filter((p) => !partId || p.id === partId).map((p) => ({ title: partName(book, p, all), blocks: p.blocks })) }); }
  else if (format === 'json') { const { flat, childrenOf } = await import('../tree.mjs'), all = partsOf(book.id), pack = (p) => { const { id: _i, bookId: _b, parentId: _p, kind: _k, version: _v, syncStatus: _s, ...rest } = p, kids = childrenOf(all, p.id).map(pack); return kids.length ? { ...rest, kids } : rest; }; data = JSON.stringify({ format: 'chizu-book', v: 1, book: { ...book, kind: undefined, id: undefined, version: undefined }, parts: flat(all).filter((r) => !r.depth).map((r) => pack(r.part)) }, null, 1); }
  else throw new Error('不認得這種格式。');
  return { data, name, mime: MIME[format] };
}
/** 沒有封面圖就畫一張素的：書名、作者 */
export async function paintCover(book) {
  if (typeof document === 'undefined') return null; const c = document.createElement('canvas'), g = c.getContext('2d'), W = 1200, H = 1800; c.width = W; c.height = H; const root = getComputedStyle(document.documentElement), tone = book.color || 'taro', ink = '#2b2622';
  g.fillStyle = '#faf7f2'; g.fillRect(0, 0, W, H); g.fillStyle = root.getPropertyValue(`--${tone}`).trim() || '#b9a7d6'; g.fillRect(0, 0, 36, H); g.fillStyle = ink; const font = "'Songti TC','Noto Serif TC','Noto Serif CJK TC',serif", chars = [...book.title], size = Math.min(150, Math.floor(1250 / Math.max(6, Math.min(chars.length, 12)))), rows = Math.floor(1250 / (size * 1.18)); g.font = `600 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (book.vertical || !/[a-z]{4}/i.test(book.title)) chars.forEach((ch, i) => g.fillText(ch, W - 260 - Math.floor(i / rows) * size * 1.4, 260 + (i % rows) * size * 1.18)); else { let line = '', y = 620; for (const w of book.title.split(/\s+/)) { if (g.measureText(line + ' ' + w).width > W - 240) { g.fillText(line, W / 2, y); y += size * 1.3; line = w; } else line = line ? line + ' ' + w : w; } g.fillText(line, W / 2, y); }
  if (book.author) { g.font = `400 52px ${font}`; g.textAlign = 'left'; g.fillText(book.author, 150, H - 190); } const blob = await new Promise((ok) => c.toBlob(ok, 'image/png')); return blob ? { bytes: await bytesOf(blob), mime: 'image/png' } : null;
}
