// 待辦的「看哪一批」與「怎麼看」。分組、數量、篩選都在這裡算，清單、看板和 1-3-5 看到的才是同一批。
// 網址：#/tasks?view=today|next|someday|all|done&as=list|matrix|135|board|more&project=<id>&tag=<標籤>
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, fmtRelDay, weekday, WEEK } from '../../core/time.mjs';
import { completedAt } from '../../core/activity-days.mjs';
import { tasksOn, openTasks, isTaskOpen, byUrgency, loadOn, taskSlot, compareTaskTime } from '../../core/agenda.mjs';

export const SCOPES = [['today', '今天'], ['next', '接下來'], ['someday', '未排期'], ['all', '全部']];
export const LOOKS = [['list', '清單'], ['matrix', '四象限'], ['135', '1-3-5'], ['board', '看板']];
export const SORTS = [['smart', '先到期、重要的在前'], ['manual', '自己排的順序'], ['new', '新加的在前'], ['short', '花時間短的在前'], ['title', '照名稱']];
const OLD = { 135: ['today', '135'], matrix: ['all', 'matrix'] }, KNOWN = new Set([...SCOPES.map((s) => s[0]), 'done']);          // 以前的網址與設定值
export function readQuery(q = {}) {
  const v = q.view || (q.project || q.tag ? 'all' : settings.peek('tasks.home', 'today')), old = OLD[v];
  return { scope: old ? old[0] : KNOWN.has(v) ? v : 'today', look: q.as || old?.[1] || settings.peek('tasks.look', 'list'), project: q.project || null, tag: q.tag || null };
}
export const toQuery = ({ scope, look, project, tag }) => ({ view: scope, as: look, ...(project && { project }), ...(tag && { tag }) });
export const scopeName = (s) => SCOPES.find((x) => x[0] === s)?.[1] || '完成的';

const RANK = { critical: 0, high: 1, normal: 2, low: 3 }, ord = (a, b) => (a.order || 0) - (b.order || 0) || b.createdAt.localeCompare(a.createdAt);
function dayOf(t, after) {
  const planned = taskSlot(t)?.date;
  // 接下來先列最近的安排。沒有期限也算已排期，移走時不用改動獨立的開始日。
  if (!t.due) return planned || t.start || null;
  return after && planned > after && planned < t.due ? planned : t.due;
}
export const sorter = (k) => ({ smart: (a, b) => compareTaskTime(a,b) || (RANK[a.priority] ?? 2) - (RANK[b.priority] ?? 2) || ord(a, b), manual: ord, new: (a, b) => b.createdAt.localeCompare(a.createdAt), short: (a, b) => (a.estimate || 999) - (b.estimate || 999) || ord(a, b), title: (a, b) => titleOf(a).localeCompare(titleOf(b), 'zh-Hant') })[k] || byUrgency;
export const dayName = (d) => { const k = fmtRelDay(d); return /^\d|月/.test(k) ? `週${WEEK[weekday(d) % 7]}` : k; }, dayNote = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}`;

const passes = ({ project, tag }) => (t) => (!project || t.projectId === project) && (!tag || !!t.tags?.includes(tag));
// 子待辦平常收在母項裡；母項不見了、做完了，或自己有日期，才單獨列出來
const loose = (t) => !!dayOf(t) || !t.parentId || !store.has(t.parentId) || !isTaskOpen(store.peek(t.parentId));
/** 這一批裡還沒做完的 */
export function tasksIn(s, T = today()) {
  const ok = passes(s); if (s.scope === 'today') return openTasks(T).filter(ok);
  const l = store.all('task', { archived: false }).filter((t) => isTaskOpen(t) && ok(t));
  return s.scope === 'next' ? l.filter((t) => dayOf(t,T) > T) : s.scope === 'someday' ? l.filter((t) => !dayOf(t) && loose(t)) : l.filter(loose);
}
/** 上面那排的數字。全部不寫數字，不然只會越看越多 */
export function counts(s) {
  const T = today(), week = addDays(T, 7); return { today: tasksIn({ ...s, scope: 'today' }, T).length, next: tasksIn({ ...s, scope: 'next' }, T).filter((t) => dayOf(t,T) <= week).length, someday: tasksIn({ ...s, scope: 'someday' }, T).length };
}
/** 在這一批新增時先帶的欄位 */
export function defaultsIn(s, T = today()) {
  const p = s.project && store.peek(s.project);
  return { ...(s.scope === 'today' && { due: T }), ...(s.scope === 'next' && { due: addDays(T, 1) }), ...(p && { projectId: p.id }), ...(s.tag && { tags: [s.tag] }) };
}
/** 篩選選單裡的專案與標籤，做完的專案不列 */
export function filters() {
  const open = store.all('task', { archived: false }).filter(isTaskOpen), tags = new Map(), per = new Map(); for (const t of open) { for (const g of t.tags || []) tags.set(g, (tags.get(g) || 0) + 1); if (t.projectId) per.set(t.projectId, (per.get(t.projectId) || 0) + 1); }
  const projects = store.all('project', { archived: false }).filter((p) => p.status !== 'done').sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || a.createdAt.localeCompare(b.createdAt)).map((p) => ({ id: p.id, name: titleOf(p), color: p.color || 'caramel', n: per.get(p.id) || 0 }));
  return { projects, tags: [...tags].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })) };
}

// ── 清單的分組 ──
// 組：{ id, name, note, tone, items, act, drop:拖進來要改的欄位, ask:拖進來要問哪一天, defaults:在這組新增時帶的欄位, always:沒東西也留著, shut:預設收合, fixed:照日期排、不能自己排 }
// 併成一行的日子：{ fold:true, id, days:[日期], name, note, say, items, busy }
const total = (load, days) => days.reduce((n, d) => n + (load.get(d)?.busyMinutes || 0), 0);
function fold(days, items, load) {
  const one = days.length === 1, busy = total(load, days);
  return { fold: true, id: 'f:' + days[0], days, items, busy, name: one ? dayName(days[0]) : `${dayNote(days[0])} – ${dayNote(days.at(-1))}`, note: one ? dayNote(days[0]) : '', say: items.length ? `${items.length} 件` : busy ? '沒有待辦' : one ? '尚未安排待辦' : '沒有其他安排' };
}
export const dayGroup = (d, items, load) => ({ id: d, name: dayName(d), note: dayNote(d), items, load: load?.get(d), drop: { due: d }, defaults: { due: d }, always: true, day: true });
const spanOf = (from, n) => Array.from({ length: n }, (_, i) => addDays(from, i)), loads = (a, b) => new Map(loadOn(a, b).map((d) => [d.date, d]));
const doneGroup = (items, name = '做完了') => ({ id: 'done', name, items, done: true, shut: true });
const byDone = (a, b) => (completedAt(b) ?? 0) - (completedAt(a) ?? 0);

export function groupsOf(s, { sort = 'smart', done = true } = {}) {
  const T = today(), ok = passes(s), by = sorter(sort), all = store.all('task', { archived: false }).filter(ok), on = (l) => l.filter(ok);
  if (s.scope === 'today') {
    const x = tasksOn(T), load = loads(T, addDays(T, 6)), rest = spanOf(addDays(T, 2), 5);
    const shown = new Set([...x.late, ...x.due, ...x.plan, ...x.doing].map(t => t.id));
    const later = all.filter(t => isTaskOpen(t) && !shown.has(t.id) && dayOf(t,T) > T);
    const at = days => later.filter(t => days.includes(dayOf(t,T))).sort(byUrgency);
    return [{ id: 'late', name: '過期了', tone: 'late', items: on(x.late), act: 'late' }, { ...dayGroup(T, [...on(x.due), ...on(x.plan)].sort(by), load), day: false, now: true }, { id: 'doing', name: '進行中', note: '沒排在今天', items: on(x.doing).sort(by), drop: { status: 'doing' } },
      fold([addDays(T, 1)], at([addDays(T, 1)]), load), fold(rest, at(rest), load), done && doneGroup(on(x.done))].filter(Boolean);
  }
  if (s.scope === 'next') {
    const list = all.filter((t) => isTaskOpen(t) && dayOf(t,T) > T), days = spanOf(addDays(T, 1), 7), load = loads(days[0], days[6]), out = [], far = new Map(); let run = [];
    const flush = () => { if (run.length) out.push(fold(run, [], load)); run = []; };
    for (const d of days) { const l = list.filter((t) => dayOf(t,T) === d).sort(by); if (l.length) { flush(); out.push(dayGroup(d, l, load)); } else run.push(d); } flush();
    for (const t of list) { const d = dayOf(t,T); if (d > days[6]) { const k = d.slice(0, 7); far.set(k, [...(far.get(k) || []), t]); } }
    return [...out, ...[...far].sort().map(([k, l]) => ({ id: k, name: k.slice(0, 4) === T.slice(0, 4) ? `${+k.slice(5)} 月` : `${k.slice(0, 4)} 年 ${+k.slice(5)} 月`, items: l.sort(byUrgency), showDate: true, fixed: true, ask: true }))];
  }
  if (s.scope === 'someday') return [{ id: 'none', items: tasksIn(s, T).sort(sort === 'smart' ? (a, b) => (RANK[a.priority] ?? 2) - (RANK[b.priority] ?? 2) || ord(a, b) : by), drop: { due: null, dueTime: null, start: null, plannedAt: null }, always: true }];
  const closed = done && doneGroup(all.filter((t) => t.status === 'done').sort(byDone)), p = s.project && store.get(s.project);
  if (p?.columns?.length) { const cols = p.columns, known = new Set(cols.map((c) => c.id)), l = tasksIn(s, T); return [...cols.filter((c) => !c.done).map((c, i) => ({ id: 'c:' + c.id, name: c.name, color: c.color, items: l.filter((t) => t.columnId === c.id || (!i && !known.has(t.columnId))).sort(by), drop: { columnId: c.id }, defaults: { projectId: p.id, columnId: c.id }, always: true, showDate: true })), closed].filter(Boolean); }
  const l = tasksIn(s, T), week = addDays(T, 7), pick = (f) => l.filter(f).sort(by);
  return [{ id: 'late', name: '過期了', tone: 'late', items: pick((t) => t.due && t.due < T), act: 'late' }, { ...dayGroup(T, pick((t) => dayOf(t) === T || (!t.due && dayOf(t) && dayOf(t) < T)), null), always: false, day: false },
    { id: 'week', name: '七天內', items: l.filter((t) => dayOf(t) > T && dayOf(t) <= week).sort(byUrgency), showDate: true, fixed: true, ask: true }, { id: 'later', name: '之後', items: l.filter((t) => dayOf(t) > week).sort(byUrgency), showDate: true, fixed: true, ask: true },
    { id: 'none', name: '未排期', items: pick((t) => !dayOf(t)), drop: { due: null, dueTime: null, start: null, plannedAt: null }, defaults: {} }, closed].filter(Boolean);
}
// 排得比時間多：從最不急的挑，直到放得下
export function lighter(items, over) { const l = items.filter((t) => t.estimate && !t.dueTime).sort((a, b) => (RANK[b.priority] ?? 2) - (RANK[a.priority] ?? 2) || (b.due || '').localeCompare(a.due || '')), out = new Set(); for (const t of l) { if (over <= 0) break; out.add(t.id); over -= t.estimate; } return out; }
