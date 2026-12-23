// 學院的表單：科目、上課時間、作業、考試、成績、調課、學期、節次。每張表單底下只有一顆主要按鈕。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Area, Btn, Chip, ColorDots, DateField, Field, IconBtn, Input, Options, Seg, Select, TimeField, blobs, pickFiles, sheet, toast } from './kit.mjs';
import { addDays, addMinutes, atISO, dateOf, diffMinutes, fmtRelDay, mins, minsToTime, timeOf, today } from '../../core/time.mjs';
import { COLORS, addAssignment, addClass, addCourse, addExam, addGrade, courses, findCourse, moveClass, saveClass, saveCourse, saveExam, splitScope, scopeOf } from './data.mjs';
import { PARITY, PERIODS, parityOfEvent, periods, periodsOf, setPeriods, setTerm, term } from './terms.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const DAYS = [1, 2, 3, 4, 5, 6, 7].map((v) => ({ v, label: '一二三四五六日'[v - 1] }));
const REMIND = [{ v: 0, label: '不提醒' }, { v: 5, label: '5 分鐘前' }, { v: 10, label: '10 分鐘前' }, { v: 30, label: '30 分鐘前' }];
const Go = ({ children, ...p }) => html`<${Btn} kind="primary" size="l" block ...${p}>${children}</${Btn}>`;
const courseOptions = () => [{ v: '', label: '不分科' }, ...courses().map((c) => ({ v: c.id, label: c.title }))];
export const CoursePick = ({ value, onChange }) => html`<${Select} label="科目" value=${value || ''} options=${courseOptions()} onChange=${(v) => onChange(v || null)} />`;

// ---------- 科目 ----------
export function courseForm(c) {
  return sheet(({ close }) => {
    const [s, setS] = useState({ title: '', teacher: '', room: '', goal: '', materials: '', color: COLORS[courses().length % COLORS.length], ...c }), set = (p) => setS({ ...s, ...p });
    const save = () => { const d = { title: s.title.trim(), teacher: s.teacher.trim(), room: s.room.trim(), goal: s.goal.trim(), materials: s.materials.trim(), color: s.color }; const o = c ? saveCourse(c.id, d) : addCourse(d); close(o); };
    return html`<form class="cz-form" onSubmit=${(e) => { e.preventDefault(); if (s.title.trim()) save(); }}>
      <${Field} label="名稱"><${Input} auto=${!c} value=${s.title} onInput=${(title) => set({ title })} placeholder="例如：日文會話" /></${Field}>
      <div class="cz-form-2"><${Field} label="老師"><${Input} value=${s.teacher} onInput=${(teacher) => set({ teacher })} /></${Field}><${Field} label="教室"><${Input} value=${s.room} onInput=${(room) => set({ room })} placeholder="E301" /></${Field}></div>
      <${Field} label="顏色"><${ColorDots} value=${s.color} colors=${COLORS} onChange=${(color) => set({ color })} label="科目顏色" /></${Field}>
      <${Field} label="目標"><${Input} value=${s.goal} onInput=${(goal) => set({ goal })} placeholder="這學期想學到什麼" /></${Field}>
      <${Field} label="教材"><${Area} rows=${2} value=${s.materials} onInput=${(materials) => set({ materials })} placeholder="課本、講義、網址" /></${Field}>
      <${Go} type="submit" disabled=${!s.title.trim()}>${c ? '儲存' : '新增科目'}</${Go}></form>`;
  }, { title: c ? '修改科目' : '新增科目' }).done;
}

// ---------- 上課時間 ----------
/** 節次或自訂時間。節次改了，時間跟著換 */
function WhenPick({ s, set }) {
  const ps = periods(), at = periodsOf(s.from, s.to, ps), exact = at && ps[at[0]].from === s.from && ps[at[1]].to === s.to, [free, setFree] = useState(!exact), opt = ps.map((p, i) => ({ v: i, label: `第 ${p.n} 節`, sub: p.from }));
  const pick = (a, b) => set({ from: ps[Math.min(a, b)].from, to: ps[Math.max(a, b)].to });
  return html`<${Field} label="時間" end=${html`<${Btn} size="s" kind="plain" class="ac-end" onClick=${() => { if (free) pick(at?.[0] ?? 0, at?.[1] ?? 0); setFree(!free); }}>${free ? '用節次' : '自己填時間'}</${Btn}>`}>
    ${free ? html`<div class="ac-fromto"><${TimeField} label="開始" value=${s.from} onChange=${(from) => set({ from, ...(from >= s.to ? { to: minsToTime(Math.min(1439, mins(from) + 50)) } : {}) })} /><span>到</span><${TimeField} label="結束" value=${s.to} onChange=${(to) => set({ to })} /></div>`
      : html`<div class="ac-fromto"><${Select} label="從第幾節" value=${at?.[0] ?? 0} options=${opt} onChange=${(v) => pick(+v, Math.max(+v, at?.[1] ?? +v))} /><span>到</span><${Select} label="到第幾節" value=${at?.[1] ?? 0} options=${opt} onChange=${(v) => pick(Math.min(at?.[0] ?? +v, +v), +v)} /></div>`}
  </${Field}>`;
}
export function classForm({ event, course, day = 1, from, to } = {}) {
  return sheet(({ close }) => {
    const ps = periods(), list = courses(), old = event && { day: event.recurrence?.byWeekday?.[0] || 1, from: timeOf(event.startAt), to: timeOf(event.endAt), room: event.location || '', parity: parityOfEvent(event), remind: event.reminders?.[0]?.offsetMinutes || 0 };
    const [s, setS] = useState({ courseId: course?.id || event?.courseId || '', title: '', day, from: from || ps[0].from, to: to || from ? to || ps[0].to : ps[Math.min(1, ps.length - 1)].to, room: course?.room || '', parity: 'every', remind: 10, ...old }), set = (p) => setS({ ...s, ...p }), [t, setT] = useState(term());
    const fresh = !s.courseId, ok = (!fresh || s.title.trim()) && s.from < s.to && (s.parity === 'every' || t);
    const save = () => { if (event) saveClass(event.id, s); else store.tx('加進課表', () => addClass(fresh ? findCourse(s.title.trim())?.title === s.title.trim() ? findCourse(s.title.trim()) : addCourse({ title: s.title.trim(), room: s.room.trim() }) : store.peek(s.courseId), s)); close(true); };
    return html`<div class="cz-form">
      ${!event && !course && html`<${Field} label="科目">${list.length > 0 && html`<div class="cz-chips">${list.map((c) => html`<${Chip} key=${c.id} color=${c.color} on=${s.courseId === c.id} onClick=${() => set({ courseId: c.id, room: s.room || c.room || '' })}>${c.title}</${Chip}>`)}<${Chip} icon="plus" on=${fresh} onClick=${() => set({ courseId: '' })}>新科目</${Chip}></div>`}${fresh && html`<${Input} auto=${!list.length} value=${s.title} onInput=${(title) => set({ title })} placeholder="課的名稱" />`}</${Field}>`}
      <${Field} label="星期"><${Options} label="星期" cols=${7} value=${s.day} options=${DAYS} onChange=${(d) => set({ day: d })} /></${Field}>
      <${WhenPick} s=${s} set=${set} />
      <div class="cz-form-2"><${Field} label="教室"><${Input} value=${s.room} onInput=${(room) => set({ room })} placeholder="E301" /></${Field}><${Field} label="上課前提醒"><${Select} label="提醒" value=${s.remind} options=${REMIND} onChange=${(v) => set({ remind: +v })} /></${Field}></div>
      <${Field} label="每幾週一次" hint=${s.parity !== 'every' && !t ? '先告訴我哪一天開學，才知道哪幾週是單週' : ''}><${Seg} block label="單雙週" value=${s.parity} options=${PARITY} onChange=${(parity) => set({ parity })} />${s.parity !== 'every' && !t && html`<${Btn} icon="calendar" onClick=${async () => { await termForm(); setT(term()); }}>設定學期開始的日子</${Btn}>`}</${Field}>
      <${Go} disabled=${!ok} onClick=${save}>${event ? '儲存' : '加進課表'}</${Go}></div>`;
  }, { title: event ? '修改每週的時間' : '加一堂課', sub: event ? event.title : undefined }).done;
}
export function moveForm(o) {
  return sheet(({ close }) => {
    const [s, setS] = useState({ date: dateOf(o.startAt), from: timeOf(o.startAt), to: timeOf(o.endAt), room: o.event.location || '' }), set = (p) => setS({ ...s, ...p }), len = mins(timeOf(o.endAt)) - mins(timeOf(o.startAt));
    return html`<div class="cz-form"><${Field} label="改到哪一天"><${DateField} value=${s.date} onChange=${(date) => date && set({ date })} /></${Field}><${Field} label="時間"><div class="ac-fromto"><${TimeField} label="開始" value=${s.from} onChange=${(from) => set({ from, to: minsToTime(Math.min(1439, mins(from) + len)) })} /><span>到</span><${TimeField} label="結束" value=${s.to} onChange=${(to) => set({ to })} /></div></${Field}><${Field} label="教室"><${Input} value=${s.room} onInput=${(room) => set({ room })} /></${Field}><${Go} disabled=${s.from >= s.to} onClick=${() => { moveClass(o, s); close(true); toast('只改了這一堂', { undo: true }); }}>調課</${Go}></div>`;
  }, { title: '這一堂改時間', sub: `${o.event.title}・原本 ${fmtRelDay(dateOf(o.startAt))} ${timeOf(o.startAt)}`, size: 's' }).done;
}

// ---------- 作業 ----------
export function workForm({ courseId = null, title = '' } = {}) {
  return sheet(({ close }) => {
    const [s, setS] = useState({ title, courseId, due: addDays(today(), 7), dueTime: null, note: '', files: [] }), set = (p) => setS((x) => ({ ...x, ...p })), [busy, setBusy] = useState(false);
    const attach = async () => { const fs = await pickFiles({ multiple: true }); if (!fs?.length) return; setBusy(true); const got = []; for (const f of fs) { try { got.push({ id: await blobs.put(f, { name: f.name }), name: f.name, size: f.size, type: f.type }); } catch (e) { toast(e.message || `「${f.name}」沒有存成功`, { tone: 'bad' }); } } set({ files: [...s.files, ...got] }); setBusy(false); };
    return html`<form class="cz-form" onSubmit=${(e) => { e.preventDefault(); if (!s.title.trim()) return; const t = addAssignment({ title: s.title, courseId: s.courseId, due: s.due, dueTime: s.dueTime, note: s.note, attachments: s.files }); close(t); }}>
      <${Field} label="要交什麼"><${Input} auto value=${s.title} onInput=${(t) => set({ title: t })} placeholder="例如：第三章習題" /></${Field}>
      ${courses().length > 0 && html`<${Field} label="科目"><${CoursePick} value=${s.courseId} onChange=${(id) => set({ courseId: id })} /></${Field}>`}
      <div class="cz-form-2"><${Field} label="期限"><${DateField} clear value=${s.due} onChange=${(due) => set({ due })} placeholder="沒有期限" /></${Field}><${Field} label="幾點前"><${TimeField} clear value=${s.dueTime} onChange=${(dueTime) => set({ dueTime })} placeholder="當天就好" /></${Field}></div>
      <${Field} label="備註"><${Area} rows=${2} value=${s.note} onInput=${(note) => set({ note })} placeholder="頁數、格式、繳交方式" /></${Field}>
      <div class="cz-chips">${s.files.map((f) => html`<${Chip} key=${f.id} icon="paperclip" onRemove=${() => set({ files: s.files.filter((x) => x.id !== f.id) })}>${f.name}</${Chip}>`)}<${Btn} size="s" icon="paperclip" busy=${busy} onClick=${attach}>附檔</${Btn}></div>
      <${Go} type="submit" disabled=${!s.title.trim()}>新增作業</${Go}></form>`;
  }, { title: '新增作業' }).done;
}

// ---------- 考試 ----------
export function examForm({ exam, courseId = null } = {}) {
  return sheet(({ close }) => {
    const [s, setS] = useState(exam ? { title: exam.title, courseId: exam.courseId || null, date: dateOf(exam.startAt), time: exam.allDay ? null : timeOf(exam.startAt), place: exam.location || '', scope: scopeOf(exam).map((x) => x.title).join('\n') } : { title: '', courseId, date: addDays(today(), 14), time: null, place: '', scope: '' }), set = (p) => setS({ ...s, ...p });
    const save = () => {
      if (!exam) return close(addExam({ ...s, scope: splitScope(s.scope) })); const old = scopeOf(exam), scope = splitScope(s.scope).map((title, i) => old.find((x) => x.title === title) || { id: 's' + Date.now().toString(36) + i, title, done: false });
      store.tx('修改考試', () => { const length = exam.allDay ? 90 : Math.max(10, diffMinutes(exam.startAt, exam.endAt)), start = atISO(s.date, s.time || '00:00'); store.update(exam.id, { title: s.title.trim(), courseId: s.courseId, location: s.place, allDay: !s.time, startAt: start, endAt: s.time ? addMinutes(start, length) : atISO(s.date, '23:59'), props: { ...exam.props, place: s.place } }); saveExam(exam.id, { scope }); }); close(store.peek(exam.id));
    };
    return html`<form class="cz-form" onSubmit=${(e) => { e.preventDefault(); if (s.title.trim() && s.date) save(); }}>
      <${Field} label="考試名稱"><${Input} auto=${!exam} value=${s.title} onInput=${(title) => set({ title })} placeholder="例如：統計期中考、JLPT N3" /></${Field}>
      <div class="cz-form-2"><${Field} label="日期"><${DateField} value=${s.date} onChange=${(date) => date && set({ date })} /></${Field}><${Field} label="幾點"><${TimeField} clear value=${s.time} onChange=${(time) => set({ time })} placeholder="還不知道" /></${Field}></div>
      <div class=${courses().length ? 'cz-form-2' : ''}>${courses().length > 0 && html`<${Field} label="科目"><${CoursePick} value=${s.courseId} onChange=${(id) => set({ courseId: id })} /></${Field}>`}<${Field} label="考場"><${Input} value=${s.place} onInput=${(place) => set({ place })} placeholder="教室或考場" /></${Field}></div>
      <${Field} label="範圍" hint="一行一項，之後可以一項一項打勾，也用來排讀書計畫"><${Area} rows=${3} max=${220} value=${s.scope} onInput=${(scope) => set({ scope })} placeholder=${'第一章 函數\n第二章 極限'} /></${Field}>
      <${Go} type="submit" disabled=${!s.title.trim() || !s.date}>${exam ? '儲存' : '新增考試'}</${Go}></form>`;
  }, { title: exam ? '修改考試' : '新增考試' }).done;
}

// ---------- 成績 ----------
export function gradeForm(courseId, preset = {}) {
  return sheet(({ close }) => {
    const [s, setS] = useState({ title: '', score: '', max: '100', weight: '', date: today(), ...preset }), set = (p) => setS({ ...s, ...p }), n = (v) => (String(v).trim() === '' ? null : +v), bad = n(s.score) != null && (Number.isNaN(n(s.score)) || n(s.score) < 0) ? '分數要是數字' : n(s.max) != null && !(n(s.max) > 0) ? '滿分要大於 0' : '', ok = s.title.trim() && n(s.score) != null && !bad && n(s.max) > 0;
    return html`<form class="cz-form" onSubmit=${(e) => { e.preventDefault(); if (!ok) return; addGrade(courseId, { title: s.title.trim(), score: n(s.score), max: n(s.max), weight: n(s.weight), date: s.date }); close(true); }}>
      <${Field} label="哪一次"><${Input} auto=${!preset.title} value=${s.title} onInput=${(title) => set({ title })} placeholder="例如：期中考、作業一" /></${Field}>
      <div class="cz-form-2"><${Field} label="得分" error=${bad}><${Input} inputmode="decimal" value=${s.score} onInput=${(score) => set({ score })} /></${Field}><${Field} label="滿分"><${Input} inputmode="decimal" value=${s.max} onInput=${(max) => set({ max })} /></${Field}></div>
      <div class="cz-form-2"><${Field} label="佔學期幾 %" hint="沒填就全部平均"><${Input} inputmode="decimal" value=${s.weight} onInput=${(weight) => set({ weight })} /></${Field}><${Field} label="日期"><${DateField} value=${s.date} onChange=${(date) => date && set({ date })} /></${Field}></div>
      <${Go} type="submit" disabled=${!ok}>記下來</${Go}></form>`;
  }, { title: '記成績', size: 's' }).done;
}

// ---------- 學期與節次 ----------
export function termForm() {
  return sheet(({ close }) => {
    const [s, setS] = useState(term() || { title: '', start: today(), end: addDays(today(), 125) }), set = (p) => setS({ ...s, ...p });
    return html`<div class="cz-form"><p class="cz-dim">用來算第幾週、單週還是雙週，課也會排到學期結束為止。</p><div class="cz-form-2"><${Field} label="開學"><${DateField} value=${s.start} onChange=${(start) => start && set({ start })} /></${Field}><${Field} label="結束"><${DateField} clear value=${s.end} onChange=${(end) => set({ end })} placeholder="還不知道" /></${Field}></div>${s.end && s.end <= s.start && html`<p class="ac-bad">結束的日子要在開學之後</p>`}
      <${Go} disabled=${!!s.end && s.end <= s.start} onClick=${() => { setTerm(s); close(true); }}>儲存</${Go}>${term() && html`<${Btn} kind="plain" block onClick=${() => { setTerm(null); close(true); }}>不分學期</${Btn}>`}</div>`;
  }, { title: '學期', size: 's' }).done;
}
export function periodsForm() {
  return sheet(({ close }) => {
    const [l, set] = useState(periods().map((p) => ({ ...p }))), put = (i, p) => set(l.map((x, k) => (k === i ? { ...x, ...p } : x))), bad = l.find((p) => p.from >= p.to), last = l.at(-1);
    return html`<div class="cz-form"><div class="ac-pers">${l.map((p, i) => html`<div key=${i}><${Input} value=${p.n} onInput=${(n) => put(i, { n: n.slice(0, 3) })} aria-label="節次名稱" /><${TimeField} label="開始" value=${p.from} onChange=${(from) => put(i, { from })} /><${TimeField} label="結束" value=${p.to} onChange=${(to) => put(i, { to })} /><${IconBtn} n="x" label="拿掉這一節" disabled=${l.length < 2} onClick=${() => set(l.filter((_, k) => k !== i))} /></div>`)}</div>
      <${Btn} icon="plus" onClick=${() => { const a = last ? mins(last.to) + 10 : 490; set([...l, { n: String(l.length + 1), from: minsToTime(Math.min(1380, a)), to: minsToTime(Math.min(1430, a + 50)) }]); }}>加一節</${Btn}>${bad && html`<p class="ac-bad">第 ${bad.n} 節的結束要比開始晚</p>`}
      <${Go} disabled=${!!bad} onClick=${() => { setPeriods([...l].sort((a, b) => (a.from < b.from ? -1 : 1))); close(true); }}>儲存</${Go}><${Btn} kind="plain" block onClick=${() => set(PERIODS.map((p) => ({ ...p })))}>改回預設的時間</${Btn}></div>`;
  }, { title: '節次時間', sub: '已經排好的課不會跟著動' }).done;
}
