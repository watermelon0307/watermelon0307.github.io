// 檔案庫的大檔案（伺服器 warmth_mini_files，一塊一塊存；每檔 20 MB；總量在 warmth_link_limits）。
//
//   const up = sendFile(room, file, (p) => …);  await up.done → { id, size, mime }；up.stop() 取消並把傳到一半的收掉
//   await fileBlob(id) → Blob    await fileURL(id) → blob: 網址    dropFiles([id…]) 真的刪掉、把空間還回來
//   space(room) → { used, n, most, one }
//
// 拿過的檔案放在這台裝置（IndexedDB「warmth-files」，最多 200 MB，舊的先清掉），不進雲端存檔。
// 內容原樣收、原樣還。預覽只給 <img>、<video>、<audio>、畫布和純文字用，不會把別人放的網頁打開來執行。
import { rpc, uuid } from '../social/net.mjs';
import { readData } from '../social/media.mjs';

const PART = 540000, KEEP = 200 * 1048576;
export const ONE = 20 * 1048576;
let opening = null;
const db = () => (opening ||= new Promise((ok, no) => { const r = indexedDB.open('warmth-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('f', { keyPath: 'id' }); r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = null; }; ok(r.result); }; r.onerror = () => { opening = null; no(r.error); }; }));
async function tx(mode, fn) { try { const d = await db(); return await new Promise((ok, no) => { const t = d.transaction('f', mode), q = fn(t.objectStore('f')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); } catch { return undefined; } }   // 沒空間、無痕模式：當作沒有快取
async function remember(id, b) {
  await tx('readwrite', (o) => o.put({ id, b, size: b.size, at: Date.now() })); const all = (await tx('readonly', (o) => o.getAll())) || []; let sum = all.reduce((n, x) => n + x.size, 0);
  for (const x of all.sort((p, q) => p.at - q.at)) { if (sum <= KEEP) break; if (x.id === id) continue; sum -= x.size; tx('readwrite', (o) => o.delete(x.id)); }
}
const wait = (t) => new Promise((r) => setTimeout(r, t));
const again = async (fn) => { for (let n = 0; ; n++) { try { return await fn(); } catch (e) { if (e.code !== 'NET' || n >= 4) throw e; await wait(800 * 2 ** n); } } };

export function sendFile(room, file, onpart) {
  const id = uuid(); let off = false;
  const done = (async () => {
    if (!file.size) throw new Error('這個檔案是空的'); if (file.size > ONE) throw new Error('「' + file.name + '」超過 20 MB，放不進來'); 
    const of = Math.ceil(file.size / PART), mime = (file.type || 'application/octet-stream').split(';')[0];
    for (let i = 0; i < of; i++) {
      if (off) throw Object.assign(new Error('取消'), { code: 'CANCEL' });
      const data = (await readData(file.slice(i * PART, (i + 1) * PART))).split(',')[1];
      await again(() => rpc('mini_file_put', { p_room: room, p_id: id, p_part: i, p_data: data, p_info: i ? {} : { name: String(file.name || '').slice(0, 160), mime, size: file.size, of } })); onpart?.((i + 1) / of);
    }
    remember(id, file instanceof File ? file.slice(0, file.size, mime) : file); return { id, size: file.size, mime };
  })();
  done.catch(() => { rpc('mini_file_drop', { p_ids: [id] }).catch(() => {}); });
  return { id, done, stop() { off = true; } };
}
const busy = new Map(), urls = new Map();
export function fileBlob(id, onpart) {
  if (busy.has(id)) return busy.get(id);
  const p = (async () => {
    const old = await tx('readonly', (o) => o.get(id)); if (old?.b) { tx('readwrite', (o) => o.put({ ...old, at: Date.now() })); return old.b; }
    const bits = []; let info = null;
    for (let i = 0; !info || i < info.parts; i++) { const r = await again(() => rpc('mini_file', { p_id: id, p_part: i })); info ||= r; const bin = atob(r.data), u = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k); bits.push(u); onpart?.((i + 1) / r.parts); }
    const b = new Blob(bits, { type: info.mime }); remember(id, b); return b;
  })();
  busy.set(id, p); p.finally(() => busy.delete(id)).catch(() => {}); return p;
}
/** 網址最多留 12 個，舊的收掉 */
export async function fileURL(id, onpart) {
  const had = urls.get(id); if (had) { urls.delete(id); urls.set(id, had); return had; }
  const u = URL.createObjectURL(await fileBlob(id, onpart)); urls.set(id, u); if (urls.size > 12) { const [k, v] = urls.entries().next().value; urls.delete(k); setTimeout(() => URL.revokeObjectURL(v), 30000); } return u;
}
export async function dropFiles(ids) { const list = ids.filter(Boolean); for (let i = 0; i < list.length; i += 100) await rpc('mini_file_drop', { p_ids: list.slice(i, i + 100) }); for (const id of list) tx('readwrite', (o) => o.delete(id)); }
export const space = (room) => rpc('mini_files', { p_room: room });

// ---------- 種類 ----------
const EXT = { image: 'png jpg jpeg gif webp avif heic bmp svg', video: 'mp4 mov webm m4v mkv', audio: 'mp3 m4a wav ogg opus flac aac', doc: 'pdf doc docx xls xlsx csv ppt pptx txt md markdown json rtf pages epub srt vtt', zip: 'zip 7z rar tar gz' };
export const ext = (name) => /\.([a-z0-9]{1,8})$/i.exec(name || '')?.[1].toLowerCase() || '';
/** image video audio doc zip other */
export function sort(name, mime = '') { const m = /^(image|video|audio)\//.exec(mime)?.[1]; if (m) return m; const e = ext(name); return Object.keys(EXT).find((k) => EXT[k].split(' ').includes(e)) || (/^text\//.test(mime) || mime === 'application/pdf' ? 'doc' : 'other'); }
export const LOOK = { image: ['image', 't0', '圖片'], video: ['film', 't4', '影片'], audio: ['music', 't3', '聲音'], doc: ['file-text', 't1', '文件'], zip: ['file-archive', 't7', '壓縮檔'], other: ['file', 't7', '其他'] };
export const bytes = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB');
