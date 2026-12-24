// 工作回放：某一天做了什麼，依時間排成一條；一段日子就是每天一句。
// 「回到某一天」那一頁和芝芝的 replay_day 用同一份。只說發生過的事，不打分數。
import { store } from '../../core/store.mjs';
import { occurrences, daysOfOccurrence } from '../../core/agenda.mjs';
import { titleOf } from '../../core/registry.mjs';
import { ymd, toDate, fmtDuration } from '../../core/time.mjs';
import { labelOf } from '../time/logic.mjs';

const dayOf = (iso) => (iso ? ymd(toDate(iso)) : ''), KEPT = new Set(['add', 'edit', 'gone']);
/** 動過的東西（新增、改過、刪掉），和「做過的事」（日程、做完、專注）分開看 */
export const touched = (r) => KEPT.has(r.what);

/**
 * 一段日子裡每一天的紀錄 → Map(日期 → 一列一列，照時間排)
 * 一列：{ what: event｜done｜time｜add｜edit｜gone, o, title, at（不知道幾點是 null）, end, minutes, focus }
 * ok(o) 可以再擋掉一些：芝芝的工具用它拿掉不給看的東西。鎖著的空間一律不列。
 */
export function collect(from, to, ix, { ok = () => true, now = Date.now() } = {}) {
  const out = new Map(), told = new Set(), mine = (o) => !store.veiled(o) && ok(o);
  const put = (day, r) => { if (!day || day < from || day > to) return; told.add(`${day}|${r.what}|${r.o.id}`); (out.get(day) || out.set(day, []).get(day)).push(r); };
  for (const o of occurrences(from, to)) {
    if (!mine(o.event) || (!o.allDay && +toDate(o.startAt) > now)) continue;           // 今天還沒開始的不算
    for (const day of daysOfOccurrence(o)) put(day, { what: 'event', o: o.event, title: titleOf(o.event), at: o.allDay || dayOf(o.startAt) !== day ? null : o.startAt, end: o.endAt, allDay: !!o.allDay });
  }
  // 重複的待辦每做完一次記一筆 doneLog。時間只到秒，同一秒補做兩次就是兩次，不能用時間去掉重複；
  // 只有「最後一次做完」會同時寫在 doneLog 和 doneAt，那一次才只算一筆
  for (const t of store.all('task')) { if (!mine(t)) continue; const ats = (t.doneLog || []).map((l) => l.at).filter(Boolean); if (t.status === 'done' && t.doneAt && !ats.includes(t.doneAt)) ats.push(t.doneAt); for (const at of ats) put(dayOf(at), { what: 'done', o: t, title: titleOf(t), at }); }
  for (const s of store.all('session')) {
    if (!s.startAt || s.type === 'break' || !mine(s)) continue; const focus = (s.type || 'focus') === 'focus', shut = [s.taskId, s.projectId].map((id) => id && store.peek(id)).some((x) => x && !mine(x));
    put(dayOf(s.startAt), { what: 'time', o: s, title: shut ? '專注' : labelOf(s), at: s.startAt, end: s.endAt, minutes: s.minutes || 0, focus });   // 記在鎖著的待辦上：只說專注了多久
  }
  for (const o of [...store.everything(), ...store.everything({ trash: true })]) {
    if (o.kind === 'session' || !mine(o)) continue; const made = dayOf(o.createdAt), dead = dayOf(o.deletedAt), last = dayOf(o.updatedAt), title = titleOf(o);
    if (dead) put(dead, { what: 'gone', o, title, at: o.deletedAt }); if (made !== dead) put(made, { what: 'add', o, title, at: o.createdAt });
    if (!dead && last !== made && !told.has(`${last}|done|${o.id}`)) put(last, { what: 'edit', o, title, at: o.updatedAt });
  }
  // 那天留過一份的也是改過：只知道是那天，不知道幾點
  for (const [day, kept] of Object.entries(ix?.days || {})) if (day >= from && day <= to) for (const id of Object.keys(kept)) { const o = store.peek(id); if (o && mine(o) && !['edit', 'done', 'gone', 'add'].some((w) => told.has(`${day}|${w}|${id}`))) put(day, { what: 'edit', o, title: titleOf(o), at: null }); }
  const rank = (r) => (r.at ? 1 : r.what === 'event' ? 0 : 2); for (const l of out.values()) l.sort((a, b) => rank(a) - rank(b) || (a.at && b.at ? +toDate(a.at) - +toDate(b.at) : 0));
  return out;
}

const mins = (rows, focus) => Math.round(rows.reduce((n, r) => n + (r.what === 'time' && r.focus === focus ? r.minutes : 0), 0));
export const sumOf = (rows = []) => { const n = (w) => rows.filter((r) => r.what === w).length; return { events: n('event'), focus: mins(rows, true), other: mins(rows, false), done: n('done'), touched: rows.filter(touched).length }; };
/** 「3 個日程、專注 1 小時、做完 4 件」；什麼都沒有回空字串 */
export const sayOf = (s, { all = true } = {}) => [s.events && `${s.events} 個日程`, s.focus && `專注 ${fmtDuration(s.focus)}`, s.other && `${s.focus ? '另外' : ''}記了 ${fmtDuration(s.other)}`, s.done && `做完 ${s.done} 件`, all && s.touched && `動過 ${s.touched} 筆`].filter(Boolean).join('、');
/** 一段日子裡時間花最多的幾件：[{ title, minutes }]。沒寫在做什麼的「專注」不算一件事 */
export function most(rows, n = 3) { const by = new Map(); for (const r of rows) if (r.what === 'time' && r.minutes && r.title !== '專注') by.set(r.title, (by.get(r.title) || 0) + r.minutes); return [...by].map(([title, minutes]) => ({ title, minutes })).sort((a, b) => b.minutes - a.minutes).slice(0, n); }
