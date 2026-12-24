// 專案工具真正做事的部分（module.mjs 只放名稱和參數，用到才載入這裡）。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, fmtDate, fmtRelDay, fmtShort } from '../../core/time.mjs';
import { parseWhen } from '../../nl/index.mjs';
import { nlContext } from '../../ai/rules.mjs';
import { findProject, tasksOf, tasksByProject, statsOf, healthOf, needsLook, leftText, columnsOf, columnOf, setColumn } from './data.mjs';
import { TEMPLATES, templateOf, planOf, applyTemplate, createProject, addTasks } from './templates.mjs';
import { reportOf, saveReport } from './report.mjs';
import { risksOf, keyTask, cantTell, onTrack } from './risk.mjs';
import { isTaskOpen } from '../../core/agenda.mjs';
import { PROJECT, allOf, nameIn, openOne, plain, whichOne } from '../../canvas/which.mjs';
import { chineseNumber } from '../../nl/number.mjs';
import { activeProjects } from './data.mjs';

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s), route = (p) => '#/projects/' + p.id, live = () => store.all('project', { archived: false }).filter((p) => p.status !== 'done');
function day(v) { if (v === undefined || v === null || v === '') return null; const s = String(v).slice(0, 10); if (isDate(s)) return s; const w = parseWhen(String(v), nlContext()); if (!w?.date) throw new Error(`看不懂「${v}」是哪一天，用 2026-12-25 這樣的寫法`); return w.date; }
const personId = (v) => { const s = String(v || '').replace(/^@/, '').trim(); return s ? store.all('person').find((p) => p.id === s || titleOf(p) === s || p.nick === s)?.id || s : null; };
const taskArg = (x) => { const o = typeof x === 'string' ? { title: x } : x; return { ...Object.fromEntries(Object.entries({ title: o.title, note: o.note, priority: o.priority, estimate: o.estimate, parent: o.parent, after: o.after, milestone: o.milestone || undefined }).filter(([, v]) => v !== undefined && v !== null)), ...(o.due && { due: day(o.due) }), ...(o.start && { start: day(o.start) }), ...(o.assignee && { assignee: personId(o.assignee) }) }; };
const rowOf = (p, map) => { const s = statsOf(p, map ? map.get(p.id) || [] : tasksOf(p.id)), h = healthOf(p, s); return { id: p.id, 專案: titleOf(p), 完成: `${s.done}/${s.total}`, 期限: p.due || undefined, 還有: leftText(s.left) || undefined, 狀況: h.text, 需要注意: needsLook(h) || undefined, 下一個期限: s.next ? `${titleOf(s.next)}（${s.next.due}）` : undefined, 過期: s.late.length ? s.late.map(titleOf) : undefined, 卡住: s.stuck.length ? s.stuck.map((x) => `${titleOf(x.task)}：${x.why}`) : undefined }; };
function findTask(a) { const p = a.project ? findProject(a.project) : null, q = String(a.task || a.id || '').trim(), byId = q && store.peek(q); if (byId?.kind === 'task' && byId.projectId) return byId; const pool = store.all('task', { archived: false }).filter((t) => t.projectId && (!p || t.projectId === p.id)), same = pool.filter((t) => titleOf(t) === q), l = same.length ? same : pool.filter((t) => q && titleOf(t).includes(q)); if (l.length === 1) return l[0]; throw new Error(l.length ? `有 ${l.length} 件很像：${l.slice(0, 4).map((t) => `「${titleOf(t)}」`).join('、')}，說完整一點` : `專案裡找不到「${q}」這件任務`); }
function findColumn(p, name) { const cols = columnsOf(p), s = String(name || '').trim().replace(/[「」]|這?一?欄$/g, ''), alias = { todo: /^(?:todo|待辦|還沒開始)$/i, done: /^(?:done|完成|做完)$/i, doing: /^(?:doing|在做|正在做)$/i }, c = cols.find((x) => x.id === s || x.name === s) || cols.find((x) => x.name.includes(s) || s.includes(x.name)) || (alias.done.test(s) && cols.find((x) => x.done)) || (alias.todo.test(s) && cols[0]) || (alias.doing.test(s) && cols[1]); if (!c) throw new Error(`「${titleOf(p)}」沒有「${s}」這一欄，有的是：${cols.map((x) => x.name).join('、')}`); return c; }

// 視圖那一套很大，認句子時用不到，真的要排、要畫才載
const views = async () => ({ ...(await import('../../views/index.mjs')), ...(await import('./source.mjs')) });
// 排任務：第一個照說的，一樣的再看期限（或重要性）
const ORDERS = { priority: { name: '優先順序', sort: [['priority', 'asc'], ['due', 'asc']] }, due: { name: '期限', sort: [['due', 'asc'], ['priority', 'asc']] }, title: { name: '名稱', sort: [['title', 'asc']] }, estimate: { name: '預估時間', sort: [['estimate', 'asc']] } }, SORTED = ['board', 'list', 'table'];
async function sorting(a) {
  const { applyView, projectSource, viewsOf } = await views(), p = a.project ? findProject(a.project) : await whichOne(PROJECT), o = ORDERS[a.by] || ORDERS.priority, sort = o.sort.map(([field, dir], i) => ({ field, dir: a.desc && !i ? (dir === 'asc' ? 'desc' : 'asc') : dir })), source = projectSource(p.id);
  const next = viewsOf(p, source).map((v) => (SORTED.includes(v.type) ? { ...v, sort } : v)), show = next.find((v) => v.type === 'list') || next.find((v) => SORTED.includes(v.type)), list = show ? applyView(source, { ...show, group: null }, { today: today() }).items.filter((t) => t.status !== 'done') : []; return { p, o, next, show, list };
}
const LEVEL = { critical: '重要', high: '高', low: '低' }, rowsOf = (list) => list.slice(0, 8).map((t, i) => `${i + 1}. ${titleOf(t)}${[LEVEL[t.priority], t.due && fmtShort(t.due)].filter(Boolean).map((x) => `・${x}`).join('')}`).join('\n') + (list.length > 8 ? `\n…共 ${list.length} 件` : '');

// 「來不及」只看時間，「阻塞」只看卡住的事，其他全部都看
const PART = { late: (r) => r.about === 'time', blocked: (r) => r.about === 'block', all: () => true }, NONE = { late: '看起來來得及', blocked: '沒有卡住的事', all: '目前看不到風險：沒有過期，也沒有卡住' };
/** 一個專案的說法：有幾個風險、是哪些、先做哪一件最有用 */
function riskSay(p, list, risks, about) {
  const key = about === 'late' ? null : keyTask(list.filter(isTaskOpen)), track = onTrack(p, list), first = key && !risks.some((r) => r.id === 'key') ? `先做「${titleOf(key.task)}」最有用，後面有 ${key.count} 件在等它。` : '';
  if (!list.some(isTaskOpen)) return `「${titleOf(p)}」${list.length ? '的任務都做完了' : '還沒有任務'}。`;
  if (!risks.length) return `「${titleOf(p)}」${about === 'late' && cantTell(p, list) ? '沒有寫期限，說不準來不來得及' : NONE[about]}${track && !(about === 'late' && cantTell(p, list)) ? `，${track}` : ''}。${first}`;
  return `「${titleOf(p)}」有 ${risks.length} 個要注意的：${risks.map((r) => r.text).join('；')}。${first}`;
}

export const run = {
  project_risks(a) {
    const about = PART[a.about] ? a.about : 'all', all = a.project ? [findProject(a.project)] : live().filter((p) => p.status !== 'paused'); if (!all.length) return { message: '目前沒有進行中的專案。', data: [], open: '#/projects' };
    const map = tasksByProject(), rows = all.map((p) => { const list = map.get(p.id) || []; return { p, list, risks: risksOf(p, list).filter(PART[about]) }; }), data = rows.map(({ p, risks }) => ({ id: p.id, 專案: titleOf(p), 期限: p.due || undefined, 風險: risks.map((r) => r.text) })), ids = rows.map((r) => r.p.id);
    if (rows.length === 1) return { message: riskSay(rows[0].p, rows[0].list, rows[0].risks, about), data: data[0], ids, open: route(rows[0].p) + '/analysis' };
    const bad = rows.filter((r) => r.risks.length).sort((x, y) => (x.risks[0].level === 'bad' ? 0 : 1) - (y.risks[0].level === 'bad' ? 0 : 1) || y.risks.length - x.risks.length), unsure = about === 'late' ? rows.filter((r) => cantTell(r.p, r.list)).length : 0, what = { late: '可能來不及', blocked: '有事情卡住', all: '有要注意的地方' }[about];
    return { message: `${rows.length} 個進行中的專案裡，${bad.length ? `${bad.length} 個${what}：${bad.slice(0, 4).map((r) => `「${titleOf(r.p)}」${r.risks.slice(0, 2).map((x) => x.text).join('，')}`).join('；')}${bad.length > 4 ? '…' : ''}` : { late: '沒有看起來會來不及的', blocked: '沒有卡住的事', all: '目前都看不到風險' }[about]}。${unsure ? `有 ${unsure} 個沒寫期限，說不準。` : ''}`, data, ids: bad.length ? bad.map((r) => r.p.id) : ids, open: bad.length === 1 ? route(bad[0].p) + '/analysis' : '#/projects' };
  },
  async sort_project_tasks(a) {
    const { p, o, next, show, list } = await sorting(a); if (!show) throw new Error(`「${titleOf(p)}」沒有看板或清單可以排`); (await views()).saveViews(p.id, next, { label: `照${o.name}排` });
    return { message: `「${titleOf(p)}」照${o.name}排好了${list[0] ? `，第一件是「${titleOf(list[0])}」` : '。現在還沒有未完成的任務'}`, data: { 專案: titleOf(p), 順序: list.slice(0, 20).map(titleOf) }, ids: [p.id], open: `${route(p)}?v=${show.id}` };
  },
  async project_gantt(a) {
    const all = activeProjects(), recent = allOf(PROJECT).filter((p) => all.includes(p)), list = a.projects?.length ? [...new Set(a.projects.map((n) => findProject(n)))] : a.count ? recent.slice(0, a.count) : all; if (!list.length) throw new Error('還沒有進行中的專案。先建立一個，再說一次');
    if (list.length === 1) { const V = await views(), p = list[0], source = V.projectSource(p.id), l = V.viewsOf(p, source), v = l.find((x) => x.type === 'gantt'); if (!v) V.saveViews(p.id, [...l, V.defaultView(source, 'gantt', { id: 'v_gantt' })], { label: '新增甘特圖' }); return { message: `「${titleOf(p)}」的甘特圖`, ids: [p.id], open: `${route(p)}?v=${v?.id || 'v_gantt'}` }; }
    (await import('./gantt.mjs')).chooseGantt(list.map((p) => p.id)); const map = tasksByProject(), n = list.reduce((k, p) => k + (map.get(p.id) || []).length, 0), short = a.count > list.length ? `進行中的只有 ${list.length} 個。` : '';
    return { message: `${short}${list.map((p) => `「${titleOf(p)}」`).join('、')}的 ${n} 件任務放在同一張甘特圖上了`, ids: list.map((p) => p.id), open: '#/projects/gantt' };
  },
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
  set_project_state(a) { const p = findProject(a.project), to = STATE[a.state]; if (!to) throw new Error('可以標成做完了、先擱著，或繼續進行'); store.update(p.id, { status: a.state }, { label: `「${titleOf(p)}」${to}` }); const rest = a.state === 'done' ? statsOf(p).open : 0; return { message: `「${titleOf(p)}」${to}了${rest ? `。裡面還有 ${rest} 件沒做完，先留著` : ''}`, ids: [p.id], open: a.state === 'active' ? route(p) : '#/projects' }; },
  project_report(a) { const p = findProject(a.project), r = reportOf(p, { days: a.days === undefined ? 7 : a.days }); if (a.save) { const n = saveReport(p, r); return { message: '報告存成筆記了', data: { ...r.facts, 報告: r.markdown }, ids: [n.id, p.id], open: '#/notes/' + n.id }; } return { message: r.markdown, data: { ...r.facts, 報告: r.markdown }, ids: [p.id], open: route(p) }; },
  apply_project_template(a) { const p = findProject(a.project), t = templateOf(a.template); if (!t) throw new Error(`沒有「${a.template || ''}」範本，有的是：${TEMPLATES.map((x) => x.name).join('、')}`); const ids = applyTemplate(p.id, t.id, { start: day(a.start) || undefined, due: day(a.due) || undefined }); return { message: `在「${titleOf(p)}」放進「${t.name}」範本的 ${ids.length} 件`, data: { 任務: ids.length }, ids: [p.id, ...ids], open: route(p) }; }
};
const STATE = { done: '做完', paused: '先擱著', active: '繼續進行' }, stateName = (p) => ({ done: '做完了', paused: '先擱著' })[p.status] || '進行中';
export const preview = {
  set_project_state(a) { const p = findProject(a.project); return [{ title: titleOf(p), before: stateName(p), after: { done: '做完了', paused: '先擱著', active: '進行中' }[a.state] || '' }]; },
  async sort_project_tasks(a) { const { p, o, list } = await sorting(a); return `「${titleOf(p)}」照${o.name}排${list.length ? `：\n${rowsOf(list)}` : '（還沒有未完成的任務）'}`; },
  move_task(a) { const t = findTask(a), p = store.peek(t.projectId); return [{ title: titleOf(t), before: columnOf(columnsOf(p), t).name, after: findColumn(p, a.column).name }]; },
  apply_project_template(a) { const t = templateOf(a.template), p = findProject(a.project), start = day(a.start) || today(), due = day(a.due) || (p.due > start ? p.due : null); return t ? planOf(t.id, { start, due }).rows.map((r) => ({ title: r.title, before: '', after: fmtShort(r.due) })) : []; }
};

// ---------- 認句子（沒有模型時） ----------
const cut = (s) => s.trim().replace(/[。.!！~～?？]+$/, ''), named = (s) => live().filter((p) => titleOf(p).length > 1 && s.includes(titleOf(p))).sort((a, b) => titleOf(b).length - titleOf(a).length)[0], split = (s) => s.split(/[、,，;；\n]|(?:\s*(?:和|跟|還有)\s*)/).map((x) => x.replace(/[「」]/g, '').trim()).filter(Boolean);
const BY = [['priority', /優先|重要|緊急|輕重緩急|急不急/], ['due', /期限|截止|到期|日期|死線|先後/], ['estimate', /預估|工時|花的時間|要多久/], ['title', /名稱|標題|筆畫|名字/]], SORT = /^(?:把|將|幫)?(.{0,40}?)(?:裡面?|中)?(?:的)?(?:所有|全部)?(?:的)?(?:任務|待辦|工作|事情?|看板|清單)?(?:都|重新)?(?:照著|依照|按照|依著|照|依|按|用)(.{2,10}?)(?:的)?(?:高低|先後|大小|順序|遠近|長短)?(?:來)?(?:排序|排列|排好|排整齊|重排|排一排|排)(?:好|一下)*$/;
const GANTT = [/^(?:把|將|用|幫)(.{1,60}?)(?:的)?(?:任務|工作|待辦|時程|進度|行程|排程)*(?:都|一起|放在一起)?(?:畫|排|做|整理|變|轉|弄|放)(?:成|出|在|到)?(?:同)?(?:一張)?甘特圖(?:上|裡)?$/, /^(?:畫|做|看|看看|打開|開|來|產生|顯示)(?:一張|出)?(.{0,60}?)(?:的)?(?:任務|工作|時程|進度|排程)?(?:的)?甘特圖$/, /^用甘特圖(?:來)?(?:看|呈現|排|畫|比較)(.{0,60}?)(?:的)?(?:任務|工作|時程|進度|排程)*$/];
const counted = (s) => { const m = /^(?:我的|最近的?|這)?\s*(\d+|[兩二三四五六七八九十]+)\s*個(?:進行中的)?專案$/.exec(s); return m ? (/\d/.test(m[1]) ? +m[1] : m[1] === '兩' ? 2 : chineseNumber(m[1])) : 0; }, seek = (n) => { try { return findProject(n); } catch { return null; } };
// 「進行中的專案有幾個」「專案有哪些」：問的是專案本身，不是哪一天的日程
const HOW_MANY = /^(?:我)?(?:現在|目前|手上)?(?:列出|看看|看一下|看|有)?(?:哪些|幾個|多少個?|所有的?|全部的?|我的)*(?:(?:還在|正在)?(?:進行中?|在做|在跑|沒做完|還沒完成|手上)的?)?(?:哪些|幾個|多少個?|所有的?)*專案(?:現在|目前|總共|一共)?(?:有)?(?:哪些|幾個|多少個?|什麼|清單)?(?:在(?:進行|做|跑))?$/;
export const match = {
  sort_project_tasks(text) {
    const m = SORT.exec(plain(text)), by = m && BY.find(([, re]) => re.test(m[2]))?.[0]; if (!by) return null; const p = named(m[1]) || (nameIn(m[1], PROJECT) && /專案/.test(m[1]) ? seek(nameIn(m[1], PROJECT)) : null), here = openOne(PROJECT); if (!p && !/專案/.test(m[1]) && !(here && !/清單|待辦/.test(m[1]))) return null;
    return { args: { ...(p && { project: p.id }), by }, score: 0.95 };
  },
  project_gantt(text) {
    const m = GANTT.map((r) => r.exec(plain(text))).find(Boolean); if (!m) return null; const s = m[1].trim(), n = counted(s), here = openOne(PROJECT); if (n) return { args: { count: n }, score: 0.95 };
    if (!s) return { args: here ? { projects: [here.id] } : {}, score: 0.93 }; if (/^(?:所有|全部|每個|每一個|我)(?:的)?(?:進行中的)?(?:專案)?$|^專案$/.test(s)) return { args: {}, score: 0.95 }; if (/^[這那]個?專案$/.test(s)) return { args: here ? { projects: [here.id] } : { count: 1 }, score: 0.95 };
    const list = split(s.replace(/[這那][一二兩三四五六七八九十\d]*個?專案$/, '')).map((x) => seek(x)); return list.length && list.every(Boolean) ? { args: { projects: list.map((p) => p.id) }, score: 0.95 } : null;
  },
  create_project(text) {
    const s = cut(text), m = /^(?:請|幫我|麻煩)*(?:建立|新增|開|建|做)(?:一?個)?(?:新的)?(.{0,30}?)(?:的)?專案(?:[，,：:\s]*(?:叫做?|名稱是?|名字是?)?[：:\s]*「?(.{1,60}?)」?)?$/.exec(s); if (!m || /^開始/.test(s) || /(?:會議|開會|的會)$|^(?:一?[場個次])?會議?(?:[，,：:\s]|叫|名稱)/.test(m[1])) return null; const t = TEMPLATES.find((x) => (m[1] + (m[2] || '')).includes(x.name)), title = (m[2] || m[1] || '').replace(/^叫做?/, '').trim();
    return title ? { args: { title, ...(t && { template: t.name }) }, score: 0.9 } : { args: {}, score: 0.86, ask: [{ field: 'title', text: '專案叫什麼名字？' }] };
  },
  add_project_tasks(text) { const p = named(text), m = p && /(?:加入?|新增|放)(?:上|進)?(?:[一二兩三四五\d]*[件個項])?(?:任務|待辦)?[：:\s]*(.{2,})$/.exec(cut(text).split(titleOf(p)).at(-1)); return m ? { args: { project: p.id, tasks: split(m[1]).map((title) => ({ title })) }, score: 0.88 } : null; },
  move_task(text) { const m = /^(?:請|幫我)*(?:把)?「?(.{2,40}?)」?(?:這件)?(?:移到|搬到|拖到|放到|改到|移去)「?(.{1,16}?)」?(?:這一?欄|欄)?$/.exec(cut(text)); if (!m) return null; try { const t = findTask({ task: m[1] }), c = findColumn(store.peek(t.projectId), m[2]); return { args: { task: t.id, column: c.name }, score: 0.9 }; } catch { return null; } },
  project_report(text) { const p = named(text); return p && /(?:報告|週報|整理.{0,4}進度|進度.{0,4}整理)/.test(text) ? { args: { project: p.id, ...(/存成|存到/.test(text) && { save: true }) }, score: 0.93 } : null; },
  // 「分析專案的風險」「現在有什麼阻塞」「哪些專案可能來不及」。要寫文章、問怎麼做、加一件任務的不是在問這個
  project_risks(text) {
    const s = cut(text), p = named(s), late = /來不及|來得及|[趕赶][得不]上|延期|延誤|延遲|如期|準時|會不會(?:晚|遲)|會(?:晚|遲)嗎/.test(s), stuck = /阻塞|瓶頸|[擋塞]住|卡在(?:哪|什麼|誰)|(?:什麼|哪裡|哪些|哪一?件|誰).{0,6}卡|被.{0,4}卡住/.test(s), risk = /風險|隱憂|隱患|會出(?:什麼)?(?:問題|包|錯)/.test(s);
    // 點名一個專案問「來得及做完嗎」「趕得上嗎」：要的是哪一天做得完、和期限差幾天，那是 estimate_finish 的事
    if (p && !stuck && !risk && /來得及|[趕赶]得[上完]/.test(s) && !/來不及|延期|延誤|延遲|如期|準時|會不會/.test(s)) return null;
    if (!(p || /專案/.test(s)) || !(late || stuck || risk) || s.length > 60 || /^(?:請|幫我|麻煩)*(?:寫|畫|翻譯|新增|加|建立|記|提醒|明天|後天)|(?:是什麼意思|怎麼做|怎麼管理|怎麼寫|如何.{0,8}|範例|範本)$|風險(?:評估|管理|登記)/.test(s)) return null;
    return { args: { ...(p && { project: p.id }), ...(!risk && { about: late ? 'late' : 'blocked' }) }, score: 0.94 };
  },
  set_project_state(text) {
    const s = cut(text), m = /^(?:把|將)?(.{2,30}?)(?:這個)?(?:專案)?(?:標|設|改|記|列)(?:記)?(?:成|為)?(?:已經?)?(完成|做完|結案|結束|暫停|先擱著|擱置|進行中)(?:了)?$/.exec(s) || /^(.{2,30}?)(?:這個)?(?:專案)?(?:已經)?(做完|完成|結案|結束|先擱著|先暫停|暫停)(?:了|吧)?$/.exec(s) || ((x) => x && [x[0], x[2], x[1]])(/^(暫停|擱置|先擱著|完成|結束|繼續)(.{2,30}?)(?:這個)?(?:專案)?$/.exec(s)); if (!m) return null;
    const n = m[1].trim(), p = store.all('project', { archived: false }).find((x) => titleOf(x) === n || titleOf(x) === n.replace(/專案$/, '')); return p ? { args: { project: p.id, state: /暫停|擱/.test(m[2]) ? 'paused' : /進行|繼續/.test(m[2]) ? 'active' : 'done' }, score: 0.93 } : null;
  },
  project_status(text) { const s = cut(text), p = named(s); if (!p && HOW_MANY.test(s) && /哪些|幾個|多少|什麼|列出|清單/.test(s)) return { args: {}, score: 0.93 }; const ask = /(?:進度|做到哪|怎麼樣|狀況|卡住|落後|還剩|多久)/.test(s); return p && ask ? { args: { project: p.id }, score: 0.88 } : /(?:所有|哪個|哪些|每個|全部)?(?:的)?專案.{0,6}(?:進度|狀況|注意|卡住|落後|怎麼樣)|(?:哪個|哪些)專案/.test(s) ? { args: {}, score: 0.86 } : null; },
  apply_project_template(text) { const p = named(text), t = TEMPLATES.find((x) => text.includes(x.name)); return p && t && /範本/.test(text) ? { args: { project: p.id, template: t.name }, score: 0.92 } : null; }
};
