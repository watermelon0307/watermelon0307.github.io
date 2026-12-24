// 一次日程的狀態：開始、完成、延後、取消。詳細卡、提醒卡、工具都走這裡，結果才一致。每一個都能復原。
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { setEventStatus, editEvent, occurrences } from '../../../core/agenda.mjs';
import { today, addDays, addMinutes, nowISO } from '../../../core/time.mjs';
import { toast } from '../../../core/ui.mjs';
import { go, openSplit } from '../../../core/router.mjs';
import { routeOf } from '../../../core/registry.mjs';
import { localTime, saySpan } from '../create/words.mjs';

const say = (text, undo, more) => toast(text, { undo: undo || true, ...more });
// 開始時一起打開：第一個放主畫面，第二個放旁邊，會議連結開新分頁
export function openWorkspace(ev) {
  const list = (ev.workspace || []).filter((w) => !w.meeting).map((w) => (w.id ? routeOf(store.peek(w.id) || {}) : w.route)).filter(Boolean); if (list[0]) go(list[0]); if (list[1]) openSplit(list[1]);
  if (ev.url && ev.workspace?.some((w) => w.meeting)) window.open(ev.url, '_blank', 'noopener'); return list.length;
}
export function start(o, { quiet, open = true, ...opts } = {}) { const r = setEventStatus(o, 'started', opts); clearNap(o); if (quiet) return r; const n = open ? openWorkspace(o.event) : 0; say(`開始「${titleOf(o.event)}」`, true, { icon: 'play' }); return { r, opened: n }; }
export const nextInChain = (ev) => { const ids = store.where('event', (e) => e.dependsOn?.some((d) => (d.id || d) === ev.id)).map((e) => e.id); return ids.length ? occurrences(addDays(today(), -30), addDays(today(), 60)).find((o) => ids.includes(o.event.id) && !['done', 'cancelled'].includes(o.event.status)) : null; };
export function finish(o, { quiet, ...opts } = {}) { const r = setEventStatus(o, 'done', opts); clearNap(o); if (quiet) return r; const n = nextInChain(o.event); say(`「${titleOf(o.event)}」完成了${n ? `，接著可以做「${titleOf(n.event)}」` : ''}`, true, { icon: 'circle-check' }); return r; }
export function cancel(o, { quiet, ...opts } = {}) { const r = setEventStatus(o, 'cancelled', opts); clearNap(o); if (!quiet) say(`「${titleOf(o.event)}」這一次取消了`, true, { icon: 'calendar-x' }); return r; }
export function reopen(o, { quiet, ...opts } = {}) { const r = setEventStatus(o, 'scheduled', opts); if (!quiet) say('改回還沒開始'); return r; }

// ---------- 延後 ----------
export const naps = () => settings.peek('cal.snooze', {});
const clearNap = (o) => { if (naps()[o.key]) settings.set('cal.snooze', (m = {}) => { const n = { ...m }; delete n[o.key]; return n; }); };
export function nap(o, minutes) {
  const at = addMinutes(nowISO(), minutes), old = naps(), day = addDays(today(), -2);
  settings.set('cal.snooze', { ...Object.fromEntries(Object.entries(old).filter(([, v]) => v.slice(0, 10) >= day)), [o.key]: at }); return { at, undo: store.addUndo('延後提醒', () => settings.set('cal.snooze', old)) };
}
// 彈性、暫定的真的往後挪（planned 記下原本排幾點，回顧要用）；固定的（上課、看診）時間不是自己能改的，只把提醒延後
export function snooze(o, minutes, { quiet, ...opts } = {}) {
  const ev = o.event, movable = !o.allDay && !ev.locked && (ev.flexibility === 'flexible' || ev.flexibility === 'tentative');
  if (movable) { const from = Date.parse(o.startAt) < Date.now() ? nowISO() : o.startAt, startAt = addMinutes(from, minutes), endAt = addMinutes(startAt, Math.round((Date.parse(o.endAt) - Date.parse(o.startAt)) / 60000)), r = editEvent(o, { startAt, endAt, status: 'scheduled', planned: ev.planned || { startAt: o.startAt, endAt: o.endAt } }, { scope: 'one', label: `延後「${titleOf(ev)}」`, ...opts }); clearNap(o); if (!quiet) say(`「${titleOf(ev)}」改到 ${saySpan(startAt, endAt)}`, true, { icon: 'clock' }); return { moved: true, startAt, endAt, event: r }; }
  const n = nap(o, minutes); if (!quiet) say(`${localTime(n.at)} 再提醒你，日程時間沒有改`, n.undo, { icon: 'bell' }); return { moved: false, at: n.at, undo: n.undo };
}
