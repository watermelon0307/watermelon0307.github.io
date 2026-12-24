// 專案的資料邏輯：任務在哪一欄、做到哪裡、誰需要注意。畫面、工具、小工具都用這一份，數字才會一樣。
import { store } from '../../core/store.mjs';
import { titleOf, kinds } from '../../core/registry.mjs';
import { setTaskDone, isTaskOpen } from '../../core/agenda.mjs';
import { has, foldText, same as alike } from '../../core/find.mjs';
import { today, addDays, diffDays, nowISO, dateOf, fmtShort } from '../../core/time.mjs';

export const DEFAULT_COLUMNS = [{ id: 'todo', name: '待處理', color: 'cocoa' }, { id: 'doing', name: '進行中', color: 'cheese' }, { id: 'done', name: '已完成', color: 'matcha', done: true }];
export const STATES = [{ id: 'active', name: '進行中' }, { id: 'paused', name: '先擱著' }, { id: 'done', name: '做完了' }];
export const columnsOf = (p) => (p?.columns?.length ? p.columns : DEFAULT_COLUMNS);
export const projectOf = (id) => { const p = id && store.get(id); return p?.kind === 'project' && !p.deletedAt ? p : null; };
const byOrder = (a, b) => (a.order || 0) - (b.order || 0) || (a.createdAt < b.createdAt ? -1 : 1), personOf = (v) => (store.peek(v) ? titleOf(store.peek(v)) : v || '');

// ---------- 欄和狀態 ----------
/** 這一欄代表哪種狀態：算完成的就是完成；第一欄還沒開始；名字像「等回覆」的是在等別人；其他都是進行中 */
export function statusOfColumn(cols, c) { return !c ? 'todo' : c.done ? 'done' : c.status || (/等|待回|暫停|擱/.test(c.name) ? 'waiting' : cols.find((x) => !x.done)?.id === c.id ? 'todo' : 'doing'); }
/** 任務現在在哪一欄。在別的地方改過狀態（例如待辦頁打勾）時，跟著狀態走 */
export function columnOf(cols, t) {
  const own = cols.find((c) => c.id === t.columnId), fits = (c) => statusOfColumn(cols, c) === t.status; if (own && fits(own)) return own;
  return cols.find(fits) || (t.status === 'done' ? cols.at(-1) : own && !own.done ? own : cols.find((c) => !c.done) || cols[0]);
}
export function setColumn(id, columnId, { label, ...opts } = {}) {
  const t = store.peek(id), cols = columnsOf(store.peek(t?.projectId)), c = cols.find((x) => x.id === columnId); if (!t || !c) return null; const status = statusOfColumn(cols, c);
  return store.tx(label || `移到「${c.name}」`, () => {
    if (status === 'done' && t.status !== 'done') setTaskDone(id, true); if (status !== 'done' && t.status === 'done') setTaskDone(id, false);
    const now = store.peek(id), again = status === 'done' && now.status !== 'done', to = again ? cols[0].id : columnId;          // 會重複的任務做完就排到下一次，回到第一欄
    if (status !== 'done' && now.status !== status) store.update(id, { status }); if (now.columnId !== to) store.update(id, { columnId: to, columnAt: nowISO() });
  }, opts);
}
/** 換掉整組欄。拿掉的欄裡的任務搬到 to 指定的欄（不指定就搬到旁邊），哪一欄算完成改了，任務也跟著改 */
export function setColumns(id, list, { label = '修改欄位', to = {}, ...opts } = {}) {
  const p = store.peek(id), old = columnsOf(p); if (!list?.length) return null; let next = list.map((c) => ({ ...old.find((x) => x.id === c.id), ...c }));
  if (!next.some((c) => c.done)) next = next.map((c, i) => (i === next.length - 1 ? { ...c, done: true } : c));
  const was = tasksOf(id).map((t) => [t.id, columnOf(old, t).id]), side = (cid) => next[Math.min(Math.max(0, old.findIndex((c) => c.id === cid) - 1), next.length - 1)].id;
  return store.tx(label, () => { store.update(id, { columns: next }); for (const [tid, cid] of was) { const keep = next.some((c) => c.id === cid) ? cid : to[cid] || side(cid); const t = store.peek(tid), c = next.find((x) => x.id === keep); if (columnOf(next, t).id !== keep || statusOfColumn(next, c) !== t.status) setColumn(tid, keep); } }, opts);
}

// ---------- 任務與數字 ----------
export const tasksOf = (id) => store.all('task', { archived: false }).filter((t) => t.projectId === id && t.status !== 'cancelled').sort(byOrder);
export function tasksByProject() { const m = new Map(); for (const t of store.all('task', { archived: false })) if (t.projectId && t.status !== 'cancelled') { if (!m.has(t.projectId)) m.set(t.projectId, []); m.get(t.projectId).push(t); } return m; }
const waitsFor = (t) => (t.blockedBy || []).map((x) => store.peek(x)).find((x) => x && !x.deletedAt && isTaskOpen(x));
/** 卡住的事：在等別人，或該開始了但前面的還沒做完 */
export function stuckOf(open, T = today()) {
  const out = []; for (const t of open) { if (t.status === 'waiting') out.push({ task: t, why: t.assignee ? `在等${personOf(t.assignee)}` : '在等別人' }); else { const b = waitsFor(t); if (b && ((t.start && t.start <= T) || (t.due && t.due <= addDays(T, 3)))) out.push({ task: t, why: `要先做完「${titleOf(b)}」` }); } } return out;
}
export function statsOf(p, list = tasksOf(p.id), T = today()) {
  const open = list.filter(isTaskOpen), total = list.length, done = total - open.length, start = p.start || dateOf(p.createdAt), late = open.filter((t) => t.due && t.due < T).sort((a, b) => (a.due < b.due ? -1 : 1));
  const next = open.filter((t) => t.due && t.due >= T).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : (b.milestone ? 1 : 0) - (a.milestone ? 1 : 0)))[0] || null, last = list.reduce((d, t) => (t.updatedAt > d ? t.updatedAt : d), p.updatedAt || p.createdAt);
  return { total, done, open: open.length, percent: total ? done / total : 0, late, stuck: stuckOf(open, T), next, start, left: p.due ? diffDays(T, p.due) : null, elapsed: p.due ? Math.max(0, Math.min(1, diffDays(start, T) / Math.max(1, diffDays(start, p.due)))) : null, last, quiet: diffDays(dateOf(last), T) };
}
/** 這個專案現在要不要看一下。rank 越小越急 */
export function healthOf(p, s) {
  if (p.status === 'done') return { level: 'ok', icon: 'check-circle', text: '做完了', rank: 9 }; if (p.status === 'paused') return { level: 'quiet', icon: 'clock', text: '先擱著', rank: 8 };
  if (s.total && !s.open) return { level: 'ok', icon: 'check-circle', text: '任務都做完了', rank: 5 }; if (s.left !== null && s.left < 0) return { level: 'bad', icon: 'warning', text: `期限過了 ${-s.left} 天`, rank: 0 };
  if (!s.total) return { level: 'quiet', icon: 'plus', text: '還沒有任務', rank: 6 };
  if (s.late.length) return { level: 'bad', icon: 'warning', text: `${s.late.length} 件過期`, rank: 1 };
  if (s.stuck.length) return { level: 'warn', icon: 'lock-simple', text: s.stuck.length === 1 ? s.stuck[0].why : `${s.stuck.length} 件卡住`, rank: 2 };
  if (s.elapsed !== null && s.total > 2 && s.elapsed > 0.2 && s.elapsed - s.percent > 0.25) return { level: 'warn', icon: 'hourglass', text: '進度落後', rank: 3 };
  if (s.left !== null && s.left <= 3) return { level: 'warn', icon: 'clock', text: s.left ? `剩 ${s.left} 天` : '今天到期', rank: 3 };
  if (s.quiet >= 14) return { level: 'warn', icon: 'moon', text: `${s.quiet} 天沒動了`, rank: 4 };
  return { level: 'ok', icon: 'check-circle', text: '順利', rank: 7 };
}
export const needsLook = (h) => h.rank <= 4;
export const leftText = (left) => (left === null ? '' : left < 0 ? `過期 ${-left} 天` : left === 0 ? '今天到期' : `還有 ${left} 天`);

// ---------- 分析 ----------
export const doneDay = (t) => (t.doneAt ? dateOf(t.doneAt) : t.status === 'done' ? dateOf(t.updatedAt) : null);
/** 每天的總件數和做完的件數，畫進度線用；天數多時每週取一點 */
export function burnUp(p, list, T = today()) {
  if (!list.length) return []; const first = list.reduce((d, t) => { const c = [dateOf(t.createdAt), doneDay(t)].filter(Boolean).sort()[0]; return c < d ? c : d; }, p.start && p.start < T ? p.start : T), days = diffDays(first, T), step = days > 90 ? 7 : 1, out = [];
  const born = (t) => [dateOf(t.createdAt), doneDay(t)].filter(Boolean).sort()[0]; for (let i = days; i >= 0; i -= step) { const d = addDays(T, -i); out.push({ date: d, 做完: list.filter((t) => doneDay(t) && doneDay(t) <= d).length, 全部: list.filter((t) => born(t) <= d).length }); if (i && i < step) i = step; }
  return out;
}
/** 照最近四週的速度，剩下的什麼時候做完。做完不到兩件時不猜 */
export function paceOf(p, list, T = today()) {
  const from = addDays(T, -28), start = p.start || dateOf(p.createdAt), days = Math.max(7, Math.min(28, diffDays(start, T) || 1)), recent = list.filter((t) => doneDay(t) && doneDay(t) > from).length, open = list.filter(isTaskOpen).length;
  if (recent < 2 || !open) return { recent, open, date: null }; const need = Math.ceil(open / (recent / days)); return { recent, open, perWeek: (recent / days) * 7, date: addDays(T, need), late: p.due ? diffDays(p.due, addDays(T, need)) : null };
}
export const stayDays = (t, T = today()) => Math.max(0, diffDays(dateOf(t.columnAt || t.createdAt), T));
/** 哪一欄塞最多、哪幾件停最久 */
export function flowOf(p, list, T = today()) { const cols = columnsOf(p), open = list.filter(isTaskOpen), rows = cols.filter((c) => !c.done).map((c) => { const l = open.filter((t) => columnOf(cols, t).id === c.id); return { id: c.id, name: c.name, color: c.color, limit: c.limit || null, count: l.length }; }); return { rows, longest: open.filter((t) => columnOf(cols, t).id !== cols[0].id).map((t) => ({ task: t, column: columnOf(cols, t), days: stayDays(t, T) })).filter((x) => x.days > 2).sort((a, b) => b.days - a.days).slice(0, 5) }; }
/** 工時：這個專案的專注紀錄（掛在專案或任務上的都算） */
export function hoursOf(p, list) {
  const ids = new Set(list.map((t) => t.id)), sessions = store.all('session').filter((s) => s.projectId === p.id || ids.has(s.taskId)), by = new Map(); for (const s of sessions) if (s.taskId) by.set(s.taskId, (by.get(s.taskId) || 0) + (s.minutes || 0));
  const spent = (t) => by.get(t.id) || t.spentMinutes || 0, minutes = Math.round(sessions.reduce((n, s) => n + (s.minutes || 0), 0)) || list.reduce((n, t) => n + (t.spentMinutes || 0), 0);
  return { sessions, minutes, spent, both: list.filter((t) => t.estimate && spent(t)).map((t) => ({ id: t.id, title: titleOf(t), estimate: t.estimate, spent: Math.round(spent(t)), done: t.status === 'done' })), left: list.filter(isTaskOpen).reduce((n, t) => n + Math.max(0, (t.estimate || 0) - spent(t)), 0) };
}
/** 紀錄：從資料本身整理出來，不另外存一份 */
export function logOf(p, list = tasksOf(p.id)) {
  const out = [{ at: p.createdAt, icon: 'kanban', text: '建立專案' }], cols = columnsOf(p), add = (at, icon, text, id) => at && out.push({ at, icon, text, id });
  for (const t of list) { const name = titleOf(t); add(t.createdAt, 'plus', `新增「${name}」`, t.id); if (t.doneAt && t.status === 'done') add(t.doneAt, t.milestone ? 'flag' : 'check', t.milestone ? `到達「${name}」` : `完成「${name}」`, t.id); else if (t.columnAt) add(t.columnAt, 'arrow-right', `「${name}」移到${columnOf(cols, t).name}`, t.id); for (const d of t.doneLog || []) add(d.at, 'check', `完成「${name}」`, t.id); for (const c of t.comments || []) add(c.at, 'chat-circle', `在「${name}」留言：${c.text.slice(0, 60)}`, t.id); }
  for (const s of hoursOf(p, list).sessions) add(s.endAt || s.startAt, 'timer', `花了 ${s.minutes} 分鐘${store.peek(s.taskId) ? `在「${titleOf(store.peek(s.taskId))}」` : ''}`, s.taskId); for (const n of notesOf(p.id)) add(n.createdAt, 'note', `寫了「${titleOf(n)}」`, n.id);
  return out.sort((a, b) => (a.at < b.at ? 1 : -1));
}
/** 屬於這個專案的牆、畫布、簡報、表格……（筆記、待辦、附件另外列） */
const MADE = ['wall', 'canvas', 'board', 'slides', 'sheet', 'form', 'meeting', 'research', 'manuscript', 'story', 'shots', 'site', 'dashboard'];
export const madeOf = (id) => { const ids = new Set(store.linksOf(id).map((l) => l.id)); return MADE.filter((k) => kinds.has(k)).flatMap((k) => store.all(k, { archived: false })).filter((o) => o.projectId === id || ids.has(o.id)).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)); };
export const madeKinds = () => MADE.filter((k) => kinds.has(k));
export const notesOf = (id) => { const ids = new Set(store.linksOf(id).map((l) => l.id)); return store.all('note', { archived: false }).filter((n) => ids.has(n.id) || n.projectId === id).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)); };
export const milestonesOf = (list) => list.filter((t) => t.milestone).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
export const shortDay = (d) => (d ? fmtShort(d) : '');
/** 還在進行的專案，期限近的在前 */
export const activeProjects = () => store.all('project', { archived: false }).filter((p) => !['paused', 'done'].includes(p.status)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || titleOf(a).localeCompare(titleOf(b), 'zh-Hant'));
/** 用名字或編號找專案；找不到或太像時丟出看得懂的說明 */
export function findProject(q, { quiet } = {}) {
  const s = String(q || '').trim(), byId = s && store.peek(s); if (byId?.kind === 'project' && !byId.deletedAt) return byId; const low = s.replace(/(?:這個|这个)?(?:專案|专案)$/, ''), all = store.all('project', { archived: false }), same = all.filter((p) => alike(titleOf(p), low)), like = low ? all.filter((p) => has(titleOf(p), low) || (titleOf(p).length > 1 && foldText(low).includes(foldText(titleOf(p))))) : [];
  const l = same.length ? same : like; if (l.length === 1) return l[0]; if (quiet) return l[0] || null; if (!l.length) throw new Error(s ? `找不到「${s}」這個專案` : '是哪一個專案？'); throw new Error(`有 ${l.length} 個很像：${l.slice(0, 4).map((p) => `「${titleOf(p)}」`).join('、')}，說完整一點`);
}
