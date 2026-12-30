// 聊天上傳、相簿分享和角色影片共用舊版身分資料庫。沒有影片操作時不用開庫。
const bytesFormat = 'warmth.chat.video/bytes-1';
// 小檔才可以在記憶體中轉換。一般 Blob 寫入沿用各入口原本的容量限制。
const maxCopy = 16 * 1024 * 1024;

function check(current) {
  if (!current()) throw new DOMException('已經換了身分', 'AbortError');
}

function openVideos() {
  return new Promise((resolve, reject) => {
    const q = indexedDB.open('warmth-chat-video', 1);
    let blocked = false;
    q.onupgradeneeded = () => {
      if (blocked) { q.transaction.abort(); return; }
      if (!q.result.objectStoreNames.contains('v')) q.result.createObjectStore('v');
    };
    q.onblocked = () => { blocked = true; reject(new Error('正由其他分頁使用')); };
    q.onerror = () => reject(q.error || new Error('打不開影片庫'));
    q.onsuccess = () => {
      const db = q.result;
      if (blocked) { db.close(); return; }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

// 等整筆交易完成。WebKit 可能先送 request.error 再送 transaction.abort，保留最初的原因。
function transact(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('v', mode);
    let req, cause;
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = event => { cause ||= event.target.error; };
    tx.onabort = () => reject(cause || tx.error || new Error('存取影片中斷'));
    try { req = fn(tx.objectStore('v')); }
    catch (error) {
      cause = error;
      try { tx.abort(); } catch { reject(error); }
    }
  });
}

export async function videoTransaction(mode, fn, current) {
  check(current);
  const db = await openVideos();
  try {
    check(current);
    const result = await transact(db, mode, fn);
    check(current);
    return result;
  } finally { db.close(); }
}

export async function saveVideo(key, blob, name, current) {
  check(current);
  if (!key || !blob?.size || typeof blob.arrayBuffer !== 'function') throw new Error('讀不到影片');
  const db = await openVideos();
  try {
    const put = data => {
      check(current);
      return transact(db, 'readwrite', s => s.put({ ...data, name: String(name || '').slice(0, 80), at: Date.now() }, key));
    };
    try { await put({ blob }); }
    catch (error) {
      // 部分 WebKit 暫存環境允許 IndexedDB，卻無法直接儲存 Blob/File。
      // 容量不足、其他資料庫錯誤、過大的檔案都不再重試。
      const unsupported = error.name === 'DataCloneError' ||
        (error.name === 'UnknownError' && /blob|file data/i.test(error.message));
      if (!unsupported || blob.size > maxCopy) throw error;
      check(current);
      const bytes = await blob.arrayBuffer();
      if (bytes.byteLength !== blob.size) throw new Error('影片資料不完整');
      await put({ format: bytesFormat, bytes, type: blob.type, size: blob.size });
    }
    check(current);
  } finally { db.close(); }
}

export function videoBlob(record) {
  if (record?.blob instanceof Blob && record.blob.size) return record.blob;
  if (record?.format !== bytesFormat || !(record.bytes instanceof ArrayBuffer) ||
      !record.size || record.size !== record.bytes.byteLength || record.size > maxCopy ||
      typeof record.type !== 'string') return null;
  return new Blob([record.bytes], { type: record.type });
}

// Owned by the inbox. Loading the full picker is unnecessary for a
// scheduled sweep. Verify references and identity again before deletion.
export async function sweepChatVideos(W, current) {
  if (!current()) return false;
  const cutoff=Date.now()-30*86400000, candidates=new Map();
  const vtx = (mode, fn) => videoTransaction(mode, fn, current);
  await vtx('readonly',s=>{
    const cursor=s.openCursor();
    cursor.onsuccess=()=>{
      const x=cursor.result;
      if (!x || !current()) return;
      const at=x.value?.at;
      if (typeof x.key==='string' && Number.isFinite(at) && at>0 && at<cutoff) candidates.set(x.key,at);
      x.continue();
    };
  });
  if (!current()) return false;
  if (!candidates.size) return true;

  // 軟刪除的訊息仍算引用。切換帳戶、更換存檔、還原或收到訊息都放棄本輪。
  const raw=window.top.YWVecMemApp?.db?.raw, revision=raw?.messageRevision;
  const stable=()=>current() && window.top.YWVecMemApp?.db?.raw===raw && !raw.inTx && raw.messageRevision===revision;
  if (!Number.isSafeInteger(revision) || !stable()) return false;
  const r=await W.api('/api/chat-videos');
  if (!stable() || !Array.isArray(r?.keys) || r.keys.some(k=>typeof k!=='string')) return false;
  for (const key of r.keys) candidates.delete(key);
  if (candidates.size) await vtx('readwrite',s=>{
    if (!stable()) return;
    // 讀回時間再刪，避免在核對引用期間以同一把 key 重送。
    for (const [key,at] of candidates) {
      const get=s.get(key);
      get.onsuccess=()=>{
        if (!stable()) { s.transaction.abort(); return; }
        if (get.result?.at===at) s.delete(key);
      };
    }
  });
  return stable();
}
