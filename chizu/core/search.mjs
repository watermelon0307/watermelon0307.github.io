// 全站搜尋：筆記、待辦、日程、收藏、逐字稿、圖片裡的字、附件內文……全部進同一份索引，搜尋列、[[連結]]、相關推薦、芝芝找資料都用它。
// 索引在 Worker 裡建和查，東西多的時候存在這台裝置，下次打開只補改過的；不會送到外部。
//   search(q, …) 找字面和近義詞　　find(一句話, …) 會聽懂時間、種類、顏色、人（core/search/find.mjs）　　similar(id, k) 內容相近的
import { signal } from './lib.mjs';
import { db } from './db.mjs';
import { store, ready } from './store.mjs';
import { kindInfo, kinds, titleOf, canShareWithAI } from './registry.mjs';
import { foldText } from './find.mjs';

const KEEP = 'find.index', V = 1, BIG = 600;                                     // 不到 600 筆重建只要一瞬間，就不存了
let engine = null, opening = null, started = null, g = null, keepTimer = 0, syncTimer = 0, kept = false, noWorker = false;
const dirty = new Set();
export const searchSig = signal({ ready: false, done: 0, total: 0 });
const idle = () => new Promise((r) => (globalThis.requestIdleCallback ? requestIdleCallback(r, { timeout: 300 }) : setTimeout(r, 16)));
const skip = (o) => !o || o.deletedAt || o.secret || !kinds.has(o.kind) || !!kindInfo(o.kind).noSearch;
/** 這件東西現在能不能出現在結果裡 */
export const findable = (o, { forAI = false } = {}) => !skip(o) && !store.veiled(o) && (!forAI || canShareWithAI(o));

/** 打開索引，全部建好才回來。find() 不用等到全部建好 */
export function openSearch() {
  if (!opening) { let go; started = new Promise((r) => { go = r; }); opening = build(go).catch((e) => { opening = null; go(); throw e; }); }
  return opening;
}
async function build(go) {
  await ready; const [host, gather] = await Promise.all([import('./search/host.mjs'), import('./search/gather.mjs')]); g = gather; await g.openInside();
  const eng = await host.openEngine(noWorker), list = store.everything().filter((o) => !skip(o)).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)), old = await db.kvGet(KEEP).catch(() => null); let marks = new Map();
  if (old?.v === V && list.length >= BIG) try { await eng.call('load', old.json); marks = new Map(old.marks); } catch { /* 存壞了就重建 */ }
  kept = !!old; const here = new Set(list.map((o) => o.id)), gone = [...marks.keys()].filter((id) => !here.has(id)), todo = list.filter((o) => marks.get(o.id) !== g.markOf(o));
  if (gone.length) await eng.call('remove', gone); engine = eng; if (marks.size) go();
  let t = performance.now(), batch = [];
  for (let i = 0; i < todo.length; i++) {
    batch.push([todo[i].id, g.docOf(todo[i])]); if (performance.now() - t < 8 && batch.length < 400) continue;
    await eng.call('add', batch); batch = []; if (i > 200) go(); searchSig.value = { ready: false, done: i, total: todo.length }; await idle(); t = performance.now();
  }
  if (batch.length) await eng.call('add', batch); searchSig.value = { ready: true, done: list.length, total: list.length }; go();
  if (todo.length || gone.length || (kept && list.length < BIG)) keepSoon(15000);
  if (typeof document !== 'undefined') setTimeout(() => import('./search/quiet.mjs').then((m) => m.startQuiet(), () => {}), 6000);
  return eng;
}
// 存起來：改完一陣子才存；上鎖或刪掉的要快一點，存著的那份也不能留
function keepSoon(ms) { clearTimeout(keepTimer); keepTimer = setTimeout(() => { if (typeof document === 'undefined' || !document.hidden) keepNow().catch(() => {}); }, ms); keepTimer.unref?.(); }
async function keepNow() {
  if (!engine || !searchSig.value.ready) return; await sync(); const list = store.everything().filter((o) => !skip(o));
  if (list.length < BIG) { if (kept) { kept = false; await db.kvDel(KEEP); } return; }
  kept = true; await db.kvSet(KEEP, { v: V, at: Date.now(), json: await engine.call('dump'), marks: list.map((o) => [o.id, g.markOf(o)]) });
}
export async function rebuildSearch() { reset(); await db.kvDel(KEEP).catch(() => {}); searchSig.value = { ready: false, done: 0, total: 0 }; return openSearch(); }
function reset() { engine?.close(); engine = opening = started = null; dirty.clear(); }

/** 內容沒改、但找得到的字變了（圖片讀出字、附件讀完了） */
export function touchSearch(ids) { if (!opening) return; ids.forEach((i) => dirty.add(i)); clearTimeout(syncTimer); syncTimer = setTimeout(() => sync().catch(() => {}), 1200); syncTimer.unref?.(); }
store.on((e) => {
  if (e.type === 'import') return reset(); const ids = e.ids || (e.changes || []).map((c) => c.id); if (!opening || !ids.length) return;
  touchSearch(ids); keepSoon(kept && ids.some((i) => skip(store.peek(i))) ? 2500 : 20000);
});
async function sync() {
  if (!engine || !dirty.size) return; const ids = [...dirty], add = [], del = []; dirty.clear();
  for (const id of ids) { const o = store.peek(id); if (skip(o)) del.push(id); else add.push([id, g.docOf(o)]); }
  if (del.length) await engine.call('remove', del); if (add.length) await engine.call('add', add);
}
/** 問索引一件事。Worker 中途停了就改在這裡重建一次 */
export async function askIndex(act, args, { whole = true } = {}) {
  await (whole ? openSearch() : (openSearch().catch(() => {}), started)); if (!engine) await openSearch();
  try { await sync(); return await engine.call(act, ...args); } catch (e) { if (noWorker || engine?.here) throw e; noWorker = true; reset(); await openSearch(); return engine.call(act, ...args); }
}

// → [{ id, object, score, hits:[{ field, from, to, snippet, marks }] }]。forAI：只回可以給 AI 看的
export async function search(q, { kinds: only, limit = 30, forAI = false, filter } = {}) {
  q = String(q || '').trim(); if (!q) return []; const { hits } = await askIndex('search', [q, { kinds: only, limit: limit * 3 }]), out = [];
  for (const r of hits) { const o = store.peek(r.id); if (!findable(o, { forAI }) || (filter && !filter(o))) continue; out.push({ ...r, object: o }); if (out.length >= limit) break; }
  return out;
}
/** 用一句想得起來的話找 → { sense, best, near, fixed, relaxed }，見 core/search/find.mjs */
export const find = async (text, opts) => (await import('./search/find.mjs')).find(text, opts);
export async function similar(id, k = 6) { return (await askIndex('similar', [id, k + 4])).map((r) => ({ ...r, object: store.peek(r.id) })).filter((r) => findable(r.object)).slice(0, k); }
// 只比對名稱，給 [[ 與 @ 選單用（不用等索引）
export function quickFind(q, { kinds: only, limit = 12, except } = {}) {
  const s = foldText(q.trim()), out = [];
  for (const o of store.everything()) { if (!findable(o) || o.id === except || (only ? !only.includes(o.kind) : kindInfo(o.kind).private)) continue; const t = foldText(titleOf(o)), i = s ? t.indexOf(s) : 0; if (i < 0) continue; out.push([i === 0 ? (t.length === s.length ? 3 : 2) : 1, o]); }
  return out.sort((a, b) => b[0] - a[0] || (a[1].updatedAt < b[1].updatedAt ? 1 : -1)).slice(0, limit).map((x) => x[1]);
}
