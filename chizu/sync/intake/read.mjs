// 把選到的檔案（一個 zip、一個資料夾、好幾個檔）攤成 { 路徑: 內容 }，後面的轉換就不用管它原本怎麼來的。
import { IntakeError } from './batch.mjs';

const isZip = (b) => b[0] === 0x50 && b[1] === 0x4b, bytesOf = async (f) => new Uint8Array(await f.arrayBuffer());
/** → { files:{ 路徑: Uint8Array | Blob }, times }。資料夾裡的附件先不讀進記憶體，要用再讀 */
export async function gather(list, { read = /\.(?:md|markdown|txt|json|html?|csv|opml|xml|ics|ya?ml)$/i } = {}) {
  const files = {}, times = {}, { unzip } = await import('../../fmt/zip.mjs'); const open = (bytes, at) => { let got; try { got = unzip(bytes); } catch (e) { throw new IntakeError('這個壓縮檔打不開', ['再下載一次，可能沒有下載完', e.message]); } for (const [k, v] of Object.entries(got)) { if (/\.zip$/i.test(k)) open(v, at); else { files[k] = v; times[k] = at; } } };
  for (const f of list) {
    const path = String(f.webkitRelativePath || f.relativePath || f.name).replace(/^\/+/, ''), inside = path.includes('/') && f.webkitRelativePath ? path.slice(path.indexOf('/') + 1) : path; if (!f.size && !read.test(inside)) continue;
    const head = new Uint8Array(await f.slice(0, 4).arrayBuffer()); if (isZip(head) && /\.zip$/i.test(f.name)) { open(await bytesOf(f), f.lastModified); continue; } files[inside] = read.test(inside) ? await bytesOf(f) : f; times[inside] = f.lastModified;
  }
  if (!Object.keys(files).length) throw new IntakeError('這裡面沒有檔案', ['確認選的是整個資料夾，或匯出的那一個 zip']); return { files, times };
}
