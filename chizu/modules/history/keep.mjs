// 每天自動留一份：每個物件當天第一次被改之前的樣子。有了它才真的回得到某一天。
// 最近 30 天每天一份，更早的每週留一份；鎖住的、密碼箱裡的不留；加起來有上限，超過就從最舊的開始丟。
// 內容放在 db 的 versions（和手動留的版本同一個地方），這裡另外記一張小索引（kv 'history.index'）：{ days: { 日期: { 物件 id: [版本編號, 大小] } } }，打開頁面時不用把每一份都讀出來。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { settings } from '../../core/settings.mjs';
import { kindInfo } from '../../core/registry.mjs';
import { today, ymd, addDays, nowISO, startOfWeek } from '../../core/time.mjs';

const INDEX = 'history.index', FULL_DAYS = 30, ONE_MAX = 2e6;
export const indexSig = signal(0);                                                  // 索引有變，頁面跟著更新
export const keepOn = () => settings.get('history.daily', true);
export const maxMB = () => settings.get('history.max', 60);
export const readIndex = async () => (await db.kvGet(INDEX)) || { days: {} };
let line = Promise.resolve();
// 讀整張、改幾格、寫回去：兩個分頁同時做會互相蓋掉，要排隊
function guard(fn) { const work = async () => { const ix = await readIndex(), out = await fn(ix); if (out !== false) { await db.kvSet(INDEX, ix); indexSig.value++; } return out; }; const mine = line.then(() => (navigator.locks ? navigator.locks.request('chizu.history', work) : work())); line = mine.catch(() => {}); return mine; }

// 對話只會越接越長、專注紀錄寫了就不改：留了也用不到。鎖住的行程只是「不要移動」，不是機密
const SKIP = new Set(['chat', 'session', 'calendar']);
export function keepable(o) { return !!o && !SKIP.has(o.kind) && !o.secret && !(o.locked && !['event', 'task'].includes(o.kind)) && !(kindInfo(o.kind).private && o.kind !== 'health') && !kindInfo(o.kind).noHistory; }
const sizeOf = (o) => { try { return new Blob([JSON.stringify(o)]).size; } catch { return Infinity; } };

const waiting = new Map(), done = new Set(); let timer = 0;
const later = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 400));
function note(e) {
  if (e.type === 'destroy') return forget(e.ids); if (e.type !== 'change' || !settings.peek('history.daily', true)) return; const day = today(), at = nowISO();
  for (const { id, before, after } of e.changes) {
    const key = day + id; if (!before || !after || done.has(key)) continue; done.add(key);
    if (keepable(before) && ymd(new Date(before.createdAt)) < day) waiting.set(key, { o: before, day, at });   // 今天才新增的，昨天沒有它，不用留
  }
  if (waiting.size && !timer) timer = setTimeout(() => { timer = 0; later(flushKeep); }, 1200);
}
export async function flushKeep() {
  const batch = [...waiting.values()]; waiting.clear(); if (!batch.length) return 0;
  return guard(async (ix) => {
    let n = 0; for (const { o, day, at } of batch) { const d = (ix.days[day] ||= {}); if (d[o.id]) continue; const bytes = sizeOf(o); if (bytes > ONE_MAX) continue; d[o.id] = [await db.addVersion({ obj: o.id, at, reason: '每天', label: '', version: o.version, data: o, bytes }), bytes]; n++; }
    await trim(ix); return n;
  });
}
const forget = (ids) => guard((ix) => { let hit = false; for (const [day, d] of Object.entries(ix.days)) { for (const id of ids) if (d[id]) { delete d[id]; hit = true; } if (!Object.keys(d).length) delete ix.days[day]; } return hit; });

export const sizeIn = (ix) => { let n = 0, bytes = 0; for (const d of Object.values(ix.days)) for (const [, b] of Object.values(d)) { n++; bytes += b; } return { n, bytes }; };
// 30 天以前的，同一個物件一週只留最早那一份（＝那一週開始前的樣子）；再看總量
async function trim(ix) {
  const edge = addDays(today(), -FULL_DAYS), days = Object.keys(ix.days).sort(), weeks = new Set(), out = [];
  for (const day of days) { if (day >= edge) break; for (const id of Object.keys(ix.days[day])) { const w = startOfWeek(day, 1) + id; if (weeks.has(w)) { out.push(ix.days[day][id][0]); delete ix.days[day][id]; } else weeks.add(w); } }
  let { bytes } = sizeIn(ix); const max = settings.peek('history.max', 60) * 1e6;
  for (const day of days) { if (bytes <= max || day === today()) break; for (const [id, [key, b]] of Object.entries(ix.days[day])) { out.push(key); bytes -= b; delete ix.days[day][id]; } }
  for (const day of days) if (!Object.keys(ix.days[day]).length) delete ix.days[day];
  if (out.length) await db.delVersions(out); return out.length;
}
export const tidyKeep = () => guard(async (ix) => (await trim(ix)) > 0);
export const clearKeep = () => guard(async (ix) => { const keys = Object.values(ix.days).flatMap((d) => Object.values(d).map(([k]) => k)); if (keys.length) await db.delVersions(keys); ix.days = {}; done.clear(); });

let started = false;
/** 開始每天留一份；回傳要接在資料變動上的那個函式 */
export function startKeep() {
  if (started) return note; started = true;
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushKeep().catch(() => {}); }); addEventListener('pagehide', () => { flushKeep().catch(() => {}); });
  setTimeout(() => tidyKeep().catch((e) => console.warn('舊版本沒有整理成', e)), 12000); return note;
}
