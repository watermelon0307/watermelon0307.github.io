// 一個日程長什麼樣、點下去看到什麼、能對它做什麼。時間格線、月曆、清單都用這一份。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { today, addDays, addMinutes, dateOf, timeOf, fmtRelDay, fmtRange, fmtDuration, diffDays, diffMinutes, fmtDate } from '../../core/time.mjs';
import { inMain, editEvent, dropEvent, setEventStatus, occurrences, busyBetween, plannedDuring, taskSlot, calTz, isTaskOpen, setTaskDone } from '../../core/agenda.mjs';
import { CATEGORIES } from '../../core/kinds.mjs';
import { describe } from '../../cal/rule.mjs';
import { conflictsWith } from '../../cal/schedule.mjs';
import { zonedToISO, isoToZoned } from '../../cal/tz.mjs';
import { eventCardText } from '../../cal/share.mjs';
import { Icon, IconBtn, Btn, Check, Md, Avatar, ObjChip, cx, menu, popover, sheet, pickDate, toast, copyText, download, remindText, loadCSS } from '../../core/ui.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

export const catTone = { study: 'taro', work: 'sea', life: 'matcha', create: 'caramel', fun: 'strawberry', other: 'cocoa' };
// 畫面上看得到的：圖層關掉的不算，待辦也可以整層關掉（只影響畫面，提醒和今日照常）
export const showMain = () => settings.get('cal.show.main', true), showTasks = () => settings.get('cal.show.tasks', true) && !settings.get('modules.off', []).includes('tasks');
export { inMain };
const others = new WeakMap(), days = new WeakMap(), NONE = [];
export function seen(from, to) { const l = occurrences(from, to); if (showMain()) return l; let r = others.get(l); if (!r) others.set(l, r = l.filter((o) => !inMain(o.event))); return r; }
export function seenTasks(from, to) { if (!showTasks()) return NONE; const all = store.all('task', { archived: false }), k = `${from}|${to}|${calTz()}`; let m = days.get(all); if (!m) days.set(all, m = new Map()); let r = m.get(k); if (!r) { r = all.filter((t) => { return plannedDuring(t,from,to) || (t.due && t.due >= from && t.due <= to); }); if (m.size > 40) m.clear(); m.set(k, r); } return r; }
export const layerOf = (e) => (e.calendarId && e.calendarId !== 'main' ? store.get(e.calendarId) : null);
export const isLocked = (e) => !!(e.locked || layerOf(e)?.readonly);
// 顏色：自己指定的 → 所屬行事曆的 → 分類的
export function look(e) { const c = e.color || layerOf(e)?.color; return c ? { cls: '', style: { '--cat': `color-mix(in srgb, ${c} 24%, var(--surface))`, '--cat-line': c, '--cat-ink': `color-mix(in srgb, ${c} 30%, var(--ink))` } } : { cls: 'c-' + (e.category || 'other'), style: {} }; }
export const colorOf = (e) => e.color || layerOf(e)?.color || `var(--${catTone[e.category] || 'cocoa'})`;
// 時刻的寫法不一定一樣（匯入的常是 Z 結尾），比先後要換成數字
export const ms = (iso) => Date.parse(iso), isPast = (o) => !o.allDay && ms(o.endAt) <= Date.now(), isLive = (o) => !o.allDay && ms(o.startAt) <= Date.now() && ms(o.endAt) > Date.now();
export const whenOf = (o) => (o.allDay ? (o.startAt === o.endAt ? `${fmtDate(o.startAt)}　整天` : `${fmtDate(o.startAt)} 到 ${fmtDate(o.endAt)}，共 ${diffDays(o.startAt, o.endAt) + 1} 天`) : dateOf(o.startAt) === dateOf(addMinutes(o.endAt, -1)) ? `${fmtDate(dateOf(o.startAt))}　${fmtRange(o.startAt, o.endAt)}` : `${fmtDate(dateOf(o.startAt))} ${timeOf(o.startAt)} 到 ${fmtDate(dateOf(o.endAt))} ${timeOf(o.endAt)}`);
export const shortWhen = (o) => (o.allDay ? fmtRelDay(o.startAt) : `${fmtRelDay(dateOf(o.startAt))} ${timeOf(o.startAt)}`);

// ── 改 ──
// 重複的日程要先問清楚：只改這次、這次和之後、全部。回傳 null 是不改了
export function askScope(o, verb = '修改') {
  if (!o.event.recurrence) return Promise.resolve('one');
  return sheet(({ close }) => html`<div class="cz-ask ca-scope"><h3>${verb}哪些？</h3><p>「${titleOf(o.event)}」${describe(o.event.recurrence, o.event.startAt)}。</p><div>${[['one', `只有${fmtRelDay(dateOf(o.startAt))}這次`], ['following', '這次和之後的'], ['all', '全部，包括以前的']].map(([v, l], i) => html`<${Btn} key=${v} block data-auto=${i ? undefined : ''} onClick=${() => close(v)}>${l}</${Btn}>`)}</div><${Btn} kind="plain" onClick=${() => close(null)}>先不要</${Btn}></div>`, { bare: true, center: true, size: 's' }).done.then((v) => v || null);
}
export async function change(o, patch, { label = '改時間', verb = '改', say } = {}) {
  const scope = await askScope(o, verb); if (!scope) return false; editEvent(o, patch, { scope, label }); const n = { ...o, ...patch };
  toast(say || (patch.startAt ? `「${titleOf(o.event)}」改到${shortWhen(n)}` : '改好了'), { undo: true }); return true;
}
// 某一天的第幾分鐘 → 時刻（看行事曆的時區）。分鐘可以超過一天
export const atMin = (date, min) => { const d = Math.floor(min / 1440), m = min - d * 1440; return zonedToISO(addDays(date, d), `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, calTz()); };
export const minOf = (iso) => { const z = isoToZoned(iso, calTz()); return { date: z.date, min: +z.time.slice(0, 2) * 60 + +z.time.slice(3, 5) }; };
// 往後挪：整天的挪天數，有時間的挪分鐘（跨日光節約也照鐘面時間）
export function shifted(o, { min = 0, days = 0 }) { if (o.allDay) return { startAt: addDays(o.startAt, days), endAt: addDays(o.endAt, days) }; const s = minOf(o.startAt), len = diffMinutes(o.startAt, o.endAt), start = atMin(addDays(s.date, days), s.min + min); return { startAt: start, endAt: addMinutes(start, len) }; }
export async function remove(o) {
  const e = o.event, scope = e.recurrence ? await askScope(o, '刪除') : 'one'; if (!scope) return false;
  dropEvent(o, { scope, label: `刪除「${titleOf(e)}」` }); toast(e.recurrence && scope !== 'all' ? (scope === 'one' ? `取消${fmtRelDay(dateOf(o.startAt))}這次` : '這次和之後的都取消了') : `「${titleOf(e)}」移到垃圾桶`, { undo: true, icon: 'trash' }); return true;
}
export function duplicate(o, date) { const { id, createdAt, updatedAt, version, recurrence, overrides, exceptionDates, extraDates, status, startedAt, doneAt, ...e } = o.event, d = date ? diffDays(dateOf(o.startAt), date) : 0, n = store.create('event', { ...e, ...(d ? shifted(o, { days: d }) : { startAt: o.startAt, endAt: o.endAt }) }, { label: `複製「${titleOf(o.event)}」` }); toast('複製好了', { undo: true }); return n; }

const later = (o) => [...(o.allDay ? [] : [[15, '往後 15 分鐘'], [30, '往後半小時'], [60, '往後一小時']].map(([m, label]) => ({ label, icon: 'clock', run: () => change(o, shifted(o, { min: m })) }))), { label: '改到明天', icon: 'sunrise', run: () => change(o, shifted(o, { days: diffDays(dateOf(o.startAt), addDays(today(), 1)) })) }, { label: '往後一週', icon: 'calendar-range', run: () => change(o, shifted(o, { days: 7 })) }, { label: '選日期…', icon: 'calendar', run: async () => { const d = await pickDate(null, dateOf(o.startAt), { clear: false }); if (d) change(o, shifted(o, { days: diffDays(dateOf(o.startAt), d) })); } }];
export function eventMenu(o) {
  const e = o.event, lock = isLocked(e), st = (s) => setEventStatus(o, s);
  return [
    { label: '打開', icon: 'calendar-blank', run: () => openCard(null, o) }, !lock && { label: '編輯', icon: 'pencil-simple', run: () => edit(o) }, !lock && { label: '改時間', icon: 'clock', sub: later(o) }, '-',
    !lock && (e.status === 'done' ? { label: '改回還沒完成', icon: 'arrow-counter-clockwise', run: () => st('scheduled') } : { label: '完成了', icon: 'check-circle', run: () => { st('done'); toast(`完成「${titleOf(e)}」`, { scene: 'done', undo: true }); } }), !lock && e.status !== 'started' && e.status !== 'done' && { label: '開始了', icon: 'play', run: () => st('started') },
    { label: '分類', icon: 'shapes', sub: CATEGORIES.map((c) => ({ label: c.name, color: `var(--${catTone[c.id]})`, checked: e.category === c.id, run: () => store.update(e.id, { category: c.id, color: null }, { label: '改分類' }) })) },
    { label: '複製一份', icon: 'copy', run: () => duplicate(o) }, { label: '複製成文字', icon: 'clipboard', run: async () => { if (await copyText(eventCardText(o, { tz: calTz() }))) toast('複製好了，可以貼給別人'); } }, { label: '存成行事曆檔', icon: 'download-simple', run: async () => { const { toICS } = await import('../../cal/ics.mjs'); download(toICS([e], { name: titleOf(e) }), `${titleOf(e)}.ics`, 'text/calendar'); } },
    !lock && '-', !lock && { label: e.recurrence ? '刪除…' : '刪除', icon: 'trash', danger: true, run: () => remove(o) }
  ].filter(Boolean);
}
export const edit = async (o) => (await import('./editor.mjs')).openEditor(o);

// ── 點開看到的卡片 ──
// 給 anchor 的話長在它旁邊；手機是底部面板
export function openCard(anchor, o, { onClose } = {}) { const p = popover(anchor, ({ close }) => html`<${Card} o=${o} close=${close} />`, { width: 340, cls: 'ca-pop' }); p.done.then(() => onClose?.()); return p; }
export function clash(o) { if (o.allDay || o.event.busy === 'free') return []; const from = addDays(dateOf(o.startAt), -1), to = addDays(dateOf(o.endAt), 1); return conflictsWith({ key: o.key, event: o.event, startAt: o.startAt, endAt: o.endAt, allDay: false }, busyBetween(from, to, { visible:true }), { tz: calTz(), from, to }).filter((c) => c.kind === 'overlap'); }
const mapURL = (q) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
function Card({ o: first, close }) {
  const ev = store.get(first.event.id), o = { ...first, event: ev || first.event }, e = o.event, lay = layerOf(e), lock = isLocked(e), tone = look(e), hit = clash(o), [more, setMore] = useState(false), done = e.status === 'done', act = (fn) => { close(); setTimeout(fn, 0); };
  if (!ev || ev.deletedAt) return null; const len = o.allDay ? 0 : diffMinutes(o.startAt, o.endAt), note = e.description || '', long = note.length > 160 || note.split('\n').length > 5, people = e.participants || [], links = store.linked(e.id), live = isLive(o);
  const line = (n, body, extra) => html`<div class="ca-line"><${Icon} n=${n} /><div>${body}</div>${extra}</div>`;
  return html`<article class=${cx('ca-card', tone.cls)} style=${tone.style}>
    <header><i /><div><h3 class=${done ? 'is-done' : ''}>${titleOf(e)}</h3><p>${whenOf(o)}${len ? html`<small>${fmtDuration(len)}</small>` : null}</p></div></header>
    ${hit.length > 0 && !done && html`<p class="ca-hit"><${Icon} n="warning" />和「${titleOf(hit[0].with.event)}」重疊${hit.length > 1 ? `，還有另外 ${hit.length - 1} 個` : ` ${fmtDuration(hit[0].minutes)}`}</p>`}
    ${e.recurrence && line('repeat', describe(e.recurrence, e.startAt))}
    ${e.location && line('map-pin', e.location, html`<a class="ca-go" href=${mapURL(e.location)} target="_blank" rel="noopener noreferrer">地圖</a>`)}
    ${e.url && line('link', html`<span class="ca-url">${e.url.replace(/^https?:\/\/(www\.)?/, '')}</span>`, html`<a class="ca-go" href=${/^https?:/i.test(e.url) ? e.url : 'https://' + e.url} target="_blank" rel="noopener noreferrer">打開</a>`)}
    ${people.length > 0 && html`<div class="ca-line"><${Icon} n="users" /><div class="ca-who">${people.map((p, i) => (p.personId && store.peek(p.personId) ? html`<button type="button" key=${i} onClick=${() => act(() => go('#/contacts/' + p.personId))}><${Avatar} name=${p.name} size=${20} />${p.name}</button>` : html`<span key=${i}>${p.name || p}</span>`))}</div></div>`}
    ${e.reminders?.length > 0 && line('bell-simple', e.reminders.map((r) => remindText(r.offsetMinutes)).join('、') + (e.followUp?.enabled ? '，沒有開始會再提醒' : ''))}
    ${note && html`<div class=${cx('ca-note', long && !more && 'is-cut')}><${Md} text=${note} /></div>`}${long && !more && html`<${Btn} size="s" kind="plain" class="ca-more" onClick=${() => setMore(true)}>看全部</${Btn}>`}
    ${e.checklist?.length > 0 && html`<ul class="ca-list">${e.checklist.map((c, i) => html`<li key=${i} class=${c.completed ? 'is-done' : ''}><${Check} size="s" on=${c.completed} label=${c.title} onChange=${(v) => store.update(e.id, { checklist: e.checklist.map((x, k) => (k === i ? { ...x, completed: v } : x)) }, { label: '準備清單' })} />${c.title}</li>`)}</ul>`}
    ${links.length > 0 && html`<div class="ca-links">${links.map((x) => html`<${ObjChip} key=${x.id} id=${x.id} />`)}</div>`}
    ${lay && html`<p class="ca-lay">在「${titleOf(lay)}」${lay.readonly ? '，訂閱來的，只能看' : ''}</p>`}
    <footer>${lock ? html`<${Btn} size="s" icon="copy" onClick=${() => act(() => { const { calendarId, locked, ...ev2 } = e; store.create('event', { ...ev2, id: undefined, startAt: o.startAt, endAt: o.endAt, recurrence: null, calendarId: 'main', source: 'user' }, { label: '放進我的日程' }); toast('放進我的日程了', { undo: true }); })}>放進我的日程</${Btn}>` : html`<${Btn} size="s" icon="pencil-simple" onClick=${() => act(() => edit(o))}>編輯</${Btn}>${done ? html`<${Btn} size="s" icon="arrow-counter-clockwise" onClick=${() => { setEventStatus(o, 'scheduled'); close(); }}>還沒完成</${Btn}>` : e.status === 'started' || live || (o.allDay ? o.startAt <= today() : isPast(o)) ? html`<${Btn} size="s" icon="check" onClick=${() => act(() => { setEventStatus(o, 'done'); toast(`完成「${titleOf(e)}」`, { scene: 'done', undo: true }); })}>完成了</${Btn}>` : html`<${Btn} size="s" icon="clock" onClick=${(ev2) => menu(ev2.currentTarget, later(o).map((x) => x && ({ ...x, run: () => { close(); x.run(); } })))}>延後</${Btn}>`}`}<span class="sp" />${!lock && html`<${IconBtn} n="trash" label="刪除" onClick=${() => act(() => remove(o))} />`}<${IconBtn} n="dots-three" label="更多" onClick=${(ev2) => menu(ev2.currentTarget, eventMenu(o).slice(1).map((x) => (x === '-' || x.sub ? (x.sub ? { ...x, sub: x.sub.map((y) => ({ ...y, run: () => { close(); y.run(); } })) } : x) : { ...x, run: () => { close(); x.run(); } })))} /></footer>
  </article>`;
}
// 排在日曆上的待辦
export function openTaskCard(anchor, t) {
  return popover(anchor, ({ close }) => { const x = store.get(t.id), act = (fn) => { close(); setTimeout(fn, 0); }; if (!x || x.deletedAt) return null; const slot = taskSlot(x), min = x.estimate || 30, open = isTaskOpen(x);
    const end = slot && (slot.date === slot.endDate ? slot.endTime : fmtRelDay(slot.endDate) + ' ' + slot.endTime); return html`<article class="ca-card is-task"><header><${Check} on=${!open} label=${titleOf(x)} onChange=${(v) => { setTaskDone(x.id, v); if (v) { close(); toast(`完成「${titleOf(x)}」`, { scene: 'done', undo: true, icon: 'check-circle' }); } }} /><div><h3 class=${open ? '' : 'is-done'}>${titleOf(x)}</h3><p>${slot ? `${fmtDate(slot.date)}　${slot.time} – ${end}` : x.due ? `${fmtRelDay(x.due)}${x.dueTime ? ' ' + x.dueTime : ''}截止` : ''}${x.plannedAt && html`<small>${fmtDuration(min)}</small>`}</p></div></header>
    ${x.plannedAt && x.due && html`<div class="ca-line"><${Icon} n="flag" /><div>${fmtRelDay(x.due)}${x.dueTime ? ' ' + x.dueTime : ''}要完成</div></div>`}${x.firstStep && html`<div class="ca-line"><${Icon} n="footprints" /><div>先做：${x.firstStep}</div></div>`}
    <footer>${open && html`<${Btn} size="s" icon="timer" onClick=${() => act(() => go('#/focus?task=' + x.id))}>專注</${Btn}>`}<${Btn} size="s" icon="arrow-square-out" onClick=${() => act(() => go('#/tasks/' + x.id))}>打開</${Btn}><span class="sp" />${x.plannedAt && html`<${Btn} size="s" kind="plain" onClick=${() => { store.update(x.id, { plannedAt: null }, { label: '從日曆拿掉' }); close(); toast('從日曆拿掉了，待辦還在', { undo: true }); }}>從日曆拿掉</${Btn}>`}</footer></article>`; }, { width: 320, cls: 'ca-pop' });
}
