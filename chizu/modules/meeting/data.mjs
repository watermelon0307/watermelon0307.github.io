// 會議的資料：物件 kind 'meeting' 只有一份；時間以日曆的行程為準，要做的事變成待辦之後以待辦為準。
import { store } from '../../core/store.mjs';
import { shortId } from '../../core/id.mjs';
import { titleOf } from '../../core/registry.mjs';
import { occurrences, occurrenceByKey, editEvent, fromDraft, isTaskOpen } from '../../core/agenda.mjs';
import { addDays, dateOf, timeOf, nowISO, today, atISO, addMinutes, diffMinutes } from '../../core/time.mjs';
import { people as contacts } from '../contacts/data.mjs';
import { SHAPES, asksOf, currentOf, entriesOf, endClock, ofType, peopleOf, readAgenda, recsOf, startClock, stateOf } from './logic.mjs';

export const isMeeting = (o) => !!o && o.kind === 'meeting' && !o.deletedAt;
export const meetings = () => store.all('meeting', { archived: false });
export const liveOne = () => meetings().find((m) => stateOf(m) === 'live') || null;
export const edit = (id, patch, label = '改會議', opts) => store.update(id, patch, { label, ...opts });
/** 時鐘、錄音這類一直在動的欄位不進復原，不然按復原會退回幾分鐘前 */
export const quiet = (id, patch, label) => store.update(id, patch, { label, undo: false });
export const change = (id, key, eid, patch, label, opts) => edit(id, (m) => ({ [key]: (m[key] || []).map((x) => (x.id === eid ? { ...x, ...(typeof patch === 'function' ? patch(x) : patch) } : x)) }), label, opts);
export const drop = (id, key, eid, label = '刪除') => edit(id, (m) => ({ [key]: (m[key] || []).filter((x) => x.id !== eid) }), label);

// ---------- 什麼時候 ----------
export function occOf(m) { if (!m?.eventKey) return null; try { return occurrenceByKey(m.eventKey); } catch { return null; } }
/** 還沒開完的看日曆現在怎麼排；開完的看當時留下的 */
export function whenOf(m) {
  const o = stateOf(m) === 'done' ? null : occOf(m); if (o) return { startAt: o.startAt, endAt: o.endAt, place: o.event.location || '', url: o.event.url || '', occ: o };
  return { startAt: m.startAt || m.startedAt || null, endAt: m.endAt || null, place: m.place || '', url: m.url || '', occ: null };
}
export function setWhen(m, p) {
  const w = whenOf(m), next = { startAt: p.startAt ?? w.startAt, endAt: p.endAt ?? w.endAt, place: p.place ?? w.place, url: p.url ?? w.url };
  store.tx('改會議時間', () => { if (w.occ) editEvent(w.occ, { startAt: next.startAt, endAt: next.endAt, location: next.place, url: next.url }, { scope: 'one' }); store.update(m.id, next); });
}
const asGuest = (p) => ({ name: p.name, ...(p.email && { email: p.email }), ...(p.personId && { personId: p.personId }) });
/** 放進日曆。行程上按「開始」就會打開這場會議 */
export function toCalendar(m) {
  const w = whenOf(m); if (!w.startAt || w.occ) return null; const min = Math.max(15, diffMinutes(w.startAt, w.endAt || addMinutes(w.startAt, 60)));
  return store.tx('放進日曆', () => {
    const { data } = fromDraft({ kind: 'event', title: titleOf(m), date: dateOf(w.startAt), start: timeOf(w.startAt), durationMin: min }), ev = store.create('event', { ...data, category: 'work', location: w.place, url: w.url, participants: peopleOf(m).map(asGuest), workspace: [{ id: m.id }], links: [{ to: m.id, rel: '會議' }] });
    store.update(m.id, { eventKey: ev.id, endAt: ev.endAt }); return ev;
  });
}

// ---------- 從日曆帶進來 ----------
const WORD = /會議|開會|[週月例晨]會(?!員)|站會|討論|面談|簡報|提案|訪談|一對一|1\s*[:：對]\s*1|meeting|sync|review|standup|1on1/i, NOT = /生日|聚會|約會|演唱會|音樂會|同學會|看診|回診/;
const looksLike = (e) => e.template === 'meeting' || (!NOT.test(e.title || '') && (WORD.test(e.title || '') || (e.participants?.length > 0 && ['work', 'study', undefined, 'other'].includes(e.category))));
export const keyFor = (o) => (o.event.recurrence || o.event.extraDates?.length ? o.key : o.event.id);
/** 接下來兩週日曆上看起來是會議、還沒帶進來的 */
export function onCalendar(now = Date.now(), days = 14) {
  const mine = meetings().filter((m) => m.eventKey), known = new Set(mine.map((m) => m.eventKey));
  // 每週的會只列最近一次；這次已經在準備了，下星期的就先不列
  const first = new Set(mine.filter((m) => stateOf(m) !== 'done').map((m) => m.eventKey.split('@')[0]));
  return occurrences(today(), addDays(today(), days)).filter((o) => { if (o.allDay || Date.parse(o.endAt) <= now || ['done', 'cancelled'].includes(o.event.status) || !looksLike(o.event) || known.has(keyFor(o)) || first.has(o.event.id)) return false; first.add(o.event.id); return true; });
}
const guests = (l) => (Array.isArray(l) ? l : []).filter((p) => p?.name || p?.email).map((p) => ({ id: shortId(), name: p.name || p.email, ...(p.email && { email: p.email }), ...(p.personId && { personId: p.personId }) }));
export const newAgenda = (l) => l.map((a) => ({ id: shortId(), title: a.title, minutes: a.minutes || 10, ...(a.who && { who: a.who }) }));
export function fromEvent(key) {
  const o = occurrenceByKey(key); if (!o) throw new Error('這個行程不在日曆上了。'); const k = keyFor(o), had = meetings().find((m) => m.eventKey === k); if (had) return had;
  const e = o.event, last = lastOf(e.id, o.startAt);
  return createMeeting({ title: e.title, startAt: o.startAt, endAt: o.endAt, place: e.location || '', url: e.url || '', eventKey: k, people: guests(e.participants), agenda: newAgenda(readAgenda(e.props?.agenda)), prep: (e.checklist || []).filter((c) => c?.title || c?.text).map((c) => ({ id: shortId(), text: c.title || c.text, done: !!(c.completed || c.done) })), ...(last && { prevId: last.id }), links: [{ to: e.id, rel: '日程' }] }, '從日曆帶進來');
}
/** 同一串行程上一次開的那場 */
const lastOf = (eventId, before) => meetings().filter((m) => String(m.eventKey || '').split('@')[0] === eventId && (m.startAt || '') < before).sort((a, b) => (a.startAt < b.startAt ? 1 : -1))[0] || null;

// ---------- 新增 ----------
export const createMeeting = ({ shape, ...f } = {}, label = '新增會議') => {
  const s = SHAPES.find((x) => x.id === shape);
  return store.create('meeting', { title: '', goal: s?.goal || '', startAt: null, endAt: null, place: '', url: '', people: [], prep: [], state: 'plan', entries: [], polls: [], asks: [], recordings: [], ...f, agenda: f.agenda?.length ? f.agenda : s ? newAgenda(s.items.map(([title, minutes]) => ({ title, minutes }))) : [] }, { label });
};
export const personOf = (x) => (typeof x === 'string' ? { id: shortId(), name: x.trim() } : { id: shortId(), name: titleOf(x), personId: x.id, ...(emailOf(x) && { email: emailOf(x) }) });
const emailOf = (p) => { const e = p.emails?.[0]; return typeof e === 'string' ? e : e?.value || ''; };
export function addPerson(id, x) { const p = personOf(x), m = store.peek(id); if (!p.name || peopleOf(m).some((y) => y.name === p.name)) return false; edit(id, { people: [...peopleOf(m), p] }, '加參加的人'); return true; }
/** 名字 → 聯絡人（有的話） */
/** 讀「誰要做什麼」用的名單：在場的人、名片夾裡的人 */
export const namesFor = (m) => ({ names: peopleOf(m).map((p) => p.name), others: contacts().flatMap((p) => [titleOf(p), p.nick]).filter(Boolean) });
export const contactOf = (name) => contacts().find((p) => titleOf(p) === name || p.nick === name) || null;

// ---------- 開始與結束 ----------
export const startMeeting = (id, now = Date.now()) => quiet(id, (m) => ({ ...startClock(m, now), ...(!m.startAt && { startAt: nowISO() }) }), '開始開會');
export function endMeeting(id, now = Date.now()) { const w = whenOf(store.peek(id)); return quiet(id, (m) => ({ ...endClock(m, now), startAt: w.startAt, endAt: w.endAt, place: w.place, url: w.url, polls: (m.polls || []).map((p) => ({ ...p, open: false })) }), '會議結束'); }

// ---------- 隨手記 ----------
export function addEntry(id, { type = 'note', text, ...more }) { const m = store.peek(id), e = { id: shortId(), type, text: String(text).trim(), at: nowISO(), item: currentOf(m)?.id || null, ...more }; edit(id, { entries: [...entriesOf(m), e] }, { note: '記一筆', decision: '記下決定', action: '記下要做的事' }[type]); return e; }
/** 變成待辦以後，名稱、期限、做完沒有都看待辦 */
export function actionOf(e) { const t = e.taskId && store.get(e.taskId); return t && !t.deletedAt ? { ...e, text: t.title, due: t.due || null, done: t.status === 'done', task: t } : { ...e, taskId: null, done: !!e.done, task: null }; }
export const actionsOf = (m) => ofType(m, 'action').map(actionOf);
export function setAction(id, e, p) {
  const a = actionOf(e); if (!a.task) return change(id, 'entries', e.id, p, '改要做的事');
  return store.tx('改要做的事', () => { store.update(a.task.id, { ...('text' in p && { title: p.text }), ...('due' in p && { due: p.due }), ...('who' in p && assign(p.who)) }); if ('who' in p) change(id, 'entries', e.id, { who: p.who }); });
}
const isMe = (who) => !who || who === '我', assign = (who) => (isMe(who) ? { assignee: null, status: 'todo' } : { assignee: contactOf(who)?.id || who, status: 'waiting', waitingSince: nowISO() });
/** 要做的事 → 待辦。交給別人的放進「等別人」，不會混進自己今天要做的 */
export function toTasks(id, only) {
  const m = store.peek(id), list = actionsOf(m).filter((a) => !a.task && (!only || only.includes(a.id))); if (!list.length) return [];
  return store.tx(`加入 ${list.length} 件待辦`, () => {
    const made = new Map(list.map((a) => [a.id, store.create('task', { title: a.text, ...(a.due && { due: a.due }), ...(!isMe(a.who) && assign(a.who)), links: [{ to: id, rel: '會議' }], source: { kind: 'meeting', id } }).id]));
    store.update(id, (x) => ({ entries: entriesOf(x).map((e) => (made.has(e.id) ? { ...e, taskId: made.get(e.id) } : e)) })); return [...made.values()];
  });
}

// ---------- 上一次、下一次 ----------
export const prevOf = (m) => { const p = m?.prevId && store.get(m.prevId); return isMeeting(p) ? p : null; };
/** 上一次留下來的：還沒做完的事、沒回答的問題 */
export const leftFrom = (m) => { const p = prevOf(m); return p ? { from: p, actions: actionsOf(p).filter((a) => (a.task ? isTaskOpen(a.task) : !a.done)), asks: asksOf(p).filter((a) => !a.done) } : null; };
export function nextFrom(m, { startAt, endAt, eventKey }) {
  const asks = asksOf(m).filter((a) => !a.done), n = createMeeting({ title: titleOf(m), startAt, endAt, eventKey, place: m.place || '', url: m.url || '', people: peopleOf(m).map((p) => ({ ...p, id: shortId() })), prevId: m.id, agenda: newAgenda([{ title: '上次說好的事', minutes: 5 }, ...asks.map((a) => ({ title: a.text, minutes: 10 }))]), ...(eventKey && { links: [{ to: eventKey.split('@')[0], rel: '日程' }] }) }, '約下一次');
  quiet(m.id, { nextId: n.id }, '約下一次'); return n;
}
/** 錄音留下的逐字稿 */
export const heardIn = (m) => recsOf(m).flatMap((r) => { const o = store.get(r.id); return o && !o.deletedAt && Array.isArray(o.transcript) ? o.transcript : []; });
export const sortKey = (m) => whenOf(m).startAt || m.createdAt || '';
/** 新會議預設的時間：下一個整點或半點。晚上九點以後就排明天早上 */
export function nextSlot(now = new Date()) { const t = new Date(Math.ceil((now.getTime() + 60000) / 1800000) * 1800000), h = t.getHours(), same = dateOf(t) === today(); if (same && h >= 7 && h < 21) return { date: today(), start: timeOf(t) }; return { date: same && h < 7 ? today() : dateOf(t) === today() ? addDays(today(), 1) : dateOf(t), start: '10:00' }; }
export const span = (date, start, minutes) => { const a = atISO(date, start); return { startAt: a, endAt: addMinutes(a, minutes) }; };
