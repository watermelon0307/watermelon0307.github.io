// 流程的版本：每次有意義的改動留一份，說明由兩份流程的差異自動寫出來。
import { db } from '../core/db.mjs';
import { store } from '../core/store.mjs';
import { nowISO } from '../core/time.mjs';
import { diffFlows, bumpVersion } from './model.mjs';

export async function versionsOfFlow(flowId) { return (await db.versionsOf(flowId)).reverse().map((v) => ({ key: v.key, at: v.at, version: v.data.version || '1.0.0', note: v.label || v.reason || '', changes: v.changes || [], flow: v.data })); }
export async function saveVersion(flowId, note = '') {
  const flow = store.peek(flowId); if (!flow) return null; const last = (await versionsOfFlow(flowId))[0], changes = last ? diffFlows(last.flow, flow) : [];
  if (last && !changes.length && !note) return last.key;
  if (last && changes.length) store.update(flowId, { version: bumpVersion(last.version) }, { undo: false, label: '更新版本' });
  return db.addVersion({ obj: flowId, at: nowISO(), reason: changes.map((c) => c.text).join('；') || '第一個版本', label: note, changes, version: flow.version, data: store.peek(flowId) });
}
export async function restoreFlowVersion(flowId, key) {
  const v = (await versionsOfFlow(flowId)).find((x) => x.key === key); if (!v) throw new Error('找不到這個版本，可能已經清掉了。');
  await saveVersion(flowId, '還原前'); const { id, kind, createdAt, version, granted, enabled, lastRun, ...data } = v.flow;
  const next = store.update(flowId, data, { label: `回到版本 ${v.version}` }); await saveVersion(flowId, `還原到 ${v.version}`); return next;
}
