// 匯出與匯入單一筆記。格式的轉換都在 fmt/，這裡負責把附件準備好、檔名取好、打包。
import { store } from '../../core/store.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { download } from '../../core/ui.mjs';
import { fmtDate, today } from '../../core/time.mjs';
import { nameOf, blocksOf, isSealed, noteFrom, putNote, folderPath, homeOf, dayOf } from './data.mjs';
import { homeOfBlock } from './links.mjs';
import { drawAll, dataUrl } from './pictures.mjs';

export const FORMATS = [
  { id: 'md', name: 'Markdown', ext: 'md', icon: 'hash', desc: '別的筆記軟體都打得開' },
  { id: 'pdf', name: 'PDF', ext: 'pdf', icon: 'file-type', desc: '用列印視窗存成 PDF' },
  { id: 'docx', name: 'Word', ext: 'docx', icon: 'file-text', desc: '可以繼續編輯的文件' },
  { id: 'html', name: '網頁', ext: 'html', icon: 'globe', desc: '一個檔案，瀏覽器直接看' },
  { id: 'json', name: 'JSON', ext: 'json', icon: 'braces', desc: '完整的資料，可以再匯回來' }
];
const MIME = { md: 'text/markdown', html: 'text/html', json: 'application/json', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
export const fileNameOf = (s) => (String(s || '').replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || '筆記').replace(/^\.+|\.+$/g, '');

async function full(id) {
  const note = store.peek(id);
  if (!note) throw new Error('找不到這則筆記，可能已經刪掉了。');
  if (isSealed(note)) throw new Error(`「${nameOf(note)}」上了鎖，先打開並拿掉鎖才能匯出。`);
  return { ...note, title: nameOf(note), blocks: await blocksOf(note) };
}
async function filesOf(note) {
  const out = new Map();
  for (const id of blobIdsIn([note.blocks, note.cover])) { const f = await blobs.get(id); if (f) out.set(id, f); }
  return out;
}
const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());
// Word 不收 WebP、SVG 這些圖，先畫成 PNG
async function toPng(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('圖片讀不出來')); i.src = url; });
    const w = img.naturalWidth || 800, h = img.naturalHeight || 600, k = Math.min(1, 2000 / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return new Promise((ok) => c.toBlob(ok, 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}

const helpers = { nameOf: (id) => { const o = store.peek(id); return o ? nameOf(o) : null; }, blockHome: (id) => { const n = homeOfBlock(id); return n ? nameOf(n) : null; } };
async function asMd(note) {
  const { blocksToMd } = await import('../../fmt/md.mjs'), files = await filesOf(note), out = {}, used = new Set(), paths = new Map();
  for (const [id, f] of files) {
    let name = fileNameOf(f.name || id.slice(-8)); if (!/\.\w+$/.test(name)) name += '.' + ((f.mime || '').split('/')[1] || 'bin').replace(/\+.*$/, '');
    while (used.has(name)) name = name.replace(/(\.\w+)$/, '-1$1');
    used.add(name); paths.set(id, '附件/' + name); out['附件/' + name] = await bytesOf(f.blob);
  }
  return { text: blocksToMd(note, { ...helpers, asset: (id) => paths.get(id) || '' }), files: out };
}
async function asHtml(note, opts = {}) {
  const { blocksToHtml } = await import('../../fmt/html.mjs'), urls = new Map(), drawn = await drawAll(note.blocks, { print: opts.print });
  for (const [id, f] of await filesOf(note)) urls.set(id, await dataUrl(f.blob));
  return blocksToHtml(note, { ...helpers, standalone: true, meta: metaOf(note), asset: (id) => urls.get(id) || '', render: (b) => drawn.get(b.id)?.html || null, ...opts });
}
const metaOf = (note) => [fmtDate(dayOf(note), { year: true }), homeOf(note) && folderPath(note.folderId), ...(note.tags || []).map((t) => '#' + t)].filter(Boolean);
async function asDocx(note) {
  const { blocksToDocx, docxImageOk } = await import('../../fmt/docx.mjs'), images = {};
  // 表格、清單裡夾在字中間的圖也要，所以找的是整則筆記用到的檔案，不只圖片區塊
  for (const [id, f] of await filesOf(note)) if (/^image\//.test(f.mime || '')) try { const b = docxImageOk(f.mime) ? f.blob : await toPng(f.blob); images[id] = { bytes: await bytesOf(b), mime: b.type || f.mime }; } catch { /* 這張畫不出來就留文字 */ }
  for (const [id, pic] of await drawAll(note.blocks, { as: 'png' })) images[id] = pic;
  return blocksToDocx(note, { ...helpers, images, author: settings.peek('user.name', '') || undefined });
}
const asJson = (note) => { const { version: _v, ...o } = note; return JSON.stringify({ format: 'chizu-note', v: 1, note: o }, null, 2); };

/** 匯出一則或好幾則。好幾則（或帶附件的 Markdown）會包成一個 zip。回傳檔名 */
export async function exportNotes(ids, format) {
  const notes = []; for (const id of [].concat(ids)) notes.push(await full(id));
  if (format === 'pdf') return printNotes(notes);
  const f = FORMATS.find((x) => x.id === format), files = {}, used = new Set();
  for (const n of notes) {
    let name = fileNameOf(n.title); while (used.has(name)) name += ' 2'; used.add(name);
    const dir = notes.length > 1 && homeOf(n) ? folderPath(n.folderId, '/').split('/').map(fileNameOf).join('/') + '/' : '';
    if (format === 'md') { const r = await asMd(n); files[`${dir}${name}.md`] = r.text; for (const [k, v] of Object.entries(r.files)) files[dir + k] = v; }
    else files[`${dir}${name}.${f.ext}`] = format === 'html' ? await asHtml(n) : format === 'docx' ? await asDocx(n) : asJson(n);
  }
  const [first, ...more] = Object.keys(files);
  if (!more.length) { const name = first.split('/').pop(); download(files[first], name, MIME[format]); return name; }
  const { zip } = await import('../../fmt/zip.mjs'), name = `${notes.length > 1 ? `筆記 ${today()}` : fileNameOf(notes[0].title)}.zip`;
  download(zip(files), name, 'application/zip');
  return name;
}
export async function printNotes(notes) {
  const { printHTML } = await import('../../fmt/print.mjs'), parts = [];
  for (const n of notes) parts.push(await asHtml(n, { standalone: false, print: true }));
  await printHTML(parts.join('<div style="break-before:page"></div>'), notes.length > 1 ? `${notes.length} 則筆記` : notes[0].title);
  return null;
}
export async function markdownOf(id) { const n = await full(id); return (await import('../../fmt/md.mjs')).blocksToMd(n, helpers); }

// ---------- 匯入 ----------
const extOf = (f) => (/\.([a-z0-9]+)$/i.exec(f.name || '')?.[1] || '').toLowerCase();
const MEDIA = [[/^image\//, 'image'], [/^audio\//, 'voice'], [/^video\//, 'video']];
export const ACCEPT = '.md,.markdown,.txt,.html,.htm,.docx,.json,.pdf,image/*,audio/*,video/*';
async function readText(f) { const { toText } = await import('../../fmt/zip.mjs'); return toText(await bytesOf(f)); }
const stem = (f) => (f.name || '').replace(/\.\w+$/, '');
const keep = async (f) => ({ id: await blobs.put(f, { name: f.name }), name: f.name, mime: f.type, size: f.size });
// 一個檔案 → createNote 的欄位
async function readFile(f) {
  const ext = extOf(f), media = MEDIA.find(([re]) => re.test(f.type || ''))?.[1];
  if (media) return { type: media, title: stem(f), files: [await keep(f)] };
  if (['md', 'markdown'].includes(ext)) {
    const { mdToBlocks } = await import('../../fmt/md.mjs'), r = mdToBlocks(await readText(f)), fm = r.frontmatter || {};
    return { title: r.title || stem(f), blocks: r.blocks, tags: [].concat(fm.tags || []).flatMap((t) => String(t).split(/[,，]/)) };
  }
  if (ext === 'txt' || (f.type === 'text/plain' && !ext)) return { title: stem(f), text: await readText(f) };
  if (['html', 'htm'].includes(ext)) { const html = await readText(f), title = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]; return { title: title?.trim() || stem(f), html }; }
  if (ext === 'docx') {
    const { docxToBlocks } = await import('../../fmt/docx.mjs'), r = docxToBlocks(await bytesOf(f));
    for (const im of r.images) await blobs.put(new Blob([im.bytes], { type: im.mime }), { name: im.name, id: im.id });
    return { title: r.title || stem(f), blocks: r.blocks, hints: r.warnings };
  }
  if (ext === 'json') {
    let data; try { data = JSON.parse(await readText(f)); } catch { throw new Error(`「${f.name}」不是完整的 JSON，打不開。`); }
    if (data?.format !== 'chizu-note') throw new Error(`「${f.name}」不是從這裡匯出的筆記。整批資料請到「同步與備份」匯入。`);
    const { id: _i, kind: _k, folderId: _f, deletedAt: _d, createdAt, ...note } = data.note;
    return { ...note, createdAt };
  }
  return { title: stem(f), files: [await keep(f)] };
}
/** 一個檔案一則筆記。讀不了的不會擋住其他的：回傳 { notes, failed:[白話原因], hints:[讀進來了，但有東西留不住] } */
export async function importFiles(files, { folderId = null, tags = [] } = {}) {
  const got = [], failed = [], notes = [], hints = [];
  for (const f of files) try { const { hints: said = [], ...fields } = await readFile(f); got.push(await noteFrom(fields)); hints.push(...said); } catch (e) { failed.push(e?.message || `「${f.name}」讀不出來`); }
  store.tx(got.length > 1 ? `匯入 ${got.length} 個檔案` : '匯入筆記', () => { for (const g of got) notes.push(putNote({ ...g, folderId: g.folderId || folderId, tags: [...new Set([...g.tags, ...tags])] })); });
  return { notes, failed, hints };
}
