// 某一天發生了什麼、那時候長什麼樣子、怎麼回去。
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { snapshot, versionsOf } from '../../core/versions.mjs';
import { titleOf } from '../../core/registry.mjs';
import { ymd, addDays, toDate, fmtShort } from '../../core/time.mjs';
import { keepable } from './keep.mjs';

// 新的在前。同步或匯入進來的版本，編號的順序不一定等於時間的順序
export const versionsByTime = async (id) => (await versionsOf(id)).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
const start = (day) => toDate(day).getTime(), dayOf = (iso) => (iso ? ymd(new Date(iso)) : '');
const count = (map, day, k) => { if (!day) return; const d = map.get(day) || { add: 0, edit: 0, gone: 0 }; d[k]++; map.set(day, d); };
// 每一天各動了幾筆，給日期軸畫高低
export function activity(ix) {
  const out = new Map(), live = store.everything(), dead = store.everything({ trash: true });
  for (const o of [...live, ...dead]) { const made = dayOf(o.createdAt), last = dayOf(o.updatedAt); count(out, made, 'add'); if (o.deletedAt) count(out, dayOf(o.deletedAt), 'gone'); else if (last !== made && !ix.days[last]?.[o.id]) count(out, last, 'edit'); }
  for (const [day, d] of Object.entries(ix.days)) for (const id of Object.keys(d)) if (store.has(id)) count(out, day, 'edit');
  return out;
}
export function onDay(day, ix) {
  const all = [...store.everything(), ...store.everything({ trash: true })], add = [], edit = [], gone = [], kept = ix.days[day] || {};
  for (const o of all) { const made = dayOf(o.createdAt) === day, dead = o.deletedAt && dayOf(o.deletedAt) === day; if (dead) gone.push(o); if (made && !dead) add.push(o); if (!made && !dead && (kept[o.id] || dayOf(o.updatedAt) === day)) edit.push(o); }
  const late = (a, b) => (a.updatedAt < b.updatedAt ? 1 : -1); return { add: add.sort(late), edit: edit.sort(late), gone: gone.sort(late), n: add.length + edit.length + gone.length };
}
// 某個時刻的樣子。在那之後留的第一份，如果內容是在那之前改的，就是當時的樣子。
// → { data, exact, at }；data 是 null 表示那時候還沒有它；exact 是 false 表示那天沒有留，給最接近的一份
export function stateAt(o, versions, t) {
  if (Date.parse(o.createdAt) > t) return { data: null, exact: true }; if (Date.parse(o.updatedAt) <= t) return { data: o, exact: true, at: o.updatedAt };
  const after = versions.filter((v) => Date.parse(v.at) > t).sort((a, b) => (a.at < b.at ? -1 : 1)), hit = after.find((v) => Date.parse(v.data.updatedAt || v.data.createdAt) <= t);
  return hit ? { data: hit.data, exact: true, at: hit.at } : after[0] ? { data: after[0].data, exact: false, at: after[0].at } : { data: null, exact: false };
}
export async function statesOn(id, day) { const o = store.peek(id); if (!o) return null; const vs = await db.versionsOf(id); return { before: stateAt(o, vs, start(day) - 1), after: stateAt(o, vs, start(addDays(day, 1)) - 1) }; }

const OWN = new Set(['id', 'kind', 'version', 'rev', 'createdAt', 'updatedAt', 'syncStatus']);
// 整個換回當時的樣子（後來才加的欄位也拿掉）；換之前先留一份現在的
export async function bringBack(id, data, label = '回到之前的樣子') {
  const now = store.peek(id); if (!now) throw new Error('這一個已經永久刪除，沒辦法還原。可以另存成新的一份。'); if (keepable(now)) await snapshot(id, '還原前', { force: true });
  const patch = {}; for (const k of Object.keys(now)) if (!OWN.has(k) && !(k in data)) patch[k] = undefined; for (const [k, v] of Object.entries(data)) if (!OWN.has(k)) patch[k] = v;
  return store.update(id, patch, { label });
}
// 另存成新的一份：現在的不動
export function saveCopy(data, at) { const rest = {}; for (const [k, v] of Object.entries(data)) if (!OWN.has(k)) rest[k] = v; return store.create(data.kind, { ...rest, deletedAt: null, pinned: false, title: `${titleOf(data) || '未命名'}（${at ? fmtShort(dayOf(at)) + ' 的樣子' : '之前的樣子'}）` }, { label: '另存之前的樣子' }); }
