// 餘溫的相冊：只讀不改。使用者按了「打開」才讀；私密的、刪掉的一律不看。
// 資料庫名字照原本的寫就好：同一個帳號該看到哪一份，由餘溫自己的分區規則處理。
const DB = 'warmth-album';
/** 沒有就回 null，而且不能順手建出一個空的，不然餘溫下次打開會以為是舊版 */
function openDb() {
  return new Promise((ok) => {
    let made = false, rq; try { rq = indexedDB.open(DB); } catch { ok(null); return; }
    rq.onupgradeneeded = () => { made = true; rq.transaction.abort(); }; rq.onsuccess = () => ok(rq.result); rq.onblocked = () => ok(null); rq.onerror = (e) => { e.preventDefault?.(); if (made) indexedDB.deleteDatabase(DB); ok(null); };
  });
}
async function withDb(fn) { const db = await openDb(); if (!db) return null; try { return db.objectStoreNames.contains('photos') ? await fn(db) : null; } finally { db.close(); } }
const ask = (rq) => new Promise((ok, no) => { rq.onsuccess = () => ok(rq.result); rq.onerror = () => no(rq.error); });
export const seen = (p) => p && !p.priv && !p.del && !p.video;
/** 全部看得到的照片，新的在前；沒有餘溫的相冊回 null */
export const listWarmth = () => withDb(async (db) => (await ask(db.transaction('photos', 'readonly').objectStore('photos').getAll())).filter(seen).sort((a, b) => (b.at || 0) - (a.at || 0)));
/** 有的裝置存成 Blob，有的存成一包位元組 */
export const toBlob = (v) => (!v ? null : v instanceof Blob ? v : v.format === 'warmth.album/bytes-1' && v.bytes ? new Blob([v.bytes], { type: v.type || 'image/jpeg' }) : null);
export const warmthThumb = (id) => withDb(async (db) => { const s = db.transaction('blobs', 'readonly').objectStore('blobs'); return toBlob(await ask(s.get('t:' + id))) || toBlob(await ask(s.get('o:' + id))); });
export const warmthFull = (id) => withDb(async (db) => { const s = db.transaction('blobs', 'readonly').objectStore('blobs'); return toBlob(await ask(s.get('e:' + id))) || toBlob(await ask(s.get('o:' + id))) || toBlob(await ask(s.get('t:' + id))); });
export const extOf = (type) => ({ 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic' })[type] || 'jpg';
/** 收進芝芝：複製一份過來，餘溫那邊不動 */
export async function copyIn(list) {
  const { bringIn } = await import('./bring.mjs'), { toISO } = await import('../../core/time.mjs'), { store } = await import('../../core/store.mjs'), { whoFrom } = await import('./tools.mjs'), sum = { ids: [], had: [], bad: [] };
  for (const p of list) {
    const b = await warmthFull(p.id); if (!b) { sum.bad.push(p.name || '一張照片'); continue; }
    const r = await bringIn([new File([b], p.name || `餘溫 ${p.id}.${extOf(b.type)}`, { type: b.type, lastModified: p.at || Date.now() })], { from: '餘溫相冊', note: p.note || '', tags: p.tags || [], pinned: !!p.fav, people: (p.chars || []).map((c) => whoFrom(c.name)), ...(p.at && { takenAt: toISO(new Date(p.at)) }) });
    for (const id of r.ids) if (p.place && !store.peek(id).spot?.name) store.update(id, { spot: { ...store.peek(id).spot, name: p.place } }, { undo: false }); sum.ids.push(...r.ids); sum.had.push(...r.had); sum.bad.push(...r.bad);
  } return sum;
}
