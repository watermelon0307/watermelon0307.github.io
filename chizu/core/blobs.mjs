// 檔案（圖片、錄音、PDF…）和物件分開存；物件只記 blobId。
import { useState, useEffect, useLayoutEffect, useRef } from './lib.mjs';
import { db } from './db.mjs';
import { newId } from './id.mjs';
import { nowISO } from './time.mjs';

// 尚未儲存的圖片只在元件掛載時保有網址，不加入檔案庫。
export function usePreviewImage(file) {
  const ref = useRef();
  useLayoutEffect(() => {
    if (!file || !ref.current) return;
    const url = URL.createObjectURL(file);
    ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return ref;
}

const urls = new Map(), pending = new Map();
function release(id) {
  pending.delete(id);
  if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
}
export const blobs = {
  async put(blob, { name = blob.name || '未命名', id = newId('blob'),private:restricted=false } = {}) { await db.write('blobs', [{ id, blob, name, mime: blob.type || 'application/octet-stream', size: blob.size, at: nowISO(),...(restricted&&{private:true}) }]); release(id); return id; },
  async addFiles(rows) {
    const at = nowISO();
    if (rows.length) await db.addBlobs(rows.map(({ id, blob, name }) => ({
      id, blob, name: name || '未命名', mime: blob.type || 'application/octet-stream', size: blob.size, at
    })));
  },
  async addPrivate(rows,name){
    const at=nowISO();
    if(rows.length)await db.addBlobs(rows.map(({id,blob})=>({id,blob,name,mime:blob.type,size:blob.size,at,private:true})));
  },
  get: (id) => db.get('blobs', id),
  async blob(id) { return (await db.get('blobs', id))?.blob || null; },
  async url(id) {
    if (!id) return null; if (urls.has(id)) return urls.get(id);
    if (!pending.has(id)) {
      const job = db.get('blobs', id).then(r => {
        if (pending.get(id) !== job || !r) return null;
        const url = URL.createObjectURL(r.blob);
        urls.set(id,url);
        return url;
      }).finally(() => { if (pending.get(id) === job) pending.delete(id); });
      pending.set(id,job);
    }
    return pending.get(id);
  },
  async remove(ids) { ids = [].concat(ids); await db.write('blobs', [], ids); ids.forEach(release); },
  all: () => db.all('blobs'), keys: () => db.keys('blobs')
};
// 元件裡用：const src = useBlobUrl(id)（id 也可以直接是網址）
export function useBlobUrl(id) {
  const direct = typeof id === 'string' && !id.startsWith('blob_') ? id : null;
  const [, set] = useState(null);
  useEffect(() => {
    if (direct || !id) return;
    let live = true;
    const read = () => blobs.url(id).then(url => {
      if (live) set(url);
    }).catch(() => { if (live) set(null); });
    read();
    window.addEventListener('chizu:blobs',read);
    return () => { live = false; window.removeEventListener('chizu:blobs',read); };
  }, [id]);
  // 取下一張照片的空檔不能顯示上一張卡片或收據。
  return direct || urls.get(id) || null;
}
// 找出物件裡引用到的所有 blob id（清理沒人用的檔案、匯出備份時用）
export function blobIdsIn(value, out = new Set()) { if (typeof value === 'string') { if (/^blob_[0-9A-Z]{26}$/.test(value)) out.add(value); } else if (value && typeof value === 'object') for (const k in value) blobIdsIn(value[k], out); return out; }
