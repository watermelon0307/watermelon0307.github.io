// 一天的時間軸：行程、排好的待辦、留給自己的時間。點空白的地方可以放一件待辦進去。
import { html, useRef, useEffect, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { restOn, setTaskDone } from '../../core/agenda.mjs';
import { today, atISO, mins, minsToTime, timeOf, dateOf, diffMinutes, fmtDuration, hm } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { menu, pickTime, toast, useNow, cx } from '../../core/ui.mjs';
import { candidates } from '../tasks/plan.mjs';
import { axisOf, allDayOf, slotsOf } from './day.mjs';
import { roomOn, kindOf } from './days.mjs';
import { pickTask } from './picks.mjs';
import { BlockLine, roomWord } from './parts.mjs';

const HOUR = 52;
/** 撞在一起的並排：每一塊分到第幾欄、一共幾欄 */
export function lanes(list) {
  const out = []; let group = [], end = 0;
  const close = () => { const cols = Math.max(0, ...group.map((g) => g.lane)) + 1; group.forEach((g) => { g.cols = cols; }); out.push(...group); group = []; };
  for (const b of [...list].sort((a, z) => a.top - z.top || z.bottom - a.bottom)) { if (group.length && b.top >= end) { close(); end = 0; } const busy = new Set(group.filter((g) => g.bottom > b.top).map((g) => g.lane)); let lane = 0; while (busy.has(lane)) lane++; group.push({ ...b, lane }); end = Math.max(end, b.bottom); }
  if (group.length) close(); return out;
}
const minuteOf = (iso, date) => (dateOf(iso) < date ? 0 : dateOf(iso) > date ? 1440 : mins(timeOf(iso)));

export function DayAxis({ date }) {
  const T = today(), now = useNow(60000), pane = usePane(), box = useRef(), list = axisOf(date), whole = allDayOf(date), rest = restOn(date), room = date >= T ? roomOn(date, date)[0] : null, kind = kindOf(date);
  const [all, setAll] = useState(false), nowMin = mins(hm(now)), cut = date === T && pane.size === 'narrow' && !all && nowMin >= 10 * 60 ? Math.floor(nowMin / 60) * 60 - 60 : 0;
  const every = list.map((o) => ({ o, top: minuteOf(o.startAt, date), bottom: Math.max(minuteOf(o.endAt, date), minuteOf(o.startAt, date) + 24) })), spans = every.filter((s) => s.bottom > cut), hidden = every.length - spans.length, first = cut || Math.min(8 * 60, ...spans.map((s) => s.top)), last = Math.max(22 * 60, ...spans.map((s) => s.bottom)), from = Math.floor(first / 60), to = Math.ceil(last / 60), y = (m) => ((m - from * 60) / 60) * HOUR;
  useEffect(() => { if (date !== T) return; const el = box.current, page = el?.closest('.cz-pb'), line = el?.querySelector('.pl-now'); if (line && page && pane.size !== 'narrow') { const gap = line.getBoundingClientRect().top - page.getBoundingClientRect().top; if (gap > page.clientHeight * 0.8) page.scrollTop += gap - page.clientHeight * 0.4; } }, [date]);
  const put = async (e) => {
    if (e.target.closest('.pl-b') || date < T) return; const r = box.current.getBoundingClientRect(), start = minsToTime(Math.max(0, Math.round((((e.clientY - r.top) / HOUR) * 60 + from * 60) / 15) * 15));
    const mine = Object.values(slotsOf(date)).flat().filter((t) => t.status !== 'done' && !(t.plannedAt && dateOf(t.plannedAt) === date)).map((t) => ({ t, why: '今天的 1-3-5' })), ids = new Set(mine.map((x) => x.t.id));
    const id = await pickTask(at(e), { list: () => [...mine, ...candidates(date).filter((t) => !ids.has(t.id)).map((t) => ({ t }))], seed: { start: date }, title: `${start} 做哪一件` }); if (!id) return;
    store.update(id, { plannedAt: atISO(date, start) }, { label: `排到 ${start}` }); toast(`「${titleOf(store.peek(id))}」排到 ${start}`, { undo: true });
  };
  return html`<header class="pl-r-h"><h2>時間</h2>${room && html`<span class="cz-side">${roomWord(room)}</span>`}</header>
    ${whole.length > 0 && html`<div class="pl-all">${whole.map((o) => html`<${BlockLine} key=${o.key} o=${o} />`)}</div>`}${kind === 'rest' && html`<p class="pl-quiet">這天留給休息，排程不會放東西進來。</p>`}${cut > 0 && html`<button type="button" class="pl-fold" onClick=${() => setAll(true)}>${hidden ? `看前面的 ${hidden} 件` : '看今天前面的時間'}</button>`}
    <div class=${cx('pl-ax', date < T && 'is-past')} ref=${box} style=${{ height: (to - from) * HOUR + 'px', '--hr': HOUR + 'px' }} onClick=${put}>
      ${Array.from({ length: to - from }, (_, i) => html`<small key=${i} class="num" style=${{ top: i * HOUR + 'px' }}>${String(from + i).padStart(2, '0')}</small>`)}
      ${rest.map((p) => { const a = mins(p.start), b = Math.min(mins(p.end), to * 60); return b > from * 60 && a < to * 60 ? html`<div key=${p.id} class="pl-mine" style=${{ top: y(Math.max(a, from * 60)) + 'px', height: y(b) - y(Math.max(a, from * 60)) + 'px' }}><span>${p.label}</span></div>` : null; })}
      ${lanes(spans).map((s) => html`<${Block} key=${s.o.key} s=${s} y=${y} date=${date} pane=${pane} />`)}
      ${date === T && nowMin >= from * 60 && nowMin <= to * 60 && html`<div class="pl-now" style=${{ top: y(nowMin) + 'px' }}><i /></div>`}</div>`;
}
const at = (e) => ({ getBoundingClientRect: () => ({ left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY, width: 0, height: 0 }) });
function Block({ s, y, date, pane }) {
  const { o } = s, e = o.event, h = y(s.bottom) - y(s.top), done = e.status === 'done', style = { top: y(s.top) + 'px', height: h - 2 + 'px', '--l': s.lane, '--n': s.cols };
  const open = (ev) => {
    ev.stopPropagation(); if (!o.task) return pane.go(`#/calendar/${o.date}/${e.id}`);
    menu(ev.currentTarget, [{ label: done ? '還沒做完' : '做完了', icon: 'check', run: () => setTaskDone(e.id, !done) }, { label: '換時間', icon: 'clock', run: async () => { const t = await pickTime(ev.target, timeOf(o.startAt), { clear: false }); if (t) store.update(e.id, { plannedAt: atISO(date, t) }, { label: `改到 ${t}` }); } }, { label: '先不排時間', icon: 'calendar-x', run: () => { store.update(e.id, { plannedAt: null }, { label: '拿掉時間' }); toast('拿掉時間了', { undo: true }); } }, { label: '打開', icon: 'arrow-up-right', run: () => pane.go('#/tasks/' + e.id) }], { title: titleOf(e) });
  };
  return html`<button type="button" class=${cx('pl-b c-' + (e.category || 'other'), o.task && 'is-task', done && 'is-done', h < 40 && 'is-thin')} style=${style} onClick=${open} title=${titleOf(e)}><b>${titleOf(e)}</b><small class="num">${timeOf(o.startAt)}${h >= 40 ? '・' + fmtDuration(diffMinutes(o.startAt, o.endAt)) : ''}</small></button>`;
}
