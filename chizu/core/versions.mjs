// 時光機：重要修改前先留一份快照。同一個物件 10 分鐘內只自動留一份，最多 80 份（手動命名的永遠留著）。
import { db } from './db.mjs';
import { store } from './store.mjs';
import { nowISO } from './time.mjs';

const lastAuto = new Map();
export async function snapshot(id, reason = '自動', { label = '', force = false } = {}) {
  const o = store.peek(id); if (!o) return null;
  if (!force && !label && Date.now() - (lastAuto.get(id) || 0) < 600000) return null;
  lastAuto.set(id, Date.now());
  const key = await db.addVersion({ obj: id, at: nowISO(), reason, label, version: o.version, data: o });
  const all = (await db.versionsOf(id)).filter((v) => !v.label);
  if (all.length > 80) await db.delVersions(all.slice(0, all.length - 80).map((v) => v.key));
  return key;
}
export const versionsOf = async (id) => (await db.versionsOf(id)).reverse();
export async function restoreVersion(id, key) {
  const v = (await db.versionsOf(id)).find((x) => x.key === key); if (!v) return null;
  await snapshot(id, '還原前', { force: true });
  const { id: _i, kind: _k, version: _v, createdAt: _c, ...data } = v.data;
  return store.update(id, data, { label: '回到之前的版本' });
}
export const dropVersion = (key) => db.delVersions([key]);
// 取了名字的版本不會被自動清掉
export async function nameVersion(id, key, label) { const v = (await db.versionsOf(id)).find((x) => x.key === key); if (v) await db.putVersion({ ...v, label }); }
