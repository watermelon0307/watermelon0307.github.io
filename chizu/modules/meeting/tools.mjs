// 芝芝、指令列、自動化用的會議工具
import { store } from '../../core/store.mjs';
import { route } from '../../core/router.mjs';
import { canShareWithAI, titleOf } from '../../core/registry.mjs';
import { isDate, isTime, fmtRelDay } from '../../core/time.mjs';
import { nlContext } from '../../ai/rules.mjs';
import { actionsOf, addEntry, contactOf, createMeeting, edit, fromEvent, heardIn, isMeeting, keyFor, liveOne, meetings, newAgenda, onCalendar, personOf, sortKey, span, startMeeting, toCalendar, toTasks, whenOf } from './data.mjs';
import { agendaOf, entriesOf, peopleOf, readAgenda, recap, sayWhen, stateOf } from './logic.mjs';
import { readAction } from './read.mjs';

const stop = (t) => { throw new Error(t); }, near = (m) => Math.abs((Date.parse(sortKey(m)) || 0) - Date.now());
/** 說的是哪一場：有指定就照指定，沒有就是正在看的、正在開的、時間最近的 */
function which(ref, ctx) {
  const all = meetings(), r = route.peek(), here = r.id === 'meeting' && store.peek(r.path?.[0]); let m = null;
  if (ref) m = all.find((x) => x.id === ref) || all.filter((x) => titleOf(x).includes(ref)).sort((a, b) => near(a) - near(b))[0] || stop(`找不到「${ref}」這場會議。`); else m = (isMeeting(here) && here) || liveOne() || [...all].sort((a, b) => near(a) - near(b))[0] || stop('還沒有會議。先開一場新的。');
  if (ctx?.source === 'ai' && !canShareWithAI(m)) stop('這場會議設成不給芝芝看。'); return m;
}
const items = (l) => (Array.isArray(l) ? l : [l]).flatMap((a) => (typeof a === 'string' ? readAgenda(a) : a?.title ? [{ title: String(a.title), minutes: Math.min(600, Math.max(1, Math.round(+a.minutes) || 10)), who: a.who || '' }] : [])), to = (m) => '#/meeting/' + m.id;

export async function start_meeting({ title = '', goal = '', agenda = [], people = [], date, start, minutes = 60, place = '' } = {}) {
  if (date && !isDate(date)) stop('日期要寫成 2026-01-31 這樣。'); if (start && !isTime(start)) stop('時間要寫成 14:00 這樣。'); if (start && !date) stop('有時間就要有日期。');
  const now = liveOne(); if (!date && now) return { message: `「${titleOf(now)}」正在開，先回到那一場。`, ids: [now.id], open: to(now) };
  // 說的就是等一下那一場，直接開，不要變成兩場
  if (!date) { const soon = (x) => Math.abs(Date.parse(x) - Date.now()) < 45 * 60000, fits = (t) => !title || t.includes(title) || title.includes(t), had = meetings().find((m) => stateOf(m) === 'plan' && soon(whenOf(m).startAt || 0) && fits(titleOf(m))), occ = !had && onCalendar().find((o) => soon(o.startAt) && fits(titleOf(o.event))), m = had || (occ && fromEvent(keyFor(occ))); if (m) { startMeeting(m.id); return { message: `開始「${titleOf(m)}」。`, ids: [m.id], open: to(m) }; } }
  const list = newAgenda(items(agenda)), who = [].concat(people).filter(Boolean).map((n) => personOf(contactOf(String(n)) || String(n)));
  const m = store.tx(date ? '排一場會議' : '開始會議', () => { const x = createMeeting({ title, goal, place, people: who, agenda: list, ...(date && span(date, start || '10:00', Math.min(1440, Math.max(5, +minutes || 60)))) }); if (date) toCalendar(x); return x; });
  if (!date) startMeeting(m.id); return { message: date ? `排好了，${sayWhen(whenOf(m))}${list.length ? `，${list.length} 項議程` : ''}。` : `開始了${list.length ? `，先談「${list[0].title}」` : ''}。`, ids: [m.id], open: to(m), undo: store.lastTx };
}
export async function add_agenda({ meeting, items: list = [] } = {}, ctx) {
  const m = which(meeting, ctx), add = newAgenda(items(list)); if (!add.length) stop('要加哪一項議程？'); edit(m.id, (x) => ({ agenda: [...agendaOf(x), ...add] }), '加議程');
  return { message: `「${titleOf(m)}」加了 ${add.length} 項議程。`, ids: [m.id], open: to(m), undo: store.lastTx };
}
export async function record_decision({ meeting, text = '', why = '' } = {}, ctx) {
  const m = which(meeting, ctx); if (!text.trim()) stop('決定了什麼？'); addEntry(m.id, { type: 'decision', text, ...(why && { why }) });
  return { message: why ? '記下決定和原因了。' : '記下決定了。原因也寫下來，之後回頭看才知道。', ids: [m.id], open: to(m), undo: store.lastTx };
}
export async function add_action_item({ meeting, title = '', who, due, task = false } = {}, ctx) {
  const m = which(meeting, ctx); if (!title.trim()) stop('要做什麼事？'); if (due && !isDate(due)) stop('期限要寫成 2026-01-31 這樣。'); const r = readAction(title, { names: ['我', ...peopleOf(m).map((p) => p.name)], ctx: nlContext() }), a = { text: r.text, who: who ?? r.who, due: due ?? r.due };
  store.tx('記下要做的事', () => { const e = addEntry(m.id, { type: 'action', ...a }); if (task) toTasks(m.id, [e.id]); });
  return { message: `記下了：${a.who ? `${a.who}，` : ''}${a.text}${a.due ? `，${fmtRelDay(a.due)}前` : ''}。${task ? '也加進待辦了。' : ''}`, ids: [m.id], open: to(m), undo: store.lastTx };
}
export async function meeting_summary({ meeting } = {}, ctx) {
  const m = which(meeting, ctx), text = recap(m, { when: whenOf(m), actions: actionsOf(m), notes: true }), heard = heardIn(m).map((x) => x.text).join('\n'), empty = !entriesOf(m).length && !heard;
  if (empty) return { message: `「${titleOf(m)}」還沒有記下什麼。`, ids: [m.id], open: to(m) };
  return { message: m.minutes?.text ? text : `${text}\n\n重點還沒整理，打開就能先看過再存。`, data: { id: m.id, record: text, ...(heard && { transcript: heard.slice(0, 12000) }) }, ids: [m.id], open: m.minutes?.text ? to(m) : `${to(m)}?go=recap` };
}
