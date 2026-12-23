// 首頁的小工具。每個都收 { size:'s'|'m'|'l', cfg, setCfg, edit }，外框由首頁負責，這裡只排內容。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, routeOf, iconOf, runTool, tools, modules, isOn } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addDays, weekOf, WEEK, toDate, timeOf, fmtAgo, fmtDuration, fmtRelDay, nowISO, hm, dateOf, weekday } from '../../core/time.mjs';
import { occurrences, occurrencesOn, openTasks, tasksOn, setTaskDone, isLate, gapsOn, minutesOn, childrenOf } from '../../core/agenda.mjs';
import { catName } from '../../core/kinds.mjs';
import { Btn, IconBtn, Icon, Check, Chip, Cat, Row, List, Progress, MonthCal, menu, objectMenu, usePress, useNow, toast, cx } from '../../core/ui.mjs';
import { openCapture } from '../../shell/capture.mjs';

// 點連結走這一格的導覽；按住 Ctrl／⌘ 開新分頁
export const Go = ({ to, children, class: c, ...p }) => { const pane = usePane(); return html`<a href=${to} class=${c} ...${p} onClick=${(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); pane.go(to); }}>${children}</a>`; };
export const Box = ({ title, to, note, action, children }) => html`<section class="td-b"><header><h3>${to ? html`<${Go} to=${to}>${title}<${Icon} n="caret-right" /></${Go}>` : title}</h3>${note && html`<span class="cz-side">${note}</span>`}<span class="sp" />${action}</header>${children}</section>`;
const MAX = { s: 4, m: 6, l: 12 };

// ── 待辦 ──
export function TaskLine({ t, done, meta = true }) {
  const press = usePress((at) => menu(at, objectMenu(t), { title: titleOf(t) })), late = !done && isLate(t);
  return html`<div class=${cx('tk', done && 'is-done')} ...${press}><${Check} on=${!!done} label=${`完成「${titleOf(t)}」`} onChange=${(v) => { setTaskDone(t.id, v); if (v) toast(`完成「${titleOf(t)}」`, { undo: true, tone: 'ok' }); }} /><${Go} to=${routeOf(t)}>${titleOf(t)}</${Go}>${meta && html`<span class="tk-m">${late ? html`<span class="is-late">${fmtRelDay(t.due)}</span>` : t.dueTime && html`<span>${t.dueTime}</span>`}${t.category && html`<${Cat} id=${t.category}>${catName(t.category)}</${Cat}>`}</span>`}</div>`;
}
function AddTask({ due = today() }) {
  const [v, set] = useState(''), add = async (e) => { e.preventDefault(); const t = v.trim(); if (!t) return; set(''); if (tools.has('create_task')) await runTool('create_task', { title: t, due }, { source: 'user' }); else store.create('task', { title: t, due }, { label: '新增待辦' }); };
  return html`<form class="tk-add" onSubmit=${add}><${Icon} n="plus" /><input value=${v} onInput=${(e) => set(e.target.value)} placeholder="加一項待辦" aria-label="加一項待辦" enterkeyhint="done" autocomplete="off" /></form>`;
}
export function tasks({ size }) {
  const { done } = tasksOn(), list = openTasks(), max = MAX[size], [open, set] = useState(false);
  return html`<${Box} title="今天的待辦" to="#/tasks" note=${list.length ? list.length + ' 項' : ''}>
    <div class="td-list">${list.slice(0, max).map((t) => html`<${TaskLine} key=${t.id} t=${t} meta=${size !== 's'} />`)}${open && done.map((t) => html`<${TaskLine} key=${'d' + t.id} t=${t} done meta=${false} />`)}</div>
    ${!list.length && !done.length && html`<p class="td-quiet">今天沒有待辦。想到什麼就加在下面。</p>`}${!list.length && !!done.length && html`<p class="td-quiet">今天的都做完了。</p>`}
    <${AddTask} />${(list.length > max || !!done.length) && html`<div class="td-more">${list.length > max && html`<${Go} to="#/tasks" class="cz-btn is-plain sz-s"><span>還有 ${list.length - max} 項</span></${Go}>`}${!!done.length && html`<${Btn} kind="plain" size="s" onClick=${() => set(!open)}>${open ? '收起已完成的' : `已完成 ${done.length} 項`}</${Btn}>`}</div>`}</${Box}>`;
}

// ── 日程 ──
const toEvent = (o) => `#/calendar/${o.date}/${o.event.id}`;
export function EventLine({ o, now }) {
  const e = o.event, past = e.status === 'done' || (now && Date.parse(o.endAt) < Date.parse(now)), sub = [e.location, e.participants?.length && e.participants.map((p) => p.name || p).slice(0, 3).join('、')].filter(Boolean).join('・');
  return html`<${Go} to=${toEvent(o)} class=${cx('sd c-' + (e.category || 'other'), past && 'is-past')}><time>${timeOf(o.startAt)}<small>${timeOf(o.endAt)}</small></time><i /><span class="sd-t"><b>${e.title || '未命名的日程'}</b><small>${sub || fmtDuration((Date.parse(o.endAt) - Date.parse(o.startAt)) / 60000)}</small></span>${e.status === 'started' && html`<${Chip} tone="cheese">進行中</${Chip}>`}${e.flexibility === 'tentative' && html`<${Chip}>暫定</${Chip}>`}</${Go}>`;
}
export function DayPlan({ date = today(), max = 6, gaps = true }) {
  const clock = useNow(60000), isToday = date === today(), now = isToday ? nowISO(clock) : null, list = occurrencesOn(date), all = list.filter((o) => o.allDay), timed = list.filter((o) => !o.allDay), free = gaps && timed.length ? gapsOn(date, { min: 60 }) : [], out = [];
  let marked = !isToday;
  timed.slice(0, max).forEach((o, i) => {
    const prev = timed[i - 1], mark = () => { if (!marked) { marked = true; out.push(html`<div class="sd-now" key="now"><span>${hm(new Date(clock))}</span></div>`); } };
    if (o.startAt > (now || '')) mark();
    const g = prev && free.find((x) => x.startAt >= prev.endAt && x.endAt <= o.startAt); const left = g ? (Date.parse(o.startAt) - Math.max(Date.parse(prev.endAt), now ? Date.parse(now) : 0)) / 60000 : 0; if (left >= 30) out.push(html`<div class="sd-gap" key=${'g' + i}><span>空 ${fmtDuration(Math.round(left / 5) * 5)}</span></div>`);
    out.push(html`<${EventLine} key=${o.key} o=${o} now=${now} />`); if (i === Math.min(timed.length, max) - 1) mark();
  });
  return html`${all.length > 0 && html`<div class="sd-all">${all.map((o) => html`<${Go} key=${o.key} to=${toEvent(o)} class=${'cz-chip c-' + (o.event.category || 'other')}><span>${o.event.title}</span></${Go}>`)}</div>`}<div class="sd-list">${out}</div>${timed.length > max && html`<${Go} to=${'#/calendar/' + date} class="cz-btn is-plain sz-s td-more"><span>還有 ${timed.length - max} 個</span></${Go}>`}`;
}
const addEvent = (date) => openCapture({ as: 'event', text: '', date });
export function schedule({ size }) {
  const n = occurrencesOn(today()).length;
  return html`<${Box} title="今天的日程" to=${'#/calendar/' + today()} note=${n ? n + ' 個' : ''} action=${html`<${IconBtn} n="plus" size="s" label="加日程" onClick=${() => addEvent(today())} />`}>${n ? html`<${DayPlan} max=${MAX[size]} gaps=${size !== 's'} />` : html`<p class="td-quiet">今天沒有排日程，時間都是你的。</p>`}</${Box}>`;
}
export function tomorrow({ size }) {
  const d = addDays(today(), 1), n = occurrencesOn(d).length, list = openTasks(d);
  return html`<${Box} title="明天" to=${'#/calendar/' + d} note=${`${toDate(d).getMonth() + 1}月${toDate(d).getDate()}日`}>${n > 0 && html`<${DayPlan} date=${d} max=${size === 's' ? 2 : 4} gaps=${false} />`}${list.length > 0 && html`<div class="td-list">${list.slice(0, size === 's' ? 2 : 5).map((t) => html`<${TaskLine} key=${t.id} t=${t} meta=${size !== 's'} />`)}</div>`}${!n && !list.length && html`<p class="td-quiet">明天還沒有安排。</p>`}</${Box}>`;
}
export function week() {
  const days = weekOf(today(), settings.get('week.first', 1)), occ = occurrences(days[0], days[6]), by = new Map(days.map((d) => [d, []])); for (const o of occ) by.get(dateOf(o.startAt) < days[0] ? days[0] : o.date)?.push(o);
  return html`<${Box} title="這一週" to="#/calendar"><div class="wk">${days.map((d) => { const L = by.get(d) || [], due = tasksOn(d).due.length; return html`<${Go} key=${d} to=${'#/calendar/' + d} class=${d === today() ? 'is-today' : ''} aria-label=${`${+d.slice(5, 7)}月${+d.slice(8)}日，${L.length} 個日程`}><span>${WEEK[weekday(d) % 7]}</span><b>${+d.slice(8)}</b><i>${L.slice(0, 4).map((o, i) => html`<u key=${i} class=${'c-' + (o.event.category || 'other')} />`)}</i>${L.slice(0, 3).map((o) => html`<em key=${o.key} class=${'c-' + (o.event.category || 'other')}><q>${o.event.title}</q></em>`)}${(L.length > 3 || (due > 0 && L.length < 3)) && html`<em class="c-other"><q>${L.length > 3 ? `還有 ${L.length - 3} 個` : `${due} 項待辦`}</q></em>`}</${Go}>`; })}</div></${Box}>`;
}
export function month() {
  const pane = usePane(); return html`<${Box} title="月曆" to="#/calendar"><${MonthCal} value=${today()} onPick=${(d) => pane.go('#/calendar/' + d)} marks=${(d) => occurrencesOn(d).length > 0} /></${Box}>`;
}

// ── 筆記、收件箱、專案 ──
export function notes({ size }) {
  const list = store.all('note', { archived: false }).filter((n) => !n.secret).slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updatedAt.localeCompare(a.updatedAt)).slice(0, { s: 3, m: 4, l: 8 }[size]), pane = usePane();
  return html`<${Box} title="最近的筆記" to="#/notes" action=${html`<${IconBtn} n="plus" size="s" label="寫一篇筆記" onClick=${() => openCapture({ as: 'note' })} />`}>${list.length ? html`<${List}>${list.map((n) => html`<${Row} key=${n.id} title=${titleOf(n)} sub=${size === 's' ? fmtAgo(n.updatedAt) : n.excerpt || '還沒有內容'} meta=${size === 's' ? undefined : fmtAgo(n.updatedAt)} onClick=${() => pane.go(routeOf(n))} />`)}</${List}>` : html`<p class="td-quiet">還沒有筆記。先寫下來，之後再決定放哪裡。</p>`}</${Box}>`;
}
export function inbox({ size }) {
  const list = store.where('inbox', (o) => o.state === 'new', { archived: false }).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)), pane = usePane();
  return html`<${Box} title="收件箱" to="#/inbox" note=${list.length ? list.length + ' 則' : ''}>${list.length ? html`<${List}>${list.slice(0, 3).map((o) => html`<${Row} key=${o.id} title=${o.title || o.content || '沒有文字'} sub=${size === 's' ? undefined : fmtAgo(o.createdAt)} onClick=${() => pane.go('#/inbox')} />`)}</${List}>` : html`<p class="td-quiet">都整理好了。</p>`}</${Box}>`;
}
export function projects({ size }) {
  const list = store.all('project', { archived: false }).filter((p) => p.status !== 'done').slice(0, { s: 3, m: 4, l: 8 }[size]), T = store.all('task');
  return html`<${Box} title="專案進度" to="#/projects">${list.length ? html`<div>${list.map((p) => { const t = T.filter((x) => x.projectId === p.id && x.status !== 'cancelled'), d = t.filter((x) => x.status === 'done').length; return html`<${Go} key=${p.id} to=${routeOf(p)} class="pj"><span><b>${titleOf(p)}</b><small>${d}/${t.length}</small></span><${Progress} value=${d} max=${t.length || 1} label=${titleOf(p)} /></${Go}>`; })}</div>` : html`<p class="td-quiet">還沒有進行中的專案。</p>`}</${Box}>`;
}

// ── 習慣、專注、完成的、捷徑 ──
const wants = (h, d) => (h.schedule?.type === 'weekdays' ? h.schedule.days?.includes(weekday(d)) : true);
export function habits({ size }) {
  const T = today(), list = store.all('habit', { archived: false }).filter((h) => !h.paused && wants(h, T)).slice().sort((a, b) => a.order - b.order).slice(0, { s: 4, m: 5, l: 10 }[size]), last = Array.from({ length: 7 }, (_, i) => addDays(T, i - 6));
  const hit = (h) => { const n = h.logs?.[T] || 0, full = n >= h.target; store.update(h.id, { logs: { ...h.logs, [T]: full && h.target === 1 ? 0 : n + 1 } }, { label: `記一次「${h.title}」`, merge: 'habit' + h.id }); };
  return html`<${Box} title="習慣" to="#/habits">${list.length ? html`<div>${list.map((h) => { const n = h.logs?.[T] || 0; return html`<div class="hb" key=${h.id} style=${{ '--tc': h.color || undefined }}><${Icon} n=${iconOf(h)} /><span><b>${titleOf(h)}</b>${h.target > 1 && html`<small>${n}/${h.target} ${h.unit}</small>`}</span><span class="hb-d" aria-hidden="true">${last.map((d) => { const v = h.logs?.[d] || 0; return html`<i key=${d} class=${v >= h.target ? 'is-on' : v ? 'is-part' : ''} />`; })}</span>${h.target > 1 ? html`<${IconBtn} n="plus" size="s" label=${`「${h.title}」加一${h.unit}`} onClick=${() => hit(h)} />` : html`<${Check} on=${n >= h.target} label=${`今天做了「${h.title}」`} onChange=${() => hit(h)} />`}</div>`; })}</div>` : html`<p class="td-quiet">還沒有想養成的習慣。</p>`}</${Box}>`;
}
export function focus({ size }) {
  const n = minutesOn(), pane = usePane(), start = (m) => pane.go('#/focus?start=' + m);
  return html`<${Box} title="專注" to="#/focus"><div class="fc"><div class="fc-n"><b>${n}</b><span>分鐘，今天</span></div><div class="fc-a"><${Btn} size="s" icon="play" onClick=${() => start(settings.get('focus.minutes', 25))}>${settings.get('focus.minutes', 25)} 分鐘</${Btn}>${size !== 's' && html`<${Btn} size="s" kind="plain" onClick=${() => start(5)}>先做 5 分鐘</${Btn}>`}</div></div></${Box}>`;
}
export function done({ size }) {
  const list = tasksOn().done, n = minutesOn(), ev = occurrencesOn(today()).filter((o) => o.event.status === 'done').length;
  return html`<${Box} title="今天完成的" to="#/tasks?view=done" note=${list.length ? list.length + ' 件' : ''}>${list.length ? html`<div class="td-list">${list.slice(0, MAX[size]).map((t) => html`<${TaskLine} key=${t.id} t=${t} done meta=${false} />`)}</div>` : html`<p class="td-quiet">今天還沒有勾掉的事，也沒關係。</p>`}${(n > 0 || ev > 0) && html`<p class="cz-dim">${[n && `專注 ${fmtDuration(n)}`, ev && `完成 ${ev} 個日程`].filter(Boolean).join('、')}</p>`}</${Box}>`;
}
export function pins({ size }) {
  const objs = store.everything().filter((o) => o.pinned && !o.secret && routeOf(o)).slice(0, { s: 4, m: 8, l: 14 }[size]), mods = settings.get('apps.recent', ['notes', 'calendar', 'canvas', 'focus']).map((id) => modules.get(id)).filter((m) => m && isOn(m.id) && m.id !== 'today').slice(0, Math.max(0, { s: 4, m: 8, l: 14 }[size] - objs.length));
  return html`<${Box} title="捷徑" to="#/apps"><div class="pn">${objs.map((o) => html`<${Go} key=${o.id} to=${routeOf(o)}><${Icon} n=${iconOf(o)} /><span>${titleOf(o)}</span></${Go}>`)}${mods.map((m) => html`<${Go} key=${m.id} to=${'#/' + m.id}><${Icon} n=${m.icon} /><span>${m.name}</span></${Go}>`)}</div></${Box}>`;
}
export { childrenOf };
