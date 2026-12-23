// 檔案（圖片、錄音、PDF…）和物件分開存；物件只記 blobId。
import { useState, useEffect } from './lib.mjs';
import { db } from './db.mjs';
import { newId } from './id.mjs';
import { nowISO } from './time.mjs';

const urls = new Map(), pending = new Map(), hearing = new Set(), tell = (ids) => hearing.forEach((f) => f(ids));
export const blobs = {
  on: (fn) => { hearing.add(fn); return () => hearing.delete(fn); },                      // 檔案多了或少了（檔案櫃要跟著更新）
  async put(blob, { name = blob.name || '未命名', id = newId('blob') } = {}) { await db.write('blobs', [{ id, blob, name, mime: blob.type || 'application/octet-stream', size: blob.size, at: nowISO() }]); tell([id]); return id; },
  get: async (id) => (id ? db.get('blobs', id) : null),
  async blob(id) { return (id && (await db.get('blobs', id))?.blob) || null; },
  async url(id) {
    if (!id) return null; if (urls.has(id)) return urls.get(id);
    if (!pending.has(id)) pending.set(id, db.get('blobs', id).then((r) => { pending.delete(id); if (!r) return null; const u = URL.createObjectURL(r.blob); urls.set(id, u); return u; }));
    return pending.get(id);
  },
  async remove(ids) { ids = [].concat(ids); await db.write('blobs', [], ids); ids.forEach((i) => { if (urls.has(i)) { URL.revokeObjectURL(urls.get(i)); urls.delete(i); } }); tell(ids); },
  all: () => db.all('blobs'), keys: () => db.keys('blobs')
};
// 元件裡用：const src = useBlobUrl(id)（id 也可以直接是網址）
export function useBlobUrl(id) {
  const direct = typeof id === 'string' && !id.startsWith('blob_') ? id : null;
  const [u, set] = useState(direct || urls.get(id) || null);
  useEffect(() => { if (direct || !id) { set(direct); return; } let live = true; blobs.url(id).then((x) => live && set(x)); return () => { live = false; }; }, [id]);
  return direct || u;
}
// 找出物件裡引用到的所有 blob id（清理沒人用的檔案、匯出備份時用）。夾在一段字裡的也算：匯入的記憶卡把圖片寫成 ![](blob_…)，漏掉就會把還在用的圖刪掉
export function blobIdsIn(value, out = new Set()) { if (typeof value === 'string') { if (value.includes('blob_')) for (const [id] of value.matchAll(/blob_[0-9A-Z]{26}/g)) out.add(id); } else if (value && typeof value === 'object' && !ArrayBuffer.isView(value)) for (const k in value) blobIdsIn(value[k], out); return out; }
