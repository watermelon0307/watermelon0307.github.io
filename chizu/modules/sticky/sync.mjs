// 便利貼和它的待辦、日程是同一件事：改一邊，另一邊跟著改（復原也一起）。日期與負責人由待辦模組對齊，這裡管其他的。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { setTaskDone, setEventStatus } from '../../core/agenda.mjs';
import { spanOf, datesFrom } from './data.mjs';
import { linesOf, toContent } from './text.mjs';

const live = (id) => { const o = id && store.peek(id); return o && !o.deletedAt ? o : null; }, same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null), Q = { undo: false };
const firstOf = (s) => (s.title || linesOf(s.content).find((l) => l.text.trim())?.text || '').trim();
/** 待辦或日程改了名字：換掉便利貼的標題或第一行 */
export function renamed(s, name) { if (s.title) return { title: name }; const l = linesOf(s.content), i = l.findIndex((x) => x.text.trim()); if (i < 0) return { content: name }; l[i] = { ...l[i], text: name }; return { content: toContent(l) }; }
/** 勾選清單：數量一樣就照順序對，不一樣就重寫那幾行，其他的字留著 */
export function withChecks(content, list) {
  const l = linesOf(content), at = l.map((x, i) => (x.check === null ? -1 : i)).filter((i) => i >= 0); if (!at.length && !list.length) return content;
  if (at.length === list.length) { list.forEach((c, k) => { l[at[k]] = { text: c.title, check: !!c.completed }; }); return toContent(l); }
  const keep = l.filter((x) => x.check === null); return toContent([...keep.filter((x, i) => x.text || i < keep.length - 1), ...list.map((c) => ({ text: c.title, check: !!c.completed }))]);
}
const checksOf = (s) => linesOf(s.content).filter((l) => l.check !== null).map((l) => ({ title: l.text, completed: l.check })), plain = (list) => (list || []).map((c) => ({ title: c.title, completed: !!c.completed }));

function toTask(s, t) {
  const up = {}, name = firstOf(s); if (name && name !== t.title && firstOf({ ...s, title: s.title, content: s.content }) === name) up.title = name;
  for (const k of ['priority', 'dueTime']) if (k in s && !same(s[k], t[k]) && (s[k] || t[k])) up[k] = s[k] ?? null; if (s.reminders && !same(s.reminders, t.reminders)) up.reminders = s.reminders;
  const mine = checksOf(s); if ((mine.length || t.checklist?.length) && !same(mine, plain(t.checklist))) up.checklist = mine.map((c, i) => ({ ...(t.checklist?.[i] || {}), ...c }));
  if (Object.keys(up).length) store.update(t.id, up, Q); if (!!s.done !== (t.status === 'done')) setTaskDone(t.id, !!s.done, Q);
}
function fromTask(t, s) {
  const up = {}; if (t.title && t.title !== firstOf(s)) Object.assign(up, renamed(s, t.title)); if (!!s.done !== (t.status === 'done')) Object.assign(up, { done: t.status === 'done', doneAt: t.doneAt || null });
  if ((t.priority || 'normal') !== (s.priority || 'normal')) up.priority = t.priority; if (!same(t.dueTime, s.dueTime)) up.dueTime = t.dueTime || null; if (!same(t.reminders || [], s.reminders || [])) up.reminders = t.reminders || [];
  const now = up.content ?? s.content; if (!same(checksOf({ content: now }), plain(t.checklist))) { const next = withChecks(now, plain(t.checklist)); if (next !== now) up.content = next; }
  if (Object.keys(up).length) store.update(s.id, up, Q);
}
function toEvent(s, ev, before) {
  const up = {}, name = titleOf(s), dates = ['start', 'due', 'startTime', 'dueTime']; if (firstOf(s) && firstOf(s) !== ev.title && name) up.title = firstOf(s);
  // 重複的日程只跟著改名字，日期各自改：一張便利貼不該搬動一整串
  if (!ev.recurrence && (!before || dates.some((k) => !same(before[k], s[k])))) { const span = spanOf(s); if (span) for (const k of ['startAt', 'endAt', 'allDay']) if (span[k] !== ev[k]) up[k] = span[k]; }
  if (s.reminders && !same(s.reminders, ev.reminders)) up.reminders = s.reminders; if (Object.keys(up).length) store.update(ev.id, up, Q);
  if (!!s.done !== (ev.status === 'done')) setEventStatus(store.peek(ev.id), s.done ? 'done' : 'scheduled', Q);
}
function fromEvent(ev, s) {
  const up = {}; if (ev.title && ev.title !== firstOf(s)) Object.assign(up, renamed(s, ev.title)); if (!!s.done !== (ev.status === 'done')) Object.assign(up, { done: ev.status === 'done', doneAt: ev.doneAt || null });
  if (!ev.recurrence) for (const [k, v] of Object.entries(datesFrom(ev))) if (!same(v, s[k])) up[k] = v; if (!same(ev.reminders || [], s.reminders || [])) up.reminders = ev.reminders || [];
  if (Object.keys(up).length) store.update(s.id, up, Q);
}
/** 牆從垃圾桶放回來時，跟著它一起進去的便利貼也放回來 */
function broughtBack(c) { if (c.after?.kind !== 'wall' || !c.before?.deletedAt || c.after.deletedAt) return; const ids = store.all('sticky', { trash: true }).filter((s) => s.goneWith === c.after.id).map((s) => s.id); if (ids.length) store.updateMany(ids, { deletedAt: null, goneWith: null }, Q); }

export function keepInStep() {
  let busy = false;
  return store.on((e) => {
    if (busy || e.type !== 'change' || !e.changes) return; const jobs = [];
    for (const c of e.changes) {
      const o = live(c.id || c.after?.id); if (c.after?.kind === 'wall') jobs.push(() => broughtBack(c)); if (!o || !c.before) continue;
      if (o.kind === 'sticky') { const t = live(o.taskId), ev = live(o.eventId); if (t) jobs.push(() => toTask(o, store.peek(t.id))); if (ev) jobs.push(() => toEvent(o, store.peek(ev.id), c.before)); }
      else if (o.source?.kind === 'sticky' && (o.kind === 'task' || o.kind === 'event')) { const s = live(o.source.id); if (s && (s.taskId === o.id || s.eventId === o.id)) jobs.push(() => (o.kind === 'task' ? fromTask(o, store.peek(s.id)) : fromEvent(o, store.peek(s.id)))); }
    }
    if (!jobs.length) return; busy = true; try { jobs.forEach((f) => f()); } finally { busy = false; }
  });
}
