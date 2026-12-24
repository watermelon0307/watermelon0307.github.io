// 一個東西在某個時候長什麼樣子、怎麼回去。那天發生了什麼見 replay.mjs。
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { snapshot, versionsOf } from '../../core/versions.mjs';
import { titleOf } from '../../core/registry.mjs';
import { ymd, addDays, toDate, fmtShort } from '../../core/time.mjs';
import { keepable } from './keep.mjs';

// 新的在前。同步或匯入進來的版本，編號的順序不一定等於時間的順序
export const versionsByTime = async (id) => (await versionsOf(id)).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
const start = (day) => toDate(day).getTime(), dayOf = (iso) => (iso ? ymd(new Date(iso)) : '');
// 某個時刻的樣子。在那之後留的第一份，如果內容是在那之前改的，就是當時的樣子。
// → { data, exact, at }；data 是 null 表示那時候還沒有它；exact 是 false 表示那天沒有留，給最接近的一份
export function stateAt(o, versions, t) {
  if (Date.parse(o.createdAt) > t) return { data: null, exact: true }; if (Date.parse(o.updatedAt) <= t) return { data: o, exact: true, at: o.updatedAt };
  const after = versions.filter((v) => Date.parse(v.at) > t).sort((a, b) => (a.at < b.at ? -1 : 1)), hit = after.find((v) => Date.parse(v.data.updatedAt || v.data.createdAt) <= t);
  return hit ? { data: hit.data, exact: true, at: hit.at } : after[0] ? { data: after[0].data, exact: false, at: after[0].at } : { data: null, exact: false };
}
export async function statesOn(id, day) { const o = store.peek(id); if (!o) return null; const vs = await db.versionsOf(id); return { before: stateAt(o, vs, start(day) - 1), after: stateAt(o, vs, start(addDays(day, 1)) - 1) }; }

const OWN = new Set(['id', 'kind', 'version', 'rev', 'createdAt', 'updatedAt', 'syncStatus', 'comments']);      // 批註和留言是後來寫下的話，回到舊的內容也留著
/** 把 now 整個換回 data 的樣子要改哪些欄位；後來才加的欄位也拿掉 */
export function patchBack(now, data) { const patch = {}; for (const k of Object.keys(now)) if (!OWN.has(k) && !(k in data)) patch[k] = undefined; for (const [k, v] of Object.entries(data)) if (!OWN.has(k)) patch[k] = v; return patch; }
// 整個換回當時的樣子；換之前先留一份現在的
export async function bringBack(id, data, label = '回到之前的樣子') {
  const now = store.peek(id); if (!now) throw new Error('這一個已經永久刪除，沒辦法還原。可以另存成新的一份。'); if (keepable(now)) await snapshot(id, '還原前', { force: true });
  return store.update(id, patchBack(now, data), { label });
}
// 只放回一段：改過的換回那時候的字；刪掉的插回去，放在它原本前面那一段的後面
export async function takeBlock(id, data, row) {
  const now = store.peek(id), old = row.a, here = now?.blocks || []; if (!now || !old) return null; if (keepable(now)) await snapshot(id, '放回一段之前', { force: true });
  let blocks = here.map((b) => (b.id === row.id ? { ...old, id: b.id, ...(b.taskId && { taskId: b.taskId }), ...(b.eventId && { eventId: b.eventId }) } : b));
  if (row.op === 'del') { const was = data.blocks || [], i = was.findIndex((b) => b.id === old.id); let at = -1; for (let k = i - 1; k >= 0 && at < 0; k--) at = here.findIndex((b) => b.id === was[k].id); blocks = [...here.slice(0, at + 1), old, ...here.slice(at + 1)]; }
  if (row.op === 'edit' && !here.some((b) => b.id === row.id)) return null;      // 在分欄裡面的，整則還原才放得回去
  return store.update(id, { blocks, ...(now.kind === 'note' && { excerpt: (await import('../notes/data.mjs')).excerptOf(blocks) }) }, { label: '放回一段' });
}
// 另存成新的一份：現在的不動
export function saveCopy(data, at) { const rest = {}; for (const [k, v] of Object.entries(data)) if (!OWN.has(k)) rest[k] = v; return store.create(data.kind, { ...rest, deletedAt: null, pinned: false, title: `${titleOf(data) || '未命名'}（${at ? fmtShort(dayOf(at)) + ' 的樣子' : '之前的樣子'}）` }, { label: '另存之前的樣子' }); }
