// 還沒跑完的執行：完整的中間結果和「做到哪裡」，重新整理、當機之後靠它接回來。
// 執行紀錄（runs）是給人看的，內容會截短；這裡是給引擎接著跑的，放在 kv：
//   flow.open:<runId>        沒跑完的執行：在哪一頁跑、觸發資料、等到什麼時候、你回覆過什麼、用掉多少時間
//   flow.out:<runId>:<key>   那一步的完整輸出。機密一樣會遮掉；遮過或太大的記成 hidden，接著跑時重新讀一次
import { db } from '../../core/db.mjs';
import { store } from '../../core/store.mjs';
import { secrets } from '../../core/secrets.mjs';
import { nowISO } from '../../core/time.mjs';
import { plain, sizeOf } from './brief.mjs';

const OPEN = 'flow.open:', OUT = 'flow.out:', UNDO = 'flow.undo:', TOO_BIG = 6e6;
const DAY = 86400000, KEEP_FAILED = 14, KEEP_LAST = 45;

export const saveOpen = (runId, data) => db.kvSet(OPEN + runId, secrets.redact(plain(data)));
export const readOpen = (runId) => db.kvGet(OPEN + runId);
export const dropOpen = (runId) => db.kvDel(OPEN + runId);
const keysWith = async (head) => (await db.keys('kv')).filter((k) => typeof k === 'string' && k.startsWith(head));
export const allOpen = async () => (await Promise.all((await keysWith(OPEN)).map(async (k) => ({ id: k.slice(OPEN.length), ...(await db.kvGet(k)) })))).sort((a, b) => a.id.localeCompare(b.id));

/** 存一步的完整輸出 */
export async function saveOut(runId, key, value, extra = {}) {
  const raw = plain(value), big = sizeOf(raw) > TOO_BIG, safe = big ? null : secrets.redact(raw);
  await db.kvSet(`${OUT}${runId}:${key}`, { at: nowISO(), out: safe, hidden: big || JSON.stringify(raw) !== JSON.stringify(safe), ...extra });
}
/** 一次執行留下的完整輸出 → Map(key → { out, hidden }) */
export async function readOuts(runId) {
  const head = `${OUT}${runId}:`, keys = await keysWith(head), got = new Map();
  for (const k of keys) got.set(k.slice(head.length), await db.kvGet(k));
  return got;
}
export const dropOut = async (runId, keys) => { for (const k of keys) await db.kvDel(`${OUT}${runId}:${k}`); };
/** 接著跑的時候開了新的一次執行：把前面做完的結果帶過去 */
export async function copyOuts(from, to, keys) { for (const [k, v] of await readOuts(from)) if (keys(k)) await db.kvSet(`${OUT}${to}:${k}`, v); }

/** 這次執行改了什麼（撤銷要用）：[{ key, id, label, at, made:{ 物件: 指紋 }, changes }] */
export const readUndo = async (runId) => (await db.kvGet(UNDO + runId)) || [];
const lines = new Map();                                                            // 同一次執行的好幾步會同時記，要排隊才不會互相蓋掉
export function addUndo(runId, entry) {
  const next = (lines.get(runId) || Promise.resolve()).catch(() => {}).then(async () => db.kvSet(UNDO + runId, [...(await readUndo(runId)), entry])); lines.set(runId, next); return next;
}
export const undoSaved = (runId) => lines.get(runId) || Promise.resolve();
export const copyUndo = async (from, to) => { const list = await readUndo(from); if (list.length) await db.kvSet(UNDO + to, list); };

/** 清掉用不到的：成功的只留每條流程最近一次（試跑單一步驟要用），沒成功的留兩週，方便接著跑 */
export async function cleanKept() {
  const now = Date.now(), ids = new Map();
  for (const k of [...(await keysWith(OUT)), ...(await keysWith(UNDO))]) { const id = k.split(':')[1]; if (!ids.has(id)) ids.set(id, []); ids.get(id).push(k); }
  for (const own of ['flow.fired:', 'flow.files:']) for (const k of await keysWith(own)) if (!store.peek(k.slice(own.length))) await db.kvDel(k);   // 流程永久刪掉了，它的次數、看到哪個檔案也不用留
  const open = new Set((await keysWith(OPEN)).map((k) => k.slice(OPEN.length))), seen = new Set(); let n = 0;
  const runs = (await db.getMany('runs', [...ids.keys()])).map((r, i) => r || { id: [...ids.keys()][i], gone: true }).sort((a, b) => (Date.parse(b.startedAt) || 0) - (Date.parse(a.startedAt) || 0));
  for (const r of runs) {
    if (open.has(r.id)) continue;
    const age = r.gone ? Infinity : now - Date.parse(r.startedAt), latest = r.status === 'completed' && !seen.has(r.flowId); if (latest) seen.add(r.flowId);
    const outsStay = !r.gone && (latest ? age < KEEP_LAST * DAY : r.status !== 'completed' && age < KEEP_FAILED * DAY), undoStays = !r.gone && age < KEEP_LAST * DAY;
    for (const k of ids.get(r.id)) if (k.startsWith(UNDO) ? !undoStays : !outsStay) { await db.kvDel(k); n++; }
  }
  return n;
}
