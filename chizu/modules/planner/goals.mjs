// 目標：每一層有哪幾個、做到哪裡（由連著的待辦、習慣、數字自動算）、照現在的速度什麼時候會到。
// goal 除了共用欄位，另外有：start 開始日、order、log [[日期, 數字]]、
//   measure { by:'tasks'|'number'|'habit'|'minutes', start, target, current, unit, habitId }；keyResults 的每一項也有同樣的 by、log。
//   待辦的 krId：這件算在哪一個關鍵結果。
import { store } from '../../core/store.mjs';
import { today, addDays, diffDays, dateOf, nowISO } from '../../core/time.mjs';
import { shortId } from '../../core/id.mjs';
import { foldText } from '../../core/find.mjs';
import { rangeOf, periodOf, dayText, toDay, daysText } from './periods.mjs';

export const BY = [{ v: 'tasks', label: '做完的事', icon: 'list-checks' }, { v: 'number', label: '自己記的數字', icon: 'hash' }, { v: 'habit', label: '習慣的次數', icon: 'repeat' }, { v: 'minutes', label: '花的時間', icon: 'timer' }];
const alive = (o) => o && !o.deletedAt && !o.archived;
const sorted = (l) => l.sort((a, b) => (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt));

export const goals = () => store.all('goal', { archived: false }).filter((g) => g.status !== 'dropped');
export const goalOf = (id) => { const g = id && store.get(id); return g?.kind === 'goal' && alive(g) ? g : null; };
export const goalsIn = (level, period) => sorted(goals().filter((g) => g.level === level && g.period === period));
export const childGoals = (id) => sorted(goals().filter((g) => g.parentId === id));
/** 往上找到最上面那一層：[年, 季, 月…]，不含自己 */
export function parentsOf(g) { const out = [], seen = new Set([g.id]); for (let p = goalOf(g.parentId); p && !seen.has(p.id); p = goalOf(p.parentId)) { seen.add(p.id); out.unshift(p); } return out; }

const isOpen = (t) => t.status !== 'done' && t.status !== 'cancelled';
/** 連著這個目標的待辦：直接連的，加上連著的專案裡的。小步驟不另外算一件 */
export function tasksOf(goalId) {
  const inProject = new Set(store.all('project', { archived: false }).filter((p) => p.goalId === goalId).map((p) => p.id));
  const list = store.all('task', { archived: false }).filter((t) => t.status !== 'cancelled' && (t.goalId === goalId || (t.projectId && inProject.has(t.projectId)))), ids = new Set(list.map((t) => t.id));
  return sorted(list.filter((t) => !ids.has(t.parentId)));
}
export const projectsOf = (goalId) => store.all('project', { archived: false }).filter((p) => p.goalId === goalId);
// 只有一個結果是看「做完的事」時，沒有特別分的待辦都算它的；有好幾個才要一件一件分
const soleKR = (g) => { const l = (g.keyResults || []).filter((k) => k.by === 'tasks'); return l.length === 1 ? l[0].id : null; };
export const krOf = (g, t) => ((g.keyResults || []).some((k) => k.id === t.krId) ? t.krId : soleKR(g));
export const tasksOfKR = (g, krId) => tasksOf(g.id).filter((t) => krOf(g, t) === krId);

// ---------- 做到哪裡 ----------
export const spanOf = (g) => { const r = rangeOf(g.level, g.period), start = g.start || dateOf(g.createdAt || today()); return { from: start > r.from ? start : r.from, to: g.due || r.to }; };
const startOf = (g) => (g.start && g.start < spanOf(g).from ? g.start : spanOf(g).from);
const doneDay = (t) => (t.doneAt ? dateOf(t.doneAt) : t.status === 'done' ? dateOf(t.updatedAt) : null);

/** 一個衡量方式累積的過程：[[日期, 到那天為止的量]]，從小到大 */
function trail(g, m) {
  const from = startOf(g), add = (rows) => { let sum = 0; return rows.filter(([d]) => d).sort((a, b) => a[0].localeCompare(b[0])).map(([d, n]) => [d, (sum += n)]); };
  if (m.by === 'number') return (m.log || []).slice().sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => [d, v - (m.start || 0)]);
  if (m.by === 'habit') { const h = store.get(m.habitId); return add(Object.entries(h?.logs || {}).filter(([d, n]) => d >= from && n > 0).map(([d, n]) => [d, +n])); }
  if (m.by === 'minutes') {
    const ids = new Set(tasksOf(g.id).map((t) => t.id)), ps = new Set(projectsOf(g.id).map((p) => p.id));
    return add(store.all('session').filter((s) => s.type !== 'break' && s.startAt && (ids.has(s.taskId) || ps.has(s.projectId)) && dateOf(s.startAt) >= from).map((s) => [dateOf(s.startAt), (s.minutes || 0) / 60]));
  }
  return add((m.krOnly ? tasksOfKR(g, m.id) : tasksOf(g.id)).filter((t) => !isOpen(t)).map((t) => [doneDay(t), 1]));
}
/** 一個衡量方式現在做到多少 → { value, total, ratio, unit } */
function reach(g, m) {
  if (m.by === 'tasks') { const l = m.krOnly ? tasksOfKR(g, m.id) : tasksOf(g.id), done = l.filter((t) => !isOpen(t)).length; return { value: done, total: l.length, ratio: l.length ? done / l.length : 0, unit: '件' }; }
  const total = (m.target ?? 0) - (m.start || 0), value = m.by === 'number' ? (m.current ?? m.start ?? 0) - (m.start || 0) : trail(g, m).at(-1)?.[1] || 0;
  return { value, total, ratio: total ? Math.max(0, Math.min(1, value / total)) : 0, unit: m.by === 'minutes' ? '小時' : m.unit || (m.by === 'habit' ? '次' : '') };
}
const neat = (n) => (Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString('en-US');
export const amount = (m, r) => (m.by === 'tasks' ? (r.total ? `${r.value} / ${r.total} 件` : '還沒有要做的事') : m.by === 'number' ? `${neat(m.current ?? m.start ?? 0)} / ${neat(m.target ?? 0)}${r.unit ? ' ' + r.unit : ''}` : `${neat(r.value)} / ${neat(r.total)} ${r.unit}`);

export const krView = (g, k) => { const m = { ...k, by: k.by || 'number', krOnly: true }, r = reach(g, m); return { ...r, text: amount(m, r) }; };
/** → { ratio 0～1, text, parts, empty }。有關鍵結果看關鍵結果；有自己的衡量方式就用它；都沒有就看底下的目標和待辦做完幾件 */
export function progressOf(g, depth = 0) {
  if (g.status === 'done') return { ratio: 1, text: '完成了', parts: 0 };
  const krs = g.keyResults || [];
  if (krs.length) { const l = krs.map((k) => krView(g, k)); return { ratio: l.reduce((n, r) => n + r.ratio, 0) / l.length, text: `${l.filter((r) => r.ratio >= 1).length} / ${l.length} 個結果`, parts: l.length }; }
  const m = g.measure;
  if (m && m.by !== 'tasks') { const r = reach(g, m); return { ratio: r.ratio, text: amount(m, r), parts: 1, empty: !r.total }; }
  const kids = depth < 4 ? childGoals(g.id) : [], tasks = tasksOf(g.id), done = tasks.filter((t) => !isOpen(t)).length, n = kids.length + tasks.length;
  if (!n) return { ratio: 0, text: '還沒拆', parts: 0, empty: true };
  const sum = kids.reduce((s, k) => s + progressOf(k, depth + 1).ratio, 0), finished = kids.filter((k) => progressOf(k, depth + 1).ratio >= 1).length + done;
  return { ratio: (sum + done) / n, text: `${finished} / ${n} 件`, parts: n };
}

// ---------- 什麼時候會到 ----------
const WINDOW = 28;
const valueAt = (rows, day) => { let v = 0; for (const [d, n] of rows) { if (d > day) break; v = n; } return v; };
// 有好幾個部分的（關鍵結果、底下的目標）換成「完成了百分之幾」一起算
function wholeTrail(g) {
  const krs = g.keyResults || [], m = g.measure;
  if (krs.length) { const all = krs.map((k) => ({ rows: trail(g, { ...k, by: k.by || 'number', krOnly: true }), total: krView(g, k).total })), days = [...new Set(all.flatMap((x) => x.rows.map((r) => r[0])))].sort(); return { total: 100, unit: '%', rows: days.map((d) => [d, (all.reduce((n, x) => n + (x.total ? Math.min(1, valueAt(x.rows, d) / x.total) : 0), 0) / krs.length) * 100]) }; }
  if (m && m.by !== 'tasks') { const r = reach(g, m); return { total: r.total, unit: r.unit, rows: trail(g, m) }; }
  const all = [...tasksOf(g.id), ...leaves(g.id)]; let sum = 0;
  return { total: all.length, unit: '件', rows: all.filter((t) => !isOpen(t) && doneDay(t)).map((t) => [doneDay(t), 1]).sort((a, b) => a[0].localeCompare(b[0])).map(([d]) => [d, ++sum]) };
}
const leaves = (id, depth = 0) => (depth > 4 ? [] : childGoals(id).flatMap((k) => { const l = [...tasksOf(k.id), ...leaves(k.id, depth + 1)]; return l.length ? l : [{ status: k.status === 'done' ? 'done' : 'todo', doneAt: k.doneAt, updatedAt: k.updatedAt }]; }));
/**
 * 照最近四週的速度算 → { state, eta, late, perWeek, text, tone }
 * state：done 完成｜empty 還沒有可以算的｜wait 還沒開始｜early 剛開始，看不出來｜still 這兩週沒有動｜on 來得及｜late 會晚
 */
export function paceOf(g, T = today()) {
  const { from, to } = spanOf(g), p = progressOf(g);
  if (p.ratio >= 1) return { state: 'done', text: '完成了', tone: 'ok' };
  if (p.empty) return { state: 'empty', text: '拆成幾步，就看得到什麼時候會到', short: '還沒拆成幾步' };
  if (T < from) return { state: 'wait', text: `${dayText(from)} 開始` };
  const { rows, total, unit } = wholeTrail(g), now = valueAt(rows, T), since = from > addDays(T, 1 - WINDOW) ? from : addDays(T, 1 - WINDOW), days = diffDays(since, T) + 1, gained = now - valueAt(rows, addDays(since, -1));
  if (days < 3 || (gained <= 0 && days < 14)) return { state: 'early', text: '再記幾天，就看得出速度', short: '' };
  if (gained <= 0) return { state: 'still', text: '最近兩週沒有動', short: '兩週沒有動', late: null };
  const perDay = gained / days, left = Math.max(0, total - now), eta = addDays(T, Math.ceil(left / perDay)), late = diffDays(to, eta), perWeek = perDay * 7;
  const speed = `一週約 ${neat(perWeek)}${unit === '%' ? '%' : ' ' + unit}`;
  if (late > 0) return { state: 'late', eta, late, perWeek, perDay, speed, reachable: now + perDay * Math.max(0, diffDays(T, to)), text: `照現在的速度，${dayText(eta)} 會到，比預定晚${daysText(late)}`, short: `會晚${daysText(late)}`, tone: 'warn' };
  return { state: 'on', eta, late, perWeek, perDay, speed, text: `照現在的速度，${dayText(eta)} 會到`, short: `${dayText(eta)} 會到`, tone: 'ok' };
}
/** 會晚的時候可以怎麼選。只給選擇，不替人決定 */
export function choicesFor(g, pace = paceOf(g)) {
  if (pace.state !== 'late' && pace.state !== 'still') return [];
  const out = [], m = g.measure, end = pace.eta || addDays(spanOf(g).to, 14);
  if (pace.reachable && m && m.by !== 'tasks' && !(g.keyResults || []).length) { const got = roundDown((m.start || 0) + pace.reachable); if (got > (m.current ?? m.start ?? 0) && got < m.target) out.push({ id: 'less', icon: 'minus', label: '少做一點', sub: `目標改成 ${neat(got)}${m.unit ? ' ' + m.unit : ''}`, patch: { measure: { ...m, target: got } } }); }
  else if (tasksOf(g.id).some(isOpen)) out.push({ id: 'drop', icon: 'minus', label: '少做一點', sub: '挑幾件先不做' });
  out.push({ id: 'later', icon: 'calendar-plus', label: '往後延', sub: `改到${toDay(end)}`, patch: { due: end } });
  out.push({ id: 'split', icon: 'list-tree', label: '拆小', sub: '分成幾個小步' });
  return out;
}
const roundDown = (n) => { const step = n >= 1000 ? 100 : n >= 100 ? 10 : n >= 20 ? 5 : 1; return Math.floor(n / step) * step; };

// ---------- 改 ----------
const nextOrder = (level, period) => Math.max(0, ...goalsIn(level, period).map((g) => g.order || 0)) + 1;
export function createGoal(f, opts = {}) {
  const level = f.level || 'quarter', period = f.period || periodOf(level, f.due || today());
  return store.create('goal', { title: '', method: 'plain', status: 'active', why: '', keyResults: [], start: today(), order: nextOrder(level, period), ...f, level, period }, { label: '新增目標', ...opts });
}
export const setGoal = (id, patch, label = '修改目標', opts = {}) => store.update(id, patch, { label, ...opts });
/** 換一層或換期間時，期限跟著換到那個期間的最後一天 */
export function moveGoal(id, level, period) { const g = store.peek(id); return g && setGoal(id, { level, period, order: nextOrder(level, period), due: rangeOf(level, period).to }, '換到別的期間'); }
export function finishGoal(id, on = true) { return setGoal(id, on ? { status: 'done', doneAt: nowISO() } : { status: 'active', doneAt: null }, on ? '目標完成' : '目標改回進行中'); }
export const newKR = (f = {}) => ({ id: shortId(6), title: '', by: 'number', start: 0, target: 10, current: 0, unit: '', log: [], ...f });
export const setKR = (g, krId, patch) => setGoal(g.id, { keyResults: g.keyResults.map((k) => (k.id === krId ? { ...k, ...patch } : k)) }, '修改關鍵結果');
export const dropKR = (g, krId) => store.tx('拿掉關鍵結果', () => { tasksOf(g.id).filter((t) => t.krId === krId).forEach((t) => store.update(t.id, { krId: null })); setGoal(g.id, { keyResults: g.keyResults.filter((k) => k.id !== krId) }); });
// 同一天記兩次，留後面那一次
const note = (log, value, day) => [...(log || []).filter(([d]) => d !== day), [day, value]].sort((a, b) => a[0].localeCompare(b[0])).slice(-400);
/** 記下現在的數字：krId 有給就記在那個關鍵結果 */
export function logNumber(g, value, { krId, day = today() } = {}) {
  const put = (m) => ({ ...m, current: value, log: note(m.log, value, day) });
  return krId ? setKR(g, krId, put(g.keyResults.find((k) => k.id === krId))) : setGoal(g.id, { measure: put(g.measure) }, `記下 ${value}`);
}
export const removeGoal = (id) => store.tx('刪除目標', () => { const g = store.peek(id); childGoals(id).forEach((k) => store.update(k.id, { parentId: g.parentId || null })); tasksOf(id).filter((t) => t.goalId === id).forEach((t) => store.update(t.id, { goalId: g.parentId || null })); store.remove(id); });
export const linkTasks = (ids, goalId, label = '連到目標') => store.tx(label, () => [].concat(ids).forEach((id) => store.update(id, { goalId })));
export function findGoal(q) {
  const s = foldText(String(q || '').trim()), byId = goalOf(q); if (byId) return byId; if (!s) return null;
  const l = goals(); return l.find((g) => foldText(g.title) === s) || l.find((g) => foldText(g.title).includes(s)) || null;
}
