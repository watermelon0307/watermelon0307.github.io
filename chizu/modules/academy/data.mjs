// 學院的資料。原則是一件事只存一份：
//   課　　＝ 帶 courseId 的重複日程（event，放在「課表」這一層行事曆），日曆與課表看到的是同一堂課
//   作業　＝ 帶 courseId 與 assignment 的待辦（task），步驟是它的子待辦
//   考試　＝ 帶 exam 的日程（event）；日曆裡標題像考試的學習日程也會自動算進來
//   讀書計畫 ＝ 帶 examId、排了時間的待辦
// 只有學院自己用的：course 科目、paper 試卷、mistake 錯題、textbook 教材、talk 對話練習
import { store } from '../../core/store.mjs';
import { isOn, modules, runTool, tools } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { calTz, childrenOf, editEvent, isTaskOpen, occurrences, scheduleOpts, setEventStatus, taskBlocks } from '../../core/agenda.mjs';
import { addDays, addMinutes, atISO, dateOf, diffDays, nowISO, startOfWeek, timeOf, toDate, today } from '../../core/time.mjs';
import { classRule, term } from './terms.mjs';
import { planStudy } from './plan.mjs';
import { answerText, afterTry, isRight, score } from './quiz.mjs';
import { LANGS, testName } from './bank/index.mjs';

export const LAYER = 'calendar_academy';
export const COLORS = ['#7C6FD0', '#3E8FC9', '#3F9B74', '#D9853B', '#D0607C', '#B58A1F', '#6B7A8F'];
const live = (o, kind) => (o?.kind === kind && !o.deletedAt ? o : null);
export const uid = () => Math.random().toString(36).slice(2, 9);

// ---------- 科目與課 ----------
export const courses = ({ archived = false } = {}) => store.all('course', { archived }).slice().sort((a, b) => (a.order || 0) - (b.order || 0) || (a.createdAt < b.createdAt ? -1 : 1));
export const courseOf = (o) => live(store.get(typeof o === 'string' ? o : o?.courseId), 'course');
export const findCourse = (name) => { const s = String(name || '').trim().toLowerCase(), l = courses(); return s ? l.find((c) => c.id === name || c.title.toLowerCase() === s) || l.find((c) => c.title.toLowerCase().includes(s) || s.includes(c.title.toLowerCase())) || null : null; };
export function addCourse(data, opts) { const n = courses({ archived: true }).length; return store.create('course', { color: COLORS[n % COLORS.length], order: n, ...data, title: String(data.title || '').trim() || '沒有名稱的科目' }, { label: `新增科目「${data.title}」`, ...opts }); }
/** 改科目時，課表上的課名、顏色、教室老師跟著改（自己改過教室的那幾堂不動） */
export function saveCourse(id, patch) {
  const old = store.peek(id); return store.tx(`修改「${patch.title || old.title}」`, () => {
    store.update(id, patch); const now = store.peek(id);
    for (const e of store.where('event', (x) => x.courseId === id && !x.exam)) store.update(e.id, { title: now.title, color: now.color, ...(e.location === (old.room || '') || !e.location ? { location: now.room || '' } : {}), props: { ...e.props, room: e.location === (old.room || '') || !e.location ? now.room || '' : e.props?.room || e.location, teacher: now.teacher || '' } });
    return now;
  });
}
const ensureLayer = () => { if (!store.peek(LAYER) || store.peek(LAYER).deletedAt) store.create('calendar', { id: LAYER, title: '課表', color: COLORS[0] }); };
export const classEvents = (courseId) => store.where('event', (e) => (courseId ? e.courseId === courseId : !!e.courseId) && !e.exam);
/** 加一堂固定的課：slot { day, from, to, parity, room, remind } */
export function addClass(course, slot, { label } = {}) {
  return store.tx(label || `把「${course.title}」加進課表`, () => {
    ensureLayer(); const room = slot.room ?? course.room ?? '';
    return store.create('event', { title: course.title, courseId: course.id, calendarId: LAYER, category: 'study', color: course.color, location: room, template: 'lesson', props: { room, teacher: slot.teacher || course.teacher || '' }, timezone: calTz(), flexibility: 'fixed', reminders: slot.remind ? [{ offsetMinutes: slot.remind, channel: 'notification' }] : [], ...classRule(slot) });
  });
}
export function saveClass(id, slot) { const e = store.peek(id), room = slot.room ?? e.location ?? ''; return store.update(id, { ...classRule(slot, term(), dateOf(e.startAt)), location: room, props: { ...e.props, room }, reminders: slot.remind ? [{ offsetMinutes: slot.remind, channel: 'notification' }] : [], overrides: {}, exceptionDates: [] }, { label: `修改「${e.title}」的上課時間` }); }
/** 匯入課表：同名的科目共用一筆；已經有同一天同一時間的同一門課就跳過 */
export function importSlots(slots) {
  return store.tx(`匯入 ${slots.length} 堂課`, () => {
    let added = 0, same = 0, fresh = 0;
    for (const s of slots) {
      let c = courses().find((x) => x.title === s.title); if (!c) { c = addCourse({ title: s.title, room: s.room || '', teacher: s.teacher || '' }); fresh++; }
      const dup = classEvents(c.id).some((e) => e.recurrence?.byWeekday?.includes(s.day) && timeOf(e.startAt) === s.from); if (dup) { same++; continue; } addClass(c, s); added++;
    }
    return { added, same, fresh };
  });
}
/** 某段日子的課（含停課的），照時間排：[{ event, date, startAt, endAt, key, … }] */
export const classesBetween = (from, to) => occurrences(from, to, { all: true }).filter((o) => o.event.courseId && !o.event.exam && !o.allDay);
export const classesOn = (date) => classesBetween(date, date).filter((o) => dateOf(o.startAt) === date);
export const isOff = (o) => o.event.status === 'cancelled';
export const isMoved = (o) => !!o.overridden && !isOff(o);
export const nextClass = (courseId, now = nowISO()) => classesBetween(today(), addDays(today(), 14)).find((o) => o.event.courseId === courseId && !isOff(o) && toDate(o.endAt) > toDate(now)) || null;
export const cancelClass = (o) => setEventStatus(o, 'cancelled', { label: `「${o.event.title}」這一堂停課` });
export const restoreClass = (o) => setEventStatus(o, 'scheduled', { label: `恢復「${o.event.title}」這一堂` });
export const moveClass = (o, { date, from, to, room }) => editEvent(o, { startAt: atISO(date, from), endAt: atISO(date, to), ...(room !== undefined ? { location: room } : {}) }, { scope: 'one', label: `「${o.event.title}」調課` });
/** 刪科目：課表上的課一起拿掉；作業、考試、教材留著，只是不再掛在這一科下面 */
export function removeCourse(c) { const list = classEvents(c.id); return store.tx(`刪除「${c.title}」`, () => { store.remove([c.id, ...list.map((e) => e.id)]); for (const k of ['task', 'textbook', 'paper', 'mistake', 'talk']) for (const o of store.where(k, (x) => x.courseId === c.id)) store.update(o.id, { courseId: null }); for (const e of store.where('event', (x) => x.courseId === c.id && x.exam)) store.update(e.id, { courseId: null }); }); }

// ---------- 成績 ----------
/** 每筆換成百分比再平均；有填比重的照比重。沒有成績回 null */
export function gradeOf(c) {
  const l = (c?.grades || []).filter((g) => Number.isFinite(+g.score) && +g.max > 0); if (!l.length) return null;
  const weighed = l.some((g) => +g.weight > 0), sum = l.reduce((n, g) => n + (weighed ? +g.weight || 0 : 1), 0); return sum ? Math.round((l.reduce((n, g) => n + (g.score / g.max) * 100 * (weighed ? +g.weight || 0 : 1), 0) / sum) * 10) / 10 : null;
}
export const addGrade = (courseId, g) => store.update(courseId, (d) => { d.grades = [...(d.grades || []), { id: uid(), date: today(), max: 100, weight: null, ...g }]; }, { label: `記下「${g.title}」的成績` });

// ---------- 作業 ----------
export const assignments = ({ courseId, open = true } = {}) => store.where('task', (t) => t.assignment && !t.parentId && (!courseId || t.courseId === courseId) && (!open || isTaskOpen(t))).slice().sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || (a.dueTime || '99').localeCompare(b.dueTime || '99'));
export function addAssignment({ title, courseId = null, due = null, dueTime = null, note = '', attachments = [], estimate = null, steps = [] }) {
  return store.tx(`新增作業「${title}」`, () => {
    const t = store.create('task', { title: String(title).trim(), assignment: true, courseId, due, dueTime, note, attachments, estimate, category: 'study', reminders: due ? [{ offsetMinutes: dueTime ? 1440 : 600, channel: 'notification' }] : [] }); addSteps(t, steps); return t;
  });
}
export const addSteps = (t, steps) => store.tx(`把「${t.title}」拆成 ${steps.length} 步`, () => steps.filter((s) => s.title?.trim()).forEach((s, i) => store.create('task', { title: s.title.trim(), parentId: t.id, courseId: t.courseId || null, category: 'study', start: s.start || null, order: childrenOf(t.id).length + i })));
export function progressOf(t) { const kids = childrenOf(t.id); return kids.length ? { done: kids.filter((k) => !isTaskOpen(k)).length, total: kids.length } : null; }

// ---------- 考試與讀書計畫 ----------
const EXAM = /考試|期中考|期末考|模擬考|段考|小考|月考|週考|會考|學測|分科測驗|檢定|測驗|口試|JLPT|TOPIK|TOEIC|TOEFL|IELTS|多益|托福|雅思|\bexam\b|\bquiz\b/i;
export const isExam = (e) => e?.kind === 'event' && !e.deletedAt && e.status !== 'cancelled' && e.exam !== false && (!!e.exam || (e.category === 'study' && !e.recurrence && !e.courseId && EXAM.test(e.title || '')));
export const examDate = (e) => dateOf(e.startAt);
export const daysTo = (e) => diffDays(today(), examDate(e));
export const exams = ({ courseId, past = false } = {}) => store.where('event', (e) => isExam(e) && (!courseId || e.courseId === courseId) && (past ? examDate(e) < today() : examDate(e) >= today())).slice().sort((a, b) => (a.startAt < b.startAt ? -1 : 1) * (past ? -1 : 1));
export const scopeOf = (e) => (Array.isArray(e?.exam?.scope) ? e.exam.scope : splitScope(e?.props?.scope).map((title, i) => ({ id: 'p' + i, title, done: false })));
export const splitScope = (s) => String(s || '').split(/[\n;；、,，]+/).map((x) => x.trim()).filter(Boolean).slice(0, 40);
export function addExam({ title, courseId = null, date, time = null, minutes = 90, place = '', scope = [], note = '', lang = null, level = null }) {
  const list = scope.map((s) => ({ id: uid(), title: String(s?.title || s), done: false }));
  return store.create('event', { title: String(title).trim(), courseId, category: 'study', priority: 'high', template: 'exam', location: place, description: note, timezone: calTz(), allDay: !time, startAt: time ? atISO(date, time) : atISO(date, '00:00'), endAt: time ? addMinutes(atISO(date, time), minutes) : atISO(date, '23:59'), color: courseId ? store.peek(courseId)?.color : null, reminders: [{ offsetMinutes: 1440, channel: 'notification' }], props: { subject: store.peek(courseId)?.title || '', place, scope: list.map((s) => s.title).join('\n') }, exam: { scope: list, lang, level } }, { label: `新增考試「${title}」` });
}
export const saveExam = (id, patch, label) => store.update(id, (e) => { e.exam = { ...(e.exam || {}), scope: scopeOf(e), ...patch }; e.props = { ...e.props, scope: e.exam.scope.map((s) => s.title).join('\n') }; }, { label: label || '修改考試' });
export const planOf = (examId) => store.where('task', (t) => t.examId === examId).slice().sort((a, b) => (a.plannedAt || '9') < (b.plannedAt || '9') ? -1 : 1);
/** 排讀書時段：避開日程、已經排好時間的待辦和不想被打擾的時段。只算，不寫 */
export function previewPlan(exam, { perDay, days, part, scope }) {
  const from = today(), date = examDate(exam), list = [...occurrences(from, date), ...taskBlocks(from, date).filter((b) => isTaskOpen(b.event) && (!exam.id || b.event.examId !== exam.id))], o = scheduleOpts();
  return planStudy({ title: exam.title, date, scope: scope || scopeOf(exam).filter((s) => !s.done).map((s) => s.title), perDay, days, part }, list, { from, now: nowISO(), tz: o.tz, protect: o.protect, buffer: o.buffer });
}
export function savePlan(exam, blocks) {
  return store.tx(`排好「${exam.title}」的 ${blocks.length} 段讀書時間`, () => {
    const old = exam.id ? planOf(exam.id).filter(isTaskOpen) : []; if (old.length)   // 只說了科目、沒有考試：是新的一份，不換掉別的
      store.remove(old.map((t) => t.id));
    return blocks.map((b, i) => store.create('task', { title: b.title, examId: exam.id || null, courseId: exam.courseId || null, category: 'study', plannedAt: b.startAt, start: dateOf(b.startAt), estimate: b.minutes, order: i }));
  });
}

// ---------- 試卷與錯題 ----------
export const papers = ({ done } = {}) => store.all('paper').filter((p) => done == null || (p.state === 'done') === done).slice().sort((a, b) => ((a.doneAt || a.createdAt) < (b.doneAt || b.createdAt) ? 1 : -1));
export const openPaper = () => papers({ done: false })[0] || null;
export const seenTimes = () => { const m = new Map(); for (const p of store.all('paper')) for (const q of p.questions || []) m.set(q.id, (m.get(q.id) || 0) + 1); return m; };
export const startPaper = (data) => store.create('paper', { state: 'open', answers: {}, flags: {}, at: 0, used: 0, startedAt: nowISO(), minutes: null, ...data }, { undo: false });
export const mistakes = ({ due = false, lang, courseId } = {}) => store.where('mistake', (m) => m.state === 'open' && (!due || m.due <= today()) && (!lang || m.q.lang === lang) && (!courseId || m.courseId === courseId)).slice().sort((a, b) => ((a.due || '') < (b.due || '') ? -1 : 1));
/** 交卷：算分、錯題進錯題本（考的是錯題就更新下次再考的日子）。回傳 { result, fresh 新的錯題 } */
export function finishPaper(id) {
  const p = store.peek(id), day = today(), result = score(p.questions, p.answers), fresh = [];
  store.tx(`交卷「${p.title}」`, () => {
    for (const q of p.questions) {
      const a = p.answers[q.id], m = store.where('mistake', (x) => x.q.id === q.id)[0], ok = isRight(q, a); if (q.type === 'short' && a?.text && a.ok == null) continue;
      if (m) store.update(m.id, { ...afterTry(m, ok, day), given: a ?? null }); else if (!ok) fresh.push(store.create('mistake', { title: q.q.slice(0, 80), q, given: a ?? null, courseId: p.courseId || null, paperId: id, ...afterTry({}, false, day) }));
    }
    store.update(id, { state: 'done', doneAt: nowISO(), result });
  }, { undo: false });
  if (p.state !== 'done') logStudy({ title: p.title, seconds: p.used, courseId: p.courseId, lang: p.lang, ref: id }); return { result, fresh };
}
/** 把題目直接放進錯題本，今天就能再考；已經在裡面的跳過 → 放了幾題 */
export function toMistakes(list) {
  const have = new Set(store.all('mistake').map((m) => m.q.id)), fresh = list.filter((q) => !have.has(q.id)), yesterday = addDays(today(), -1);
  store.tx(`${fresh.length} 題放進錯題本`, () => fresh.forEach((q) => store.create('mistake', { title: q.q.slice(0, 80), q, given: null, courseId: null, ...afterTry({}, false, yesterday) }))); return fresh.length;
}
/** 簡答題自己對答案：對了就算分，沒答到就放進錯題本 */
export function judgeShort(id, qid, ok) {
  const p = store.peek(id), q = p.questions.find((x) => x.id === qid); return store.tx(ok ? '這題算對' : '這題放進錯題本', () => {
    const answers = { ...p.answers, [qid]: { ...p.answers[qid], ok } }, m = store.where('mistake', (x) => x.q.id === qid)[0]; store.update(id, { answers, result: score(p.questions, answers) });
    if (m) store.update(m.id, { ...afterTry(m, ok, today()), given: answers[qid] }); else if (!ok) store.create('mistake', { title: q.q.slice(0, 80), q, given: answers[qid], courseId: p.courseId || null, paperId: id, ...afterTry({}, false, today()) });
  });
}
/** 錯題變成記憶卡：交給知識卡模組，不自己排複習 */
export async function toCards(list) {
  if (!tools.has('create_cards') || !isOn('cards')) return 0; const by = new Map();
  for (const m of list) { const q = m.q || m, deck = '錯題' + (q.lang && LANGS[q.lang] ? ' › ' + testName(q.lang, q.level) : ''); if (!by.has(deck)) by.set(deck, []); by.get(deck).push({ type: 'basic', front: [q.passage?.text, q.say?.map(([w, l]) => `${w}：${l}`).join('\n'), q.q].filter(Boolean).join('\n\n'), back: answerText(q), extra: q.explain || '' }); }
  let n = 0; for (const [deck, cards] of by) { const r = await runTool('create_cards', { deck, cards }, { source: 'user', quiet: true }); if (r?.ok === false) throw new Error(r.message || r.error || '卡片沒有做成'); n += cards.length; } return n;
}
/** 今天要複習的卡片有幾張：知識卡模組算好的數字，沒開那個模組就是 null */
export const cardsDue = () => (isOn('cards') ? +(modules.get('cards')?.badge?.() || 0) : null);
/** 答對率：最近的試卷每一類加起來 */
export function accuracy(lang) { const by = new Map(); for (const p of papers({ done: true }).slice(0, 60)) if (p.source !== 'scan' && (!lang || p.lang === lang)) for (const s of p.result?.by || []) { const x = by.get(s.skill) || { skill: s.skill, right: 0, total: 0 }; x.right += s.right; x.total += s.total; by.set(s.skill, x); } return [...by.values()]; }

// ---------- 教材 ----------
export const textbooks = ({ courseId } = {}) => store.all('textbook').filter((b) => !courseId || b.courseId === courseId).slice().sort((a, b) => ((a.readAt || a.createdAt) < (b.readAt || b.createdAt) ? 1 : -1));
export const readParts = (b) => ({ done: (b.parts || []).filter((p) => p.read).length, total: (b.parts || []).length });

// ---------- 讀書時間 ----------
export function logStudy({ title, seconds, courseId = null, lang = null, ref = null }) { const minutes = Math.round((seconds || 0) / 60); if (minutes < 1) return null; const end = nowISO(); return store.create('session', { type: 'track', title, startAt: addMinutes(end, -minutes), endAt: end, minutes, category: 'study', courseId, lang, ref }, { undo: false }); }
/** 這段時間是哪一科：直接標的、從待辦看出來的，或專注時寫的就是科目名稱 */
const courseIdOf = (s) => s.courseId || live(store.peek(s.taskId), 'task')?.courseId || (s.title && courses().find((c) => c.title === s.title)?.id) || null;
const mine = (s) => s.type !== 'break' && (s.category === 'study' || s.lang || courseIdOf(s) || live(store.peek(s.taskId), 'task')?.examId);
/** 各科時間：專注紀錄若掛在作業上，就算進那一科 */
export function minutesBy(from, to) {
  const by = new Map(); let total = 0; for (const s of store.all('session')) { const d = s.startAt && dateOf(new Date(s.startAt)); if (!d || d < from || d > to || !mine(s)) continue; const id = courseIdOf(s) || (s.lang ? 'lang:' + s.lang : ''); by.set(id, (by.get(id) || 0) + (s.minutes || 0)); total += s.minutes || 0; }
  return { total, list: [...by].map(([id, minutes]) => ({ id, minutes, course: courseOf(id), name: courseOf(id)?.title || LANGS[id.slice(5)]?.name || '沒有分科' })).sort((a, b) => b.minutes - a.minutes) };
}
/** 一週的學習檔案：全部從現有資料算，不另外存 */
export function weekReport(date = today()) {
  const from = startOfWeek(date, 1), to = addDays(from, 6), within = (x) => { if (!x) return false; const d = dateOf(x); return d >= from && d <= to; }, days = Array.from({ length: 7 }, (_, i) => { const d = addDays(from, i); return { date: d, minutes: minutesBy(d, d).total }; });
  return { from, to, days, time: minutesBy(from, to), papers: papers({ done: true }).filter((p) => within(p.doneAt)), work: store.where('task', (t) => t.assignment && t.status === 'done' && within(t.doneAt)), exams: store.where('event', (e) => isExam(e) && within(e.startAt)), read: textbooks().filter((b) => (b.parts || []).some((p) => within(p.read))).map((b) => ({ b, n: b.parts.filter((p) => within(p.read)).length })), cleared: store.where('mistake', (m) => m.state === 'cleared' && within(m.lastAt)).length, talks: store.all('talk').filter((t) => within(t.createdAt)) };
}

// ---------- 今天要讀什麼 ----------
/** 接下來最該做的事，照順序：做到一半的考卷 → 今天要交的 → 排好的讀書時段 → 讀到一半的教材 → 三天內要交的 → 要重考的錯題與卡片 → 選定的語言 */
export function nextUp() {
  const T = today(), workItem = (t) => ({ id: t.id, icon: 'file-text', title: t.title, sub: t.due < T ? '已經過期' : t.due === T ? '今天要交' : `${diffDays(T, t.due)} 天後要交`, go: `#/academy/work/${t.id}` }), work = assignments().filter((x) => x.due && diffDays(T, x.due) <= 3), out = [];
  const p = openPaper(); if (p) out.push({ id: p.id, icon: 'file-pen-line', title: p.title, sub: `做到第 ${Math.min((p.at || 0) + 1, p.questions.length)} 題，共 ${p.questions.length} 題`, go: `#/academy/paper/${p.id}` });
  out.push(...work.filter((t) => t.due <= T).slice(0, 2).map(workItem));
  for (const t of store.where('task', (x) => x.examId && isTaskOpen(x) && x.plannedAt && dateOf(x.plannedAt) <= T).slice().sort((a, b) => (a.plannedAt < b.plannedAt ? 1 : -1)).slice(0, 2)) out.push({ id: t.id, icon: 'target', title: t.title, sub: `${dateOf(t.plannedAt) === T ? timeOf(t.plannedAt) : '之前沒讀的'}，${t.estimate || 25} 分鐘`, focus: { minutes: t.estimate || 25, taskId: t.id, title: t.title } });
  const b = textbooks().find((x) => x.readAt && diffDays(dateOf(x.readAt), T) <= 21 && readParts(x).done < readParts(x).total); if (b) { const r = readParts(b); out.push({ id: b.id, icon: 'book-open', title: b.title, sub: `讀到第 ${Math.min(r.done + 1, r.total)} 段，共 ${r.total} 段`, go: `#/academy/read/${b.id}` }); }
  out.push(...work.filter((t) => t.due > T).slice(0, 2).map(workItem));
  const m = mistakes({ due: true }).length; if (m) out.push({ id: 'mistakes', icon: 'rotate-ccw', title: `再考一次 ${m} 題錯題`, sub: '上次答錯的題目', go: '#/academy/mistakes' });
  const c = cardsDue(); if (c) out.push({ id: 'cards', icon: 'cards-three', title: `複習 ${c} 張卡片`, sub: '知識卡', go: '#/cards' });
  for (const g of goals()) out.push({ id: 'lang:' + g.lang, icon: 'languages', title: `${testName(g.lang, g.level)} 練習`, sub: '十題，大約 8 分鐘', go: `#/academy/lang/${g.lang}/${g.level}` });
  return out;
}
/** 課堂筆記：同一堂課只有一份，再按一次是打開原本那份；會連到科目，複習時一起看 */
export function classNote(course, o = null) {
  const key = o ? o.key : null, old = key && store.where('note', (n) => n.classKey === key)[0]; if (old) return old; const date = o ? dateOf(o.startAt) : today(), h = (content) => ({ id: uid(), type: 'heading', level: 2, content, indent: 0 }), li = () => ({ id: uid(), type: 'bullet', content: '', indent: 0 });
  return store.tx(`新增「${course.title}」的筆記`, () => { const n = store.create('note', { title: `${course.title} ${+date.slice(5, 7)}/${+date.slice(8)}`, tags: ['課堂'], courseId: course.id, classKey: key, blocks: [h('今天的重點'), li(), h('還不懂的'), li()] }); store.link(course.id, n.id, 'related'); return n; });
}
/** 正在學的語言與級數 [{ lang, level }]，第一個是最近練的 */
export const goals = () => settings.get('academy.langs', []) || [];
export const setGoal = (lang, level) => settings.set('academy.langs', [{ lang, level }, ...goals().filter((g) => g.lang !== lang)]);
export const dropGoal = (lang) => settings.set('academy.langs', goals().filter((g) => g.lang !== lang));
export { term };
