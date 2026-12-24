// 檔案的索引：雜湊、縮圖指紋、尺寸、拍攝時間、文件裡的字。都是從檔案算出來的，不見了再算一次就有。
// 放在 kv，blob id 只能當「鍵」：放成「值」的話，清理檔案時會以為有人在用。
import { signal } from '../../core/lib.mjs';
import { db } from '../../core/db.mjs';
import { blobs } from '../../core/blobs.mjs';

const KEY = 'files.about', TEXT = 'files.text:', THUMB = 'files.thumb:', FINE = 'files.fine:', PAPER = 'files.paper1:';   // samePaper 的比法改了，PAPER 的數字要加一：舊的結果才不會被拿來用
let map = {}, loading = null, timer = 0; const texts = new Map(); let textsLoading = null;
export const aboutTick = signal(0), indexing = signal(null);                   // indexing：{ done, total }，正在讀文件內容
export const aboutOf = (id) => map[id] || {};
export const loadAbout = () => (loading ||= db.kvGet(KEY).then((m) => { map = m || {}; aboutTick.value++; }, () => {}));
const save = () => { clearTimeout(timer); timer = setTimeout(() => db.kvSet(KEY, map).catch(() => {}), 800); };
export function setAbout(id, patch) { map = { ...map, [id]: { ...map[id], ...patch } }; aboutTick.value++; save(); }

export const textOf = (id) => texts.get(id) || '';
/** 之前讀過的內容，第一次搜尋時才載入 */
export const loadTexts = () => (textsLoading ||= (async () => { const keys = (await db.keys('kv')).filter((k) => typeof k === 'string' && k.startsWith(TEXT)), vals = await db.getMany('kv', keys); keys.forEach((k, i) => { if (typeof vals[i] === 'string') texts.set(k.slice(TEXT.length), vals[i]); }); aboutTick.value++; })().catch(() => {}));
export function keepText(id, text) { texts.set(id, text); db.kvSet(TEXT + id, text).catch(() => {}); setAbout(id, { read: 1 }); }
export const thumbOf = (id) => db.kvGet(THUMB + id), keepThumb = (id, blob) => db.kvSet(THUMB + id, blob).catch(() => {});
/** 細看用的資料（fine.mjs）。比較大份，一張一筆分開放，要比的時候才讀 → [資料或 undefined] */
export const finesOf = (ids) => db.getMany('kv', ids.map((i) => FINE + i)).catch(() => []), keepFine = (id, v) => db.kvSet(FINE + id, v).catch(() => {});
/** 兩張白紙黑字用大圖比過的結果（fine.mjs 的 samePaper，一次要解開兩張大圖，是掃描裡最慢的一步）。一對一筆，檔案編號只放在鍵裡 → true／false；還沒比過是 undefined */
const papers = new Map(), pairKey = (a, b) => PAPER + (a < b ? `${a}|${b}` : `${b}|${a}`);
export async function paperOf(a, b) { const k = pairKey(a, b); if (!papers.has(k)) { const v = await db.kvGet(k).catch(() => undefined); if (v !== 1 && v !== 0) return undefined; papers.set(k, v === 1); } return papers.get(k); }
export function keepPaper(a, b, same) { const k = pairKey(a, b); papers.set(k, !!same); db.kvSet(k, same ? 1 : 0).catch(() => {}); }
/** 檔案不在了，算過的東西一起清掉 */
export async function forget(ids) { const gone = ids.filter((i) => map[i]); if (gone.length) { map = { ...map }; gone.forEach((i) => delete map[i]); save(); } ids.forEach((i) => texts.delete(i)); for (const k of [...papers.keys()]) if (ids.some((i) => k.includes(i))) papers.delete(k);
  const pairs = await db.keys('kv').then((l) => l.filter((k) => typeof k === 'string' && k.startsWith(PAPER) && ids.some((i) => k.includes(i))), () => []); await db.kvWrite([], [...ids.flatMap((i) => [TEXT + i, THUMB + i, FINE + i]), ...pairs]).catch(() => {}); }

let queue = [], running = false;
const READABLE = new Set(['pdf', 'doc', 'sheet', 'slide', 'text', 'book', 'code']);
export const canRead = (r) => READABLE.has(r.type) && r.size < 60e6 && aboutOf(r.id).read === undefined;
/** 背景讀文件內容，一次一份。讀不了的也記下來，不會每次重試 */
export function readAll(rows) {
  const has = new Set(queue.map((r) => r.id)); queue.push(...rows.filter((r) => canRead(r) && !has.has(r.id))); if (running || !queue.length) return; running = true;
  (async () => {
    let done = 0; const { textOfFile } = await import('./read-text.mjs');
    while (queue.length) { const r = queue.shift(); indexing.value = { done: done++, total: done + queue.length }; try { const b = await blobs.blob(r.id), t = b ? await textOfFile(b, r.name) : ''; keepText(r.id, t); } catch { setAbout(r.id, { read: 0 }); } await new Promise((ok) => setTimeout(ok, 30)); }
  })().finally(() => { running = false; indexing.value = null; });
}
/** 圖片描述（請芝芝看圖寫的、自己寫的）攤成一串字。o 是 media 物件，或檔案櫃的一列 */
export const sceneText = (o) => (o?.scene ? [o.scene.text, ...(o.scene.words || [])].filter(Boolean).join(' ') : '');
