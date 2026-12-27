import { areaOf } from '../../core/privacy.mjs';
// 垃圾桶：30 天後自動清掉；清掉時一起收走已經沒有人用到的檔案。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { db } from '../../core/db.mjs';
import { blobs } from '../../core/blobs.mjs';

export const days = () => settings.get('trash.days', 30);
const HIDE = new Set(['chat',...areaOf('money').kinds]);
export const dead = () => store.everything({ trash: true }).filter((o) => !HIDE.has(o.kind)).sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt));
/** 同一次（時間完全一樣）刪掉的放在一起，可以一起放回去 */
export function batches(list) { const out = []; for (const o of list) { const g = out[out.length - 1]; if (g && g.at === o.deletedAt) { g.list.push(o); } else out.push({ key: o.id, at: o.deletedAt, list: [o] }); } return out; }
export const daysLeft = (o) => Math.max(0, Math.ceil(days() - (Date.now() - Date.parse(o.deletedAt)) / 86400000));
/** 沒有任何內容、舊版本、快照或設定用到的檔案。剛存進來一天內的不動，可能還沒寫進內容 */
export async function sweep() {
  const all = await blobs.all(); if (!all.length) return 0; await store.flush(); const text = [JSON.stringify(await db.all('objects')), JSON.stringify(await db.all('versions')), JSON.stringify(settings.dump())]; try { const { listCheckpoints, readCheckpoint } = await import('../../core/checkpoint.mjs'); for (const c of await listCheckpoints()) text.push(JSON.stringify(await readCheckpoint(c.id))); } catch { return 0; }
  const old = all.filter((b) => Date.now() - Date.parse(b.at || 0) > 86400000 && !text.some((t) => t.includes(b.id))); if (old.length) await blobs.remove(old.map((b) => b.id)); return old.length;
}
export async function purge(ids) { const n = await store.destroy(ids); await sweep(); return n; }
export async function auto() { const d = settings.peek('trash.days', 30); if (!d) return; const l = store.everything({ trash: true }).filter((o) => Date.now() - Date.parse(o.deletedAt) > d * 86400000); if (l.length) await purge(l.map((o) => o.id)); }
