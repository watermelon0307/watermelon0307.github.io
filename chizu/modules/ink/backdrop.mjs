// 紙底下的東西：PDF 的某一頁、一張照片。畫成指定寬度的 canvas；畫過的留幾張，捲回來不用重畫。
import { blobs } from '../../core/blobs.mjs';
const LIB = new URL('../../../vendor/pdfjs/', import.meta.url).href, KEEP = 10, books = new Map(), done = new Map();
const NO_LIB = '看 PDF 要用的程式還沒下載到這台裝置，連上網路再打開一次。';

async function library() {
  let lib; try { lib = await import(LIB + 'pdf.min.mjs'); } catch { throw new Error(NO_LIB); }
  lib.GlobalWorkerOptions.workerSrc = LIB + 'pdf.worker.min.mjs'; return lib;
}
/** 打開一個 PDF（blobId 或 Blob） → pdf.js 的文件 */
export function openPDF(source) {
  const key = typeof source === 'string' ? source : null; if (key && books.has(key)) return books.get(key);
  const p = (async () => {
    const lib = await library(), blob = typeof source === 'string' ? await blobs.blob(source) : source; if (!blob) throw new Error('原本的 PDF 不在這台裝置上，同步完再打開。');
    try { return await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), cMapUrl: LIB + 'cmaps/', cMapPacked: true, isEvalSupported: false }).promise; } catch (e) { throw new Error(e?.name === 'PasswordException' ? '這份 PDF 有密碼，先在別的地方解開再匯入。' : '這份 PDF 打不開，檔案可能壞了。'); }
  })();
  if (key) { books.set(key, p); p.catch(() => books.delete(key)); } return p;
}
/** 每一頁的長寬比例（高 ÷ 寬） */
export async function pdfShapes(source) { const doc = await openPDF(source), out = []; for (let i = 1; i <= doc.numPages; i++) { const v = (await doc.getPage(i)).getViewport({ scale: 1 }); out.push(v.height / v.width); } return out; }

const copy = (c) => { const n = document.createElement('canvas'); n.width = c.width; n.height = c.height; n.getContext('2d').drawImage(c, 0, 0); return n; };
export async function paintBackdrop(page, width) {
  const { kind, blobId, page: num = 1 } = page.bg, W = Math.min(3000, Math.max(64, Math.round(width))), key = `${blobId} ${num}`, had = done.get(key); if (had && had.width >= W * 0.8 && had.width <= W * 2.5) return copy(had);
  const c = document.createElement('canvas'), H = Math.round((W * (page.h || 1018)) / 720); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  if (kind === 'pdf') { const p = await (await openPDF(blobId)).getPage(num), v = p.getViewport({ scale: W / p.getViewport({ scale: 1 }).width }); await p.render({ canvasContext: g, viewport: v, intent: 'display' }).promise; }
  else { const blob = await blobs.blob(blobId); if (!blob) throw new Error('這張圖不在這台裝置上，同步完再打開。'); const url = URL.createObjectURL(blob), img = new Image(); img.src = url; try { await img.decode(); } catch { throw new Error('這張圖打不開。'); } finally { URL.revokeObjectURL(url); } g.drawImage(img, 0, 0, W, H); }
  done.delete(key); done.set(key, c); while (done.size > KEEP) done.delete(done.keys().next().value); return copy(c);
}
