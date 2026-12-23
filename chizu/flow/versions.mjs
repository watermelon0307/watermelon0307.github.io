// 流程的版本：有意義的改動自動留一份（拖動位置、換說明不算），說明由兩份流程的差異寫出來，隨時可以還原。
import { db } from '../core/db.mjs';
import { store } from '../core/store.mjs';
import { nowISO } from '../core/time.mjs';
import { diffFlows, bumpVersion } from './model.mjs';

const KEEP = 80, QUIET = 20000;                                                      // 停手 20 秒才留，邊改邊存不會留下一堆
const listOf = async (id) => (await db.versionsOf(id)).reverse();
/** 由新到舊 → [{ key, at, version, note, changes, flow }] */
export async function versionsOfFlow(flowId) { return (await listOf(flowId)).map((v) => ({ key: v.key, at: v.at, version: v.data.version || '1.0.0', note: v.label || v.reason || '', changes: v.changes || [], flow: v.data })); }
// 多了、少了步驟或換觸發方式算中版號，其他小改算小版號
const sizeOf = (changes) => (changes.some((c) => /add|remove|trigger/.test(c.what || '') || /^(?:新增|刪除|拿掉)/.test(c.text || '')) ? 'minor' : 'patch');
const lines = new Map();
/** 留一個版本。和上一版沒有差別、又沒有寫說明時不留，回傳上一版的 key */
export function saveVersion(flowId, note = '') { const next = (lines.get(flowId) || Promise.resolve()).catch(() => {}).then(() => keep(flowId, note)); lines.set(flowId, next); return next; }
async function keep(flowId, note) {
  const flow = store.peek(flowId); if (!flow || flow.deletedAt) return null; const old = await listOf(flowId), last = old[0], changes = last ? diffFlows(last.data, flow) : []; if (last && !changes.length && !note) return last.key;
  if (last && !changes.length && !last.label) { const { key, ...same } = last; await db.delVersions([key]); return db.addVersion({ ...same, label: note }); }   // 剛才自動留的就是這一版，替它取名字就好
  if (last && changes.length) store.update(flowId, { version: bumpVersion(last.data.version || '1.0.0', sizeOf(changes)) }, { undo: false, keepTime: true, label: '更新版本' });
  const text = changes.map((c) => c.text), reason = !last ? '第一個版本' : text.length > 3 ? `${text.slice(0, 3).join('；')}，還有 ${text.length - 3} 處` : text.join('；') || '沒有變動', key = await db.addVersion({ obj: flowId, at: nowISO(), reason, label: note, changes, data: structuredClone(store.peek(flowId)) });
  const extra = old.slice(KEEP - 1).filter((v) => !v.label).map((v) => v.key); if (extra.length) await db.delVersions(extra); return key;
}
/** 還原到某一版。先把現在的留一份；允許過的權限與啟用狀態維持現在的，不會跟著變回去 */
export async function restoreFlowVersion(flowId, key) {
  const v = (await versionsOfFlow(flowId)).find((x) => x.key === key); if (!v) throw Object.assign(new Error('找不到這個版本，可能已經清掉了。'), { code: 'notfound' }); if (!store.peek(flowId)) throw Object.assign(new Error('找不到這條流程，可能已經刪掉了。'), { code: 'notfound' });
  await saveVersion(flowId, ''); const { id, kind, createdAt, updatedAt, deletedAt, version, syncStatus, granted, enabled, enabledAt, lastRun, pinned, archived, ...data } = v.flow;
  store.update(flowId, data, { label: `回到版本 ${v.version}` }); await saveVersion(flowId, `還原到 ${v.version}`); return store.peek(flowId);
}
/** 每一條都看一次，有改過還沒留的就補上（關掉芝芝之前來不及留的） */
export async function saveAllVersions() { for (const f of store.all('flow')) if (!f.deletedAt) await saveVersion(f.id); }
/** 值班的那一頁負責自動留版本 */
export function watchVersions(signal) {
  const timers = new Map(), later = (id) => { clearTimeout(timers.get(id)); timers.set(id, setTimeout(() => { timers.delete(id); saveVersion(id).catch((e) => console.warn('版本沒有留成功', e)); }, QUIET)); };
  const real = (c) => !c.before || ['nodes', 'trigger', 'variables', 'limits', 'title', 'executionMode', 'errorPolicy', 'errorFlowId', 'timezone'].some((k) => c.before[k] !== c.after?.[k]);
  const off = store.on((e) => { if (e.type === 'change') for (const c of e.changes) { if (c.after?.kind === 'flow' && !c.after.deletedAt && real(c)) later(c.id); } else if (e.type === 'remote') for (const id of e.ids) if (store.peek(id)?.kind === 'flow') later(id); });
  signal?.addEventListener('abort', () => { off(); for (const [id, t] of timers) { clearTimeout(t); saveVersion(id).catch(() => {}); } }, { once: true });
}
