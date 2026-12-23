// IndexedDB 外層。資料庫名稱固定叫 chizu；餘溫的 yw-idn.js 會自動依帳號／身分分開存。
const NAME = 'chizu', VER = 2;
let opening = null, memory = null;

function open() {
  if (opening) return opening;
  opening = new Promise((ok, no) => {
    let rq;
    try { rq = indexedDB.open(NAME, VER); } catch (e) { no(e); return; }
    rq.onupgradeneeded = () => {
      const db = rq.result;
      if (!db.objectStoreNames.contains('objects')) db.createObjectStore('objects', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('versions')) db.createObjectStore('versions', { keyPath: 'key', autoIncrement: true }).createIndex('obj', 'obj');
      if (!db.objectStoreNames.contains('runs')) db.createObjectStore('runs', { keyPath: 'id' }).createIndex('at', 'startedAt');   // 自動化的執行紀錄：量大、不必一開機就全部載入，所以不放物件庫
    };
    rq.onsuccess = () => { const db = rq.result; db.onversionchange = () => { db.close(); opening = null; }; db.onclose = () => { opening = null; }; ok(db); };
    rq.onerror = () => no(rq.error);
    rq.onblocked = () => no(new Error('另一個分頁正在使用舊版資料庫，請先關掉它'));
  });
  opening.catch(() => { opening = null; });
  return opening;
}
// 無痕視窗之類開不了資料庫時，退到記憶體（畫面會明講「這次的內容不會保留」）
const mem = () => (memory ||= { objects: new Map(), blobs: new Map(), kv: new Map(), versions: new Map(), runs: new Map(), n: 0 });
export const isTemporary = () => !!memory;

async function run(stores, mode, fn) {
  let db;
  try { db = await open(); } catch (e) { if (!memory) console.warn('資料庫開不了，改用暫存：', e); mem(); return null; }
  return new Promise((ok, no) => {
    const tx = db.transaction(stores, mode); let out;
    tx.oncomplete = () => ok(out instanceof IDBRequest ? out.result : out);
    tx.onerror = tx.onabort = () => no(tx.error || new Error('資料庫寫入中斷'));
    out = fn(tx);
  });
}
const wrap = async (stores, mode, fn, fallback) => { if (memory) return fallback(mem()); const r = await run(stores, mode, fn); return memory ? fallback(mem()) : r; };

export const db = {
  all: (store) => wrap([store], 'readonly', (t) => t.objectStore(store).getAll(), (m) => [...m[store].values()]),
  get: (store, key) => wrap([store], 'readonly', (t) => t.objectStore(store).get(key), (m) => m[store].get(key)),
  getMany: (store, keys) => wrap([store], 'readonly', (t) => { const s = t.objectStore(store), out = []; keys.forEach((k, i) => { s.get(k).onsuccess = (e) => { out[i] = e.target.result; }; }); return out; }, (m) => keys.map((k) => m[store].get(k))),
  keys: (store) => wrap([store], 'readonly', (t) => t.objectStore(store).getAllKeys(), (m) => [...m[store].keys()]),
  // puts：要寫入的物件；dels：要刪掉的 id。同一個交易裡完成，不會只寫一半
  write: (store, puts = [], dels = []) => wrap([store], 'readwrite', (t) => { const s = t.objectStore(store); puts.forEach((o) => s.put(o)); dels.forEach((k) => s.delete(k)); }, (m) => { puts.forEach((o) => m[store].set(o.id, o)); dels.forEach((k) => m[store].delete(k)); }),
  kvGet: (key) => wrap(['kv'], 'readonly', (t) => t.objectStore('kv').get(key), (m) => m.kv.get(key)),
  kvSet: (key, val) => wrap(['kv'], 'readwrite', (t) => { t.objectStore('kv').put(val, key); }, (m) => { m.kv.set(key, val); }),
  // 一次寫好幾個鍵，也是同一個交易：puts 是 [鍵, 值] 的陣列（密碼箱要「全部寫好或全部沒寫」）
  kvWrite: (puts = [], dels = []) => wrap(['kv'], 'readwrite', (t) => { const s = t.objectStore('kv'); puts.forEach(([k, v]) => s.put(v, k)); dels.forEach((k) => s.delete(k)); }, (m) => { puts.forEach(([k, v]) => m.kv.set(k, v)); dels.forEach((k) => m.kv.delete(k)); }),
  kvDel: (key) => wrap(['kv'], 'readwrite', (t) => { t.objectStore('kv').delete(key); }, (m) => { m.kv.delete(key); }),
  versionsOf: (obj) => wrap(['versions'], 'readonly', (t) => t.objectStore('versions').index('obj').getAll(obj), (m) => [...m.versions.values()].filter((v) => v.obj === obj)),
  addVersion: (v) => wrap(['versions'], 'readwrite', (t) => t.objectStore('versions').add(v), (m) => { const key = ++m.n; m.versions.set(key, { ...v, key }); return key; }),
  delVersions: (keys) => wrap(['versions'], 'readwrite', (t) => { keys.forEach((k) => t.objectStore('versions').delete(k)); }, (m) => { keys.forEach((k) => m.versions.delete(k)); }),
  // 一筆一筆讀，不整批載進記憶體；fn 回 false 就停
  scan: (store, fn) => wrap([store], 'readonly', (t) => { t.objectStore(store).openCursor().onsuccess = (e) => { const c = e.target.result; if (c && fn(c.value, c.key) !== false) c.continue(); }; }, (m) => { for (const [k, v] of m[store]) if (fn(v, k) === false) break; }),
  // 執行紀錄由新到舊一批一批讀；keep(紀錄) 決定要不要
  runs: ({ before = '\uffff', limit = 50, keep = () => true } = {}) => wrap(['runs'], 'readonly', (t) => { const out = []; t.objectStore('runs').index('at').openCursor(IDBKeyRange.upperBound(before, true), 'prev').onsuccess = (e) => { const c = e.target.result; if (!c || out.length >= limit) return; if (keep(c.value)) out.push(c.value); c.continue(); }; return out; }, (m) => [...m.runs.values()].filter((r) => r.startedAt < before && keep(r)).sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, limit)),
  estimate: async () => { try { const e = await navigator.storage.estimate(); return { used: e.usage || 0, quota: e.quota || 0, persisted: await navigator.storage.persisted?.() || false }; } catch { return { used: 0, quota: 0, persisted: false }; } },
  persist: async () => { try { return await navigator.storage.persist(); } catch { return false; } }
};
