// 執行紀錄：存在 IndexedDB 的 runs（量大，不放物件庫）。存之前先遮掉機密，太大的輸出只留摘要。
import { signal } from '../core/lib.mjs';
import { db } from '../core/db.mjs';
import { secrets } from '../core/secrets.mjs';
import { settings } from '../core/settings.mjs';
import { toISO, ymd, toDate, nowISO } from '../core/time.mjs';
import { nodeType } from './registry.mjs';

export const runsSig = signal(0);                                                   // 有變動就加一
const bump = () => { runsSig.value = runsSig.peek() + 1; }, since = (days) => toISO(new Date(Date.now() - days * 86400000));
let soon = 0;
/** 引擎每存一次紀錄就會叫。跑的時候一秒好幾次，畫面不用跟著一直重讀；跑完的馬上通知 */
export function touched(run) { if (run?.endedAt) { clearTimeout(soon); soon = 0; bump(); } else soon ||= setTimeout(() => { soon = 0; bump(); }, 400); }
export const keepDays = () => Number(settings.get('flow.keepDays', 90)) || 0;

export async function saveRun(run) { await db.write('runs', [secrets.redact(run)]); bump(); }
export const getRun = async (id) => (id && (await db.get('runs', id))) || null;
/** 由新到舊。status 可以是一個或一串；before 是上一頁最後一筆的 startedAt */
export const listRuns = ({ flowId, status, days, limit = 50, before } = {}) => {
  const want = status ? new Set([].concat(status)) : null, from = days ? since(days) : '';
  return db.runs({ before: before || '\uffff', limit, keep: (r) => (!flowId || r.flowId === flowId) && (!want || want.has(r.status)) && Date.parse(r.startedAt) >= (from ? Date.parse(from) : 0) }).then((l) => l.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)));   // 換過時區的裝置，存的順序不一定是真的先後
};
/** 刪掉紀錄，連同留著接著跑、撤銷用的內容 */
export async function dropRuns(ids) {
  const list = [].concat(ids).filter(Boolean); await db.write('runs', [], list); const mine = new Set(list), keys = (await db.keys('kv')).filter((k) => typeof k === 'string' && /^flow\.(?:out|undo):/.test(k) && mine.has(k.split(':')[1]));
  for (const k of keys) await db.kvDel(k); bump();
}
/** 匯出成 JSON 檔（Blob），一樣遮掉機密 */
export async function exportRuns(ids) { const list = (await db.getMany('runs', [].concat(ids))).filter(Boolean); return new Blob([JSON.stringify({ type: 'chizu.flow.runs', version: 1, exportedAt: nowISO(), runs: list.map((r) => secrets.redact(r)) }, null, 2)], { type: 'application/json' }); }
/** 超過保留天數的清掉（設定 flow.keepDays，0＝一直留著）；沒跑完的不動 */
export async function cleanRuns() {
  const days = Number(settings.peek('flow.keepDays', 90)) || 0; if (!days) return 0; const old = await db.runs({ before: since(days), limit: 2000, keep: (r) => !!r.endedAt }); if (old.length) await dropRuns(old.map((r) => r.id)); return old.length;
}

const OK = new Set(['completed', 'partial']), BAD = new Set(['failed', 'timed_out']), STOPPED = new Set(['cancelled', 'rolled_back']);
const kindOf = (r) => (OK.has(r.status) ? 'ok' : BAD.has(r.status) ? 'failed' : STOPPED.has(r.status) ? 'cancelled' : null);
// 省下的時間：同一件事自己動手大概要幾分鐘。判斷、等待、確認不算；迴圈每一輪都算
const BY_HAND = { data: 0.5, ai: 3, action: 1, code: 1 };
const savedIn = (r) => { const types = new Map((r.flow?.nodes || []).map((n) => [n.id, BY_HAND[nodeType(n.type)?.group] || 0])); let sum = 0; for (const [k, s] of Object.entries(r.nodes || {})) if (s.status === 'done') sum += types.get(k.slice(k.lastIndexOf('.') + 1)) || 0; return sum; };
/** 這幾天的統計 → { total, ok, failed, cancelled, savedMinutes, cost, byDay:{ 日期: 同樣的數字 } }。只算真的執行的，預覽與試跑不算 */
export async function runStats({ flowId, days = 7 } = {}) {
  const list = await listRuns({ flowId, days, limit: 5000 }), blank = () => ({ total: 0, ok: 0, failed: 0, cancelled: 0, cost: 0 }), out = { ...blank(), savedMinutes: 0, byDay: {} };
  for (const r of list) { if (r.mode !== 'live' || r.source === 'subflow') continue; const d = (out.byDay[ymd(toDate(r.startedAt))] ||= blank()), kind = kindOf(r); for (const x of [out, d]) { x.total++; x.cost += r.cost || 0; if (kind) x[kind]++; } if (kind === 'ok') out.savedMinutes += savedIn(r); }
  out.savedMinutes = Math.round(out.savedMinutes); return out;
}
