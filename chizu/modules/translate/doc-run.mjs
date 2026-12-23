// 文件翻譯的工人：離開那一頁也繼續翻；每翻好一批就存，停掉、重新整理、換裝置都能從斷掉的地方接著翻。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { splitDoc } from './doc-parts.mjs';
import { translateMany } from './engine.mjs';

export const jobs = signal({});                                                       // id → { done, total }：正在翻的
const stops = new Map(), cut = new Map();
/** 切好的段落。檔案不大也要零點幾秒，所以記著 */
export function partsOf(doc) {
  const key = `${doc.id}:${doc.column ?? ''}`; if (!cut.has(key)) { const work = (async () => { let src = doc.source; if (doc.fileId) { const b = await blobs.blob(doc.fileId); if (!b) throw new Error('原本的檔案不在這台裝置上，重新選一次檔案再翻。'); src = new Uint8Array(await b.arrayBuffer()); } return splitDoc(doc.format, src, { column: doc.column, name: doc.toName }); })(); cut.set(key, work); work.catch(() => cut.delete(key)); } return cut.get(key);
}
export const isRunning = (id) => !!jobs.value[id];
export const stopDoc = (id) => stops.get(id)?.abort();
const mark = (id, v) => { const next = { ...jobs.peek() }; if (v) next[id] = v; else delete next[id]; jobs.value = next; };
export async function runDoc(id) {
  const doc = store.peek(id); if (!doc || stops.has(id)) return; const ctl = new AbortController(); stops.set(id, ctl); mark(id, { done: 0, total: 0 });
  let fresh = new Map(), last = Date.now(), coins = 0;
  // 只寫剛翻好的那幾段：翻的時候使用者可能正在改別段
  const save = (more = {}) => { if (!fresh.size && !Object.keys(more).length) return; const add = fresh; fresh = new Map(); last = Date.now(); store.update(id, (o) => { const out = [...(o.out || [])]; for (const [i, t] of add) if (!o.mine?.[i]) out[i] = t; for (let i = 0; i < out.length; i++) out[i] ??= ''; return { out, ...more }; }, { label: '翻譯文件', merge: 'transdoc' + id }); };
  try {
    const { segs } = await partsOf(doc), todo = segs.map((text, i) => ({ i, text })).filter((x) => !doc.out?.[x.i]), had = segs.length - todo.length; let n = had; mark(id, { done: n, total: segs.length }); if (doc.error) save({ error: '' });
    const left = await translateMany(todo, { from: doc.from, to: doc.to, tone: doc.tone, way: doc.way || undefined, title: doc.title, signal: ctl.signal, onUse: (u) => { coins += u.coins || 0; }, onPart: (m) => { for (const [i, t] of m) fresh.set(i, t); n += m.size; mark(id, { done: n, total: segs.length }); if (Date.now() - last > 2000) save(); } });
    save({ error: left.length ? `有 ${left.length} 段沒有翻好，按「繼續翻」再試一次。` : '', total: segs.length, coins: (doc.coins || 0) + coins });
  } catch (e) { save({ error: ctl.signal.aborted ? '' : e.message || '翻到一半停住了，按「繼續翻」接著翻。', noWay: e.code === 'none' }); } finally { stops.delete(id); mark(id, null); }
}
