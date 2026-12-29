// 學生用的三個小工具：課表、作業、考試。不另外存一份：課表是每週重複的學習日程，作業是待辦，考試是日程或待辦。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { runTool, titleOf, routeOf } from '../../core/registry.mjs';
import { today, addDays, weekOf, weekday, diffDays, fmtRelDay, fmtShort, WEEK, mins } from '../../core/time.mjs';
import { calTz, isTaskOpen } from '../../core/agenda.mjs';
import { visible, enabled } from '../../core/plan-access.mjs';
import { isoToZoned } from '../../cal/tz.mjs';
import { calendarDay, shownEvents } from './day.mjs';
import { Btn, IconBtn, Icon, Input, Field, TimeField, DateField, sheet, toast, useNow, cx } from '../../core/ui.mjs';
import { AddLine } from '../tasks/parts.mjs';
import { Box, Go, TaskLine } from './widgets.mjs';

const isClass = (e) => e.category === 'study' && e.recurrence?.freq === 'weekly' && !e.allDay && e.status !== 'cancelled';
const timeOf = stamp => isoToZoned(stamp,calTz())?.time || '';
const shownTask = t => isTaskOpen(t) && enabled('task') && visible(t);
const HOME = /作業|習題|心得|報告|作文|練習題|\b(?:homework|assignment|essay)\b/i, EXAM = /考試|測驗|小考|段考|期中考|期末考|期中|期末|模擬考|檢定|多益|托福|雅思|學測|指考|會考|統測|\b(?:exam|quiz|midterm|finals?|toeic|toefl|ielts)\b/i;
const has = (o, tag, re) => !o.secret && ((o.tags || []).includes(tag) || re.test(o.title || ''));
export const homeworks = () => store.where('task', (t) => shownTask(t) && !t.parentId && has(t, '作業', HOME) && !has(t, '考試', EXAM)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
export function exams(span = 200) {
  const T = today(), ev = shownEvents(T, addDays(T, span)).filter((o) => has(o.event, '考試', EXAM) && o.event.status !== 'cancelled').map((o) => ({ id: o.event.id + o.date, date: o.date, title: titleOf(o.event), at: o.event.allDay ? '' : timeOf(o.startAt), to: `#/calendar/${o.date}/${o.event.id}` }));
  const ts = store.where('task', (t) => shownTask(t) && t.due >= T && has(t, '考試', EXAM)).map((t) => ({ id: t.id, date: t.due, title: titleOf(t), at: t.dueTime || '', to: routeOf(t) }));
  return [...ev, ...ts].sort((a, b) => (a.date + a.at).localeCompare(b.date + b.at));
}
const classesIn = (a, b) => shownEvents(a, b).filter((o) => isClass(o.event)).map((o) => ({ id: o.event.id, date: isoToZoned(o.startAt,calTz()).date, title: titleOf(o.event), a: timeOf(o.startAt), b: timeOf(o.endAt), place: o.event.location || '', to: `#/calendar/${o.date}/${o.event.id}` })).sort((x, y) => (x.date + x.a).localeCompare(y.date + y.a));
const TINT = ['sea', 'matcha', 'taro', 'caramel', 'strawberry', 'cheese'], toneOf = (t) => TINT[[...t].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 997, 7) % TINT.length];

// ── 課表 ──
export function timetable({ size, half }) {
  useNow(60000); const T = calendarDay(), days = weekOf(T, 1), list = classesIn(days[0], days[6]), now = timeOf(Date.now()), next = list.find((c) => c.date > T || (c.date === T && c.b > now)), act = html`<${IconBtn} n="plus" size="s" label="加一堂課" onClick=${() => openCourse()} />`;
  if (!list.length) return html`<${Box} title="課表" action=${act}><p class="td-quiet">加上每週固定的課，這裡會排成課表。</p><${Btn} size="s" icon="plus" class="sc-go" onClick=${() => openCourse()}>加課程</${Btn}></${Box}>`;
  const day = list.filter((c) => c.date === T);
  if (half || size === 's') return html`<${Box} title="今天的課" to="#/calendar" action=${act}>${day.length ? html`<ul class="sc-day">${day.map((c) => html`<li key=${c.id} class=${cx('t-' + toneOf(c.title), c.b <= now && 'is-past')}><time>${c.a}</time><${Go} to=${c.to}>${c.title}</${Go}>${c.place && html`<small>${c.place}</small>`}</li>`)}</ul>` : html`<p class="td-quiet">今天沒有課${next ? `，下一堂是${fmtRelDay(next.date)} ${next.a}「${next.title}」` : ''}。</p>`}</${Box}>`;
  const use = days.filter((d) => weekday(d) < 6 || list.some((c) => c.date === d)), slots = [...new Set(list.map((c) => c.a))].sort();
  return html`<${Box} title="課表" to="#/calendar" note=${next ? `下一堂 ${next.date === T ? '' : fmtRelDay(next.date) + ' '}${next.a} ${next.title}` : ''} action=${act}><div class="sc-tb" style=${{ '--n': use.length }}><span />${use.map((d) => html`<b key=${d} class=${d === T ? 'is-now' : ''}>${WEEK[weekday(d) % 7]}</b>`)}
    ${slots.map((s, i) => html`<time key=${s} style=${{ gridRow: i + 2 }}>${s}</time>${list.filter((c) => c.a === s).map((c) => html`<${Go} key=${c.id + c.date} to=${c.to} class=${cx('sc-c', 't-' + toneOf(c.title), c === next && 'is-next')} style=${{ gridRow: i + 2, gridColumn: use.indexOf(c.date) + 2 }} title=${`${c.title}　${c.a}–${c.b}${c.place ? '　' + c.place : ''}`}><b>${c.title}</b>${c.place && html`<small>${c.place}</small>`}</${Go}>`)}`)}</div></${Box}>`;
}
timetable.line = () => { const T = calendarDay(), l = classesIn(T, T), any = enabled('event') && store.where('event', o=>isClass(o) && visible(o)).length; return { text: l.length ? l.map((c) => `${c.a} ${c.title}`).join('、') : any ? '今天沒有課' : '還沒有課程', to: '#/calendar', blank: !any, act: any ? undefined : { label: '加課程', run: () => openCourse() } }; };

export const openCourse = () => sheet(({ close }) => html`<${Course} close=${close} />`, { title: '加課程', icon: 'book-open', size: 'm' }).done;
function Course({ close }) {
  const [v, setV] = useState({ title: '', days: [Math.min(5, weekday(calendarDay()))], a: '09:00', b: '10:00', place: '', until: null }), up = (p) => setV((x) => ({ ...x, ...p })), ok = v.title.trim() && v.days.length && v.b > v.a;
  // 從這一週算起，不然週五加的週一課要到下禮拜才看得到
  const save = async (e) => { e.preventDefault(); if (!ok) return; let d = weekOf(calendarDay(), 1)[0]; while (!v.days.includes(weekday(d))) d = addDays(d, 1); await runTool('create_event', { title: v.title.trim(), date: d, start: v.a, end: v.b, location: v.place.trim() || undefined, category: 'study', recurrence: { freq: 'weekly', interval: 1, byWeekday: [...v.days].sort(), until: v.until }, conflict: 'keep' }, { source: 'user' }); toast(`課表加了「${v.title.trim()}」`, { undo: true, icon: 'book-open' }); close(); };
  return html`<form class="cz-form sc-f" onSubmit=${save}><${Field} label="課程名稱"><${Input} auto value=${v.title} onInput=${(title) => up({ title })} placeholder="例如：微積分" maxlength="30" /></${Field}>
    <${Field} label="星期"><div class="cz-wd">${[1, 2, 3, 4, 5, 6, 7].map((d) => html`<button type="button" key=${d} class=${v.days.includes(d) ? 'is-on' : ''} aria-pressed=${v.days.includes(d)} aria-label=${'星期' + WEEK[d % 7]} onClick=${() => up({ days: v.days.includes(d) ? v.days.filter((x) => x !== d) : [...v.days, d] })}>${WEEK[d % 7]}</button>`)}</div></${Field}>
    <${Field} row label="時間"><span class="sc-t"><${TimeField} size="s" clear=${false} value=${v.a} onChange=${(a) => up({ a, b: v.b > a ? v.b : `${String(Math.min(23, Math.floor((mins(a) + 60) / 60))).padStart(2, '0')}:${a.slice(3)}` })} /><i>到</i><${TimeField} size="s" clear=${false} value=${v.b} onChange=${(b) => up({ b })} /></span></${Field}>
    <${Field} label="教室"><${Input} value=${v.place} onInput=${(place) => up({ place })} placeholder="可以不寫" maxlength="40" /></${Field}><${Field} row label="上到哪一天"><${DateField} size="s" value=${v.until} placeholder="一直" onChange=${(until) => up({ until })} /></${Field}>
    <footer><span class="sp" /><${Btn} type="submit" kind="primary" disabled=${!ok}>加進課表</${Btn}></footer></form>`;
}

// ── 作業 ──
export function homework({ size }) {
  const l = homeworks(), max = { s: 3, m: 5, l: 10 }[size];
  return html`<${Box} title="作業" to="#/tasks" note=${l.length ? `${l.length} 份` : ''}>${l.length > 0 && html`<div class="td-list">${l.slice(0, max).map((t) => html`<div class="sc-h" key=${t.id}><${TaskLine} t=${t} meta=${false} /><span class=${cx(t.due && t.due < today() && 'is-late')}>${t.due ? fmtRelDay(t.due) : '沒有期限'}</span></div>`)}</div>`}${l.length > max && html`<p class="cz-side">還有 ${l.length - max} 份</p>`}<${AddLine} small defaults=${{ tags: ['作業'] }} placeholder="例如：數學習題 週五交" /></${Box}>`;
}
homework.line = () => { const l = homeworks(); return { text: l.length ? `${l.length} 份，最近的是「${titleOf(l[0])}」` : '沒有作業', to: '#/tasks', blank: !l.length }; };

// ── 考試：還有幾天 ──
export function exam({ size, half }) {
  const l = exams(), T = today(), left = (d) => diffDays(T, d), act = html`<${IconBtn} n="plus" size="s" label="加一場考試" onClick=${() => openExam()} />`, x = l[0], n = x && left(x.date);
  if (!x) return html`<${Box} title="考試" action=${act}><p class="td-quiet">加上考試日期，這裡會倒數。</p></${Box}>`;
  return html`<${Box} title="考試" action=${act}><${Go} to=${x.to} class="sc-x"><b>${n || '今天'}</b>${n > 0 && html`<i>天後</i>`}<span>${x.title}</span><small>${fmtShort(x.date)} ${x.at}</small></${Go}>${!half && l.length > 1 && html`<ul class="sc-xs">${l.slice(1, size === 'l' ? 8 : 4).map((e) => html`<li key=${e.id}><${Go} to=${e.to}>${e.title}</${Go}><span>${left(e.date)} 天</span></li>`)}</ul>`}</${Box}>`;
}
exam.line = () => { const x = exams()[0]; return { text: x ? `${x.title}　${diffDays(today(), x.date) || '今天'}${diffDays(today(), x.date) ? ' 天後' : ''}` : '還沒有考試', to: x?.to || '#/calendar', blank: !x, act: { label: '加考試', run: () => openExam() } }; };
export const openExam = () => sheet(({ close }) => html`<${ExamForm} close=${close} />`, { title: '加考試', icon: 'clipboard-list', size: 'm' }).done;
function ExamForm({ close }) {
  const [v, setV] = useState({ title: '', date: addDays(today(), 7), at: null, place: '', note: '' }), up = (p) => setV((x) => ({ ...x, ...p })), ok = v.title.trim();
  const save = async (e) => { e.preventDefault(); if (!ok) return; await runTool('create_event', { title: v.title.trim(), date: v.date, ...(v.at ? { start: v.at } : { allDay: true }), location: v.place.trim() || undefined, note: v.note.trim() || undefined, category: 'study', tags: ['考試'], conflict: 'keep' }, { source: 'user' }); toast(`「${v.title.trim()}」開始倒數`, { undo: true, icon: 'timer' }); close(); };
  return html`<form class="cz-form sc-f" onSubmit=${save}><${Field} label="考什麼"><${Input} auto value=${v.title} onInput=${(title) => up({ title })} placeholder="例如：英文期末考" maxlength="40" /></${Field}><${Field} row label="日期"><${DateField} size="s" clear=${false} value=${v.date} onChange=${(date) => up({ date })} /></${Field}><${Field} row label="時間"><${TimeField} size="s" value=${v.at} placeholder="整天" onChange=${(at) => up({ at })} /></${Field}><${Field} label="範圍"><${Input} value=${v.note} onInput=${(note) => up({ note })} placeholder="例如：第 5–8 章" maxlength="200" /></${Field}><footer><span class="sp" /><${Btn} type="submit" kind="primary" disabled=${!ok}>加進來</${Btn}></footer></form>`;
}
