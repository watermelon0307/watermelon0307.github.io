// 書架的資料：加書、拆好的章節、讀到哪裡、畫線。
//   book 一本書（PDF 工作室也用同一種）；mark 一處畫線、眉批、書籤或 PDF 批註。
//   拆好的章節放在這台裝置的快取（隨時可以從原檔重做），不進備份。
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { db } from '../../core/db.mjs';
import { settings } from '../../core/settings.mjs';
import { nowISO, today } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { packOk } from './pack.mjs';

export const FORMATS = { epub: 'EPUB', txt: 'TXT', md: 'Markdown', html: '網頁檔', pdf: 'PDF', web: '網頁', note: '筆記' };
export const ACCEPT = '.epub,.txt,.md,.markdown,.html,.htm,.xhtml,.pdf,application/epub+zip,application/pdf,text/plain,text/markdown,text/html';
export const COLORS = [['cheese', '黃'], ['matcha', '綠'], ['sea', '藍'], ['strawberry', '粉'], ['taro', '紫']];
export const STATUS = { want: '想讀', reading: '在讀', done: '讀完' };
const EXT = { epub: 'epub', txt: 'txt', text: 'txt', log: 'txt', md: 'md', markdown: 'md', html: 'html', htm: 'html', xhtml: 'html', pdf: 'pdf' }, MIME = { 'application/epub+zip': 'epub', 'application/pdf': 'pdf', 'text/html': 'html', 'text/markdown': 'md', 'text/plain': 'txt' };
const extOf = (name) => /\.([a-z0-9]+)$/i.exec(name || '')?.[1]?.toLowerCase() || '';
export const formatOf = (f) => EXT[extOf(f.name)] || MIME[(f.type || '').split(';')[0]] || null;
export const bareName = (name) => String(name || '').replace(/\.[^.]+$/, '').trim() || '未命名';
function whyNot(name) {
  const e = extOf(name);
  if (/^(?:mobi|azw3?|kfx|prc)$/.test(e)) return 'Kindle 的格式沒有公開，這裡讀不了。用 Calibre 轉成 EPUB 再加進來。';
  if (/^(?:docx?|rtf|odt|pages)$/.test(e)) return '文件檔請先存成 PDF，或在筆記裡匯入。';
  return '這裡能讀 EPUB、TXT、Markdown、HTML 和 PDF。';
}

// ── 書 ──
export const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d), list = (v) => (Array.isArray(v) ? v : []);
export const bookOf = (id) => { const b = store.get(id); return b?.kind === 'book' && !b.deletedAt ? b : null; };
export const books = () => store.all('book');
export const shelfBooks = () => books().filter((b) => b.onShelf !== false);
export const percent = (b) => Math.round(Math.min(1, Math.max(0, num(b?.pct))) * 100);
export const shelfNames = () => { const n = new Map(); for (const b of shelfBooks()) if (b.shelf) n.set(b.shelf, (n.get(b.shelf) || 0) + 1); return [...n.keys()]; };
export const canOpen = (o) => o && (o.kind === 'book' || o.kind === 'note' || readable(o));
/** 別的模組存下來的網頁、文章：有內文的就能讀，不管它叫什麼 */
export const readable = (o) => !!o && !o.deletedAt && !o.secret && !store.veiled(o) && o.kind !== 'note' && o.kind !== 'book' && !!o.url && (list(o.blocks).length > 0 || String(o.html || o.text || o.content || '').length > 200);

const buildHere = async (blob, format, name) => (await import('./pack.mjs')).makePack(new Uint8Array(await blob.arrayBuffer()), { format, name });
/** 拆書放到背景做；不支援背景工作的瀏覽器就在這裡做 */
export function buildPack(blob, format, name) {
  let w; try { w = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' }); } catch { return buildHere(blob, format, name); }
  return new Promise((ok, no) => {
    const end = () => w.terminate();
    w.onmessage = ({ data }) => { end(); if (data.pack) ok(data.pack); else no(new Error(data.error)); };
    w.onerror = (e) => { e.preventDefault?.(); end(); buildHere(blob, format, name).then(ok, no); };
    w.postMessage({ blob, format, name });
  });
}
const KEY = (id) => 'reader.pack.' + id;
export async function keepPack(id, { cover, ...pack }) { await db.kvSet(KEY(id), pack); const had = await db.kvGet('reader.packs') || []; if (!had.includes(id)) await db.kvSet('reader.packs', [...had, id]); }
export async function packOf(book) {
  const had = await db.kvGet(KEY(book.id)).catch(() => null); if (packOk(had)) return had;
  const blob = await blobs.blob(book.blobId); if (!blob) throw Object.assign(new Error(book.blobId ? '這本書的檔案不在這台裝置上。打開它，再選一次檔案就好。' : '這本書還沒有檔案。打開它，選一個檔案就能讀。'), { code: 'nofile' });
  const pack = await buildPack(blob, book.format, book.fileName || book.title); keepPack(book.id, pack).catch(() => {}); return pack;
}
/** 書刪乾淨了，拆好的章節也一起清掉（在垃圾桶裡的先留著） */
export async function sweepPacks() { const had = await db.kvGet('reader.packs') || [], gone = had.filter((id) => !store.peek(id)); if (gone.length) { await db.kvWrite([['reader.packs', had.filter((id) => !gone.includes(id))]], gone.map(KEY)); } }

async function smallCover(cover) {
  if (!cover) return null; const blob = cover instanceof Blob ? cover : new Blob([cover.bytes], { type: cover.mime });
  try { const img = await createImageBitmap(blob), k = Math.min(1, 480 / img.width), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); img.close?.(); return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', .84)); } catch { return null; }
}
/** PDF：頁數、作者、第一頁的縮圖。有密碼的先收下，打開時再問 */
export async function lookPdf(blob) {
  const { openPdf, paint } = await import('../files/pdf.mjs'); let f;
  try { f = await openPdf(blob); } catch (e) { if (e.code === 'password') return { locked: true, pages: 0 }; throw e; }
  try { const info = await f.doc.getMetadata().catch(() => null), c = document.createElement('canvas'), job = await paint(f.doc, 1, c, 420, 1); await job.done; return { pages: f.pages, author: String(info?.info?.Author || '').slice(0, 80), cover: await new Promise((ok) => c.toBlob(ok, 'image/jpeg', .82)) }; } finally { f.close(); }
}
export async function addBook(file, { onShelf = true, shelf = '', title, tags } = {}) {
  const format = formatOf(file); if (!format) throw new Error(whyNot(file.name)); if (!file.size) throw new Error('這個檔案是空的。');
  const old = store.all('book').find((b) => b.size === file.size && b.fileName === file.name && b.format === format);
  if (old) { if (onShelf && old.onShelf === false) store.update(old.id, { onShelf: true }, { label: '放到書架' }); return { id: old.id, old: true }; }
  let made, pack = null; if (format === 'pdf') made = await lookPdf(file); else { pack = await buildPack(file, format, file.name); made = { cover: pack.cover, author: pack.meta.author || pack.meta.authors?.join('、') || '' }; }
  const meta = pack?.meta || {}, blobId = await blobs.put(file, { name: file.name }), cover = await smallCover(made.cover), poster = cover ? await blobs.put(cover, { name: '封面.jpg' }) : null;
  const b = store.create('book', { title: title || (format === 'epub' || format === 'html' || format === 'md' ? meta.title : '') || bareName(file.name), author: made.author || '', format, blobId, poster, fileName: file.name, size: file.size, lang: meta.language || '', writing: meta.writing || 'horizontal', dir: meta.direction || 'ltr', chars: pack ? pack.chapters.reduce((n, c) => n + c.len, 0) : 0, pages: made.pages || 0, locked: !!made.locked, onShelf, shelf, ...(tags && { tags }) }, { label: '加入一本書' });
  if (pack) await keepPack(b.id, pack); return { id: b.id };
}
export async function addBooks(files, { onStep, ...opts } = {}) {
  const out = { ids: [], same: [], failed: [] }, all = [...files];
  for (const [i, f] of all.entries()) { onStep?.({ i, n: all.length, name: f.name }); try { const r = await addBook(f, opts); (r.old ? out.same : out.ids).push(r.id); } catch (e) { out.failed.push({ name: f.name, why: /[\u4e00-\u9fff]/.test(e?.message) ? e.message : '這個檔案讀不出來，可能壞了。' }); } }
  return out;
}
/** 檔案不在（只同步到資料、或本來就沒有檔案）：選一次檔案接回這一本，畫線和讀到的地方都留著 */
export async function attachFile(id, file) {
  const b = store.peek(id), format = formatOf(file); if (!format) throw new Error(whyNot(file.name)); if (!file.size) throw new Error('這個檔案是空的。');
  if (b.blobId && (format === 'pdf') !== (b.format === 'pdf')) throw new Error(b.format === 'pdf' ? '這一本原本是 PDF，選同一份 PDF 才對得上畫線。' : '這一本原本不是 PDF，選同一本書的檔案才對得上畫線。');
  const pdf = format === 'pdf' && await lookPdf(file), pack = pdf ? null : await buildPack(file, format, file.name), cover = !b.poster && await smallCover(pdf ? pdf.cover : pack.cover), blobId = await blobs.put(file, { name: file.name });
  store.update(id, { blobId, format, fileName: file.name, size: file.size, ...(pdf ? { pages: pdf.pages || b.pages, locked: !!pdf.locked } : { chars: pack.chapters.reduce((n, c) => n + c.len, 0), lang: pack.meta.language || b.lang, writing: pack.meta.writing || 'horizontal', dir: pack.meta.direction || 'ltr' }), ...(!b.author && { author: (pdf ? pdf.author : pack.meta.author) || '' }), ...(cover && { poster: await blobs.put(cover, { name: '封面.jpg' }) }) }, { label: '把檔案接回來' });
  if (pack) await keepPack(id, pack); return format;
}
/** 筆記、存下來的網頁要記得讀到哪、能畫線，就先替它開一筆（不放上書架） */
export function bookFor(ref) {
  const o = store.peek(ref); if (!o || o.deletedAt) return null; if (o.kind === 'book') return o;
  return store.all('book').find((b) => b.refId === ref) || store.create('book', { title: titleOf(o), author: String(o.author || o.byline || ''), format: o.kind === 'note' ? 'note' : 'web', refId: ref, url: o.url || '', onShelf: false }, { undo: false, label: '開始讀' });
}
export function removeBook(b) { return store.remove([b.id, ...marksOf(b.id).map((m) => m.id)], { label: `刪掉《${b.title}》` }); }

/** 記下讀到哪裡。不能復原，也不算「改過這本書」 */
export function savePlace(id, place, pct, more = {}) {
  const b = store.peek(id); if (!b) return; const start = b.status !== 'done' && (b.status !== 'reading' || !b.startedAt);
  store.update(id, { place, pct: Math.min(1, Math.max(0, num(pct))), readAt: nowISO(), ...(start && { status: 'reading', startedAt: b.startedAt || today() }), ...more }, { undo: false, keepTime: true });
}
export const finishBook = (id, review) => store.update(id, { status: 'done', pct: 1, finishedAt: today(), ...(review !== undefined && { review }) }, { label: '讀完了' });

// ── 畫線、眉批、書籤 ──
const spotOf = (m) => (m.page ? [num(m.page), -num(m.top)] : [num(m.c), num(m.from)]);
export const byPlace = (a, b) => { const x = spotOf(a), y = spotOf(b); return x[0] - y[0] || x[1] - y[1] || (a.createdAt < b.createdAt ? -1 : 1); };
export const marksOf = (bookId) => store.where('mark', (m) => m.bookId === bookId).sort(byPlace);
export const isExcerpt = (m) => m.type !== 'bookmark' && !!String(m.text || m.note || '').trim();
export const addMark = (data, label = '畫線') => store.create('mark', { color: settings.peek('reader.color', 'cheese'), ...data }, { label });
export const markHash = (m) => (m.page ? `#/pdf/${m.bookId}?page=${m.page}&mark=${m.id}` : `#/reader/${m.bookId}?mark=${m.id}`);
export const markPlace = (m) => (m.page ? `第 ${m.page} 頁` : m.where || '內文');
/** 存下來的位置和現在的章節對不上時（換過檔案、重新分章），用原句找回來 */
export function anchorOf(m, pack, textAt) {
  const last = pack.chapters.length - 1, c = Math.min(num(m.c), last), find = (i) => { const k = textAt(i).indexOf(m.text); return k < 0 ? null : { c: i, from: k, to: k + m.text.length }; };
  if (!m.text) return { c, from: num(m.from), to: num(m.to) }; if (textAt(c).slice(m.from, m.to) === m.text) return { c, from: m.from, to: m.to };
  const near = find(c); if (near) return near; for (let i = 0; i <= last; i++) { const f = i !== c && find(i); if (f) return f; } return null;
}

// ── 閱讀設定 ──
export const LOOK = { mode: 'page', size: 19, line: 1.85, gap: .5, margin: 'm', font: 'serif', paper: 'auto', dim: 0, spread: 'auto', indent: false, justify: true, awake: true };
export const lookOf = (b) => ({ ...LOOK, ...settings.get('reader.look', {}), ...(b?.look || {}) });
export const setLook = (patch) => settings.set('reader.look', (v = {}) => ({ ...v, ...patch }));
// 一分鐘讀幾個字：先用一般人的速度，讀過之後慢慢換成自己的
export const speedOf = (b) => { const cjk = !/^(?:en|fr|de|es|it|pt|nl|ru|vi|id)/.test(b?.lang || ''), key = cjk ? 'cjk' : 'latin'; return { key, cpm: num(settings.peek('reader.speed', {})[key], cjk ? 380 : 1150) || 380 }; };
export function learnSpeed(b, chars, seconds) { const { key, cpm } = speedOf(b), now = (chars / seconds) * 60; if (seconds < 8 || seconds > 240 || chars < 60 || now < cpm / 5 || now > cpm * 5) return; settings.set('reader.speed', (v = {}) => ({ ...v, [key]: Math.round(cpm * .92 + now * .08) })); }
export const minutesFor = (b, chars) => chars / speedOf(b).cpm;
