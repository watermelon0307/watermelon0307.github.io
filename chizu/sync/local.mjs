// 把芝芝接上同步引擎。同步自己的記錄（共同的上一版、讀到哪裡、排隊中的改動）放另一個資料庫 chizu-sync，和內容分開：它壞了，頂多重新比一次。
import { store } from '../core/store.mjs';
import { blobs } from '../core/blobs.mjs';
import { db } from '../core/db.mjs';
import { blobsIn } from './bytes.mjs';

const TABLES = ['kv', 'rows', 'files', 'gone', 'peer'], memory = Object.fromEntries(TABLES.map((t) => [t, new Map()]));
let opening = null;
const open = () => (opening ||= new Promise((ok) => {
  if (typeof indexedDB === 'undefined') return ok(null);
  let r; try { r = indexedDB.open('chizu-sync', 1); } catch { return ok(null); }
  r.onupgradeneeded = () => TABLES.forEach((t) => { if (!r.result.objectStoreNames.contains(t)) r.result.createObjectStore(t); });
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = null; }; ok(r.result); }; r.onerror = r.onblocked = () => ok(null);
}));
const done = (t) => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error || new Error('這台裝置的空間不夠，同步的記錄存不進去')); });
const span = (prefix) => (prefix ? IDBKeyRange.bound(prefix, prefix + '\uffff') : undefined);
export const book = {
  async get(table, key) { const d = await open(); if (!d) return structuredClone(memory[table].get(key)); return new Promise((ok, no) => { const r = d.transaction(table).objectStore(table).get(key); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async range(table, prefix = '') { const d = await open(); if (!d) return [...memory[table]].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, structuredClone(v)]); const s = d.transaction(table).objectStore(table), ask = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), [keys, values] = await Promise.all([ask(s.getAllKeys(span(prefix))), ask(s.getAll(span(prefix)))]); return keys.map((k, i) => [k, values[i]]); },
  /** [{ table, put:[[鍵, 值]], del:[鍵], clear:'開頭' }]，一筆交易：要嘛全部寫進去，要嘛都沒有 */
  async write(ops) {
    const d = await open(); if (!d) { for (const { table, put = [], del = [], clear } of ops) { const m = memory[table]; if (clear !== undefined) for (const k of [...m.keys()]) if (k.startsWith(clear)) m.delete(k); del.forEach((k) => m.delete(k)); put.forEach(([k, v]) => m.set(k, structuredClone(v))); } return; }
    const t = d.transaction([...new Set(ops.map((o) => o.table))], 'readwrite', { durability: 'strict' }), end = done(t);
    for (const { table, put = [], del = [], clear } of ops) { const s = t.objectStore(table); if (clear !== undefined) s.delete(span(clear)); del.forEach((k) => s.delete(k)); put.forEach(([k, v]) => s.put(v, k)); } await end;
  },
  set: (table, key, value) => book.write([{ table, put: [[key, value]] }]), del: (table, key) => book.write([{ table, del: [key] }])
};

/** 一個地點的記錄 */
export const stateOf = (place) => ({
  async load() { const [meta, rows, files] = await Promise.all([book.get('kv', 'meta:' + place), book.range('rows', place + '|'), book.range('files', place + '|')]), map = (l) => new Map(l.map(([, v]) => [v.id, v])); return { meta, rows: map(rows), files: map(files) }; },
  save: ({ meta, rows, files, drop }) => book.write([{ table: 'kv', put: [['meta:' + place, meta]] }, { table: 'rows', put: rows.map((r) => [`${place}|${r.id}`, r]), del: drop.map((i) => `${place}|${i}`) }, { table: 'files', put: files.filter(Boolean).map((f) => [`${place}|${f.id}`, f]) }]),
  clear: () => book.write([{ table: 'kv', del: ['meta:' + place, 'tree:' + place] }, { table: 'rows', clear: place + '|' }, { table: 'files', clear: place + '|' }])
});
/** 只放在記憶體的記錄：檢查備份、打開還原點時用，不碰這台的內容 */
export function scratch() {
  const kept = { meta: null, rows: new Map(), files: new Map() }, box = new Map();
  return { box, state: { load: async () => kept, clear: async () => { Object.assign(kept, { meta: null, rows: new Map(), files: new Map() }); }, save: async ({ meta, rows, files, drop }) => { kept.meta = meta; rows.forEach((r) => kept.rows.set(r.id, r)); files.forEach((f) => f && kept.files.set(f.id, f)); drop.forEach((i) => kept.rows.delete(i)); } },
    local: { list: () => [...box.values()], get: (id) => box.get(id) || null, put: (l) => l.forEach((o) => box.set(o.id, o)), destroy: async (l) => l.forEach((i) => box.delete(i)), flush: async () => {}, removed: async () => new Set(), blobIdsIn: blobsIn, blob: { get: async () => null, has: async () => false, put: async () => {} } } };
}

// ── 永久刪除要記下來：東西不在了，有可能是刪掉，也有可能是這台壞了，兩件事不能搞混 ──
let mine = 0; const quiet = new Set(), listeners = new Set();
export const onLocalChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
let watching = false;
export function watchStore() {
  if (watching) return; watching = true;
  store.on((e) => {
    if (mine || e.type === 'save-error' || e.type === 'remote') return;
    const gone = e.type === 'destroy' ? e.ids.filter((i) => !quiet.delete(i)) : e.type === 'change' ? e.changes.filter((c) => c.before && !c.after).map((c) => c.id) : [], back = e.type === 'change' ? e.changes.filter((c) => !c.before && c.after).map((c) => c.id) : [];
    if (e.type === 'destroy' && !gone.length) return; if (gone.length || back.length) book.write([{ table: 'gone', put: gone.map((i) => [i, Date.now()]), del: back }]).catch(() => {});
    listeners.forEach((f) => f(e));
  });
}
const mineToo = (fn) => { mine++; try { return fn(); } finally { mine--; } };
// 這台真的存好才算收下。store.flush() 寫不進去時回 false（不丟錯），在這裡變成說得清楚的錯誤：引擎就不會往下記成「已經收進去」，下次會再比一次
export async function stored(again = '同步') { if ((await store.flush()) === false) throw Object.assign(new Error('這台裝置的空間不夠，收進來的還沒存好'), { name: 'RepoError', code: 'full', steps: ['先不要關掉芝芝：清出一些空間（清垃圾桶、刪掉用不到的附件）後，它會自己再存一次', `存好之後再${again}一次`] }); }
export const appLocal = {
  list: () => store.everything().concat(store.everything({ trash: true })), get: (id) => store.peek(id), put: (l) => mineToo(() => store.importRaw(l, { overwrite: true })), flush: () => stored(), blobIdsIn: blobsIn,
  async destroy(ids) { ids.forEach((i) => quiet.add(i)); await store.destroy(ids); }, removed: async () => new Set((await book.range('gone')).map(([k]) => k)),
  beforeBig: async (n) => { const { createSnapshot } = await import('../flow/nodes/backup.mjs'); await createSnapshot(`同步進來 ${n} 項之前`, { by: 'sync' }); },
  blob: { get: (id) => blobs.get(id), put: (blob, f) => blobs.put(blob, { id: f.id, name: f.name }), async has(id) { const now = Date.now(); if (now - keysAt > 2000) { keysAt = now; keys = new Set(await db.keys('blobs')); } return keys.has(id) || !!(await blobs.get(id)); } }
};
let keys = new Set(), keysAt = 0;
