// 這台裝置上的「anima」資料庫（舊版次元小窩用的）：主題、舊的自介卡、同好筆記，還有搬家之前的原本資料。
// 同好筆記只寫在這裡，永遠不進 store.mjs，所以不會上傳。這裡沒有任何一行連網路。
const got = (q) => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
let opening = null;
/** make＝沒有這個資料庫就建一個；只是要讀的時候不建（不在別人的瀏覽器裡留下空的資料庫） */
async function openDB(make) {
  if (opening) return opening;
  if (!make && indexedDB.databases && !(await indexedDB.databases()).some((d) => d.name === 'anima')) return null;
  return (opening ||= new Promise((ok, no) => {
    const r = indexedDB.open('anima', 1);
    r.onupgradeneeded = () => { for (const s of ['kv', 'img']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = null; }; ok(r.result); };
    r.onerror = () => { opening = null; no(r.error); };
  }));
}
const read = async (store, key) => { try { const db = await openDB(false); return db ? await got(db.transaction(store).objectStore(store).get(key)) : undefined; } catch { return undefined; } };
async function write(store, key, value) {
  try {
    const db = await openDB(true);
    await new Promise((ok, no) => { const t = db.transaction(store, 'readwrite'); if (value === undefined) t.objectStore(store).delete(key); else t.objectStore(store).put(value, key); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
  } catch (e) { throw Object.assign(new Error(e?.name === 'QuotaExceededError' ? '這台裝置的空間滿了，存不進去。先清出一些空間。' : '沒有存進這台裝置，再試一次。'), { code: 'LOCAL' }); }
  if (store === 'kv') await window.AnimaApp?.reload?.(key);   // 同一頁的舊畫面跟著更新，它之後存檔才不會把這次的蓋掉
}
export const old = {
  get: (key) => read('kv', key), set: (key, value) => write('kv', key, value),
  pic: async (id) => (id && (await read('img', id))) || '', setPic: (id, data) => write('img', id, data), dropPic: (id) => write('img', id, undefined)
};

// ---------- 同好筆記 ----------
export const RELS = ['同好', '互關', '網友', '現實朋友', '交換夥伴', '其他'];
const nid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const mates = {
  async all() { const x = await old.get('friends'); return Array.isArray(x) ? x : []; },
  async put(m) { const all = await this.all(), i = all.findIndex((x) => x.id === m.id), next = { created: Date.now(), npc: false, tags: [], ...(i < 0 ? {} : all[i]), ...m, id: m.id || nid('p') }; if (i < 0) all.unshift(next); else all[i] = next; await old.set('friends', all); return next; },
  async drop(id) { const all = await this.all(), i = all.findIndex((x) => x.id === id); if (i < 0) return async () => {}; const [gone] = all.splice(i, 1); await old.set('friends', all); return async () => { const now = await this.all(); now.splice(Math.min(i, now.length), 0, gone); await old.set('friends', now); }; },
  pic: (id) => old.pic(id), async addPic(data) { const id = nid('m'); await old.setPic(id, data); return id; }
};
