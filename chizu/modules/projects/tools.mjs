// 專案工具真正做事的部分（module.mjs 只放名稱和參數，用到才載入這裡）。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, fmtDate, fmtRelDay, fmtShort } from '../../core/time.mjs';
import { parseWhen } from '../../nl/index.mjs';
import { nlContext } from '../../ai/rules.mjs';
import { findProject, tasksOf, tasksByProject, statsOf, healthOf, needsLook, leftText, columnsOf, columnOf, setColumn } from './data.mjs';
import { TEMPLATES, templateOf, planOf, applyTemplate, createProject, addTasks } from './templates.mjs';
import { reportOf, saveReport } from './report.mjs';

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s), route = (p) => '#/projects/' + p.id, live = () => store.all('project', { archived: false }).filter((p) => p.status !== 'done');
function day(v) { if (v === undefined || v === null || v === '') return null; const s = String(v).slice(0, 10); if (isDate(s)) return s; const w = parseWhen(String(v), nlContext()); if (!w?.date) throw new Error(`看不懂「${v}」是哪一天，用 2026-12-25 這樣的寫法`); return w.date; }
const personId = (v) => { const s = String(v || '').replace(/^@/, '').trim(); return s ? store.all('person').find((p) => p.id === s || titleOf(p) === s || p.nick === s)?.id || s : null; };
const taskArg = (x) => { const o = typeof x === 'string' ? { title: x } : x; return { ...Object.fromEntries(Object.entries({ title: o.title, note: o.note, priority: o.priority, estimate: o.estimate, parent: o.parent, after: o.after, milestone: o.milestone || undefined }).filter(([, v]) => v !== undefined && v !== null)), ...(o.due && { due: day(o.due) }), ...(o.start && { start: day(o.start) }), ...(o.assignee && { assignee: personId(o.assignee) }) }; };
const rowOf = (p, map) => { const s = statsOf(p, map ? map.get(p.id) || [] : tasksOf(p.id)), h = healthOf(p, s); return { id: p.id, 專案: titleOf(p), 完成: `${s.done}/${s.total}`, 期限: p.due || undefined, 還有: leftText(s.left) || undefined, 狀況: h.text, 需要注意: needsLook(h) || undefined, 下一個期限: s.next ? `${titleOf(s.next)}（${s.next.due}）` : undefined, 過期: s.late.length ? s.late.map(titleOf) : undefined, 卡住: s.stuck.length ? s.stuck.map((x) => `${titleOf(x.task)}：${x.why}`) : undefined }; };
function findTask(a) { const p = a.project ? findProject(a.project) : null, q = String(a.task || a.id || '').trim(), byId = q && store.peek(q); if (byId?.kind === 'task' && byId.projectId) return byId; const pool = store.all('task', { archived: false }).filter((t) => t.projectId && (!p || t.projectId === p.id)), same = pool.filter((t) => titleOf(t) === q), l = same.length ? same : pool.filter((t) => q && titleOf(t).includes(q)); if (l.length === 1) return l[0]; throw new Error(l.length ? `有 ${l.length} 件很像：${l.slice(0, 4).map((t) => `「${titleOf(t)}」`).join('、')}，說完整一點` : `專案裡找不到「${q}」這件任務`); }
function findColumn(p, name) { const cols = columnsOf(p), s = String(name || '').trim().replace(/[「」]|這?一?欄$/g, ''), alias = { todo: /^(?:todo|待辦|還沒開始)$/i, done: /^(?:done|完成|做完)$/i, doing: /^(?:doing|在做|正在做)$/i }, c = cols.find((x) => x.id === s || x.name === s) || cols.find((x) => x.name.includes(s) || s.includes(x.name)) || (alias.done.test(s) && cols.find((x) => x.done)) || (alias.todo.test(s) && cols[0]) || (alias.doing.test(s) && cols[1]); if (!c) throw new Error(`「${titleOf(p)}」沒有「${s}」這一欄，有的是：${cols.map((x) => x.name).join('、')}`); return c; }

export const run = {
  create_project(a) {
    if (!String(a.title || '').trim()) throw new Error('專案叫什麼名字？'); if (a.template && !templateOf(a.template)) throw new Error(`沒有「${a.template}」範本，有的是：${TEMPLATES.map((t) => t.name).join('、')}`); const start = day(a.start) || today(), due = day(a.due); if (due && due < start) throw new Error('期限要在開始之後');
    const { project, ids } = createProject({ title: a.title, desc: a.desc || '', start, due, template: a.template, tasks: (a.tasks || []).map(taskArg) }); return { message: `建好「${titleOf(project)}」了${ids.length ? `，裡面有 ${ids.length} 件任務` : ''}${project.due ? `，期限 ${fmtDate(project.due, { week: false })}` : ''}`, data: { id: project.id, 任務: ids.length }, ids: [project.id, ...ids], open: route(project) };
  },
  add_project_tasks(a) {
    const p = findProject(a.project), items = (a.tasks || []).map(taskArg).filter((x) => x.title); if (!items.length) throw new Error('要加哪些任務？'); const ids = addTasks(p.id, items);
    if (a.column) store.tx('放進欄', () => { const c = findColumn(p, a.column); for (const id of ids) setColumn(id, c.id); }); return { message: `在「${titleOf(p)}」加了 ${ids.length} 件`, data: { 專案: titleOf(p), 任務: items.map((x) => x.title) }, ids: [p.id, ...ids], open: route(p) };
  },
  move_task(a) { const t = findTask(a), p = store.peek(t.projectId), c = findColumn(p, a.column); setColumn(t.id, c.id); return { message: `「${titleOf(t)}」移到「${c.name}」`, data: { id: t.id, 欄: c.name }, ids: [t.id], open: route(p) }; },
  project_status(a) {
    if (a.project) { const p = findProject(a.project), r = rowOf(p), s = statsOf(p); return { message: `「${titleOf(p)}」完成 ${r.完成}${r.還有 ? `，${r.還有}` : ''}，${r.狀況}。${s.next ? `下一個是${fmtRelDay(s.next.due)}的「${titleOf(s.next)}」。` : ''}`, data: { ...r, 未完成: tasksOf(p.id).filter((t) => t.status !== 'done').slice(0, 40).map((t) => ({ id: t.id, 標題: titleOf(t), 欄: columnOf(columnsOf(p), t).name, 期限: t.due || undefined })) }, ids: [p.id], open: route(p) }; }
    const map = tasksByProject(), rows = live().map((p) => rowOf(p, map)), care = rows.filter((r) => r.需要注意); if (!rows.length) return { message: '目前沒有進行中的專案。', data: [], open: '#/projects' };
    return { message: `${rows.length} 個專案在進行。${care.length ? `需要看一下的有 ${care.length} 個：${care.slice(0, 4).map((r) => `「${r.專案}」${r.狀況}`).join('、')}。` : '目前都順利。'}`, data: rows.sort((x, y) => (y.需要注意 ? 1 : 0) - (x.需要注意 ? 1 : 0)), ids: rows.map((r) => r.id), open: '#/projects' };
  },
  project_report(a) { const p = findProject(a.project), r = reportOf(p, { days: a.days === undefined ? 7 : a.days }); if (a.save) { const n = saveReport(p, r); return { message: '報告存成筆記了', data: { ...r.facts, 報告: r.markdown }, ids: [n.id, p.id], open: '#/notes/' + n.id }; } return { message: r.markdown, data: { ...r.facts, 報告: r.markdown }, ids: [p.id], open: route(p) }; },
  apply_project_template(a) { const p = findProject(a.project), t = templateOf(a.template); if (!t) throw new Error(`沒有「${a.template || ''}」範本，有的是：${TEMPLATES.map((x) => x.name).join('、')}`); const ids = applyTemplate(p.id, t.id, { start: day(a.start) || undefined, due: day(a.due) || undefined }); return { message: `在「${titleOf(p)}」放進「${t.name}」範本的 ${ids.length} 件`, data: { 任務: ids.length }, ids: [p.id, ...ids], open: route(p) }; }
};
export const preview = {
  move_task(a) { const t = findTask(a), p = store.peek(t.projectId); return [{ title: titleOf(t), before: columnOf(columnsOf(p), t).name, after: findColumn(p, a.column).name }]; },
  apply_project_template(a) { const t = templateOf(a.template), p = findProject(a.project), start = day(a.start) || today(), due = day(a.due) || (p.due > start ? p.due : null); return t ? planOf(t.id, { start, due }).rows.map((r) => ({ title: r.title, before: '', after: fmtShort(r.due) })) : []; }
};

// ---------- 認句子（沒有模型時） ----------
const cut = (s) => s.trim().replace(/[。.!！~～?？]+$/, ''), named = (s) => live().filter((p) => titleOf(p).length > 1 && s.includes(titleOf(p))).sort((a, b) => titleOf(b).length - titleOf(a).length)[0], split = (s) => s.split(/[、,，;；\n]|(?:\s*(?:和|跟|還有)\s*)/).map((x) => x.replace(/[「」]/g, '').trim()).filter(Boolean);
export const match = {
  create_project(text) {
    const s = cut(text), m = /^(?:請|幫我|麻煩)*(?:建立|新增|開|建|做)(?:一?個)?(?:新的)?(.{0,30}?)(?:的)?專案(?:[，,：:\s]*(?:叫做?|名稱是?|名字是?)?[：:\s]*「?(.{1,60}?)」?)?$/.exec(s); if (!m || /^開始/.test(s) || /(?:會議|開會|的會)$|^(?:一?[場個次])?會議?(?:[，,：:\s]|叫|名稱)/.test(m[1])) return null; const t = TEMPLATES.find((x) => (m[1] + (m[2] || '')).includes(x.name)), title = (m[2] || m[1] || '').replace(/^叫做?/, '').trim();
    return title ? { args: { title, ...(t && { template: t.name }) }, score: 0.9 } : { args: {}, score: 0.86, ask: [{ field: 'title', text: '專案叫什麼名字？' }] };
  },
  add_project_tasks(text) { const p = named(text), m = p && /(?:加入?|新增|放)(?:上|進)?(?:[一二兩三四五\d]*[件個項])?(?:任務|待辦)?[：:\s]*(.{2,})$/.exec(cut(text).split(titleOf(p)).at(-1)); return m ? { args: { project: p.id, tasks: split(m[1]).map((title) => ({ title })) }, score: 0.88 } : null; },
  move_task(text) { const m = /^(?:請|幫我)*(?:把)?「?(.{2,40}?)」?(?:這件)?(?:移到|搬到|拖到|放到|改到|移去)「?(.{1,16}?)」?(?:這一?欄|欄)?$/.exec(cut(text)); if (!m) return null; try { const t = findTask({ task: m[1] }), c = findColumn(store.peek(t.projectId), m[2]); return { args: { task: t.id, column: c.name }, score: 0.9 }; } catch { return null; } },
  project_report(text) { const p = named(text); return p && /(?:報告|週報|整理.{0,4}進度|進度.{0,4}整理)/.test(text) ? { args: { project: p.id, ...(/存成|存到/.test(text) && { save: true }) }, score: 0.93 } : null; },
  project_status(text) { const s = cut(text), p = named(s), ask = /(?:進度|做到哪|怎麼樣|狀況|卡住|落後|還剩|多久)/.test(s); return p && ask ? { args: { project: p.id }, score: 0.88 } : /(?:所有|哪個|哪些|每個|全部)?(?:的)?專案.{0,6}(?:進度|狀況|注意|卡住|落後|怎麼樣)|(?:哪個|哪些)專案/.test(s) ? { args: {}, score: 0.86 } : null; },
  apply_project_template(text) { const p = named(text), t = TEMPLATES.find((x) => text.includes(x.name)); return p && t && /範本/.test(text) ? { args: { project: p.id, template: t.name }, score: 0.92 } : null; }
};
