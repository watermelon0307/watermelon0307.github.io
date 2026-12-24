// 待辦工具真正做事的部分（module.mjs 只放名稱、參數和認句子的規則，用到才載入這裡）。
import { store } from '../../core/store.mjs';
import { titleOf, canShareWithAI } from '../../core/registry.mjs';
import { today, addDays, fmtRelDay, fmtDate, fmtDuration, dateOf, timeOf, atISO } from '../../core/time.mjs';
import { has as found, same } from '../../core/find.mjs';
import { parseWhen, parseEdit, applyEdit, parseSchedule, parseQuery } from '../../nl/index.mjs';
import { nlContext } from '../../ai/rules.mjs';
import { settings } from '../../core/settings.mjs';
import * as L from './logic.mjs';
import { parseLine, parseMany } from './quick.mjs';
import { estimateFor } from './estimate.mjs';
import { makeSteps, saveSteps, stepOf, lastDone } from './steps.mjs';
import * as P from './plan.mjs';
import { beforeDue, duesNamed, matchDue, whenDue } from './due.mjs';
import { axesIn, putIn, putQuad, quadName, quadOf } from './quad.mjs';

const short = (s, n = 24) => { const t = String(s || '沒有標題'); return t.length > n ? t.slice(0, n) + '…' : t; };
const say = (t) => { const d = L.dueText(t); return `「${short(t.title)}」${d && !d.quiet ? `，${d.text}` : ''}`; };

// ---------- 找到是哪一件 ----------
export function lookup(q, { done = false } = {}) {
  const s = String(q || '').trim(); if (!s) return []; const byId = store.peek(s); if (byId?.kind === 'task' && !byId.deletedAt) return [byId];
  const low = s.toLowerCase().replace(/^(?:那個|這個|待辦)|(?:的?待辦|這件事|這件|那件)$/g, '').trim(), pool = L.live().filter((t) => done || L.isOpen(t)), n = (t) => t.title.toLowerCase();
  if (!low) return []; const same = pool.filter((t) => n(t) === low); if (same.length) return same;
  const has = pool.filter((t) => n(t).includes(low) || (n(t).length > 1 && low.includes(n(t)))); return has.sort((a, b) => a.title.length - b.title.length);
}
export function oneTask(a, opts) {
  const l = lookup(a.id || a.title || a.task, opts); if (l.length === 1) return l[0];
  if (!l.length) throw new Error(`找不到「${short(a.title || a.task || a.id)}」這件待辦`); const exact = l.filter((t) => t.title === (a.title || a.task)); if (exact.length === 1) return exact[0];
  throw new Error(`有 ${l.length} 件很像：${l.slice(0, 4).map((t) => `「${short(t.title, 16)}」`).join('、')}，說完整一點`);
}

// ---------- 參數 → 資料 ----------
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// 模型有時給「明天」、有時給 2026-12-25T15:00，都接
function readDate(v) { if (v == null || v === '') return v === '' ? { date: null } : null; const s = String(v); if (DATE.test(s)) return { date: s }; if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return { date: dateOf(s), time: timeOf(s) }; const w = parseWhen(s, nlContext()); if (!w?.date) throw new Error(`看不懂「${s}」是哪一天，用 2026-12-25 這樣的寫法`); return { date: w.date, time: w.time || null }; }
const findProject = (v) => { if (!v) return null; const p = store.peek(v); if (p?.kind === 'project') return p; const l = L.projects(); return l.find((x) => same(titleOf(x), v)) || l.find((x) => found(titleOf(x), v)) || null; };
const findPerson = (v) => { const s = String(v || '').replace(/^@/, '').trim(); return store.all('person').find((p) => p.id === s || titleOf(p) === s || p.nick === s)?.id || s || null; };
function readArgs(a, old = null) {
  const d = {}, notes = [], due = readDate(a.due), start = readDate(a.start);
  if (a.title !== undefined && !old) d.title = String(a.title).trim().slice(0, 300); if (a.new_title) d.title = String(a.new_title).trim().slice(0, 300);
  for (const k of ['note', 'estimate', 'energy', 'firstStep']) if (a[k] !== undefined) d[k] = a[k] || null; if (d.note === null) d.note = '';
  if (due) { d.due = due.date; if (due.time || a.dueTime !== undefined) d.dueTime = a.dueTime || due.time || null; if (!due.date) d.dueTime = null; } else if (a.dueTime !== undefined) { d.dueTime = a.dueTime || null; if (a.dueTime && !(old?.due)) d.due = today(); }
  if (start) { d.start = start.date; if (start.time) d.plannedAt = atISO(start.date, start.time); }
  if (a.plannedAt !== undefined) { const p = readDate(a.plannedAt); d.plannedAt = p?.date && p.time ? atISO(p.date, p.time) : null; if (p?.date) d.start = d.due || old?.due ? old?.start || null : p.date; }
  if (a.priority) d.priority = { 重要: 'critical', 高: 'high', 普通: 'normal', 低: 'low' }[a.priority] || a.priority;
  if (a.status) d.status = a.status; if (a.tags) d.tags = [...new Set(a.tags.map((x) => String(x).replace(/^#/, '').trim()).filter(Boolean))];
  if (a.add_tags) d.tags = [...new Set([...(old?.tags || []), ...a.add_tags.map((x) => String(x).replace(/^#/, '').trim())])];
  if (a.assignee !== undefined) d.assignee = findPerson(a.assignee);
  if (a.project !== undefined) { const p = findProject(a.project); if (p) { d.projectId = p.id; d.columnId = p.columns?.[0]?.id || null; } else if (!a.project) { d.projectId = null; d.columnId = null; } else notes.push(`沒有叫「${a.project}」的專案，先不放進專案`); }
  if (a.checklist) d.checklist = a.checklist.map((c) => ({ title: String(c?.title || c), completed: !!c?.completed }));
  if (a.repeat !== undefined) { d.repeat = !a.repeat ? null : typeof a.repeat === 'object' ? a.repeat : parseWhen(a.repeat, nlContext())?.recurrence || null; if (a.repeat && !d.repeat) notes.push(`看不懂「${a.repeat}」的重複方式`); if (d.repeat && !d.due && !old?.due) d.due = parseWhen(String(a.repeat), nlContext())?.date || today(); }
  if (a.remind !== undefined) d.reminders = a.remind === null || a.remind === '' ? [] : [].concat(a.remind).map((m) => ({ offsetMinutes: +m || 0, channel: 'notification' }));
  if (a.parent) d.parentId = oneTask({ title: a.parent }).id;
  return { data: d, notes };
}
export function createTask(a, ctx = {}, extra = {}) {
  let { data, notes } = readArgs(a);
  // 使用者自己打的字（今日頁的新增列、快速記錄）還沒解析過，這裡認一次；句子裡說的日期比預設的準
  if (a.title && (ctx.source === 'user' || !ctx.source) && !a.parsed) { const p = parseLine(a.title); if (p.marks.length && p.title) { const { due, start, plannedAt, ...rest } = p.data, own = {}; for (const [k, v] of Object.entries(rest)) if (v != null && !(Array.isArray(v) && !v.length) && !(k === 'priority' && v === 'normal') && data[k] === undefined) own[k] = v; data = { ...data, ...own, title: p.title, ...(due || start ? { due, start, plannedAt, dueTime: rest.dueTime } : null) }; } }
  if (!data.due && !data.start && a.date) data.start = readDate(a.date)?.date;
  if (!data.title) throw new Error('要做什麼？給它一個標題');
  const t = store.create('task', { order: L.nextOrder(), ...data, category: data.category || a.category || parseLine(data.title).data.category || null, ...extra }, { label: `新增待辦「${short(data.title, 20)}」` });
  return { t, notes };
}

export const run = {
  when_due: whenDue,
  async create_task(a, ctx) { const { t, notes } = createTask(a, ctx); return { message: [`加好了：${say(t)}`, ...notes].join('。'), ids: [t.id], open: '#/tasks/' + t.id, data: { id: t.id } }; },
  async create_tasks(a, ctx) {
    const list = a.items?.length ? a.items : parseMany(a.text || '').map((p) => ({ ...p.data, title: p.title, parsed: true, raw: p.data, done: p.done })); if (!list.length) throw new Error('沒有看到要做的事');
    const ids = store.tx(`新增 ${list.length} 件待辦`, () => list.map((x) => (x.raw ? store.create('task', { ...x.raw, title: x.title, order: L.nextOrder(), ...(x.done && { status: 'done', doneAt: new Date().toISOString() }) }).id : createTask({ parsed: ctx?.source === 'ai', ...x, ...(a.project && !x.project && { project: a.project }) }, ctx).t.id)));
    return { message: `加了 ${ids.length} 件待辦`, ids, open: '#/tasks?list=all', data: ids.map((id) => ({ id, 標題: store.peek(id).title })) };
  },
  sort_tasks({ by }) {
    const old = settings.peek('tasks.sort', 'smart'), to = L.SORTS.find((x) => x.v === by); if (!to) throw new Error(`可以${L.SORTS.map((x) => x.label).join('、')}`); if (old === by) return { message: `待辦清單本來就是${to.label}`, open: '#/tasks' }; settings.set('tasks.sort', by);
    return { message: `待辦清單改成${to.label}了`, open: '#/tasks', undo: () => { settings.set('tasks.sort', old); } };
  },
  async update_task(a) {
    const l = a.ids?.length ? a.ids.map((id) => oneTask({ id })) : [oneTask(a, { done: true })], notes = [];
    store.tx(l.length === 1 ? `修改「${short(l[0].title, 20)}」` : `修改 ${l.length} 件待辦`, () => { for (const t of l) { const r = readArgs({ ...a, title: undefined, id: undefined }, t), { status, ...d } = r.data; notes.push(...r.notes); if (a.date) Object.assign(d, L.dayPatch(t, readDate(a.date).date)); if (Object.keys(d).length) store.update(t.id, d); if (status) L.setStatus([t.id], status); } });
    return { message: [`改好了：${l.length === 1 ? say(store.peek(l[0].id)) : `${l.length} 件`}`, ...new Set(notes)].join('。'), ids: l.map((t) => t.id), open: l.length === 1 ? '#/tasks/' + l[0].id : '#/tasks' };
  },
  put_in_quadrant(a) {
    const q = `${a.important ? 1 : 0}${a.urgent ? 1 : 0}`, had = quadTask(a), t = store.tx(`放到「${quadName(q)}」`, () => { const x = had || createTask({ title: a.title, parsed: true }, {}).t; putQuad(x.id, q); return x; });
    return { message: `${had ? '' : '新增了'}「${short(t.title)}」${had ? '' : '，'}放到「${quadName(q)}」了`, ids: [t.id], open: '#/tasks?as=matrix&list=all' };
  },
  async complete_task(a) { const on = a.done !== false, l = a.ids?.length ? a.ids.map((id) => oneTask({ id }, { done: true })) : [oneTask(a, { done: !on })]; L.finish(l.map((t) => t.id), on); const r = l.length === 1 && l[0].repeat && on ? store.peek(l[0].id) : null; return { message: l.length > 1 ? `${on ? '完成' : '取消完成'}了 ${l.length} 件` : `${on ? '完成了' : '改回還沒完成'}「${short(l[0].title)}」${r?.due && r.status !== 'done' ? `，下次是${fmtRelDay(r.due)}` : ''}`, ids: l.map((t) => t.id), open: '#/tasks' }; },
  async delete_task(a) { const l = a.ids?.length ? a.ids.map((id) => oneTask({ id }, { done: true })) : [oneTask(a, { done: true })]; L.dropTasks(l.map((t) => t.id)); return { message: `${l.length === 1 ? `「${short(l[0].title)}」` : `${l.length} 件待辦`}移到垃圾桶了`, open: '#/tasks' }; },
  async list_tasks({ list = 'today', project, tag, query, date, until, important, urgent, limit = 30 }, ctx) {
    const p = project && findProject(project); if (project && !p) throw new Error(`沒有叫「${project}」的專案`); const key = p ? 'p:' + p.id : tag ? 't:' + tag.replace(/^#/, '') : list, info = L.listInfo(key);
    let rows; const from = date ? readDate(date).date : null, to = from && until ? readDate(until).date : from; if (to < from) throw new Error('結束的日子不能比開始早'); if (from) rows = L.live().filter((t) => L.isOpen(t) && [t.due, L.dayOf(t)].some((d) => d && d >= from && d <= to)).sort((a, b) => ((a.due || L.dayOf(a)) < (b.due || L.dayOf(b)) ? -1 : 1)); else rows = key === 'done' ? L.doneEntries({ from: addDays(today(), -7) }).map((x) => x.t) : L.groupsOf(key).flatMap((g) => g.items);
    if (query) rows = rows.filter((t) => L.matchFilter(t, { text: query })); if (ctx?.source === 'ai') rows = rows.filter(canShareWithAI);
    const axes = [[important, '重要', 0], [urgent, '緊急', 1]].filter(([v]) => v === true || v === false); for (const [v, , i] of axes) rows = rows.filter((t) => quadOf(t)[i] === (v ? '1' : '0'));
    const kind = axes.map(([v, w]) => (v ? w : `不${w}`)).join('又'), label = kind ? `${from ? (to === from ? fmtRelDay(from) : `${fmtRelDay(from)}到${fmtRelDay(to)}`) : ''}${kind}的事` : from ? (to === from ? fmtRelDay(from) : `${fmtRelDay(from)}到${fmtRelDay(to)}`) : info?.name || '待辦';
    if (kind) return { message: rows.length ? `${label}有 ${rows.length} 件：${rows.slice(0, 5).map((t) => short(t.title, 18)).join('、')}${rows.length > 5 ? '…' : ''}` : `沒有標成${kind}的事。在四象限把它拖上去，就會算進來`, ids: rows.slice(0, 6).map((t) => t.id), open: '#/tasks?as=matrix&list=all', data: rows.slice(0, limit).map(brief) };
    return { message: rows.length ? `${label}${key === 'done' ? '這七天' : ''}有 ${rows.length} 件：${rows.slice(0, 5).map((t) => short(t.title, 18)).join('、')}${rows.length > 5 ? '…' : ''}` : `${label}沒有待辦`, ids: rows.slice(0, 6).map((t) => t.id), open: `#/tasks?list=${encodeURIComponent(key)}`, data: rows.slice(0, limit).map(brief) };
  },
  async plan_today(a) { const picks = P.suggest135(); if (!picks.length) return { message: '今天的 1-3-5 已經排好，沒有要再加的', open: '#/tasks?as=five' }; P.applySlots(picks); const n = P.slotsOf(); return { message: `今天的一件大事是「${short(n.big[0]?.title)}」，另外排了 ${n.mid.length} 件中的、${n.small.length} 件小的`, ids: picks.map((x) => x.t.id), open: '#/tasks?as=five', data: picks.map((x) => ({ 標題: x.t.title, 大小: { big: '大', mid: '中', small: '小' }[x.size] })) }; },
  async split_task(a, ctx) {
    const t = oneTask(a), own = (a.steps || []).filter(Boolean), r = own.length ? { steps: own.map((s) => ({ id: crypto.randomUUID().slice(0, 6), title: String(s.title || s), minutes: Math.max(2, Math.min(5, +s.minutes || 5)), state: 'todo' })), by: 'model' } : await makeSteps(t, { signal: ctx?.signal, model: ctx?.source === 'ai' ? false : undefined });
    if (a.as === 'subtasks') { store.tx(`把「${short(t.title, 16)}」拆成子任務`, () => r.steps.forEach((s, i) => store.create('task', { title: s.title, estimate: s.minutes, parentId: t.id, projectId: t.projectId, columnId: t.columnId, order: i + 1 }))); return { message: `拆成 ${r.steps.length} 個子任務`, ids: [t.id], open: '#/tasks/' + t.id }; }
    saveSteps(t.id, r.steps, r.by); return { message: `「${short(t.title)}」拆成 ${r.steps.length} 步，第一步：${r.steps[0].title}`, ids: [t.id], open: '#/tasks/go/' + t.id, data: r.steps.map((s) => ({ 步驟: s.title, 分鐘: s.minutes })) };
  },
  async next_step(a) {
    const { currentGo } = await import('./state.mjs'), g = currentGo(), t = a.id || a.title ? oneTask(a) : (g && store.peek(g.taskId)) || P.upNext()[0]; if (!t || !L.isOpen(t)) return { message: '現在沒有等著你做的事', open: '#/tasks' };
    if (!stepOf(t)) { const { steps, by } = await makeSteps(t, { model: false }); saveSteps(t.id, steps, by); } const n = stepOf(store.peek(t.id)), last = lastDone(store.peek(t.id));
    return { message: `「${short(t.title)}」的下一步：${n.title}（大約 ${n.minutes} 分鐘）${last ? `。上次做到「${short(last.title)}」` : ''}`, ids: [t.id], open: '#/tasks/go/' + t.id, data: { id: t.id, 待辦: t.title, 下一步: n.title, 分鐘: n.minutes } };
  },
  async unstick(a, ctx) {
    const { currentGo } = await import('./state.mjs'), g = currentGo(), t = a.id || a.title ? oneTask(a) : (g && store.peek(g.taskId)) || P.upNext()[0]; if (!t || !L.isOpen(t)) return { message: '現在沒有正在做的事。先把卡住的那件加進待辦，我再陪你拆。', open: '#/tasks/go' };
    if (!stepOf(t)) { const { steps, by } = await makeSteps(t, { model: false }); saveSteps(t.id, steps, by); } const n = stepOf(store.peek(t.id));
    const to = `#/tasks/go/${t.id}?stuck=1`; if (ctx?.said) (await import('../../core/router.mjs')).go(to);      // 自己說「我卡住了」：直接帶過去
    return { message: `「${short(t.title)}」卡在「${short(n.title)}」。選一個最像的，我換個做法給你`, ids: [t.id], open: to, data: { id: t.id, 待辦: t.title, 卡在: n.title } };
  },
  async reschedule_overdue({ to = 'spread' }) { const rows = P.overduePlan(DATE.test(to) || to === 'today' || to === 'spread' ? to : readDate(to).date); if (!rows.length) return { message: '沒有過期的待辦' }; P.applyMoves(rows, '重新排過期的待辦'); return { message: to === 'spread' ? `${rows.length} 件過期的排到這幾天了` : `${rows.length} 件過期的改到${fmtRelDay(rows[0].to)}了`, ids: rows.slice(0, 6).map((r) => r.t.id), open: '#/tasks', data: rows.map((r) => ({ 標題: r.t.title, 改到: r.to })) }; },
  async lighten_today() { const rows = P.lightPlan(), keep = rows.filter((r) => r.keep), move = rows.filter((r) => !r.keep); if (!move.length) return { message: keep.length ? `今天只剩 ${keep.length} 件，都是必要的` : '今天沒有排事情，好好休息', open: '#/tasks' }; P.applyLight(rows); return { message: `今天只留 ${keep.length} 件：${keep.map((r) => short(r.t.title, 14)).join('、')}。其他 ${move.length} 件換到之後`, ids: keep.map((r) => r.t.id), open: '#/tasks', data: move.map((r) => ({ 標題: r.t.title, 改到: r.to })) }; },
  async estimate_task(a) { const t = lookup(a.id || a.title)[0] || { title: a.title || '' }; if (!t.title) throw new Error('要估哪一件？'); const e = estimateFor(t); if (a.save && t.id) store.update(t.id, { estimate: e.minutes }, { label: '填上預估' }); return { message: `「${short(t.title)}」大約 ${fmtDuration(e.minutes)}。${e.text}`, ids: t.id ? [t.id] : [], open: t.id ? '#/tasks/' + t.id : undefined, data: { 分鐘: e.minutes, 範圍: [e.low, e.high], 依據: e.from === 'history' ? e.samples.map((s) => `${s.title}：${s.minutes} 分`) : '一般抓法' } }; }
};
export const brief = (t) => { const pr = L.progressOf(t); return { id: t.id, 標題: t.title, 狀態: { todo: undefined, doing: '進行中', waiting: '等別人', done: '完成' }[t.status], 期限: t.due ? t.due + (t.dueTime ? ' ' + t.dueTime : '') : undefined, 打算哪天做: t.start || undefined, 排在: t.plannedAt || undefined, 重要性: t.priority && t.priority !== 'normal' ? L.PRI[t.priority] : undefined, 專案: L.projectName(t) || undefined, 標籤: t.tags?.length ? t.tags : undefined, 負責人: t.assignee ? L.personName(t.assignee) : undefined, 預估分鐘: t.estimate || undefined, 進度: pr.total ? `${pr.done}/${pr.total}` : undefined, 重複: t.repeat ? L.repeatText(t.repeat) : undefined }; };

// ---------- 動手前給使用者看的變更 ----------
const FIELD_NAME = { title: '標題', due: '期限', dueTime: '時刻', start: '打算哪天做', plannedAt: '排在', priority: '重要性', status: '狀態', projectId: '專案', assignee: '負責人', estimate: '預估', tags: '標籤', note: '備註', repeat: '重複', checklist: '檢查清單', reminders: '提醒', parentId: '屬於', energy: '精力', firstStep: '第一步' };
const STATUS = { todo: '還沒開始', doing: '進行中', waiting: '等別人', done: '完成', cancelled: '不做了' };
const show = (k, v) => (v == null || v === '' || (Array.isArray(v) && !v.length) ? '沒有' : k === 'priority' ? L.PRI[v] : k === 'status' ? STATUS[v] : k === 'due' || k === 'start' ? fmtDate(v, { week: false }) : k === 'plannedAt' ? `${fmtRelDay(dateOf(v))} ${timeOf(v)}` : k === 'estimate' ? fmtDuration(v) : k === 'projectId' || k === 'parentId' ? titleOf(store.peek(v)) : k === 'assignee' ? L.personName(v) : k === 'repeat' ? L.repeatText(v) : k === 'checklist' ? `${v.length} 項` : k === 'reminders' ? `${v.length} 個` : [].concat(v).join('、'));
export const preview = {
  sort_tasks({ by }) { if (settings.peek('tasks.sort', 'smart') === by) return '本來就是這樣排，不會有變動'; const name = (v) => L.SORTS.find((x) => x.v === v)?.label || v; return [{ title: '待辦清單的順序', before: name(settings.peek('tasks.sort', 'smart')), after: name(by) }]; },
  update_task(a) { const l = a.ids?.length ? a.ids.map((id) => oneTask({ id })) : [oneTask(a, { done: true })]; return l.flatMap((t) => { const { data } = readArgs({ ...a, title: undefined, id: undefined }, t); if (a.date) Object.assign(data, L.dayPatch(t, readDate(a.date).date)); return Object.keys(data).filter((k) => FIELD_NAME[k] && JSON.stringify(data[k] ?? null) !== JSON.stringify(t[k] ?? null)).map((k) => ({ title: `${short(t.title, 18)}・${FIELD_NAME[k]}`, before: show(k, t[k]), after: show(k, data[k]) })); }).slice(0, 30); },
  put_in_quadrant(a) { const t = quadTask(a); return [{ title: short(t?.title || a.title), before: t ? quadName(quadOf(t)) : '還沒有這件待辦，會新增', after: quadName(`${a.important ? 1 : 0}${a.urgent ? 1 : 0}`) }]; },
  complete_task(a) { const l = a.ids?.length ? a.ids.map((id) => oneTask({ id }, { done: true })) : [oneTask(a, { done: a.done === false })]; return l.map((t) => ({ title: short(t.title), before: STATUS[t.status], after: a.done === false ? '還沒開始' : t.repeat ? '這次完成' : '完成' })); },
  delete_task(a) { const l = a.ids?.length ? a.ids.map((id) => oneTask({ id }, { done: true })) : [oneTask(a, { done: true })]; return l.map((t) => ({ title: short(t.title), before: '待辦', after: '垃圾桶' })); },
  plan_today() { return P.suggest135().map((x) => ({ title: short(x.t.title), before: '', after: P.SIZES.find((s) => s.id === x.size).name })); },
  split_task(a) { const t = oneTask(a); return (a.steps?.length ? a.steps : []).map((s) => ({ title: String(s.title || s), before: '', after: short(t.title, 14) })); },
  reschedule_overdue({ to = 'spread' }) { return P.overduePlan(DATE.test(to) || to === 'today' || to === 'spread' ? to : readDate(to).date).map((r) => ({ title: short(r.t.title), before: fmtRelDay(r.t.due), after: fmtRelDay(r.to) })); },
  lighten_today() { return P.lightPlan().map((r) => ({ title: short(r.t.title), before: '今天', after: r.keep ? '留在今天' : fmtRelDay(r.to) })); }
};

/** 說的是哪一件：有編號就照編號，名稱要一模一樣才算既有的，不然就是新的一件 */
const quadTask = (a) => { const l = lookup(a.id || a.title); return a.id ? l[0] : l.find((t) => same(t.title, a.title)); };

// ---------- 認句子（沒有模型時） ----------
const cut = (s) => s.trim().replace(/[。.!！~～]+$/, '');
const pickAsk = (l) => (l.length > 1 ? [{ field: 'id', text: '是哪一件？', options: l.slice(0, 5).map((t) => ({ label: short(t.title, 20), value: t.id })) }] : null);
// 「這個月」「下週」「週末」這種一段日子 → { date, until }；說的是一天或沒說就回 null（這週照舊用「接下來七天」）
function spanIn(text, ctx) {
  const m = /(?:上|下|這|本|下下)(?:個)?月|(?:上|下|下下)(?:個)?(?:週|星期|禮拜)(?![一二三四五六日天])|(?:這個?|本|下個?)?週末|今年|明年/.exec(text); if (!m) return null;
  const r = parseQuery(`${m[0]}的日程`, ctx || nlContext())?.range; return r?.from && r.to && r.to !== r.from ? { date: r.from, until: r.to } : null;
}

// 「把買牛奶改成買豆漿」：後面不是日期、時間、重要性或狀態的話，「改成」就是換名字
function renameIn(s, ctx) { const m = /^(?:把|將)?\s*[「『"]?(.{1,40}?)[」』"]?\s*(?:改成|改為|換成|改名(?:為|成|叫)?|改叫)\s*[「『"]?(.{2,60}?)[」』"]?$/.exec(s); if (!m || /^(?:很|最|不|比較)?(?:重要|緊急|普通|高|中|低)|優先|^(?:已經?)?(?:完成|做完|待辦|進行中|暫停|取消)|^(?:每|星期|禮拜|週|周)[天日週周月年一二三四五六末]?/.test(m[2])) return null; const w = parseWhen(m[2], ctx); return w?.date || w?.start || w?.time ? null : { from: m[1], to: m[2] }; }

// 「買了衛生紙」「寫完週報了」：動詞在前面的說法。真的有這件待辦才算，光是名詞像不行（買了貓砂 ≠ 比較貓砂品牌）
const DID = /^(?:我)?(?:今天|昨天|剛剛?|剛才|已經|終於)*(買|寄|繳|付|交|洗|倒|領|拿|還|修|換|丟|餵|剪|收|送|看|讀|寫|做|弄|回|辦|打掃|整理|處理)(?:(?:完|好|到|掉|過)?了(.{2,30})|(?:完|好|到|掉)(.{2,30}?)了)$/;
const didIn = (s) => { const m = DID.exec(s), what = m && (m[2] || m[3]).replace(/^(?:\d+|[一二兩三四五六七八九十幾])[^\s\d]/, ''); return what ? lookup(m[1] + what).concat(lookup(what).filter((t) => t.title.includes(m[1]))).filter((t, i, l) => t.title.includes(m[1][0]) && l.indexOf(t) === i) : []; };

// 「改成十點」「提前一小時提醒我」沒有說是哪一件，而剛剛說到的第一筆就是待辦：改的是它
function followUp(s, ctx) {
  const t = s.length < 60 && store.peek([].concat(ctx?.last || [])[0]); if (t?.kind !== 'task' || t.deletedAt) return null;
  const old = t.plannedAt ? { ...t, due: dateOf(t.plannedAt), dueTime: timeOf(t.plannedAt) } : t, e = parseEdit(s, { ...ctx, last: { title: t.title, date: old.due, start: old.dueTime } }); if (!['move', 'update'].includes(e?.op) || !e.target?.last || e.target.date || e.target.start) return null;
  const n = applyEdit(old, e, ctx), a = { id: t.id }, moved = n.due !== old.due || n.dueTime !== old.dueTime, day = n.due || today(); if (moved && t.plannedAt) a.plannedAt = `${day}T${n.dueTime || old.dueTime}`; else if (moved) Object.assign(a, { due: day, ...(n.dueTime && { dueTime: n.dueTime }) });
  if (n.title !== t.title) a.new_title = n.title; if (n.priority !== t.priority) a.priority = n.priority; if (n.note !== (t.note || '') && e.changes.note !== undefined) a.note = n.note; if (e.changes.reminders || e.changes.addReminders) a.remind = n.reminders.map((r) => r.offsetMinutes); if ('recurrence' in e.changes) a.repeat = n.repeat || '';
  return Object.keys(a).length > 1 ? { args: a, score: 0.95 } : null;
}

// 「把待辦照期限排序」：說的是清單的順序
const SORT = /^(?:請|麻煩|幫我)*(?:把|將)?(?:我的|所有的?|全部的?)?(?:待辦(?:清單|事項)?|任務(?:清單)?|要做的事)(?:都|重新)?(?:依照|按照|照|依|按|用)(.{2,8}?)(?:的)?(?:高低|先後|順序|遠近)?(?:來)?(?:排序|排列|排好|排整齊|重排|排一排|排)(?:好|一下)*$/, SORT_BY = [['priority', /優先|重要|緊急|輕重緩急/], ['smart', /期限|截止|到期|日期/], ['new', /新增|加入|建立|新加/]];
// 說出來的字有沒有真的對上這件待辦：從頭對到、或標題大半的字都說到了才算
const says = (t, what, text) => { const flat = (x) => x.toLowerCase().replace(/[\s，,、。：:「」『』（）()]/g, ''), a = flat(t.title), b = flat(what), all = flat(text); return a === b || b.includes(a) || (b.length > 2 && a.startsWith(b)) || [...a].filter((c) => all.includes(c)).length / a.length >= 0.6; };
// 「重要的事有哪些」「有什麼緊急的事」「列出重要又緊急的待辦」：照重要性看，不是看哪一天的日程
const AXES = '((?:最|很|比較|不太|不)?(?:重要|緊急|急)(?:又|也|而且|但|、|但是|卻|還)?(?:(?:很|不太|不)?(?:重要|緊急|急))?)', GRADED = new RegExp(`^(?:請|幫我|我|還|現在|目前)*(?:列出|看看|看一下|看|找出|有)?(?:沒有|哪些|什麼|幾件)?${AXES}(?:的)?(?:事情?|待辦|任務|工作)?(?:清單)?(?:還)?(?:有|是)?(?:哪些|什麼|哪幾件|幾件|哪一件|嗎)?$`);
// 「畢業專題截止前三天提醒我寄給老師」：日子照既有的那一件往前算；找不到才問它哪一天截止
function aheadOfDue(s, ctx) {
  const a = beforeDue(s); if (!a) return null; const hit = duesNamed(a.base).find((x) => x.date), now = ctx?.now ? dateOf(ctx.now) : today(), args = { title: a.what, parsed: true, remind: [0] }, due = hit && addDays(hit.date, -a.days);
  if (due && due >= now) return { args: { ...args, due }, score: 0.96 }; if (due) return { args, score: 0.96, ask: [{ field: 'due', type: 'date', text: `「${short(titleOf(hit.o), 16)}」${fmtDate(hit.date, { week: false })}截止，往前 ${a.days} 天已經過了。要哪一天提醒？`, options: [['今天', 0], ['明天', 1]].map(([label, n]) => ({ label, value: addDays(now, n) })) }] };
  return { args, score: 0.96, ask: [{ field: 'due', type: 'date', text: `「${short(a.base, 16)}」是哪一天截止？會在前 ${a.days} 天提醒你。`, options: [['兩週後', 14], ['一個月後', 30]].map(([label, n]) => ({ label, value: addDays(now, n) })), apply: (x, v) => ({ ...x, due: addDays(String(v).slice(0, 10), -a.days) }) }] };
}
export const match = {
  when_due: matchDue,
  sort_tasks(text) { const m = SORT.exec(cut(text)), by = m && SORT_BY.find(([, re]) => re.test(m[1]))?.[0]; return by ? { args: { by }, score: 0.92 } : null; },
  create_task(text, ctx) {
    const s = cut(text), early = aheadOfDue(s, ctx); if (early) return early; const m = /^(?:(?:請|麻煩|幫我|再|也)*)(提醒我?|要記得|記得|別忘了|不要忘記|待辦|todo|加(?:入|上)?一?[個件項]?待辦|新增一?[個件項]?待辦|建立一?[個件項]?待辦)[：:，,\s]*(?!.{0,4}(?:什麼|哪|幾|嗎|有沒有))(.+)$/i.exec(s), said = m && !/^(?:提醒|記得)/.test(m[1]);
    if (!m && (s.length > 70 || /[?？嗎呢]$|(?:如何|怎樣|怎麼樣|好不好|可不可以)$|^(?:如果|為什麼|什麼|怎麼|誰|哪)|(?:有哪些|有什麼|是什麼|多久|幾[點件個])/.test(s))) return null;
    if (!m && /^(?:請|麻煩)?幫我(?:寫|想|翻譯|找|查|畫|產生|做一|解釋|分析|總結|摘要|改寫|潤|列|看一?下)/.test(s)) return null;   // 是請芝芝做，不是自己要做的事
    // 提醒我、記得：整句交給解析器（它認得「提醒我晚上八點…」）；「待辦：」是我們的說法，拿掉再解析
    const p = parseLine(said ? m[2] : s, { ctx }), d = p.data; if (!p.title || p.title.length < 2) return null; if (p.split && !m) return null;
    if (d.plannedAt && !m) return null;                                                   // 有明確時刻的活動是日程，交給 create_event
    // 「專案會議提前一天提醒我」：不知道是哪一天，提醒就沒有東西可以提前
    const ahead = d.reminders?.some((r) => r.offsetMinutes > 0) && !d.due && !d.start && !d.plannedAt; if (ahead) return { args: clean(p, ctx), score: 0.8, ask: [{ field: 'due', type: 'date', text: `「${short(p.title, 16)}」是哪一天？`, options: [['明天', 1], ['後天', 2], ['下週的今天', 7]].map(([label, n]) => ({ label, value: addDays((ctx?.now ? dateOf(ctx.now) : today()), n) })) }] };
    const strong = m ? 0.93 : d.due ? 0.76 : p.marks.length ? 0.7 : 0; if (!strong) { const c = nlSure(s, ctx); if (!c) return null; return { args: clean(p, ctx), score: c }; }
    return { args: clean(p, ctx), score: strong };
  },
  create_tasks(text, ctx) { const many = text.includes('\n') ? parseMany(text, { ctx }) : null; if (many) return many.length > 1 && many.every((p) => p.title.length < 60) ? { args: { items: many.map((p) => clean(p, ctx)) }, score: 0.7 } : null; if (/[?？嗎呢]\s*$/.test(text) || text.length > 90) return null; const p = parseLine(cut(text), { ctx }); return p.split && p.split.every((x) => !x.data.plannedAt) && nlSure(text, ctx, true) ? { args: { items: p.split.map((x) => clean(x, ctx)) }, score: 0.79 } : null; },
  put_in_quadrant(text) {
    const p = putIn(cut(text)); if (!p) return null; const l = lookup(p.what), had = l.find((t) => same(t.title, p.what)), args = { title: p.what, important: p.quad[0] === '1', urgent: p.quad[1] === '1' }; if (had) return { args: { ...args, id: had.id }, score: 0.95 };
    // 只有一部分像的，先問是不是它；真的沒有才新增
    return { args, score: 0.95, ask: l.length ? [{ field: 'id', text: `要放的是哪一件？`, options: [...l.slice(0, 4).map((t) => ({ label: short(t.title, 20), value: t.id })), { label: `新增「${short(p.what, 14)}」`, value: '' }] }] : [] };
  },
  complete_task(text) { const m = /^(?:我)?(?:已經)?(?:把)?(.{2,40}?)(?:已經)?(?:(?:標|設|改|記|勾)(?:記)?(?:成|為|做)?(?:已經?)?完成|做完|完成|寫完|弄完|看完|讀完|搞定|打勾|處理完|(?:做|弄|寫|買|處理|整理|繳|寄|訂|辦|洗|收)好|(?:寄|交|送)出去?)(?:了|啦)?$/.exec(cut(text)) || /^(?:我)?(.{2,40}?)(?:已經)?(?:繳|寄|交|買|倒|洗|訂|做)了$/.exec(cut(text)) || /^(?:完成|勾掉|打勾|做完了?)[：:\s]*(.{2,40})$/.exec(cut(text)), l = (m && lookup(m[1])) || [], loose = l.length && !l.some((t) => says(t, m[1], text)); if (!l.length) l.push(...didIn(cut(text)));
    // 只有一個名詞像（說「合約」，待辦是「寄出合約」）：不能當成就是它，問過才打勾。真的有叫這個名字的檔案，分數比較高的那一支會接走
    if (loose) return { args: {}, score: 0.8, ask: [{ field: 'id', text: l.length > 1 ? `沒有叫「${short(m[1], 12)}」的待辦。是下面哪一件？` : `沒有叫「${short(m[1], 12)}」的待辦。是這一件嗎？`, options: l.slice(0, 5).map((t) => ({ label: short(t.title, 20), value: t.id })) }] };
    return l.length ? { args: { id: l[0].id }, score: l.length === 1 ? 0.92 : 0.8, ask: pickAsk(l) } : null; },
  update_task(text, ctx) { const last = followUp(cut(text), ctx); if (last) return last; const n = renameIn(cut(text), ctx || nlContext()), hit = n ? lookup(n.from) : []; if (hit.length) return { args: { id: hit[0].id, new_title: n.to }, score: hit.length === 1 ? 0.88 : 0.78, ask: pickAsk(hit) }; const e = parseEdit(cut(text), { ...ctx, last: null }); if (!e || !['move', 'update'].includes(e.op) || !e.target?.query) return null; const l = lookup(e.target.query), c = e.changes || {}; if (!l.length) return null; const a = { id: l[0].id, ...(c.date && { date: c.date }), ...(c.start && c.date && l[0].plannedAt && { plannedAt: `${c.date}T${c.start}` }), ...(c.start && !l[0].plannedAt && { due: c.date || l[0].due || today(), dueTime: c.start }), ...(c.priority && { priority: c.priority }), ...(c.title && { new_title: c.title }) }; if (a.dueTime) delete a.date; return Object.keys(a).length > 1 ? { args: a, score: l.length === 1 ? 0.88 : 0.78, ask: pickAsk(l) } : null; },
  delete_task(text) { const m = /^(?:把)?(?:待辦)?(.{2,40}?)(?:這件|這個)?(?:刪掉|刪除|不用做了|不做了)$/.exec(cut(text)) || /^(?:刪掉|刪除|移除)(?:待辦)?[：:「\s]*(.{2,40}?)」?$/.exec(cut(text)); if (!m) return null; const l = lookup(m[1], { done: true }); return l.length ? { args: { id: l[0].id }, score: 0.86, ask: pickAsk(l) } : null; },
  list_tasks(text, ctx) { const s = cut(text).replace(/[?？]$/, ''), grade = GRADED.exec(s); if (grade && /哪|什麼|幾件|嗎$|有沒有|列出|看|找|清單$|待辦$/.test(s)) return { args: { list: 'all', ...axesIn(grade[1]) }, score: 0.93 }; if (!/(?:待辦|要做的?事?|沒做|任務|該做|要做什麼|做完了?什麼|完成了?(?:什麼|哪些))/.test(s) || !/(?:什麼|哪些|幾件|列出|看|清單|有沒有|還有|還剩|多少)/.test(s)) return null; const p = L.projects().find((x) => titleOf(x).length > 1 && s.includes(titleOf(x))), w = /過期|遲/.test(s) ? 'late' : null, list = p ? 'p:' + p.id : /等別人|等人/.test(s) ? 'waiting' : /完成了|做完了|做了/.test(s) ? 'done' : /這週|本週|這禮拜|七天|7\s*天/.test(s) ? 'week' : /全部|所有/.test(s) ? 'all' : /沒整理|沒日期/.test(s) ? 'loose' : 'today'; const span = !p && !w && (list === 'today' || list === 'week') && spanIn(s, ctx); if (span) return { args: span, score: 0.86 }; const d = !p && !w && parseWhen(s, ctx)?.date; return { args: p ? { project: p.id } : d && d !== today() && list === 'today' ? { date: d } : { list: w ? 'today' : list }, score: 0.84 }; },
  plan_today(text) { return /(?:排|安排|規劃|計畫).{0,3}今天(?!.*(?:日程|行程))|今天(?:該|要)?(?:先|怎麼)(?:做|排)|1\s*-\s*3\s*-\s*5|一三五計畫/.test(text) ? { args: {}, score: 0.86 } : null; },
  split_task(text) { const s = cut(text), m = /^(?:幫我|請)?(?:把|將)?(.{2,40}?)(?:拆成|拆解成?|切成|分成)(?:幾個?|一些)?(?:小|細)?(?:步驟|步|小事|子任務|任務|待辦(?:事項)?)?$/.exec(s) || /^(?:幫我|請)?(?:拆解?|拆開|分解)(?:一下)?[：:「\s]*(.{2,40}?)」?$/.exec(s); if (!m) return null; const l = lookup(m[1]); return l.length ? { args: { id: l[0].id, ...(/子任務|待辦/.test(s) && { as: 'subtasks' }) }, score: 0.92, ask: pickAsk(l) } : null; },
  // 「我卡住了」「報告寫不下去」：說得出是哪一件就用那一件，說不出來就是正在做的
  unstick(text) {
    const t = text.trim().replace(/[。！!～~⋯…]+$/, ''), m = /^(?:我|今天|現在|剛剛|好像|覺得|感覺|真的|又|完全|一直|有點)*(.{0,24}?)(?:我|好像|又|完全|一直|有點|真的)*(?:卡住|卡關|卡在這|遇到瓶頸|沒有?進度|(?:做|寫|讀|念|畫|弄|想)不(?:下去|出來|完了))(?:了|很久)*(?:[，,\s]*(?:不知道|不曉得)?(?:要|該)?(?:怎麼辦|怎麼做|如何是好|幫幫?我|救命))?[？?]?$/.exec(t); if (!m || /門|鑰匙|拉鍊|電梯|車|紙|印表機|機器|程式|電腦|手機|網頁|畫面/.test(m[1])) return null;
    const what = m[1].replace(/^(?:這件事?|這個|這裡|那個|在)$|^(?:這件|這份|這個|那份|那個|我的)|(?:的?(?:時候|地方)|這件事)$/g, ''), hit = what.length > 1 ? lookup(what)[0] : null; return { args: hit ? { id: hit.id } : {}, score: 0.93 };
  },
  next_step(text) { return /下一步(?:是什麼|該做什麼|要做什麼)?[？?]?$|(?:開始|踏出)第一步|不知道(?:要|該)?(?:從哪|怎麼)(?:裡)?開始|現在(?:該|要)?(?:先)?做什麼|我做到哪/.test(text.trim()) ? { args: {}, score: 0.88 } : null; },
  reschedule_overdue(text) { if (!/過期|逾期|遲到的待辦|沒做完的/.test(text) || !/改到|排|延|挪|移/.test(text)) return null; return { args: { to: /今天/.test(text) ? 'today' : /明天/.test(text) ? addDays(today(), 1) : 'spread' }, score: 0.93 }; },
  lighten_today(text) { return /今天.{0,4}(?:好累|很累|太累|沒力|不舒服|撐不住|狀態不好)|(?:減量|低負擔|少做一點)/.test(text) && text.length < 40 ? { args: {}, score: 0.87 } : null; },
  estimate_task(text) { const m = /^(?:估一?下|估算|預估)?(.{2,40}?)(?:大概|大約)?(?:要|會|需要)(?:花)?(?:多久|多少時間|幾分鐘|幾個?小時)[？?]?$/.exec(text.trim()); if (!m) return null; const l = lookup(m[1]); return { args: l.length ? { id: l[0].id } : { title: m[1] }, score: l.length ? 0.86 : 0.62 }; }
};
// 解析出來的東西變成工具參數（AI、快速記錄、自動化都看得懂的樣子）
function clean(p, ctx) { const d = p.data, a = { title: p.title, parsed: true }; if (d.due) a.due = d.due; if (d.dueTime) a.dueTime = d.dueTime; if (d.start) a.start = d.start; else if (!d.due && ctx?.date) a.start = ctx.date; if (d.plannedAt) a.plannedAt = d.plannedAt; if (d.estimate) a.estimate = d.estimate; if (d.priority !== 'normal') a.priority = d.priority; if (d.tags?.length) a.tags = d.tags; if (d.assignee) a.assignee = d.assignee; if (d.projectId) a.project = d.projectId; if (d.repeat) a.repeat = d.repeat; if (d.reminders?.length) a.remind = d.reminders.map((r) => r.offsetMinutes); if (d.note) a.note = d.note; if (d.checklist?.length) a.checklist = d.checklist.map((c) => c?.title ?? c); return a; }
// 沒說日期的句子，看解析器有多確定它是「要做的事」；感想、設定、問句的信心都很低
// dueCounts：拆成好幾件時，自己說了期限的那一件（海報這週五以前要送印）和單獨一句時一樣算數，不因為後面多一句「記得問阿哲…」就整句不收
function nlSure(s, ctx, dueCounts) { const it = parseSchedule(s, ctx).items; if (!it.length || it.some((d) => d.kind !== 'task' && d.kind !== 'reminder' && !(d.kind === 'event' && !d.date && !d.start))) return 0; const c = Math.min(...it.map((d) => (dueCounts && d.kind === 'task' && d.due && d.spans?.some((x) => x.field === 'date') ? Math.max(d.confidence, 0.6) : d.confidence))); return c >= 0.6 ? Math.min(0.74, c + 0.02) : 0; }
