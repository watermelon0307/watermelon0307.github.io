// 待辦共用的計算：有哪些清單、每個清單怎麼分組、期限怎麼說、一次改很多筆。
// 畫面、工具、小工具、行動模式都看這一份，數字才會一樣。
//
// 清單代號：today week all waiting loose someday done｜p:專案id｜t:標籤｜f:自訂篩選id
// listInfo(key) → { key, name, icon, color }　tasksIn(key) → 沒完成的待辦　groupsOf(key) → [{ id, title, note, tone, items }]
// metaOf(t, { list }) → 標題下面那行小字　dueText(t) → { text, tone }　moveTo／finish／patchAll 都是一步可以復原
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { tasksOn, byUrgency, isLate, isTaskOpen, setTaskDone } from '../../core/agenda.mjs';
import { today, addDays, diffDays, diffMinutes, addMinutes, fmtRelDay, fmtShort, fmtDate, ymd, hm, toDate, dateOf, timeOf, nowISO, atISO, WEEK } from '../../core/time.mjs';
import { describe } from '../../cal/recur.mjs';
import { titleOf } from '../../core/registry.mjs';
import { has } from '../../core/find.mjs';

export const LISTS = [
  { key: 'today', name: '今天', icon: 'sun' }, { key: 'week', name: '接下來 7 天', short: '7 天', icon: 'calendar-dots' }, { key: 'all', name: '全部', icon: 'list-checks' },
  { key: 'waiting', name: '等別人', icon: 'hourglass' }, { key: 'loose', name: '還沒整理', icon: 'tray' }, { key: 'someday', name: '將來也許', icon: 'cloud' }, { key: 'done', name: '已完成', icon: 'check-circle' }
];
export const PRI = { critical: '重要', high: '高', normal: '普通', low: '低' }, RANK = { critical: 0, high: 1, normal: 2, low: 3 };
export const SORTS = [{ v: 'smart', label: '依期限' }, { v: 'priority', label: '依重要性' }, { v: 'new', label: '新加的在前' }, { v: 'manual', label: '自己排' }];

// ---------- 讀 ----------
export const live = () => store.all('task', { archived: false });
export const isOpen = isTaskOpen;
export const isWaiting = (t) => t.status === 'waiting';
export const projects = () => store.all('project', { archived: false }).filter((p) => p.status !== 'done' && p.status !== 'archived');
const plannedDay = (t) => (t.plannedAt ? dateOf(t.plannedAt) : null);
// 這件事打算哪天做：排進日曆的時間、打算那天，都沒有就看期限
export const dayOf = (t) => plannedDay(t) || t.start || t.due || null;
// 還沒整理：沒有日期、沒有專案，也還沒逐條想過（釐清過、決定「有空就做」的不再算）
export const isLoose = (t) => isOpen(t) && !dayOf(t) && !t.projectId && !t.parentId && !t.someday && !isWaiting(t) && !t.clarifiedAt;
export const projectName = (t) => { const p = t.projectId && store.peek(t.projectId); return p && !p.deletedAt ? titleOf(p) : ''; };
export const personName = (v) => (v ? titleOf(store.get(v)) && store.get(v) ? titleOf(store.get(v)) : String(v) : '');
export const kidsMap = () => { const m = new Map(); for (const t of store.all('task')) if (t.parentId) (m.get(t.parentId) || m.set(t.parentId, []).get(t.parentId)).push(t); return m; };
// 檢查清單、子任務合起來算；都沒有時看小步驟
export function progressOf(t, kids = store.all('task').filter((x) => x.parentId === t.id)) {
  const list = [...(t.checklist || []).map((c) => !!c.completed), ...kids.filter((k) => k.status !== 'cancelled').map((k) => k.status === 'done')];
  if (list.length) return { done: list.filter(Boolean).length, total: list.length };
  const s = (t.steps || []).filter((x) => x.state !== 'skip'); return { done: s.filter((x) => x.state === 'done').length, total: s.length, steps: true };
}
export const blockersOf = (t) => (t.blockedBy || []).map((id) => store.get(id)).filter((b) => b && !b.deletedAt && isOpen(b));

export function matchFilter(t, q = {}, T = today()) {
  if (q.priority?.length && !q.priority.includes(t.priority || 'normal')) return false;
  if (q.projects?.length && !q.projects.includes(t.projectId || '')) return false;
  if (q.tags?.length && !q.tags.some((x) => (t.tags || []).includes(x))) return false;
  if (q.category?.length && !q.category.includes(t.category || 'other')) return false;
  if (q.energy?.length && !q.energy.includes(t.energy || '')) return false;
  if (q.max && !(t.estimate && t.estimate <= q.max)) return false;
  if (q.text && !has([t.title, t.note, ...(t.tags || [])], q.text)) return false;
  const d = dayOf(t), end = t.due || d;
  if (q.date === 'late' && !isLate(t, T)) return false;
  if (q.date === 'today' && !(end && end <= T)) return false;
  if (q.date === 'week' && !(end && end <= addDays(T, 6))) return false;
  if (q.date === 'some' && !d) return false;
  if (q.date === 'none' && d) return false;
  return true;
}
export const filters = () => settings.get('tasks.filters', []);
export function listInfo(key) {
  const base = LISTS.find((l) => l.key === key); if (base) return base;
  const id = String(key || '').slice(2);
  if (key?.startsWith('p:')) { const p = store.get(id); return p && !p.deletedAt ? { key, name: titleOf(p), icon: 'kanban', color: p.color || 'var(--caramel)', project: id } : null; }
  if (key?.startsWith('t:')) return { key, name: '#' + id, icon: 'tag', tag: id };
  if (key?.startsWith('f:')) { const f = filters().find((x) => x.id === id); return f ? { key, name: f.name, icon: 'funnel', filter: f } : null; }
  return null;
}
export function tasksIn(key, all = live()) {
  const T = today(), info = listInfo(key) || LISTS[0], open = all.filter(isOpen);
  switch (info.key) {
    case 'today': { const t = tasksOn(T); return [...t.late, ...t.due, ...t.plan, ...t.doing].filter((x) => !x.someday); }
    case 'week': return open.filter((t) => { const d = dayOf(t); return (d && d <= addDays(T, 6)) || (t.due && t.due <= addDays(T, 6)); });
    case 'waiting': return open.filter(isWaiting);
    case 'loose': return open.filter(isLoose);
    case 'someday': return open.filter((t) => t.someday);
    case 'done': return [];
    default:
  }
  const roots = (l) => { const ids = new Set(l.map((t) => t.id)); return l.filter((t) => !t.parentId || !ids.has(t.parentId)); };   // 母項在清單裡，子任務就收在它底下
  const kept = open.filter((t) => !t.someday);
  if (info.project) return roots(kept.filter((t) => t.projectId === info.project));
  if (info.tag) return roots(kept.filter((t) => (t.tags || []).includes(info.tag)));
  if (info.filter) return kept.filter((t) => matchFilter(t, info.filter.q, T));
  return roots(kept);
}
// 「今天」只數今天該做的；正在做、但期限還沒到的另外列一組，不算進數字
export const countOf = (key, all) => { if (key !== 'today') return tasksIn(key, all).length; const t = tasksOn(today()); return [...t.late, ...t.due, ...t.plan].filter((x) => !x.someday).length; };

// 做完的，一次算一筆（每天重複的待辦，每做一次都有一筆）
export function doneEntries({ from, key = 'all', text } = {}) {
  const info = listInfo(key), ok = (t) => (!info?.project || t.projectId === info.project) && (!info?.tag || (t.tags || []).includes(info.tag)) && (!info?.filter || matchFilter(t, { ...info.filter.q, date: null })) && (!text || t.title.toLowerCase().includes(text));
  const out = [];
  for (const t of live()) { if (!ok(t)) continue; for (const [i, l] of (t.doneLog || []).entries()) if (l.at) out.push({ t, at: l.at, key: `${t.id}#${i}`, log: true }); if (t.status === 'done' && t.doneAt) out.push({ t, at: t.doneAt, key: t.id }); }
  return (from ? out.filter((x) => dateOf(x.at) >= from) : out).sort((a, b) => toDate(b.at) - toDate(a.at));
}

// ---------- 分組 ----------
const byManual = (a, b) => (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt);
const SORT = { smart: byUrgency, priority: (a, b) => (RANK[a.priority] ?? 2) - (RANK[b.priority] ?? 2) || byUrgency(a, b), new: (a, b) => b.createdAt.localeCompare(a.createdAt), manual: byManual };
export const sorter = () => SORT[settings.get('tasks.sort', 'smart')] || byUrgency;
export function groupsOf(key, { text, sort = sorter() } = {}) {
  const T = today(), find = text?.trim().toLowerCase(), list = tasksIn(key).filter((t) => !find || matchFilter(t, { text: find })), G = [];
  const add = (id, title, items, more) => { if (items.length) G.push({ id, title, items: items.slice().sort(sort), ...more }); };
  const late = list.filter((t) => isLate(t, T)), rest = list.filter((t) => !isLate(t, T)), week = addDays(T, 6);
  if (key === 'today') {
    add('late', '過期', late, { tone: 'late' });
    add('today', '今天', rest.filter((t) => t.due === T || t.start === T || plannedDay(t) === T), { date: T });
    const others = rest.filter((t) => !(t.due === T || t.start === T || plannedDay(t) === T));
    add('doing', '正在做', others.filter((t) => t.status === 'doing')); add('left', '之前排的', others.filter((t) => t.status !== 'doing'));
    return G;
  }
  if (key === 'waiting') { const by = new Map(); for (const t of list) { const n = personName(t.assignee); by.set(n, [...(by.get(n) || []), t]); } for (const [n, l] of [...by].sort((a, b) => !a[0] - !b[0] || b[1].length - a[1].length)) add('who:' + n, n || '沒寫是誰', l); return G; }
  if (key === 'loose' || key === 'someday') { add(key, '', list); return G; }
  add('late', '過期', late, { tone: 'late' });
  const day = (t) => { const d = dayOf(t); return d && d < T ? T : d; };
  if (key === 'week') { for (let i = 0; i < 7; i++) { const d = addDays(T, i); add(d, i < 3 ? fmtRelDay(d) : `週${WEEK[toDate(d).getDay()]}`, rest.filter((t) => day(t) === d), { date: d, note: fmtDate(d, { week: i < 3 }).replace('・', ' ') }); } return G; }
  add('today', '今天', rest.filter((t) => day(t) === T), { date: T }); add('week', '接下來 7 天', rest.filter((t) => day(t) > T && day(t) <= week)); add('later', '之後', rest.filter((t) => day(t) > week)); add('none', '沒有日期', rest.filter((t) => !day(t)), { date: null });
  return G;
}

// ---------- 說法 ----------
const spaced = (a, b) => (/\d$/.test(a) && b[0] !== ' ' ? `${a} ${b}` : a + b);                         // 2027/1/4 到期
export function dueText(t, now = new Date()) {
  const T = ymd(now);
  if (t.due) {
    const n = diffDays(T, t.due), at = t.dueTime ? ' ' + t.dueTime : '';
    if (!isOpen(t)) return { text: spaced(fmtRelDay(t.due), '到期') };
    if (n < 0) return { text: n === -1 ? '昨天到期' : n === -2 ? '前天到期' : n > -31 ? `${-n} 天前到期` : `${fmtShort(t.due)} 到期`, tone: 'late' };
    if (n === 0) return at ? { text: hm(now) > t.dueTime ? `今天${at} 到期` : `今天${at} 前`, tone: hm(now) > t.dueTime ? 'late' : 'now' } : { text: '今天到期', tone: 'now' };
    return { text: spaced(fmtRelDay(t.due), at ? at + ' 前' : '到期'), tone: n === 1 ? 'soon' : '' };
  }
  const d = plannedDay(t) || t.start; if (!d) return null;
  return d === T ? { text: '今天做', quiet: true } : d < T ? { text: `原本排${fmtRelDay(d)}`, quiet: true } : { text: spaced(fmtRelDay(d), '做') };
}
export function planText(t) { if (!t.plannedAt) return ''; const d = dateOf(t.plannedAt); return `${d === today() ? '' : fmtRelDay(d) + ' '}${timeOf(t.plannedAt)}${t.estimate ? '–' + timeOf(addMinutes(t.plannedAt, t.estimate)) : ' 開始'}`; }
export const shortMin = (m) => (m < 60 ? `${Math.round(m)} 分` : m % 60 ? `${Math.floor(m / 60)} 小時 ${Math.round(m % 60)} 分` : `${m / 60} 小時`);
export const repeatText = (r) => { try { return describe(r); } catch { return '重複'; } };
// 標題下面那行：最多四樣，先講最要緊的
export function metaOf(t, { list = '', kids, group } = {}) {
  const out = [], due = dueText(t), p = t.projectId && list !== 'p:' + t.projectId ? store.get(t.projectId) : null, pr = progressOf(t, kids), wait = blockersOf(t);
  if (t.plannedAt && isOpen(t)) out.push({ k: 'plan', icon: 'clock', text: planText(t) });
  if (due && !(due.quiet && (t.plannedAt || group === 'today' || group === t.start)) && !(group === 'today' && due.text === '今天到期')) out.push({ k: 'due', text: due.text, tone: due.tone });
  if (isWaiting(t)) out.push({ k: 'who', icon: 'hourglass', text: t.assignee ? `等${personName(t.assignee)}` : '等別人' });
  if (wait.length) out.push({ k: 'block', icon: 'lock-simple', text: `先做完「${titleOf(wait[0])}」${wait.length > 1 ? `等 ${wait.length} 件` : ''}` });
  if (p && !p.deletedAt) out.push({ k: 'project', dot: p.color || 'var(--caramel)', text: titleOf(p) });
  if (t.parentId && store.get(t.parentId)) out.push({ k: 'parent', icon: 'arrow-bend-down-right', text: titleOf(store.get(t.parentId)) });
  if (pr.total) out.push({ k: 'steps', icon: 'list-checks', text: `${pr.done}/${pr.total}` });
  if (t.estimate && !t.plannedAt) out.push({ k: 'est', text: shortMin(t.estimate) });
  if (t.repeat) out.push({ k: 'repeat', icon: 'repeat', text: repeatText(t.repeat) });
  for (const g of (t.tags || []).filter((x) => list !== 't:' + x).slice(0, 2)) out.push({ k: 'tag:' + g, text: '#' + g });
  return out;
}
export function sumText(list) { const m = list.reduce((n, t) => n + (t.estimate || 0), 0), k = list.filter((t) => !t.estimate).length; return list.length ? `${list.length} 件${m ? `・${k ? '至少' : '大約'} ${shortMin(m)}` : ''}` : ''; }

// ---------- 改 ----------
const name = (ids) => { const t = store.peek(ids[0]); return ids.length === 1 ? `「${(t?.title || '沒有標題').slice(0, 24)}」` : ` ${ids.length} 件`; };
export const patchAll = (ids, patch, label) => store.tx(label, () => { for (const id of ids) { const t = store.peek(id); if (t && !t.deletedAt) store.update(id, typeof patch === 'function' ? patch(t) : patch); } });
// 排到某一天：期限已經過了、或排得比期限晚，才動期限；還來得及的只改「打算哪天做」
export function dayPatch(t, date) {
  if (!date) return { due: null, dueTime: null, start: null, plannedAt: null };
  const at = t.plannedAt ? atISO(date, timeOf(t.plannedAt)) : null;
  if (t.due && (t.due < today() || date > t.due)) return { due: date, start: null, plannedAt: at, someday: false };
  return { start: t.due === date ? null : date, plannedAt: at, someday: false };
}
export const moveTo = (ids, date, label) => patchAll(ids, (t) => dayPatch(t, date), label || (date ? `改到${fmtRelDay(date)}` : '拿掉日期'));
export const finish = (ids, on = true) => store.tx(on ? `完成${name(ids)}` : `取消完成${name(ids)}`, () => { for (const id of ids) {
  setTaskDone(id, on); const t = store.peek(id);
  if (on && t?.repeat && t.steps?.length) store.update(id, { steps: t.steps.map((x) => ({ ...x, state: 'todo', at: null })) });   // 下一次從第一步開始
} });
export const dropTasks = (ids) => store.remove([...new Set(ids.flatMap((id) => [id, ...store.all('task').filter((t) => t.parentId === id).map((t) => t.id)]))], { label: `刪除${name(ids)}` });
export const setPriority = (ids, priority) => patchAll(ids, { priority }, `重要性改成${PRI[priority]}`);
export const addTags = (ids, tags) => patchAll(ids, (t) => ({ tags: [...new Set([...(t.tags || []), ...tags])] }), '加標籤');
// 換專案時看板位置要跟著換，不然會停在別的專案的欄位
export function setProject(ids, projectId) { const p = projectId && store.peek(projectId); return patchAll(ids, (t) => { if (t.projectId === (projectId || null)) return {}; const cols = p?.columns || [], c = (t.status === 'done' ? cols.find((x) => x.done) : t.status === 'doing' ? cols.find((x) => x.id === 'doing') : null) || cols[0]; return { projectId: projectId || null, columnId: p ? c?.id || null : null }; }, p ? `放進「${titleOf(p)}」` : '拿出專案'); }
export function setStatus(ids, status) { if (status === 'done') return finish(ids); return store.tx('改狀態', () => { for (const id of ids) { const t = store.peek(id); if (!t) continue; if (t.status === 'done') setTaskDone(id, false); store.update(id, { status, ...(status === 'cancelled' && { doneAt: null }), ...(status !== 'waiting' && t.status === 'waiting' && { waitingSince: null }), ...(status === 'waiting' && { waitingSince: nowISO() }) }); } }); }
export const nextOrder = () => live().reduce((n, t) => Math.max(n, t.order || 0), 0) + 1;
// 照拖曳的結果重排一組
export function reorder(ids) { return store.tx('調整順序', () => { ids.forEach((id, i) => { if (store.peek(id)?.order !== i + 1) store.update(id, { order: i + 1 }); }); }); }

// 從便利貼、筆記、收件箱做成一件待辦：標題、日期、負責人帶過來，兩邊互相連著
export function taskFrom(id, extra = {}) {
  const o = store.peek(id); if (!o) return null;
  const old = store.where('task', (t) => t.source?.id === id && !t.source.blockId && !t.deletedAt)[0]; if (old) return old;
  const first = titleOf(o) || String(o.content || '').split('\n')[0].slice(0, 80);
  return store.tx(`把「${first.slice(0, 20)}」變成待辦`, () => {
    const t = store.create('task', { title: first, note: o.kind === 'sticky' ? String(o.content || '').split('\n').slice(1).join('\n').trim() : '', due: o.due || null, start: o.start || null, assignee: o.assignee || null, priority: o.priority || 'normal', tags: o.tags || [], order: nextOrder(), source: { kind: o.kind, id }, ...extra });
    store.link(t.id, id, '來自'); if (o.kind === 'sticky' || (o.kind === 'note' && !o.taskId)) store.update(id, { taskId: t.id }, { keepTime: true }); return t;
  });
}
export const spentOf = (id) => Math.round(store.all('session').filter((s) => s.taskId === id).reduce((n, s) => n + (s.minutes || 0), 0)) || store.peek(id)?.spentMinutes || 0;
// 記一段實際花的時間：專注紀錄和待辦上的「已花」一起更新，智能估時看的就是這些
export function logTime(id, minutes, { startAt, type = 'track', note = '' } = {}) {
  const t = store.peek(id), m = Math.round(minutes); if (!t || m < 1) return null; const end = startAt ? addMinutes(startAt, m) : nowISO(), start = startAt || addMinutes(end, -m);
  return store.tx(`記下 ${m} 分鐘`, () => { store.create('session', { type, startAt: start, endAt: end, minutes: m, taskId: id, projectId: t.projectId || null, category: t.category || null, note }); store.update(id, { spentMinutes: (t.spentMinutes || 0) + m }); });
}
export { isLate, byUrgency, diffMinutes };
