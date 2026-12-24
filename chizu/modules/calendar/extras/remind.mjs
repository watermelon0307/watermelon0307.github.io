// 日程與待辦的提醒來源。幾點響由 cal/remind.mjs 算；這裡把它變成提醒卡，並處理延後、追蹤、每件事自己的安靜時段。
// 不會無限催：追蹤最多問設定的次數，結束時只再問一次「做完了嗎」；開始、完成或取消後就停。
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { titleOf, isOn } from '../../../core/registry.mjs';
import { calTz, occurrences, occurrenceByKey, isTaskOpen, setTaskDone } from '../../../core/agenda.mjs';
import { addDays, ymd } from '../../../core/time.mjs';
import { toast } from '../../../core/ui/overlay.mjs';
import { go } from '../../../core/router.mjs';
import { remindersFor } from '../../../cal/remind.mjs';
import { openEvent, openPlan } from '../open.mjs';
import { saySpan, sayDay, localDay, localTime } from '../create/words.mjs';
import { start, finish, cancel, snooze, nap, naps } from './act.mjs';

const MIN = 60000, ms = (x) => (typeof x === 'number' ? x : Date.parse(x)), closed = (s) => ['done', 'cancelled', 'started'].includes(s);
const quietNow = () => { const q = settings.peek('remind.quiet', { on: true, from: '23:00', to: '07:30' }); return q?.on ? q : undefined; };
const cut = (s, n = 60) => ([...s].length > n ? [...s].slice(0, n).join('') + '…' : s);
/** 這次要做什麼：還沒準備好的東西；都好了或沒有寫，就用備註的第一句 */
function about(ev) {
  const left = (ev.checklist || []).filter((c) => !c.completed && c.title).map((c) => c.title);
  return cut(left.length ? `準備：${left.slice(0, 3).join('、')}${left.length > 3 ? `，共 ${left.length} 樣` : ''}` : String(ev.description || '').split(/[\n。！？!?]/).map((x) => x.trim()).find(Boolean) || '');
}
const join = (ev) => ev.url && { id: 'join', label: '加入會議', run: () => window.open(ev.url, '_blank', 'noopener') };
const later10 = (o) => ({ id: 'd10', label: '延後10分', run: () => snooze(o, 10) }), replan = (o) => ({ id: 'plan', label: '重新安排', run: () => openPlan('free', { event: o }) });
// 時間到了可以做的事。擺不下的由提醒卡收進「更多」，所以常用的放前面
const startActs = (o, ask) => [join(o.event), { id: 'start', label: '開始執行', run: () => start(o) }, { id: 'done', label: '已經完成', run: () => finish(o) }, later10(o), ask && { id: 'd30', label: '延後30分', run: () => snooze(o, 30) }, replan(o), { id: 'cancel', label: '取消本次', run: () => cancel(o) }].filter(Boolean);
// 開始後的追問只問到結束之前；結束那一刻改問「做完了嗎」，同一件事不會同時問兩題
const tooLate = (r, o, at) => r.kind === 'followup' && !o.allDay && at >= ms(o.endAt);

export async function eventReminders({ from, to }) {
  const tz = calTz(), base = { from, to, tz, defaults: [], allDayAt: settings.peek('cal.allDayAt', '09:00') }, all = store.all('event', { veiled: true }).filter((e) => !['done', 'cancelled'].includes(e.status) || e.recurrence), nap0 = naps();
  const plain = all.filter((e) => !e.quiet?.on), own = all.filter((e) => e.quiet?.on);
  const list = [...remindersFor(plain, { ...base, quiet: quietNow() }), ...own.flatMap((e) => remindersFor([e], { ...base, quiet: { from: e.quiet.from, to: e.quiet.to } })), ...remindersFor(store.all('task', { veiled: true }).filter((t) => isTaskOpen(t) && (store.veiled(t) || !isOn('tasks'))), { ...base, quiet: quietNow() })];   // 待辦自己會提醒，這裡只補它看不到的（上鎖的）
  const out = list.map((r) => card(r, nap0)).filter(Boolean);
  for (const [key, at] of Object.entries(nap0)) { const t = ms(at), o = t >= from && t <= to ? occurrenceByKey(key) : null; if (o && !closed(o.event.status)) out.push(napCard(o, t)); }
  return [...out, ...endings(from, to)];
}
// 換過時間的日程要再提醒一次，所以 key 帶著開始時間
function card(r, nap0) {
  const at = ms(r.at), o = r.occurrence, ev = o?.event || r.event; if (!ev) return null; if (ev.kind === 'task' || r.event?.kind === 'task') return taskCard(r, ev.kind === 'task' ? ev : r.event);
  if (closed(ev.status) || tooLate(r, o, at)) return null; const napAt = nap0[o.key]; if (napAt && at <= ms(napAt)) return null; const span = saySpan(o.startAt, o.endAt), key = `${r.key}@${o.startAt.slice(0, 16)}`, title = titleOf(ev), open = `#/calendar/${localDay(o.startAt)}/${ev.id}`, extra = { channel: r.channel, icon: 'calendar-clock', open, key, at, event: o.key };
  if (store.veiled(ev)) return { ...extra, icon: 'lock-keyhole', title: '上鎖的行程', body: o.allDay ? sayDay(localDay(o.startAt)) : span, urgent: r.urgent, veiled: true, actions: [] };   // 鎖著的空間：時間照提醒，地點和內容不寫出來
  const ask = r.kind === 'followup' || (r.kind === 'start' && ev.followUp?.enabled);
  const nap10 = () => { const n = nap(o, 10); toast('10 分鐘後再提醒你', { undo: n.undo }); }; Object.assign(extra, { ask, done: () => finish(o), later: ask || r.kind === 'start' ? () => snooze(o, 10) : nap10 });
  const say = (...first) => [first.filter(Boolean).join('・'), about(ev)].filter(Boolean).join('\n');
  if (ask) return { ...extra, title: `「${title}」開始了嗎？`, body: r.kind === 'followup' && r.attempt >= r.attempts ? `這是最後一次問，之後不會再催${o.allDay ? '' : '，結束時再看做完了沒'}` : say(!o.allDay && span, ev.location), actions: startActs(o, true) };
  const text = ev.reminders?.find((x) => x.offsetMinutes === r.offsetMinutes)?.text, acts = r.kind === 'start' ? startActs(o) : [join(ev), { id: 'open', label: '看詳細', run: () => openEvent(o) }, { id: 'nap', label: '10 分鐘後再提醒', run: nap10 }];
  return { ...extra, title: text ? `${title}：${text}` : title, body: say(r.text, !o.allDay && span, ev.location), urgent: r.urgent, actions: acts.filter(Boolean) };
}
const napCard = (o, at) => ({ key: `nap:${o.key}:${at}`, at, urgent: true, icon: 'calendar-clock', event: o.key, open: `#/calendar/${localDay(o.startAt)}/${o.event.id}`, title: titleOf(o.event), body: ['你說晚點再提醒', saySpan(o.startAt, o.endAt)].join('・'), done: () => finish(o), later: () => snooze(o, 10), actions: startActs(o) });
function endings(from, to) {
  const a = ymd(new Date(from)), b = ymd(new Date(to));
  return occurrences(addDays(a, -1), b, { all: true }).filter((o) => o.event.followUp?.enabled && !o.allDay && !['done', 'cancelled'].includes(o.event.status) && ms(o.endAt) >= from && ms(o.endAt) <= to).map((o) => ({ key: `end:${o.key}@${o.endAt.slice(0, 16)}`, at: ms(o.endAt), icon: 'circle-check', event: o.key, open: `#/calendar/${localDay(o.startAt)}/${o.event.id}`, title: `「${titleOf(o.event)}」做完了嗎？`, body: '只問這一次', actions: [{ id: 'done', label: '已經完成', run: () => finish(o) }, replan(o)] }));
}
function taskCard(r, t) { if (store.veiled(t)) return { key: r.key, at: ms(r.at), icon: 'lock-keyhole', open: '#/tasks', title: '上鎖的待辦', body: '', urgent: r.urgent, channel: r.channel, veiled: true, actions: [] }; const block = !!t.plannedAt && !t.due, at = ms(r.at); return { key: r.key, at, icon: 'list-checks', open: `#/tasks/${t.id}`, title: titleOf(t), body: block ? `排在 ${localTime(t.plannedAt)}` : r.text || (t.due ? `${sayDay(t.due)}到期` : ''), urgent: r.urgent, channel: r.channel, actions: [{ id: 'done', label: '做完了', run: () => { setTaskDone(t.id, true); toast(`「${titleOf(t)}」完成了`, { undo: true }); } }, { id: 'open', label: '打開', run: () => go(`#/tasks/${t.id}`) }] }; }
