// 首頁的小工具。每個都收 { size:'s'|'m'|'l', half（手機上只佔半格）, cfg, setCfg, edit }，外框由首頁負責，這裡只排內容。
// 掛在元件上的 line()→{ text, to, blank, act } 是收成一行的樣子；blank＝還沒有內容，首頁會自動收起來。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, routeOf, iconOf, canSearchLocally, runTool, tools, modules, isOn } from '../../core/registry.mjs';
import { usePane, go } from '../../core/router.mjs';
import { today, addDays, startOfMonth, endOfMonth, weekOf, WEEK, toDate, fmtAgo, fmtDuration, fmtRelDay, hm, weekday } from '../../core/time.mjs';
import { isoToZoned, toMs } from '../../cal/tz.mjs';
import { calendarDay, shownEvents, shownTasks, timeline } from './day.mjs';
import { visible } from '../../core/plan-access.mjs';
import { calTz, daysOfOccurrence, setTaskDone, isLate, taskSlot, gapsOn, minutesOn } from '../../core/agenda.mjs';
import { catName } from '../../core/kinds.mjs';
import { Btn, IconBtn, Icon, Check, Chip, Cat, Row, List, Progress, MonthCal, menu, objectMenu, usePress, useNow, toast, popover, cx } from '../../core/ui.mjs';
import { openCapture, startQuick } from '../../shell/capture.mjs';
import * as H from '../health/data.mjs';
import * as HB from '../habits/data.mjs';
import { clock, tick, now as running, prefs, pause, resume, start as startFocus, nameOf } from '../focus/clock.mjs';

// 點連結走這一格的導覽；按住 Ctrl／⌘ 開新分頁
export const Go = ({ to, children, class: c, ...p }) => { const pane = usePane(); return html`<a href=${to} class=${c} ...${p} onClick=${(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); pane.go(to); }}>${children}</a>`; };
export const Box = ({ title, to, note, action, children }) => html`<section class="td-b"><header><h3>${to ? html`<${Go} to=${to}>${title}<${Icon} n="caret-right" /></${Go}>` : title}</h3>${note && html`<span class="cz-side">${note}</span>`}<span class="sp" />${action}</header>${children}</section>`;
const MAX = { s: 4, m: 5, l: 12 };

// ── 待辦 ──
export function TaskLine({ t, done, meta = true, day }) {
  const press = usePress((at) => menu(at, objectMenu(t), { title: titleOf(t) })), late = !done && isLate(t);
  const slot = !done && taskSlot(t), date = day || (slot && calendarDay());
  const clock = slot && slot.date === date ? slot.time
    : slot && slot.date < date && slot.last >= date ? (slot.endDate === date ? '到 ' + slot.endTime : '跨日') : t.dueTime;
  return html`<div class=${cx('tk', done && 'is-done')} ...${press}><${Check} on=${!!done} label=${`完成「${titleOf(t)}」`} onChange=${(v) => { setTaskDone(t.id, v); if (v) toast(`完成「${titleOf(t)}」`, { scene: 'done', undo: true, tone: 'ok' }); }} /><${Go} to=${routeOf(t)}>${titleOf(t)}</${Go}>${meta && html`<span class="tk-m">${late ? html`<span class="is-late">${fmtRelDay(t.due)}</span>` : clock && html`<span>${clock}</span>`}${t.category && html`<${Cat} id=${t.category}>${catName(t.category)}</${Cat}>`}</span>`}</div>`;
}
function AddTask({ due = today() }) {
  const [v, set] = useState(''), add = async (e) => { e.preventDefault(); const t = v.trim(); if (!t) return; set(''); if (tools.has('create_task')) await runTool('create_task', { title: t, due }, { source: 'user' }); else store.create('task', { title: t, due }, { label: '新增待辦' }); };
  return html`<form class="tk-add" onSubmit=${add}><${Icon} n="plus" /><input value=${v} onInput=${(e) => set(e.target.value)} placeholder="加一項待辦" aria-label="加一項待辦" enterkeyhint="done" autocomplete="off" /></form>`;
}
export function tasks({ size }) {
  const { done, list } = shownTasks(), max = MAX[size], [open, set] = useState(false), all = list.length + done.length;
  return html`<${Box} title="今日待辦" to="#/tasks" note=${all ? `${done.length} / ${all}` : ''}>
    <div class="td-list">${list.slice(0, max).map((t) => html`<${TaskLine} key=${t.id} t=${t} meta=${size !== 's'} />`)}${open && done.map((t) => html`<${TaskLine} key=${'d' + t.id} t=${t} done meta=${false} />`)}</div>
    ${!list.length && !done.length && html`<p class="td-quiet">今天沒有待辦。想到什麼就加在下面。</p>`}${!list.length && !!done.length && html`<p class="td-quiet">今天的都做完了。</p>`}
    <${AddTask} />${(list.length > max || !!done.length) && html`<div class="td-more">${list.length > max && html`<${Go} to="#/tasks" class="cz-btn is-plain sz-s"><span>還有 ${list.length - max} 項</span></${Go}>`}${!!done.length && html`<${Btn} kind="plain" size="s" onClick=${() => set(!open)}>${open ? '收起已完成的' : `已完成 ${done.length} 項`}</${Btn}>`}</div>`}</${Box}>`;
}
tasks.line = () => { const {list,done} = shownTasks(), n = list.length, d = done.length; return { text: n ? `還有 ${n} 件事情` : d ? '今天的都做完了' : '今天沒有待辦', to: '#/tasks', blank: !n && !d, ...(!n && !d && { act: { label: '加待辦', run: () => startQuick('task', { date: today() }) } }) }; };

// ── 日程 ──
const toEvent = (o) => `#/calendar/${o.date}/${o.event.id}`;
const slotTime = (stamp,tz) => isoToZoned(stamp,tz)?.time || '';
export function EventLine({ o, now, tz = calTz() }) {
  const e = o.event, end = toMs(o.endAt,tz), start = toMs(o.startAt,tz);
  const past = e.status === 'done' || (now != null && end <= now);
  const active = !past && (e.status === 'started' || now != null && start <= now);
  const sub = [e.location, e.participants?.length && e.participants.map(p => p.name || p).slice(0,3).join('、')].filter(Boolean).join('・');
  return html`<${Go} to=${toEvent(o)} class=${cx('sd c-' + (e.category || 'other'), past && 'is-past')}>
    <time>${slotTime(o.startAt,tz)}<small>${slotTime(o.endAt,tz)}</small></time><i />
    <span class="sd-t"><b>${e.title || '未命名的日程'}</b><small>${sub || fmtDuration((end-start)/60000)}</small></span>
    ${active ? html`<${Chip} tone="cheese">進行中</${Chip}>` : e.flexibility === 'tentative' && html`<${Chip}>暫定</${Chip}>`}
  </${Go}>`;
}
export function DayPlan({ date = calendarDay(), items = shownEvents(date), max = 6, gaps = true }) {
  const tz = calTz(), clock = useNow(60000).getTime();
  const now = date === isoToZoned(clock,tz).date ? clock : null;
  const {all,timed,more} = timeline(items,max,now,tz);
  const free = gaps && timed.length > 1 ? gapsOn(date, {min:60}) : [], out = [];
  let marked = now == null;
  const mark = () => {
    if (marked) return;
    marked = true;
    out.push(html`<div class="sd-now" key="now"><span>${slotTime(now,tz)}</span></div>`);
  };
  timed.forEach((o,i)=>{
    const prev = timed[i-1], start = toMs(o.startAt,tz);
    if (now != null && start > now) mark();
    // 兩堂課之間可能有保留時段。只標示實際空檔，不能把整段時間都算作可用。
    const g = prev && free.find(x => toMs(x.startAt,tz) >= toMs(prev.endAt,tz) && toMs(x.endAt,tz) <= start && toMs(x.endAt,tz) > (now ?? -Infinity));
    if (g) {
      const left = Math.floor((toMs(g.endAt,tz)-Math.max(toMs(g.startAt,tz),now ?? -Infinity))/60000);
      if (left >= 30) out.push(html`<div class="sd-gap" key=${'g'+i}><span>空 ${fmtDuration(left)}</span></div>`);
    }
    out.push(html`<${EventLine} key=${o.key} o=${o} now=${now} tz=${tz} />`);
  });
  if (timed.length) mark();
  return html`${all.length > 0 && html`<div class="sd-all">${all.map(o => html`<${Go} key=${o.key} to=${toEvent(o)} class=${'cz-chip c-' + (o.event.category || 'other')}><span>${o.event.title}</span></${Go}>`)}</div>`}
    <div class="sd-list">${out}</div>${more > 0 && html`<${Go} to=${'#/calendar/' + date} class="cz-btn is-plain sz-s td-more"><span>還有 ${more} 個</span></${Go}>`}`;
}
const addEvent = (date) => openCapture({ as: 'event', text: '', date });
export function schedule({ size }) {
  const d = calendarDay(), items = shownEvents(d), n = items.length;
  return html`<${Box} title="今日行程" to=${'#/calendar/'+d} note=${n ? n+' 個' : ''} action=${html`<${IconBtn} n="plus" size="s" label="加日程" onClick=${() => addEvent(d)} />`}>
    ${n ? html`<${DayPlan} date=${d} items=${items} max=${MAX[size]} gaps=${size !== 's'} />` : html`<p class="td-quiet">今天沒有安排。</p><div><${Btn} size="s" onClick=${() => addEvent(d)}>新增日程</${Btn}></div>`}
  </${Box}>`;
}
schedule.line = () => {
  const tz = calTz(), d = calendarDay(), list = shownEvents(d), now = Date.now();
  const next = list.find(o => !o.allDay && toMs(o.endAt,tz) > now && o.event.status !== 'done') || list.find(o => o.allDay && o.event.status !== 'done');
  const text = !list.length ? '今天沒有安排' : next ? `${next.allDay ? '整天' : slotTime(next.startAt,tz)} ${next.event.title}` : '今天的行程都結束了';
  return {text,to:'#/calendar/'+d,blank:!list.length,...(!list.length && {act:{label:'新增日程',run:()=>addEvent(d)}})};
};
export function tomorrow({ size }) {
  const date = addDays(today(),1), d = calendarDay(date), items = shownEvents(d), n = items.length, {list} = shownTasks(date,d);
  return html`<${Box} title="明天" to=${'#/calendar/' + d} note=${`${toDate(d).getMonth() + 1}月${toDate(d).getDate()}日`}>${n > 0 && html`<${DayPlan} date=${d} items=${items} max=${size === 's' ? 2 : 4} gaps=${false} />`}${list.length > 0 && html`<div class="td-list">${list.slice(0, size === 's' ? 2 : 5).map((t) => html`<${TaskLine} key=${t.id} t=${t} day=${d} meta=${size !== 's'} />`)}</div>`}${!n && !list.length && html`<p class="td-quiet">明天還沒有安排。</p>`}</${Box}>`;
}
tomorrow.line = () => { const date = addDays(today(),1), d = calendarDay(date), e = shownEvents(d).length, t = shownTasks(date,d).list.length; return { text: e + t ? [e && `${e} 個日程`, t && `${t} 項待辦`].filter(Boolean).join('、') : '還沒有安排', to: '#/calendar/' + d, blank: !(e + t) }; };
export function week() {
  const day = calendarDay(), days = weekOf(day,settings.get('week.first',1)), opts = {from:days[0],to:days[6]};
  const by = new Map(days.map(d=>[d,[]]));
  for (const o of shownEvents(opts.from,opts.to)) for (const date of daysOfOccurrence(o,opts)) by.get(date)?.push(o);
  return html`<${Box} title="這一週" to="#/calendar"><div class="wk">${days.map((d) => { const L = by.get(d) || [], due = shownTasks(d,d).due.length; return html`<${Go} key=${d} to=${'#/calendar/' + d} class=${d === day ? 'is-today' : ''} aria-label=${`${+d.slice(5, 7)}月${+d.slice(8)}日，${L.length} 個日程`}><span>${WEEK[weekday(d) % 7]}</span><b>${+d.slice(8)}</b><i>${L.slice(0, 4).map((o, i) => html`<u key=${i} class=${'c-' + (o.event.category || 'other')} />`)}</i>${L.slice(0, 3).map((o) => html`<em key=${o.key} class=${'c-' + (o.event.category || 'other')}><q>${o.event.title}</q></em>`)}${(L.length > 3 || (due > 0 && L.length < 3)) && html`<em class="c-other"><q>${L.length > 3 ? `還有 ${L.length - 3} 個` : `${due} 項待辦`}</q></em>`}</${Go}>`; })}</div></${Box}>`;
}
export function month() {
  const pane = usePane(); return html`<${Box} title="月曆" to="#/calendar"><${MonthCal} value=${calendarDay()} onPick=${(d) => pane.go('#/calendar/' + d)} marks=${(d) => shownEvents(d).length > 0} /></${Box}>`;
}
week.line = () => { const d = weekOf(calendarDay(), settings.get('week.first', 1)), n = shownEvents(d[0], d[6]).length; return { text: n ? `${n} 個日程` : '還沒有安排', to: '#/calendar' }; };
month.line = () => { const d = calendarDay(), n = shownEvents(startOfMonth(d),endOfMonth(d)).length; return { text: n ? `這個月 ${n} 個日程` : '這個月還沒有安排', to: '#/calendar' }; };

// ── 筆記、收件箱、專案 ──
const recent = () => store.all('note', { archived: false }).filter(n => visible(n)).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updatedAt.localeCompare(a.updatedAt));
export function notes({ size }) {
  const list = recent().slice(0, { s: 3, m: 4, l: 8 }[size]), pane = usePane();
  return html`<${Box} title="最近筆記" to="#/notes" action=${html`<${IconBtn} n="plus" size="s" label="寫一篇筆記" onClick=${() => openCapture({ as: 'note' })} />`}>${list.length ? html`<${List}>${list.map((n) => html`<${Row} key=${n.id} title=${titleOf(n)} sub=${size === 's' ? fmtAgo(n.updatedAt) : n.excerpt || '還沒有內容'} meta=${size === 's' ? undefined : fmtAgo(n.updatedAt)} onClick=${() => pane.go(routeOf(n))} />`)}</${List}>` : html`<p class="td-quiet">還沒有筆記。先寫下來，之後再決定放哪裡。</p>`}</${Box}>`;
}
notes.line = () => { const n = recent()[0]; return { text: n ? titleOf(n) : '尚未建立紀錄', to: '#/notes', blank: !n, ...(!n && { act: { label: '寫筆記', run: () => startQuick('note') } }) }; };
export function inbox({ size }) {
  const list = store.where('inbox', (o) => o.state === 'new' && visible(o), { archived: false }).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)), pane = usePane();
  return html`<${Box} title="收件箱" to="#/inbox" note=${list.length ? list.length + ' 則' : ''}>${list.length ? html`<${List}>${list.slice(0, 3).map((o) => html`<${Row} key=${o.id} title=${o.title || o.content || '沒有文字'} sub=${size === 's' ? undefined : fmtAgo(o.createdAt)} onClick=${() => pane.go('#/inbox')} />`)}</${List}>` : html`<p class="td-quiet">都整理好了。</p>`}</${Box}>`;
}
inbox.line = () => { const n = store.where('inbox', (o) => o.state === 'new' && visible(o), { archived: false }).length; return { text: n ? `${n} 則還沒整理` : '都整理好了', to: '#/inbox', blank: !n }; };
export function projects({ size }) {
  const list = store.all('project', { archived: false }).filter((p) => p.status !== 'done' && visible(p)).slice(0, { s: 3, m: 4, l: 8 }[size]), T = store.all('task').filter(t=>visible(t));
  return html`<${Box} title="專案進度" to="#/projects">${list.length ? html`<div>${list.map((p) => { const t = T.filter((x) => x.projectId === p.id && x.status !== 'cancelled'), d = t.filter((x) => x.status === 'done').length; return html`<${Go} key=${p.id} to=${routeOf(p)} class="pj"><span><b>${titleOf(p)}</b><small>${d}/${t.length}</small></span><${Progress} value=${d} max=${t.length || 1} label=${titleOf(p)} /></${Go}>`; })}</div>` : html`<p class="td-quiet">還沒有進行中的專案。</p>`}</${Box}>`;
}
projects.line = () => { const l = store.all('project', { archived: false }).filter((p) => p.status !== 'done' && visible(p)); return { text: l.length ? `${l.length} 個進行中` : '尚未建立紀錄', to: '#/projects', blank: !l.length, ...(!l.length && { act: { label: '加專案', run: () => startQuick('project') } }) }; };

// ── 習慣、專注、完成的、捷徑 ──
const habitsToday = (T = today()) => HB.running().filter((h) => HB.isDue(h, T) || HB.doneOn(h, T)), didToday = (l, T = today()) => l.filter((h) => HB.doneOn(h, T)).length;
export function habits({ size }) {
  const T = today(), all = habitsToday(T), list = all.slice(0, { s: 4, m: 5, l: 10 }[size]), last = Array.from({ length: 7 }, (_, i) => addDays(T, i - 6));
  const hit = (h) => (HB.howOf(h) === 'timer' && !HB.doneOn(h, T) ? import('../habits/ui.mjs').then((m) => m.startTimer(h, go)) : HB.howOf(h) === 'value' && !HB.doneOn(h, T) ? go('#/habits/' + h.id) : HB.hit(h.id));
  return html`<${Box} title="習慣島" to="#/habits" note=${all.length ? `${didToday(all, T)} / ${all.length}` : ''}>${list.length ? html`<div>${list.map((h) => { const n = h.logs?.[T] || 0; return html`<div class="hb" key=${h.id} style=${{ '--tc': h.color || undefined }}><${Icon} n=${iconOf(h)} /><span><b>${titleOf(h)}</b>${h.target > 1 && html`<small>${n}/${h.target} ${h.unit}</small>`}</span><span class="hb-d" aria-hidden="true">${last.map((d) => { const v = h.logs?.[d] || 0; return html`<i key=${d} class=${v >= h.target ? 'is-on' : v ? 'is-part' : ''} />`; })}</span>${h.target > 1 ? html`<${IconBtn} n=${HB.howOf(h) === 'timer' ? 'play' : HB.howOf(h) === 'value' ? 'pencil-simple' : 'plus'} size="s" label=${HB.howOf(h) === 'timer' ? `「${h.title}」開始計時` : HB.howOf(h) === 'value' ? `「${h.title}」填今天的數字` : `「${h.title}」加一${h.unit}`} onClick=${() => hit(h)} />` : html`<${Check} on=${n >= h.target} label=${`今天做了「${h.title}」`} onChange=${() => hit(h)} />`}</div>`; })}</div>` : html`<p class="td-quiet">還沒有想養成的習慣。</p>`}</${Box}>`;
}
habits.line = () => { const l = habitsToday(); return { text: l.length ? `今天 ${didToday(l)} / ${l.length}` : '尚未建立紀錄', to: '#/habits', blank: !l.length, ...(!l.length && { act: { label: '加習慣', run: () => go('#/habits?new=') } }) }; };
// 番茄鐘：沒在計時就是下一段的長度，按下去才開始；計時中直接看剩多久
export function focus({ half }) {
  const n = minutesOn(), r = running(), on = r && r.kind !== 'over' && (tick.value, true), m = prefs().minutes, at = [15, 25, 45, 60], i = at.indexOf(m), set = (d) => settings.set('focus.minutes', at[Math.max(0, Math.min(3, (i < 0 ? 1 : i) + d))]);
  return html`<${Box} title="專注計時" to="#/focus" note=${!half && n ? `今天 ${fmtDuration(n)}` : ''}><div class=${cx('fc', half && 'is-half')}><div class="fc-n">${!on && !half && html`<${IconBtn} n="minus" size="s" label="短一點" disabled=${i === 0} onClick=${() => set(-1)} />`}<b role="timer">${on ? clock(r) : `${String(m).padStart(2, '0')}:00`}</b>${!on && !half && html`<${IconBtn} n="plus" size="s" label="長一點" disabled=${i === 3} onClick=${() => set(1)} />`}</div>
    <p>${on ? (r.kind === 'break' ? '休息一下' : nameOf(r) || '專注中') : '番茄鐘'}</p>${on ? html`<${Btn} size="s" icon=${r.from ? 'pause' : 'play'} onClick=${() => (r.from ? pause() : resume())}>${r.from ? '暫停' : '繼續'}</${Btn}>` : html`<${Btn} size="s" kind="primary" icon="play" onClick=${() => startFocus()}>開始</${Btn}>`}</div></${Box}>`;
}
focus.line = () => { const r = running(), n = minutesOn(); return { text: r && r.kind !== 'over' ? (tick.value, `還有 ${clock(r)}`) : n ? `今天 ${fmtDuration(n)}` : `${prefs().minutes}:00 番茄鐘`, to: '#/focus' }; };
export function done({ size }) {
  const list = shownTasks().done, n = minutesOn(), ev = shownEvents(calendarDay()).filter((o) => o.event.status === 'done').length;
  return html`<${Box} title="今天完成的" to="#/tasks?view=done" note=${list.length ? list.length + ' 件' : ''}>${list.length ? html`<div class="td-list">${list.slice(0, MAX[size]).map((t) => html`<${TaskLine} key=${t.id} t=${t} done meta=${false} />`)}</div>` : html`<p class="td-quiet">今天還沒有勾掉的事，也沒關係。</p>`}${(n > 0 || ev > 0) && html`<p class="cz-dim">${[n && `專注 ${fmtDuration(n)}`, ev && `完成 ${ev} 個日程`].filter(Boolean).join('、')}</p>`}</${Box}>`;
}
done.line = () => { const n = shownTasks().done.length; return { text: n ? `${n} 件` : '還沒有勾掉的事', to: '#/tasks?view=done', blank: !n }; };
export function pins({ size }) {
  const objs = store.everything().filter((o) => o.pinned && visible(o) && canSearchLocally(o) && routeOf(o)).slice(0, { s: 4, m: 8, l: 14 }[size]), mods = settings.get('apps.recent', ['notes', 'calendar', 'canvas', 'focus']).map((id) => modules.get(id)).filter((m) => m && isOn(m.id) && m.id !== 'today').slice(0, Math.max(0, { s: 4, m: 8, l: 14 }[size] - objs.length));
  return html`<${Box} title="捷徑" to="#/apps"><div class="pn">${objs.map((o) => html`<${Go} key=${o.id} to=${routeOf(o)}><${Icon} n=${iconOf(o)} /><span>${titleOf(o)}</span></${Go}>`)}${mods.map((m) => html`<${Go} key=${m.id} to=${'#/' + m.id}><${Icon} n=${m.icon} /><span>${m.name}</span></${Go}>`)}</div></${Box}>`;
}

// 健康、習慣、心情並成一塊，看一眼、點一下就記
export function life() {
  const T = today(), h = isOn('health'), ml = h ? H.waterOn(T) : 0, m = h && H.moodOf(H.lastMood(T)?.value), l = habitsToday(T), feel = (e) => popover(e.currentTarget, ({ close }) => html`<${MoodPick} close=${close} />`, { width: 300 });
  return html`<${Box} title="生活紀錄" to="#/health"><div class="td-life">${h && html`<button type="button" class="t-sea" aria-label="喝了一杯水" onClick=${() => { H.drink(H.cup()); toast('喝了一杯', { undo: true, icon: 'glass-water' }); }}><${Icon} n="glass-water" /><b>${ml ? ml.toLocaleString('en-US') : '0'}<small>ml</small></b><span>飲水</span></button>`}<${Go} to="#/habits" class="t-matcha"><${Icon} n="island" /><b>${l.length ? `${didToday(l, T)} / ${l.length}` : '—'}</b><span>習慣</span></${Go}>${h && html`<button type="button" class=${'t-' + (m?.tint || 'cheese')} onClick=${feel}><${Icon} n=${m?.icon || 'cloud-sun'} /><b>${m?.say || '—'}</b><span>心情</span></button>`}</div></${Box}>`;
}
const MoodPick = ({ close }) => html`<div class="td-feel" role="radiogroup" aria-label="今天心情怎麼樣">${H.MOODS.map((m) => html`<button type="button" key=${m.v} role="radio" aria-checked="false" class=${'t-' + m.tint} onClick=${() => { H.record('mood', { date: today(), time: hm(), value: m.v }); close(); toast(`記下心情：${m.say}`, { undo: true, icon: m.icon }); }}><${Icon} n=${m.icon} /><span>${m.say}</span></button>`)}</div>`;
life.line = () => { const h = isOn('health'), ml = h && H.waterOn(today()), l = habitsToday(), m = h && H.moodOf(H.lastMood(today())?.value); return { text: [ml && `喝了 ${ml.toLocaleString('en-US')} ml`, l.length && `習慣 ${didToday(l)} / ${l.length}`, m?.say].filter(Boolean).join('・') || '健康、習慣與心情', to: h ? '#/health' : '#/habits' }; };
