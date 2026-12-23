// PDF：打開、畫一頁、拿文字。大檔一段一段讀，不會整份放進記憶體。
const ROOT = new URL('../../../vendor/pdfjs/', import.meta.url).href;
export class PdfError extends Error { constructor(message, code) { super(message); this.code = code; } }

/** → { doc, pages, close }。需要密碼時丟 PdfError，code 是 'password' 或 'wrong' */
export async function openPdf(blob, { password } = {}) {
  let lib; try { lib = await import(ROOT + 'pdf.min.mjs'); } catch { throw new PdfError('看 PDF 的程式還沒下載到，連上網路後再打開一次。', 'offline'); }
  lib.GlobalWorkerOptions.workerSrc ||= ROOT + 'pdf.worker.min.mjs'; const opt = { cMapUrl: ROOT + 'cmaps/', cMapPacked: true, isEvalSupported: false, password };
  if (blob.size > 6e6) {
    const from = new lib.PDFDataRangeTransport(blob.size, new Uint8Array(await blob.slice(0, 1 << 18).arrayBuffer())); from.requestDataRange = (a, z) => { blob.slice(a, z).arrayBuffer().then((b) => from.onDataRange(a, new Uint8Array(b))); };
    Object.assign(opt, { range: from, rangeChunkSize: 1 << 18, disableAutoFetch: true, disableStream: true });
  } else opt.data = new Uint8Array(await blob.arrayBuffer());
  const task = lib.getDocument(opt); try { const doc = await task.promise; return { doc, pages: doc.numPages, close: () => task.destroy() }; } catch (e) { task.destroy(); if (e?.name === 'PasswordException') throw new PdfError(password ? '密碼不對，再試一次。' : '這份 PDF 有密碼。', password ? 'wrong' : 'password'); throw new PdfError('這份 PDF 打不開，檔案可能壞了。', 'bad'); }
}
/** 把第 n 頁畫到 canvas，寬 width（CSS 像素）。回傳可以取消的工作 */
export async function paint(doc, n, canvas, width, ratio = Math.min(2, globalThis.devicePixelRatio || 1)) {
  const page = await doc.getPage(n), base = page.getViewport({ scale: 1 }), k = Math.min((width * ratio) / base.width, Math.sqrt(12e6 / (base.width * base.height))), v = page.getViewport({ scale: k }); canvas.width = Math.round(v.width); canvas.height = Math.round(v.height);
  const job = page.render({ canvasContext: canvas.getContext('2d'), viewport: v, canvas }); return { done: job.promise.catch(() => {}), stop: () => job.cancel(), ratio: base.height / base.width };
}
export async function pdfText(blob, { maxPages = 80, max = 60000 } = {}) {
  const { doc, pages, close } = await openPdf(blob); try { let out = ''; for (let i = 1; i <= Math.min(pages, maxPages) && out.length < max; i++) { const p = await doc.getPage(i), t = await p.getTextContent(); out += t.items.map((x) => x.str + (x.hasEOL ? '\n' : '')).join('') + '\n'; p.cleanup(); } return out.slice(0, max); } finally { close(); }
}
export async function pdfCover(blob, width = 320) { const { doc, close } = await openPdf(blob); try { const c = document.createElement('canvas'), job = await paint(doc, 1, c, width, 1); await job.done; return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.8)); } finally { close(); } }
