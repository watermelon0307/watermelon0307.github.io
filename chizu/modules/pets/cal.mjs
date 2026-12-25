// 日曆聯動：勾了「放進日曆」的安排，在日程裡有同一件。兩邊改日期都會跟著變；編號固定，不會重複。
import { store } from '../../core/store.mjs';
import { atISO, localTz } from '../../core/time.mjs';

export const IN_CAL = ['vaccine', 'wormin', 'wormout', 'checkup', 'visit', 'groom'];
export const wants = (x) => x.cal ?? IN_CAL.includes(x.type);
const idOf = (id) => 'event_pet_' + id.replace(/^\w+?_/, '');
const SILENT = { undo: false, label: '更新日曆' };
function push(x) {
  const id = idOf(x.id), was = store.peek(id), p = store.peek(x.petId), on = !x.deletedAt && !x.paused && x.next && wants(x) && p && !p.deletedAt && !p.passed; if (!on) { if (was && !was.deletedAt) store.remove(id, SILENT); return; }
  const v = { title: `${p.title} ${x.title}`, startAt: x.time ? atISO(x.next, x.time) : x.next, endAt: x.time ? atISO(x.next, `${String(Math.min(23, +x.time.slice(0, 2) + 1)).padStart(2, '0')}:${x.time.slice(3)}`) : x.next, allDay: !x.time, location: x.clinic || '' };
  if (!was) store.create('event', { id, ...v, timezone: localTz(), category: 'life', petPlan: x.id, reminders: [] }, SILENT); else if (was.deletedAt || Object.keys(v).some((k) => was[k] !== v[k])) store.update(id, { ...v, deletedAt: null }, SILENT);
}
function pull(e) { const x = store.peek(e.petPlan); if (!x || x.deletedAt || !x.next) return; if (e.deletedAt) return; const d = e.startAt.slice(0, 10), t = e.allDay ? null : e.startAt.slice(11, 16); if (d !== x.next || (t || null) !== (x.time || null)) store.update(x.id, { next: d, time: t }, { undo: false, label: '照日曆改日期' }); }
export function bootCal() {
  let busy = false; store.on((e) => { if (e.type !== 'change' || busy || !e.changes?.length) return; const plans = e.changes.filter((c) => (c.after || c.before)?.kind === 'petplan'), evs = e.changes.filter((c) => c.after?.kind === 'event' && c.after.petPlan), pets = e.changes.filter((c) => c.after?.kind === 'pet' && c.before && (c.before.title !== c.after.title || c.before.passed !== c.after.passed || c.before.deletedAt !== c.after.deletedAt)); if (!plans.length && !evs.length && !pets.length) return;
    setTimeout(() => { busy = true; try { for (const c of evs) if (!plans.length && c.before && c.after) pull(store.peek(c.id)); for (const c of plans) { const x = store.peek(c.id) || { ...c.before, deletedAt: 1 }; push(x); } for (const c of pets) for (const x of store.where('petplan', (y) => y.petId === c.id)) push(x); } finally { busy = false; } }); });
}
/** 生日、到家日：每年一次 */
export function addYearly(p, what) { const d = what === 'birth' ? p.birth : p.home, id = `event_pet_${what}_${p.id.replace(/^\w+?_/, '')}`; if (!d) return null; const v = { title: `${p.title}${what === 'birth' ? '生日' : '到家紀念日'}`, startAt: d, endAt: d, allDay: true, recurrence: { freq: 'yearly', interval: 1 }, category: 'life', timezone: localTz() }; return store.peek(id) ? store.update(id, { ...v, deletedAt: null }, { label: '放進日曆' }) : store.create('event', { id, ...v }, { label: '放進日曆' }); }
export const hasYearly = (p, what) => { const o = store.get(`event_pet_${what}_${p.id.replace(/^\w+?_/, '')}`); return !!o && !o.deletedAt; };
