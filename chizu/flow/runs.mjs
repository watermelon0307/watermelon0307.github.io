// 執行紀錄：存在 IndexedDB 的 runs（量大，不放物件庫）。存之前先遮掉機密，太大的輸出只留摘要。
import { signal } from '../core/lib.mjs';
import { db } from '../core/db.mjs';
import { secrets } from '../core/secrets.mjs';
import { settings } from '../core/settings.mjs';
import { toISO, ymd, toDate } from '../core/time.mjs';

export const runsSig = signal(0);                                                   // 有變動就加一
const bump = () => { runsSig.value = runsSig.peek() + 1; };
const since = (days) => toISO(new Date(Date.now() - days * 86400000));
export const keepDays = () => settings.peek('flow.keepDays', 90);

const BIG = 400000, sizeOf = (v) => { try { return JSON.stringify(v)?.length || 0; } catch { return Infinity; } };
// 太大的輸出不存（cut：之後要接著跑時得重做）；不留日誌的流程只留每一步的結果狀態
export function slimRun(run) {
  const quiet = run.flow?.logging?.enabled === false && run.endedAt, nodes = Object.fromEntries(Object.entries(run.nodes || {}).map(([k, n]) => { if (quiet) return [k, { status: n.status, startedAt: n.startedAt, ms: n.ms, cost: n.cost, undoId: n.undoId, error: n.error, port: n.port }]; return [k, sizeOf(n.output) > BIG ? { ...n, cut: true, output: { $cut: true, text: String(n.output?.text ?? '').slice(0, 4000) } } : n]; }));
  return { ...run, nodes, ...(quiet ? { log: run.log.filter((l) => l.level !== 'info') } : {}) };
}
export async function saveRun(run) { await db.write('runs', [secrets.redact(slimRun(run))]); bump(); }
export async function dropOld() { const limit = Date.now() - keepDays() * 86400000, old = (await db.runs({ before: '\uffff', limit: 100000, keep: (r) => Date.parse(r.startedAt) < limit && r.endedAt })).map((r) => r.id); if (old.length) await dropRuns(old); return old.length; }
export const getRun = async (id) => (await db.get('runs', id)) || null;
/** 由新到舊。status 可以是一個或一串；before 是上一頁最後一筆的 startedAt */
export const listRuns = ({ flowId, status, days, limit = 50, before } = {}) => {
  const want = status ? new Set([].concat(status)) : null, from = days ? since(days) : '';
  return db.runs({ before: before || '\uffff', limit, keep: (r) => (!flowId || r.flowId === flowId) && (!want || want.has(r.status)) && r.startedAt >= from });
};
export async function dropRuns(ids) { await db.write('runs', [], [].concat(ids)); bump(); }
export async function exportRuns(ids) { const list = (await db.getMany('runs', [].concat(ids))).filter(Boolean); return new Blob([JSON.stringify({ type: 'chizu.flow.runs', version: 1, exportedAt: toISO(new Date()), runs: list.map((r) => secrets.redact(r)) }, null, 2)], { type: 'application/json' }); }
export async function runStats({ flowId, days = 7 } = {}) {
  const list = await listRuns({ flowId, days, limit: 5000 }), out = { total: 0, ok: 0, failed: 0, cancelled: 0, savedMinutes: 0, cost: 0, byDay: {} };
  for (const r of list) {
    if (r.mode !== 'live') continue; const day = ymd(toDate(r.startedAt)), d = (out.byDay[day] ||= { total: 0, ok: 0, failed: 0, cancelled: 0, cost: 0 }), kind = r.status === 'completed' || r.status === 'partial' ? 'ok' : r.status === 'cancelled' || r.status === 'rolled_back' ? 'cancelled' : r.status === 'failed' || r.status === 'timed_out' ? 'failed' : null;
    out.total++; d.total++; out.cost += r.cost || 0; d.cost += r.cost || 0; if (kind) { out[kind]++; d[kind]++; }
    if (kind === 'ok') out.savedMinutes += Object.values(r.nodes || {}).filter((n) => n.status === 'done').length;
  }
  return out;
}
