// 檢查會不會撞到、撞到時還能放哪裡、那天滿不滿。新增、拖曳、工具都用這一份。只算，不改資料。
//
// clashOf(form 或日程, { exclude }) → { hits:[{ title, date, minutes, text, event }], maybe, road, roads, soft, checked }　重複的會看接下來八週的每一次
//   maybe＝疊到的暫定日程（不算撞到）　roads＝和前後那件之間路上來不及的每一段，road 是第一段（見 road.mjs）　soft＝這件自己是暫定或有空，不跟別人比
// roadsAt(日程, { startAt, endAt, allDay }, exclude) → 放在這個時間的話，前後哪一段路來不及，一段一句；都來得及就是 []
// placesFor(form, { limit, exclude }) → [{ date, start, end, startAt, endAt, why }]　三個替代時間，同一天的排前面
// settle(form) → { form, moved:[{ date, from, to }], failed:[日期] }　照「撞到時」的設定決定最後的時間；form 是 null 表示跳過不建立
// anyClash(forms)　fullness(date, 要加幾分鐘) → 太滿時的一句話，或空字串
import { settings } from '../../../core/settings.mjs';
import { occurrences, isTaskOpen, scheduleOpts, calTz, loadOn, taskBlocks } from '../../../core/agenda.mjs';
import { today, addDays, nowISO, fmtDuration, diffMinutes } from '../../../core/time.mjs';
import { conflictsWith, freeSlots, expandAll, repeatSlots } from '../../../cal/index.mjs';
import { isTentative } from '../../../cal/busy.mjs';
import { toEvent, lengthOf } from '../create/draft.mjs';
import { localDay, localTime, saySpan } from '../create/words.mjs';
import { roadOf, roadsOf } from './road.mjs';

const WEEKS = 56;
const asItem = (x) => (x.startAt ? x : toEvent(x));
// 行事曆上佔時間的東西：日程加上排好時間的待辦。exclude 是正在改的那一筆（key 或日程 id）
export function busyList(from, to, exclude) { const not = [].concat(exclude || []); return [...occurrences(from, to), ...taskBlocks(from, to).filter((b) => isTaskOpen(b.event))].filter((o) => !not.includes(o.key) && !not.includes(o.event.id)); }

export function clashOf(x, { exclude, buffer } = {}) {
  const none = { hits: [], maybe: [], road: null, roads: [], soft: false, checked: 0 }; if (!x.startAt && (!x.date || x.allDay || !x.start)) return none;
  const it = { ...asItem(x), id: x.id || 'draft' }; if (it.allDay) return none; if (it.busy === 'free' || isTentative(it)) return { ...none, soft: true };
  const from = localDay(it.startAt), to = it.recurrence ? addDays(from, WEEKS) : localDay(it.endAt), own = expandAll([it], { from, to, tz: calTz() }), list = busyList(from, to, [].concat(exclude || [], x.id || []));
  const seen = new Set(), found = own.flatMap((o) => conflictsWith(o, list, { buffer: buffer ?? 0, tz: calTz() }).map((c) => ({ title: c.with.event?.title || c.with.title || '未命名', date: o.date, minutes: c.minutes, kind: c.kind, other: c.with, event: c.with.event || c.with, span: saySpan(c.with.startAt, c.with.endAt) }))).filter((h) => { const k = h.date + (h.other.key || h.title); return !seen.has(k) && seen.add(k); });
  const first = own[0] || it, roads = roadsOf({ ...it, startAt: first.startAt, endAt: first.endAt }, sameDay(list, first)); return { hits: found.filter((h) => !isTentative(h.event)), maybe: found.filter((h) => isTentative(h.event) && h.minutes > 0), road: roads[0] || null, roads, soft: false, checked: own.length };
}
const sameDay = (list, o) => { const d = localDay(o.startAt); return list.filter((x) => !x.allDay && localDay(x.startAt) === d); };
export function roadsAt(ev, { startAt, endAt, allDay }, exclude) { if (allDay || !ev?.location) return []; const d = localDay(startAt); return roadsOf({ ...ev, startAt, endAt, allDay: false }, sameDay(busyList(d, d, exclude), { startAt })).map((r) => r.say); }
export const anyClash = (forms) => forms.some((f) => f.conflict !== 'keep' && clashOf(f).hits.length > 0);

const slot = (s, why) => ({ date: localDay(s.startAt), start: localTime(s.startAt), end: localTime(s.endAt), startAt: s.startAt, endAt: s.endAt, why });
const limits = (f) => ({ constraints: f.constraints || undefined });
const beside = (time, near) => { const d = diffMinutes(near, time); return d === 0 ? '' : Math.abs(d) < 1440 ? `比原本${d < 0 ? '早' : '晚'} ${fmtDuration(Math.abs(d))}` : ''; };
export function placesFor(f, { limit = 3, exclude, days = 7 } = {}) {
  const it = asItem(f), at = it.startAt, date = localDay(at), minutes = f.startAt ? diffMinutes(f.startAt, f.endAt) : lengthOf(f) || 60, want = localTime(at), now = nowISO(), from = date < today() ? today() : date, list = busyList(from, addDays(from, days), exclude), opt = scheduleOpts({ now, durationMin: minutes, tz: calTz(), ...limits(f) });
  const near = freeSlots(list, { ...opt, from, to: from, limit: 12, prefer: want ? [want] : undefined }).sort((a, b) => Math.abs(diffMinutes(at, a.startAt)) - Math.abs(diffMinutes(at, b.startAt)));
  const late = freeSlots(list, { ...opt, from: addDays(from, 1), to: addDays(from, days), limit: 6, prefer: want ? [want] : undefined }), out = [];
  // 有寫地點的，建議的時間也要留得出路上的時間
  const roomy = (s) => !it.location || !roadOf({ ...it, startAt: s.startAt, endAt: s.endAt }, sameDay(list, s));
  const add = (s, first) => { if (out.length < limit && s.startAt !== at && roomy(s) && !out.some((o) => o.startAt === s.startAt)) out.push(slot(s, [first, ...s.reasons.filter((r) => !/就是你想要的/.test(r))].filter(Boolean)[0] || s.reasons[0] || '這段時間是空的')); };
  near.slice(0, 2).forEach((s) => add(s, date === from ? beside(s.startAt, at) : '')); late.forEach((s) => add(s, localTime(s.startAt) === want ? '同一個時刻' : '')); near.slice(2).forEach((s) => add(s, '')); return out;
}
// 重複的事：先看有沒有一個每次都空的時刻
export function placesForSeries(f, { limit = 3, exclude } = {}) {
  const it = asItem(f), from = localDay(it.startAt), list = busyList(from, addDays(from, WEEKS), exclude), r = repeatSlots({ title: f.title, recurrence: f.recurrence, date: from, durationMin: f.startAt ? diffMinutes(f.startAt, f.endAt) : lengthOf(f), constraints: f.constraints || undefined }, list, scheduleOpts({ now: nowISO(), days: WEEKS, prefer: [localTime(it.startAt)] }));
  return r.filter((s) => s.time !== localTime(it.startAt)).slice(0, limit).map((s) => ({ date: localDay(s.startAt), start: s.time, end: s.endTime, startAt: s.startAt, endAt: s.endAt, series: true, why: s.ok === s.total ? `接下來 ${s.total} 次都有空` : `${s.total} 次裡有 ${s.ok} 次有空` }));
}

export function settle(f) {
  const none = { form: f, moved: [], failed: [] }; if (f.conflict === 'keep' || f.conflict === 'ask' || !f.start) return none;
  const { hits } = clashOf(f); if (!hits.length) return none; const dates = [...new Set(hits.map((h) => h.date))];
  if (!f.recurrence) {
    if (f.conflict === 'skip') return { form: null, moved: [], failed: dates }; const p = placesFor(f, { limit: 1 })[0];
    return p ? { form: { ...f, date: p.date, endDate: localDay(p.endAt), start: p.start, end: p.end }, moved: [{ date: f.date, from: f.start, to: p }], failed: [] } : { ...none, failed: dates };
  }
  if (f.conflict === 'skip') return { form: { ...f, exceptionDates: [...new Set([...(f.exceptionDates || []), ...dates])] }, moved: [], failed: dates };
  // 只有撞到的那幾次另外找時間，其他照原本的時刻
  const overrides = { ...f.overrides }, moved = [], failed = [], minutes = lengthOf(f);
  for (const d of dates) { const list = [...busyList(d, addDays(d, 3)), ...moved.map((m) => ({ ...m.to, title: f.title, busy: 'busy' }))], s = freeSlots(list, scheduleOpts({ now: nowISO(), from: d, to: addDays(d, 3), durationMin: minutes, prefer: [f.start], limit: 8, ...limits(f) })).sort((a, b) => (localDay(a.startAt) === d ? 0 : 1) - (localDay(b.startAt) === d ? 0 : 1))[0]; if (!s) { failed.push(d); continue; } overrides[d] = { startAt: s.startAt, endAt: s.endAt }; moved.push({ date: d, from: f.start, to: slot(s, s.reasons[0]) }); }
  return { form: { ...f, overrides }, moved, failed };
}

// 那天太滿時提醒一句。上限由使用者在設定決定，沒設就照「偏滿、過載」判斷
export function fullness(date, add = 0) {
  if (!date || date < today()) return ''; const max = settings.peek('cal.dayLimit', { count: 0, minutes: 0 }), day = loadOn(date)[0], n = occurrences(date).filter((o) => !o.allDay).length; if (!day) return '';
  if (max.count && n + 1 > max.count) return `這天已經有 ${n} 個日程，超過你設的 ${max.count} 個`; const total = day.busyMinutes + add;
  if (max.minutes && total > max.minutes) return `加上這件，這天會排 ${fmtDuration(total)}，超過你設的 ${fmtDuration(max.minutes)}`;
  return day.level === '過載' || (day.freeMinutes < add && day.busyMinutes > 240) ? `這天已經排了 ${fmtDuration(day.busyMinutes)}，會很滿` : '';
}
