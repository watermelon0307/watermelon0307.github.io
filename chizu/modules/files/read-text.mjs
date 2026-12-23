// 從檔案拿出文字：給全文搜尋和整理時判斷內容用。只留前面一段，夠找就好。
import { extFor } from './types.mjs';
import { readAt } from './bits.mjs';

const MAX = 40000, bytes = async (b) => new Uint8Array(await b.arrayBuffer()), squeeze = (s) => String(s || '').replace(/[ \t\u3000]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim().slice(0, MAX);
const strip = (html) => html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
export async function plainText(blob, max = 400000) { const { toText } = await import('../../fmt/zip.mjs'); return toText(await readAt(blob, 0, max)); }
export async function sheetsOf(blob, ext) {
  const { Book, fromCSV, fromXLSX } = await import('../../calc/sheet.mjs'), got = ext === 'xlsx' ? await fromXLSX(await bytes(blob)) : fromCSV(await readAt(blob, 0, 4e6)); return new Book(got, { now: new Date() });
}
export async function slidesOf(blob) {
  const { openZip, takeOut } = await import('./zipread.mjs'), list = (await openZip(blob)).filter((e) => /^ppt\/slides\/slide\d+\.xml$/.test(e.name)).sort((a, b) => parseInt(a.name.match(/\d+/)[0], 10) - parseInt(b.name.match(/\d+/)[0], 10)), out = [];
  for (const e of list) { const xml = await (await takeOut(blob, e)).text(); out.push([...xml.matchAll(/<a:p\b[\s\S]*?<\/a:p>/g)].map(([p]) => strip([...p.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)].map((m) => m[1]).join(''))).filter((t) => t.trim())); } return out;
}
export async function textOfFile(blob, name) {
  const e = extFor(name, blob.type);
  if (e === 'pdf') return squeeze(await (await import('./pdf.mjs')).pdfText(blob, { max: MAX }));
  if (e === 'docx') { const { docxToBlocks } = await import('../../fmt/docx.mjs'), { blocksToMd } = await import('../../fmt/md.mjs'), r = docxToBlocks(await bytes(blob)); return squeeze(blocksToMd({ title: r.title, blocks: r.blocks })); }
  if (e === 'xlsx' || e === 'csv' || e === 'tsv') { const b = await sheetsOf(blob, e); return squeeze(b.sheets.map((s) => { const u = s.used, rows = Math.min(u.rows, 2000), cols = Math.min(u.cols, 60); let t = s.name + '\n'; for (let r = 0; r < rows && t.length < MAX; r++) { const line = []; for (let c = 0; c < cols; c++) { const x = s.textAt(r, c); if (x) line.push(x); } if (line.length) t += line.join(' ') + '\n'; } return t; }).join('\n')); }
  if (e === 'pptx') return squeeze((await slidesOf(blob)).flat().join('\n'));
  if (e === 'epub') { const { readEpub } = await import('../../fmt/epub.mjs'), b = await readEpub(await bytes(blob)); return squeeze([b.meta?.title, b.meta?.author, ...b.chapters.map((c) => c.text)].join('\n')); }
  if (/^x?html?$/.test(e)) return squeeze(strip(await plainText(blob)));
  if (/^(doc|xls|ppt|pages|numbers|key|odt|ods|odp|mobi|azw3|cbz|rtf)$/.test(e)) return '';                                  // 這些讀不出文字，只用檔名找
  return squeeze(await plainText(blob));
}
