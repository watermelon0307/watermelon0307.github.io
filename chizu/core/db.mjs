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
    let reason;
    // 以整筆交易的結果為準。個別要求出錯時，tx.error 可能還沒設定。
    tx.onerror = e => { reason ||= e.target.error; };
    tx.onabort = () => no(reason || tx.error || new Error('資料庫寫入中斷'));
    try { out = fn(tx); }
    catch (e) {
      // 例如第二個值無法複製，第一個值也不能單獨寫入。
      try { tx.abort(); } catch { /* 已結束 */ }
      no(e);
    }
  });
}
const wrap = async (stores, mode, fn, fallback) => { if (memory) return fallback(mem()); const r = await run(stores, mode, fn); return memory ? fallback(mem()) : r; };

// 部分 WebKit 暫存環境支援 IndexedDB，但不能在交易中寫入 Blob。
// 只有瀏覽器拒絕檔案物件才退回二進位內容。讀出時統一轉回 Blob，舊資料無須搬移。
let binaryOnly = false;
const asFile = row => row?.blob instanceof ArrayBuffer
  ? { ...row, blob: new Blob([row.blob], { type:row.mime || '' }) } : row;
function readRows(store, result) {
  return store !== 'blobs' ? result : result.then(x => Array.isArray(x) ? x.map(asFile) : asFile(x));
}
async function writeRows(store, rows, commit) {
  if (store !== 'blobs' || !rows.some(r => r.blob instanceof Blob)) return commit(rows);
  if (!binaryOnly) {
    try { return await commit(rows); }
    catch (e) {
      if (e.name !== 'DataCloneError' && !(e.name === 'UnknownError' && /blob|file data/i.test(e.message))) throw e;
    }
  }
  const values = await Promise.all(rows.map(async r => r.blob instanceof Blob
    ? { ...r, blob:await r.blob.arrayBuffer(), mime:r.mime || r.blob.type } : r));
  const saved = await commit(values);
  binaryOnly = true;
  return saved;
}

export const db = {
  all: (store) => readRows(store,wrap([store], 'readonly', (t) => t.objectStore(store).getAll(), (m) => [...m[store].values()])),
  get: (store, key) => readRows(store,wrap([store], 'readonly', (t) => t.objectStore(store).get(key), (m) => m[store].get(key))),
  getMany: (store, keys) => readRows(store,wrap([store], 'readonly', (t) => { const s = t.objectStore(store), out = []; keys.forEach((k, i) => { s.get(k).onsuccess = (e) => { out[i] = e.target.result; }; }); return out; }, (m) => keys.map((k) => m[store].get(k)))),
  keys: (store) => wrap([store], 'readonly', (t) => t.objectStore(store).getAllKeys(), (m) => [...m[store].keys()]),
  // puts：要寫入的物件；dels：要刪掉的 id。同一個交易裡完成，不會只寫一半
  write: (store, puts = [], dels = []) => writeRows(store,puts,values=>wrap([store], 'readwrite', (t) => { const s = t.objectStore(store); values.forEach((o) => s.put(o)); dels.forEach((k) => s.delete(k)); }, (m) => { values.forEach((o) => m[store].set(o.id, o)); dels.forEach((k) => m[store].delete(k)); })),
  // 回存照片只新增，不覆蓋剛由另一分頁寫入的同名附件。碰到衝突時整批取消。
  addBlobs: values=>writeRows('blobs',values,rows=>wrap(['blobs'],'readwrite',t=>{
    const table=t.objectStore('blobs');
    rows.forEach(row=>table.add(row));
  },m=>{
    const keys=new Set();
    for(const row of rows){
      if(m.blobs.has(row.id)||keys.has(row.id))throw Error('已有相同的照片編號。');
      keys.add(row.id);
    }
    rows.forEach(row=>m.blobs.set(row.id,row));
  })),
  kvGet: (key) => wrap(['kv'], 'readonly', (t) => t.objectStore('kv').get(key), (m) => m.kv.get(key)),
  kvSet: (key, val) => wrap(['kv'], 'readwrite', (t) => { t.objectStore('kv').put(val, key); }, (m) => { m.kv.set(key, val); }),
  // 同一次確認的機密、資料夾與設定一起提交，寫入失敗時保留先前整組。undefined 表示移除。
  kvBatch: (entries) => wrap(['kv'], 'readwrite', (tx) => {
    const s = tx.objectStore('kv');
    for (const [key, value] of entries) if (value === undefined) s.delete(key); else s.put(value, key);
  }, (m) => {
    for (const [key, value] of entries) if (value === undefined) m.kv.delete(key); else m.kv.set(key, value);
  }),
  // 在同一筆交易內比對並寫入，避免兩個分頁同時改本機設定時覆蓋彼此。
  async kvSwap(key, old, next) {
    const same = (v) => JSON.stringify(v) === JSON.stringify(old);
    const result = await wrap(['kv'], 'readwrite', (tx) => {
      const s = tx.objectStore('kv'), out = { changed:false };
      s.get(key).onsuccess = (e) => {
        if (!same(e.target.result)) return;
        if (next === undefined) s.delete(key); else s.put(next, key);
        out.changed = true;
      };
      return out;
    }, (m) => {
      if (!same(m.kv.get(key))) return { changed:false };
      if (next === undefined) m.kv.delete(key); else m.kv.set(key,next);
      return { changed:true };
    });
    return result.changed;
  },
  kvDel: (key) => wrap(['kv'], 'readwrite', (t) => { t.objectStore('kv').delete(key); }, (m) => { m.kv.delete(key); }),
  versionsOf: (obj) => wrap(['versions'], 'readonly', (t) => t.objectStore('versions').index('obj').getAll(obj), (m) => [...m.versions.values()].filter((v) => v.obj === obj)),
  addVersion: (v) => wrap(['versions'], 'readwrite', (t) => t.objectStore('versions').add(v), (m) => { const key = ++m.n; m.versions.set(key, { ...v, key }); return key; }),
  putVersion: (v) => wrap(['versions'], 'readwrite', (t) => t.objectStore('versions').put(v), (m) => { m.versions.set(v.key, v); return v.key; }),
  delVersions: (keys) => wrap(['versions'], 'readwrite', (t) => { keys.forEach((k) => t.objectStore('versions').delete(k)); }, (m) => { keys.forEach((k) => m.versions.delete(k)); }),
  // 執行紀錄由新到舊一批一批讀；keep(紀錄) 決定要不要
  runs: ({ before = '\uffff', limit = 50, keep = () => true } = {}) => wrap(['runs'], 'readonly', (t) => { const out = []; t.objectStore('runs').index('at').openCursor(IDBKeyRange.upperBound(before, true), 'prev').onsuccess = (e) => { const c = e.target.result; if (!c || out.length >= limit) return; if (keep(c.value)) out.push(c.value); c.continue(); }; return out; }, (m) => [...m.runs.values()].filter((r) => r.startedAt < before && keep(r)).sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, limit)),
  estimate: async () => { try { const e = await navigator.storage.estimate(); return { used: e.usage || 0, quota: e.quota || 0, persisted: await navigator.storage.persisted?.() || false }; } catch { return { used: 0, quota: 0, persisted: false }; } },
  persist: async () => { try { return await navigator.storage.persist(); } catch { return false; } }
};
