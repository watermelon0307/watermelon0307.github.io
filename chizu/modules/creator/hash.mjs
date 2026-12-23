// 版本雜湊：把一個作品的內容算成一串 SHA-256。內容差一個字，那一串就完全不同，所以能說明「那時候就是這個樣子」。
// 會變但不算內容的（看到哪裡、排序、同步時間）不算進去；圖片、模型算的是檔案本身。
import { store } from '../../core/store.mjs';
import { blobIdsIn, blobs } from '../../core/blobs.mjs';
import { titleOf } from '../../core/registry.mjs';
import { assetsOf, castOf, designOf, loreOf, mine } from './data.mjs';

const SKIP = new Set(['updatedAt', 'createdAt', 'deletedAt', 'sample', 'order', 'archived', 'pinned', 'fav', 'seen', 'view', 'thumb', 'home', 'collectionId', 'rights', 'openedAt', 'rev', 'by']);
/** 欄位順序不影響結果；空的欄位當作沒有寫 */
export function stable(v) {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']'; if (v && typeof v === 'object') return '{' + Object.keys(v).filter((k) => !SKIP.has(k) && !empty(v[k])).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'; return JSON.stringify(v ?? null);
}
const empty = (x) => x === undefined || x === null || x === '' || x === false || (Array.isArray(x) && !x.length) || (typeof x === 'object' && !Array.isArray(x) && !Object.keys(x).length);
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function sha256(data) { if (!globalThis.crypto?.subtle) throw new Error('這個網址不是加密連線，算不了雜湊。用 https 打開再試。'); return hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? new TextEncoder().encode(data) : data)); }
export const PARTS = { character: '角色', lore: '設定', design: '企劃書', story: '劇情', shots: '分鏡', motion: '動畫', asset: '素材' };
/** 作品裡有哪些東西 → [{ part, o }] */
export const contentsOf = (workId) => [...castOf(workId).map((x) => ['character', x.raw]), ...loreOf(workId).map((x) => ['lore', x.raw]), ...designOf(workId).map((x) => ['design', x.raw]), ...['story', 'shots', 'motion'].flatMap((k) => mine(k, workId).map((o) => [k, o])), ...assetsOf(workId).map((o) => ['asset', o])].map(([part, o]) => ({ part, o }));
/** 算出現在這一版 → { hash, items:[{ id, part, title, at, hash }], files:[{ id, name, size, hash }], missing } */
export async function fingerprint(w) {
  const items = [], ids = new Set(); for (const { part, o } of [{ part: 'work', o: w }, ...contentsOf(w.id)]) { items.push({ id: o.id, part, title: titleOf(o), at: o.createdAt, hash: await sha256(stable(o)) }); blobIdsIn(o, ids); } if (w.thumb) ids.delete(w.thumb);
  const files = []; let missing = 0; for (const id of [...ids].sort()) { const b = await blobs.blob(id).catch(() => null); if (!b) { missing++; continue; } files.push({ id, name: b.name || '', type: b.type, size: b.size, hash: await sha256(await b.arrayBuffer()) }); }
  const lines = [...items.map((x) => x.hash), ...files.map((x) => x.hash)].sort(); return { hash: await sha256(lines.join('\n')), items, files, missing };
}
/** 兩版差在哪 */
export function diffOf(old, now) { const a = new Map(old.items.map((x) => [x.id, x])), b = new Map(now.items.map((x) => [x.id, x])); return { changed: now.items.filter((x) => a.has(x.id) && a.get(x.id).hash !== x.hash), added: now.items.filter((x) => !a.has(x.id)), gone: old.items.filter((x) => !b.has(x.id)), files: now.files.filter((f) => !old.files.some((g) => g.hash === f.hash)).length }; }
export const saveProof = async (w, note = '') => { const f = await fingerprint(store.peek(w.id)), prev = proofsOf(w.id)[0]; return store.create('proof', { title: `${w.title}　第 ${proofsOf(w.id).length + 1} 版`, workId: w.id, at: new Date().toISOString(), note, prev: prev?.hash || null, ...f }, { label: '記下這一版' }); };
export const proofsOf = (workId) => mine('proof', workId).sort((a, b) => b.at.localeCompare(a.at));
