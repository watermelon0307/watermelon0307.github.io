// 整個芝芝的快照：每天自動留一份，還原、匯入、同步之前也留一份。只放物件（圖片檔案不重複存），壓縮後放在這台裝置。
import { db } from './db.mjs';
import { store } from './store.mjs';
import { shortId } from './id.mjs';
import { nowISO, dateOf, today, diffDays } from './time.mjs';
import { signal } from './lib.mjs';

const IX = 'cp:index', SKIP = new Set(['id', 'version', 'updatedAt', 'syncStatus', 'deletedAt']), DAYS = 7, WEEKS = 4;
export const cpSig = signal(0);
// 直接串流文字或位元組。WebKit 在換頁時可能已無法開啟臨時 Blob。
const pipe = (data, T) => new Response(new Response(data).body.pipeThrough(new T('gzip')));
// 有些 WebKit 儲存區不能寫入 Blob。新快照用 ArrayBuffer，舊的 Blob 仍能讀取。
const pack = async s => typeof CompressionStream === 'undefined'
  ? new TextEncoder().encode(s).buffer : pipe(s,CompressionStream).arrayBuffer();
async function unpack(b, zip) {
  const data = b instanceof Blob ? await b.arrayBuffer() : b;
  return zip ? pipe(data, DecompressionStream).text() : new Response(data).text();
}
export const listCheckpoints = async () => ((await db.kvGet(IX)) || []).slice().sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
/** reason：為什麼留；keep：手動留的，不會自動清掉 */
export async function checkpoint(reason = '每天自動', { keep = false } = {}) {
  await store.flush(); const list = await db.all('objects'), alive = list.filter((o) => !o.deletedAt).length, b = await pack(JSON.stringify(list)), it = { id: shortId(10), at: nowISO(), reason, keep, count: alive, size: b.byteLength, zip: typeof CompressionStream !== 'undefined' };
  await db.kvSet('cp:' + it.id, b); let ix = [it, ...(await listCheckpoints())].sort((a, z) => Date.parse(z.at) - Date.parse(a.at)); const T = today(), weeks = new Set(), auto = {}, stay = [];
  for (const x of ix) { const d = dateOf(x.at), n = diffDays(d, T), w = Math.floor(n / 7), daily = x.reason === '每天自動'; let ok = x.keep || (!daily && n < 14); if (daily) { if (n < DAYS && !auto[d]) { auto[d] = 1; ok = true; } else if (n >= DAYS && w <= WEEKS && !weeks.has(w)) { weeks.add(w); ok = true; } } if (ok) stay.push(x); else await db.kvDel('cp:' + x.id); }
  ix = stay; await db.kvSet(IX, ix); cpSig.value++; return it;
}
export async function dropCheckpoint(id) { await db.kvDel('cp:' + id); await db.kvSet(IX, (await listCheckpoints()).filter((x) => x.id !== id)); cpSig.value++; }
export async function keepCheckpoint(id, reason) { await db.kvSet(IX, (await listCheckpoints()).map((x) => (x.id === id ? { ...x, keep: true, ...(reason && { reason }) } : x))); cpSig.value++; }
export async function readCheckpoint(id) { const it = (await listCheckpoints()).find((x) => x.id === id), b = it && (await db.kvGet('cp:' + id)); if (!b) throw new Error('這一份讀不到了'); return JSON.parse(await unpack(b, it.zip)); }
const same = (a, b) => { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!SKIP.has(k) && a[k] !== b[k] && JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)) return false; return true; };
/** 從那一份到現在：gone 後來不見的、changed 後來改過的、added 後來多的 */
export function compare(old) {
  const was = new Map(old.map((o) => [o.id, o])), gone = [], changed = [], added = []; for (const o of old) { if (o.deletedAt) continue; const n = store.peek(o.id); if (!n || n.deletedAt) gone.push(o); else if (n.version !== o.version && !same(n, o)) changed.push(o); }
  for (const n of store.everything()) { const o = was.get(n.id); if (!o || o.deletedAt) added.push(n); } return { gone, changed, added };
}
const back = (o) => { if (store.has(o.id)) { const { id: _i, kind: _k, version: _v, ...data } = o; store.update(o.id, { ...data, deletedAt: null }); } else store.create(o.kind, { ...o, deletedAt: null }); };
/** 換回去。ids 沒給就是整份：後來多的移到垃圾桶。先留一份現在的，而且可以復原 */
export async function restoreCheckpoint(old, ids) {
  const d = compare(old), pick = (l) => (ids ? l.filter((o) => ids.includes(o.id)) : l), put = [...pick(d.gone), ...pick(d.changed)], del = pick(d.added); if (!ids) await checkpoint('還原之前'); if (!put.length && !del.length) return 0;
  store.tx(ids ? '換回之前的樣子' : '整個回到之前的樣子', () => { put.forEach(back); if (del.length) store.remove(del.map((o) => o.id)); }); return put.length + del.length;
}
/** 每天第一次打開時留一份（沒有東西就不用） */
export async function daily() { if (store.isTemporary() || !store.everything().length) return null; const l = await listCheckpoints(); if (l.some((x) => dateOf(x.at) === today() && x.reason === '每天自動')) return null; return checkpoint(); }
