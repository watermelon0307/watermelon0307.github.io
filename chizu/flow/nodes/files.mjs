// 檔案：讀出文字、列出檔案、存成新檔案。檔案本體在 core/blobs.mjs，流程裡只傳 { id, name, mime, size }。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, dateOf } from '../../core/time.mjs';
import { defineNode } from '../registry.mjs';
import { fileRow, kindOfFile, FILE_KIND } from './shape.mjs';
import { FILE_TYPES } from './triggers.mjs';
import { bullets, clampNum, clip, show, fail, sizeText, toText, hasVar, asList, num, inputText } from './util.mjs';

export const FILE = { id: 'blob_sample', name: '企劃書.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 482113 };
const box = () => import('../../core/blobs.mjs').then((m) => m.blobs);

// ---------- 找到那個檔案 ----------
// 接受檔案編號、{ id }、媒體物件（圖片、錄音卡）、清單的第一個、data: 開頭的內容；找不到就說清楚
export async function fileOf(v, label = '檔案') {
  const x = Array.isArray(v) ? v[0] : v; if (x === null || x === undefined || x === '') throw fail(`還沒選${label}。`); if (x instanceof Blob) return { id: null, name: x.name || label, mime: x.type, size: x.size, blob: x };
  const blobs = await box(), text = typeof x === 'string' ? x.trim() : '';
  if (/^data:/.test(text)) { const m = /^data:([^;,]*)(;base64)?,/.exec(text), raw = m?.[2] ? Uint8Array.from(atob(text.slice(m[0].length)), (c) => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(text.slice(m ? m[0].length : 5))), blob = new Blob([raw], { type: m?.[1] || 'text/plain' }); return { id: null, name: label, mime: blob.type, size: blob.size, blob }; }
  const id = typeof x === 'object' ? x.blobId || x.fileId || x.id : text, own = store.peek(id), b = await blobs.get(own?.blobId || id) || (text && (await blobs.all()).filter((r) => r.name === text).sort((a, c) => (a.at < c.at ? 1 : -1))[0]);
  if (own && !own.blobId && !b) { const { blobIdsIn } = await import('../../core/blobs.mjs'), first = [...blobIdsIn(own)][0]; if (first) return fileOf(first, label); throw fail(`「${clip(titleOf(own), 20)}」裡面沒有檔案。`, 'notfound'); }
  if (!b?.blob) throw fail(`找不到這個檔案${typeof x === 'object' && x.name ? `「${clip(x.name, 24)}」` : ''}，可能已經刪掉，或存在另一台裝置上。`, 'notfound'); return { ...fileRow(b), blob: b.blob };
}
/** 存成新檔案，回傳流程裡用的樣子 */
export async function saveFile(blob, name) { const blobs = await box(), id = await blobs.put(blob, { name }); return { id, name, mime: blob.type || 'application/octet-stream', kind: kindOfFile(blob.type, name), size: blob.size }; }
// 撤銷：只刪這一步存出來、而且還沒被別的地方用到的
export async function dropFiles(files) { const { blobs, blobIdsIn } = await import('../../core/blobs.mjs'), used = new Set(); for (const o of store.everything()) for (const id of blobIdsIn(o)) used.add(id); const ids = asList(files).map((f) => f?.id).filter((id) => id && !used.has(id)); if (ids.length) await blobs.remove(ids); return ids.length; }
export const baseName = (name) => String(name || '').replace(/\.[^.]{1,8}$/, '') || '未命名';

// ---------- 讀出文字 ----------
const bytesOf = async (b) => new Uint8Array(await b.arrayBuffer());
const mdOf = async (blocks) => (await import('../../fmt/md.mjs')).blocksToMd({ blocks }).trim();
const READ = {
  docx: async (b) => mdOf((await import('../../fmt/docx.mjs')).docxToBlocks(await bytesOf(b)).blocks),
  html: async (b) => mdOf((await import('../../fmt/html.mjs')).htmlToBlocks(await plain(b)).blocks || []),
  epub: async (b) => { const e = (await import('../../fmt/epub.mjs')).readEpub(await bytesOf(b)); return e.chapters.map((c) => `## ${c.title}\n\n${c.text}`).join('\n\n'); },
  xlsx: async (b) => { const [{ fromXLSX }, { Book }, { toCSV }] = await Promise.all([import('../../calc/xlsx.mjs'), import('../../calc/book.mjs'), import('../../calc/csv.mjs')]), k = new Book(fromXLSX(await bytesOf(b))); return k.sheets.map((s) => (k.sheets.length > 1 ? `# ${s.name}\n` : '') + toCSV(s, { bom: false, newline: '\n' })).join('\n').trim(); }
};
const plain = async (b) => (await import('../../fmt/zip.mjs')).toText(await bytesOf(b)).replace(/^\uFEFF/, '');
const TEXT = /^(txt|md|markdown|csv|tsv|json|jsonl|ya?ml|xml|log|ini|toml|srt|vtt|ics|vcf|js|mjs|ts|tsx|jsx|css|py|rb|go|rs|java|kt|swift|c|h|cpp|cs|php|sh|sql|tex|rtf|svg)$/;
export const TEXT_MAX = 200000;
export async function fileText(f) {
  const e = /\.([a-z0-9]+)$/i.exec(f.name)?.[1]?.toLowerCase() || '', kind = kindOfFile(f.mime, f.name), read = READ[{ htm: 'html', xhtml: 'html' }[e] || e] || (/html/.test(f.mime) ? READ.html : /wordprocessingml/.test(f.mime) ? READ.docx : /spreadsheetml/.test(f.mime) ? READ.xlsx : /epub/.test(f.mime) ? READ.epub : null);
  if (read) return read(f.blob); if (TEXT.test(e) || /^text\/|json|xml/.test(f.mime)) return plain(f.blob);
  const how = { image: '圖片裡沒有文字可以直接拿。想知道圖片內容，請用「看圖說明」。', audio: '這是錄音。想變成文字，請用「錄音轉文字」。', video: '這是影片。請先用「處理影片」取出聲音，再轉成文字。', pdf: '這裡還讀不出 PDF 的文字。可以先把 PDF 另存成文字檔或 Word 檔再放進來。' }[kind]; throw fail(how || `讀不出「${clip(f.name, 24)}」的文字，支援的有文字檔、Markdown、CSV、JSON、網頁、Word、Excel、EPUB。`, 'unsupported');
}
const nameSummary = (v, empty) => (hasVar(v) ? '前面的檔案' : v && typeof v === 'object' ? clip(v.name || '檔案', 22) : v ? clip(store.peek(v)?.title || '選好的檔案', 22) : empty);
defineNode({
  type: 'file.read', name: '讀取檔案文字', desc: '從文件、表格或電子書拿出文字', icon: 'file-text', group: 'data', keywords: 'word excel csv 文字檔 epub 內容 開啟',
  fields: [{ id: 'fileId', label: '檔案', type: 'file', required: true, vars: true, hint: '文字檔、Markdown、CSV、JSON、網頁、Word、Excel、EPUB。' }],
  outputs: [{ id: 'text', name: '內容', type: 'longtext', sample: '企劃目標：做出一個可以走動的小鎮。' }, { id: 'name', name: '檔名', type: 'text', sample: FILE.name }, { id: 'size', name: '大小（位元組）', type: 'number', sample: FILE.size }, { id: 'file', name: '檔案', type: 'file', sample: FILE }],
  perm: 'files.read', summary: (p) => nameSummary(p.fileId, '還沒選檔案'),
  run: async ({ params: p, log }) => { const { blob, ...f } = await fileOf(p.fileId), full = (await fileText({ ...f, blob })).trim(), cut = full.length > TEXT_MAX; if (cut) log?.(`內容有 ${Math.round(full.length / 10000)} 萬字，只留前面 ${TEXT_MAX / 10000} 萬字`, 'warn'); return { text: cut ? full.slice(0, TEXT_MAX) + '\n…（太長，後面省略）' : full, name: f.name, size: f.size, file: f }; }
});
defineNode({
  type: 'file.list', name: '列出檔案', desc: '用檔名、種類或最近幾天找', icon: 'folder-open', group: 'data', keywords: '檔案 圖片 附件 搜尋 清單',
  fields: [{ id: 'query', label: '檔名有這些字', type: 'text', vars: true }, { id: 'types', label: '種類', type: 'multi', default: [], options: FILE_TYPES, hint: '不選就是全部。' }, { id: 'days', label: '最近幾天', type: 'number', min: 1, max: 3650, placeholder: '不限' }, { id: 'limit', label: '最多幾個', type: 'number', default: 50, min: 1, max: 500, advanced: true }],
  outputs: [{ id: 'files', name: '檔案清單', type: 'list', sample: [{ title: FILE.name, ...FILE, kind: 'doc' }] }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '有 1 個檔案\n- 企劃書.docx（文件・471 KB）' }, { id: 'count', name: '幾個', type: 'number', sample: 1 }],
  perm: 'files.read', summary: (p) => [p.query && `「${show(p.query)}」`, p.types?.length && p.types.map((t) => FILE_KIND[t]).filter(Boolean).join('、'), p.days && `最近 ${show(p.days)} 天`].filter(Boolean).join('・') || '全部檔案',
  run: async ({ params: p }) => {
    const q = String(p.query || '').trim().toLowerCase(), types = asList(p.types), since = num(p.days) > 0 ? addDays(today(), 1 - num(p.days)) : null, all = (await (await box()).all()).map(fileRow).filter((f) => (!q || f.name.toLowerCase().includes(q)) && (!types.length || types.includes(f.kind)) && (!since || (f.at && dateOf(f.at) >= since))).sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))), files = all.slice(0, clampNum(p.limit, 50, 1, 500)).map((f) => ({ title: f.name, ...f }));
    return { files, count: all.length, text: all.length ? `有 ${all.length} 個檔案，共 ${sizeText(all.reduce((s, f) => s + f.size, 0))}\n${bullets(files.map((f) => `${f.name}（${FILE_KIND[f.kind]}・${sizeText(f.size)}）`))}` : '沒有符合的檔案。' };
  }
});

// ---------- 存檔 ----------
const EXT = { md: 'text/markdown', txt: 'text/plain', csv: 'text/csv', json: 'application/json', html: 'text/html', xml: 'application/xml', ics: 'text/calendar', svg: 'image/svg+xml', yaml: 'text/yaml', yml: 'text/yaml' };
const safeName = (s) => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/^\.+/, '').trim().slice(0, 120);
defineNode({
  type: 'file.write', name: '存成檔案', desc: '把結果存成檔案，也可以直接下載', icon: 'file-down', group: 'action', keywords: '匯出 下載 儲存 markdown csv 文字檔',
  fields: [{ id: 'name', label: '檔名', type: 'text', required: true, vars: true, placeholder: '晨間簡報-{{current_date}}.md', hint: '結尾寫 .md、.txt、.csv、.json 就會存成那一種。' }, { id: 'content', label: '內容', type: 'longtext', vars: true, hint: '不填就用前一步的結果。' }, { id: 'to', label: '存到', type: 'select', default: 'files', options: [{ v: 'files', label: '芝芝的檔案' }, { v: 'download', label: '下載到這台裝置' }] }],
  outputs: [{ id: 'file', name: '檔案', type: 'file', sample: { id: 'blob_sample', name: '晨間簡報-2026-12-24.md', mime: 'text/markdown', size: 1204 } }, { id: 'name', name: '檔名', type: 'text', sample: '晨間簡報-2026-12-24.md' }],
  perm: 'files.write', level: 'create', summary: (p) => (p.name ? clip(show(p.name), 24) : '還沒填檔名') + (p.to === 'download' ? '・下載' : ''),
  preview: async (ctx) => { const { name, blob } = await makeFile(ctx); return `會${ctx.params.to === 'download' ? '下載' : '存一個檔案'}「${name}」，大約 ${sizeText(blob.size)}。`; },
  run: async (ctx) => {
    const { name, blob } = await makeFile(ctx), file = ctx.params.to === 'download' ? { id: null, name, mime: blob.type, size: blob.size } : await saveFile(blob, name);
    if (ctx.params.to === 'download') { const { download } = await import('../../core/ui/hooks.mjs'); download(blob, name, blob.type); } return { file, name };
  },
  undo: async (out) => dropFiles([out?.file])
});
async function makeFile(ctx) {
  const p = ctx.params, own = p.content; let name = safeName(toText(p.name)); if (!name) throw fail('還沒填檔名。'); let body = own; const empty = own === undefined || own === null || own === ''; if (empty) body = inputText(ctx, '', { rich: true }); if (!String(toText(body) ?? '').trim()) throw fail('沒有內容可以存。請填「內容」，或把有結果的步驟接在前面。');
  let ext = /\.([a-z0-9]{1,8})$/i.exec(name)?.[1]?.toLowerCase(); if (!ext) { ext = typeof body === 'string' ? 'md' : 'json'; name += '.' + ext; }
  if (typeof body !== 'string') { const list = asList(body); body = ext === 'json' ? JSON.stringify(body, null, 2) : ext === 'csv' && list.length ? (await import('../../calc/data.mjs')).jsonToCsv(list.map((x) => (x && typeof x === 'object' ? x : { 內容: x })), { guard: true }) : toText(body); }
  if (ext === 'csv') body = '\ufeff' + body.replace(/^\ufeff/, '');                    // Excel 看到這個記號才會用正確的編碼打開中文
  return { name, blob: new Blob([body], { type: (EXT[ext] || 'text/plain') + (/^text|json|xml/.test(EXT[ext] || 'text') ? ';charset=utf-8' : '') }) };
}
