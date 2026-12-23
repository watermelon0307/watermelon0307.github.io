// 掃描檔：一頁一頁認字，把認到的字加成看不見的文字層，之後就能選字、搜尋、畫線。
import { openPdf, paint } from '../files/pdf.mjs';
import { pageText } from './find.mjs';
import { fileOf, bytesOf, passOf, replaceFile } from './save.mjs';
/** 前幾頁都沒有字、又不是空的 → 掃描檔 */
export async function looksScanned(doc) { const n = Math.min(3, doc.numPages); for (let i = 1; i <= n; i++) if ((await pageText(doc, i)).text.trim().length > 12) return false; const ops = await (await doc.getPage(1)).getOperatorList(); return ops.fnArray.length > 0; }
export async function ocrBook(b, { signal, onStep } = {}) {
  const { readText } = await import('../../ocr/index.mjs'), { addTextLayer } = await import('./ink.mjs'), password = passOf(b.id), { doc, pages, close } = await openPdf(await fileOf(b), { password }), layers = []; let by = '';
  try { for (let n = 1; n <= pages; n++) { if (signal?.aborted) throw new Error('停下來了，檔案沒有變。'); onStep?.(n, pages); if ((await pageText(doc, n)).text.trim().length > 12) continue; const c = document.createElement('canvas'), job = await paint(doc, n, c, 1900, 1); await job.done; const r = await readText(c, { signal, onProgress: (p) => onStep?.(n, pages, typeof p === 'number' ? p : p?.progress) }); by ||= r.by; layers.push({ page: n, w: c.width, h: c.height, lines: r.lines.map((l) => ({ text: l.text, ...l.box })) }); c.width = 0; } } finally { close(); }
  if (!layers.some((l) => l.lines.length)) throw new Error('這份 PDF 上沒有認到字。'); const r = await addTextLayer(await bytesOf(b), layers, { password }); await replaceFile(b.id, r.bytes, { label: '辨識文字' }); return { lines: r.lines, pages: layers.length, by };
}
