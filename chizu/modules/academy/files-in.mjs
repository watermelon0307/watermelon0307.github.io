// 把檔案變成文字：文字檔、Word、EPUB、網頁、PDF、照片。都在這台裝置上讀；只有照片在沒有離線辨識時，才會問過後用能看圖的模型。
import { aiReady, complete } from '../../ai/agent.mjs';
import { blobs } from '../../core/blobs.mjs';

const PDF = new URL('../../../vendor/pdfjs/', import.meta.url).href;
export const ACCEPT = '.pdf,.docx,.epub,.txt,.md,.html,.htm,.csv,.srt,text/*,application/pdf,image/*';
const oops = (message, more) => Object.assign(new Error(message), more);
const ext = (n) => (/\.([a-z0-9]+)$/i.exec(n || '')?.[1] || '').toLowerCase();
export const baseName = (n) => String(n || '').replace(/\.[a-z0-9]{1,5}$/i, '').trim();
const utf = (bytes) => { const t = new TextDecoder('utf-8').decode(bytes); if (!t.includes('\ufffd')) return t.replace(/^\ufeff/, ''); for (const e of ['big5', 'shift_jis', 'euc-kr']) try { const x = new TextDecoder(e).decode(bytes); if (!x.includes('\ufffd')) return x; } catch { /* 這個瀏覽器沒有這種編碼 */ } return t; };

/** 離線文字辨識：別的模組做的 chizu/ocr，還沒有就回 null */
async function localOCR() { try { const m = await import('../../ocr/index.mjs'); return !m.canRead || (await m.canRead()) ? m : null; } catch { return null; } }
/** 照片裡的字。回 { text, lines, by }；兩種辨識都沒有時丟出 paste:true，畫面請使用者改貼文字 */
export async function readImage(image, { langs = ['chi_tra', 'eng'], onProgress, signal } = {}) {
  const ocr = await localOCR(); if (ocr) return ocr.readText(image, { langs, onProgress, signal, mode: 'auto' });
  if (!aiReady('vision')) throw oops('這台裝置還不能認照片裡的字。可以先接上看得懂圖的模型，或直接貼上文字。', { paste: true, setup: true });
  const text = await complete({ use: 'vision', images: [image], signal, system: '你只負責把圖片裡的文字照原樣打出來，保留換行與表格的欄位（用定位字元分開），不要翻譯、不要補字、不要說明。看不清楚的字寫成□。', prompt: '把這張圖裡的字打出來。' });
  if (!String(text).trim()) throw oops('照片裡沒有認到字。拍清楚一點，或直接貼上文字。', { paste: true }); return { text: String(text).trim(), lines: [], by: 'ai' };
}

// ---------- PDF ----------
function lines(items) { let out = '', y = null, end = 0; for (const it of items) { if (!it.transform) continue; const x = it.transform[4], ny = it.transform[5], size = Math.abs(it.transform[3]) || 10; if (y !== null && Math.abs(ny - y) > size * 0.5) out += Math.abs(ny - y) > size * 1.9 ? '\n\n' : '\n'; else if (y !== null && x - end > size * 1.8) out += '\t'; else if (y !== null && x - end > size * 0.25 && !/\s$/.test(out)) out += ' '; out += it.str; y = ny; end = x + (it.width || 0); } return out; }
/** 書本排版的換行接回一句話：行尾不是句號就接下一行（中日文不加空白） */
export const unwrap = (s) => s.split(/\n{2,}/).map((p) => p.split('\n').map((l) => l.trim()).filter(Boolean).reduce((a, l) => (!a ? l : /[。．.!?！？：:」』”]$/.test(a) || /^[-•·●○◆■\d一二三四五六七八九十][.、)）]?\s*/.test(l) ? a + '\n' + l : /[A-Za-z]-$/.test(a) ? a.slice(0, -1) + l : a + (/[A-Za-z0-9,;가-힣]$/.test(a) && /^[A-Za-z0-9가-힣“"(]/.test(l) ? ' ' : '') + l), '')).filter(Boolean).join('\n\n');
export async function readPDF(bytes, { onProgress, signal, maxPages = 200, langs } = {}) {
  const lib = await import(PDF + 'pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = PDF + 'pdf.worker.min.mjs'; const task = lib.getDocument({ data: bytes, cMapUrl: PDF + 'cmaps/', cMapPacked: true, isEvalSupported: false }); let doc;
  try { doc = await task.promise; } catch (e) { throw oops(e?.name === 'PasswordException' ? '這份 PDF 有密碼。先另存一份沒有密碼的，再加進來。' : '這份 PDF 打不開，檔案可能壞了。', { paste: true }); }
  try {
    const n = Math.min(doc.numPages, maxPages), out = []; let empty = 0;
    for (let i = 1; i <= n; i++) { if (signal?.aborted) throw oops('已停止', { name: 'AbortError' }); const page = await doc.getPage(i), t = unwrap(lines((await page.getTextContent()).items)); out.push(t); if (!t.trim()) empty++; page.cleanup(); onProgress?.(i / n); }
    if (empty < n) return { text: out.filter(Boolean).join('\n\n'), pages: doc.numPages, cut: doc.numPages > n, scanned: empty };
    // 整份都是掃描的圖：一頁一頁畫出來再認字
    const scans = Math.min(n, 12), got = []; for (let i = 1; i <= scans; i++) { const page = await doc.getPage(i), view = page.getViewport({ scale: 2 }), canvas = document.createElement('canvas'); canvas.width = view.width; canvas.height = view.height; await page.render({ canvasContext: canvas.getContext('2d'), viewport: view, canvas }).promise; const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9)); got.push((await readImage(blob, { langs, signal })).text); onProgress?.(i / scans); }
    return { text: got.join('\n\n'), pages: doc.numPages, cut: doc.numPages > scans, scanned: scans, ocr: true };
  } finally { task.destroy(); }
}

/** 任何支援的檔案 → { title, text, note 要讓使用者知道的事, blobId } */
export async function readAny(file, { onProgress, signal, keep = true, langs } = {}) {
  if (file.size > 80e6) throw oops('檔案太大了（超過 80 MB）。先拆成幾份，或只留要讀的那幾頁。', { paste: true });
  const kind = ext(file.name), type = file.type || ''; let text = '', note = '', title = baseName(file.name);
  if (type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(kind)) { const r = await readImage(file, { onProgress, signal, langs }); text = r.text; note = r.by === 'ai' ? '這是模型從照片讀出來的，請對照一下原圖' : '這是從照片認出來的，可能有錯字'; if (/^(?:image|IMG|photo|DSC)[-_ ]?\d*$/i.test(title)) title = ''; }
  else {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (kind === 'pdf' || type === 'application/pdf') { const r = await readPDF(bytes, { onProgress, signal, langs }); text = r.text; note = [r.ocr && '這是掃描檔，文字是認出來的，可能有錯字', r.cut && `只讀了前面的頁數（全部 ${r.pages} 頁）`, !r.ocr && r.scanned && `有 ${r.scanned} 頁是圖片，沒有讀到字`].filter(Boolean).join('。'); }
    else if (kind === 'docx') { const [d, b] = await Promise.all([import('../../fmt/docx.mjs'), import('../../fmt/blocks.mjs')]), r = await d.docxToBlocks(bytes); text = b.blocksToText(r.blocks || r, { sep: '\n\n' }); }
    else if (kind === 'epub') { const m = await import('../../fmt/epub.mjs'), r = await m.readEpub(bytes), b = await import('../../fmt/blocks.mjs'); title = r.title || r.meta?.title || title; text = (r.chapters || []).map((c) => c.text || b.blocksToText(c.blocks || [], { sep: '\n\n' })).join('\n\n'); }
    else { text = utf(bytes); if (kind === 'html' || kind === 'htm' || type === 'text/html') { const d = new DOMParser().parseFromString(text.replace(/<(?:br|\/p|\/div|\/li|\/h\d)\b[^>]*>/gi, '\n\n$&'), 'text/html'); d.querySelectorAll('script,style,head,rt,rp').forEach((e) => e.remove()); text = d.body.textContent; } else if (kind === 'srt') text = text.replace(/^\d+\s*$|^\d{2}:\d{2}:\d{2}[,.]\d+ --> .*$/gm, '').replace(/\n{2,}/g, '\n'); else if (kind === 'md') text = text.replace(/^#{1,6}\s+/gm, '').replace(/[*_`]{1,3}([^*_`\n]+)[*_`]{1,3}/g, '$1'); }
  }
  text = text.replace(/\r/g, '').replace(/[ \u00a0]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim(); if (!text) throw oops('這個檔案裡沒有讀到文字。可以改成貼上文字。', { paste: true });
  return { title, text, note, blobId: keep ? await blobs.put(file, { name: file.name }).catch(() => null) : null };
}
