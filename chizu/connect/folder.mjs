// 這台電腦上的資料夾：Chrome、Edge 等瀏覽器的 File System Access。資料夾代碼存在 IndexedDB，換裝置就要重新選。
// Safari 和 Firefox 沒有這個功能，畫面要改用「匯入一次」與「下載備份檔」。
import { fail } from './errors.mjs';
import { cleanPath, toBlob } from './http.mjs';

export const canPickFolder = () => typeof globalThis.showDirectoryPicker === 'function';
const NEED = { steps: ['打開第三方連接裡的這個資料夾，按「重新允許」', '瀏覽器問的時候選「每次造訪都允許」，之後就不用再按'] };

export async function pickFolder() {
  if (!canPickFolder()) throw fail('unsupported', '這個瀏覽器不能直接讀寫資料夾', { steps: ['電腦上改用 Chrome 或 Edge', '手機上可以用 WebDAV、雲端硬碟，或下載備份檔'] });
  try { return await showDirectoryPicker({ id: 'chizu', mode: 'readwrite' }); } catch (e) { if (e.name === 'AbortError') return null; throw fail('forbidden', '瀏覽器不讓網頁使用這個資料夾', { steps: ['系統資料夾、整個磁碟、下載資料夾通常不行，換一個自己建立的資料夾'], detail: e.message }); }
}
// 重開瀏覽器後授權可能要再按一次；requestPermission 只能在使用者按下去的當下呼叫
export async function folderReady(handle, { ask = false } = {}) {
  if (!handle) throw fail('missing', '找不到這個資料夾', { steps: ['資料夾只能在當初選它的那台電腦使用', '到第三方連接重新選一次'] });
  const o = { mode: 'readwrite' }; let state = await (handle.queryPermission?.(o) ?? 'granted');
  if (state !== 'granted' && ask) state = await handle.requestPermission(o);
  if (state !== 'granted') throw fail('expired', `瀏覽器要你再允許一次使用「${handle.name}」`, NEED);
  return handle;
}
const named = async (fn, path) => { try { return await fn(); } catch (e) { throw translate(e, path); } };
function translate(e, path) {
  if (e.name === 'NotFoundError') return fail('notfound', `找不到「${path || '這個資料夾'}」`, { steps: ['可能被移走、改名或刪除了'] });
  if (e.name === 'NotAllowedError') return fail('expired', '瀏覽器收回了這個資料夾的權限', NEED);
  if (e.name === 'QuotaExceededError') return fail('quota', '磁碟空間不夠', { steps: ['清出空間再試'] });
  if (e.name === 'NoModificationAllowedError' || e.name === 'InvalidModificationError') return fail('conflict', `「${path}」正被別的程式使用`, { steps: ['關掉正在開它的程式再試'] });
  if (e.name === 'TypeMismatchError') return fail('bad', `「${path}」不是檔案`, {});
  return e;
}
async function dirAt(root, path, create = false) { let d = root; for (const p of cleanPath(path).split('/').filter(Boolean)) d = await d.getDirectoryHandle(p, { create }); return d; }
const split = (path) => { const parts = cleanPath(path).split('/'); return [parts.slice(0, -1).join('/'), parts[parts.length - 1]]; };
const root = async (conn) => folderReady(await conn.folder());
const fileAt = async (conn, path, create = false) => { const [dir, name] = split(path); return (await dirAt(await root(conn), dir, create)).getFileHandle(name, { create }); };
// 修改時間加大小當版本，存檔前可以看出有沒有被別的程式改過
const tagOf = (f) => `${f.lastModified}-${f.size}`;

export const folderFiles = {
  async list(conn, path) {
    const dir = await named(async () => dirAt(await root(conn), path), path), out = [];
    for await (const [name, h] of dir.entries()) {
      if (h.kind === 'directory') { out.push({ name, path: path ? `${path}/${name}` : name, dir: true, size: 0, at: null, etag: null }); continue; }
      const f = await h.getFile().catch(() => null);                                // 剛好被刪掉的跳過
      if (f) out.push({ name, path: path ? `${path}/${name}` : name, dir: false, size: f.size, at: new Date(f.lastModified).toISOString(), etag: tagOf(f), type: f.type });
    }
    return out;
  },
  get: (conn, path, { as }) => named(async () => { const f = await (await fileAt(conn, path)).getFile(); return as === 'text' ? f.text() : as === 'bytes' ? new Uint8Array(await f.arrayBuffer()) : f; }, path),
  put: (conn, path, data, { type, ifMatch, overwrite = true } = {}) => named(async () => {
    const old = await fileAt(conn, path).then((h) => h.getFile(), () => null);
    if (old && !overwrite) throw fail('conflict', `「${path}」已經存在`, {});
    if (ifMatch && (!old || tagOf(old) !== ifMatch)) throw fail('conflict', `「${path}」在別的地方改過了`, { steps: ['先重新讀取，再改一次'] });
    const h = await fileAt(conn, path, true), w = await h.createWritable(), blob = toBlob(data, type);
    try { await w.write(blob); await w.close(); } catch (e) { await w.abort?.().catch(() => {}); throw e; }        // 寫到一半失敗時，原本的檔案不會被動到
    return { path, etag: tagOf(await h.getFile()), size: blob.size };
  }, path),
  remove: (conn, path) => named(async () => { const [dir, name] = split(path); await (await dirAt(await root(conn), dir)).removeEntry(name, { recursive: true }); }, path).catch((e) => { if (e.code !== 'notfound') throw e; }),
  mkdir: (conn, path) => named(async () => { await dirAt(await root(conn), path, true); }, path)
};
// 一路走到底，列出所有檔案；跳過 .obsidian、.git 這類隱藏資料夾
export async function walk(conn, files, { path = '', match = () => true, max = 5000, signal } = {}) {
  const out = [], todo = [path];
  while (todo.length && out.length < max) {
    if (signal?.aborted) throw fail('stopped', '已經停止');
    for (const e of await files.list(conn, todo.shift(), {})) { if (e.name.startsWith('.')) continue; if (e.dir) todo.push(e.path); else if (match(e)) out.push(e); }
  }
  return out;
}
