// 專案的任務清單：和待辦是同一份資料，只是「狀態」換成這個專案自己的欄。
import { store } from '../../core/store.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { kindSource, defaultView } from '../../views/index.mjs';
import { columnsOf, columnOf, setColumn, setColumns } from './data.mjs';
import { openTask } from './detail.mjs';

const memo = new Map(), SHOW = ['status', 'due', 'assignee', 'priority', 'estimate', 'tags'];
function fieldsOf(p) {
  const hit = memo.get(p.id); if (hit && hit.columns === p.columns && hit.own === p.taskFields) return hit.list; const cols = columnsOf(p);
  const list = [
    { id: 'status', name: '狀態', type: 'status', options: cols.map(({ id, name, color, done }) => ({ id, name, color, ...(done && { done: true }) })), read: (t) => columnOf(cols, t).id, apply: (t, v) => setColumn(t.id, v || cols[0].id) },
    { id: 'project', hidden: true }, { id: 'spentMinutes', read: (t) => t.spentMinutes || null }, { id: 'milestone', name: '里程碑', type: 'check', icon: 'flag' }, ...(p.taskFields || [])];
  memo.set(p.id, { columns: p.columns, own: p.taskFields, list }); return list;
}
export function projectSource(id) {
  const p = store.get(id); if (!p || p.deletedAt) return null;
  const s = kindSource('task', { key: 'project:' + id, filter: (t) => t.projectId === id && t.status !== 'cancelled', create: { projectId: id }, fields: fieldsOf(p), show: SHOW, onFields: (list) => store.update(id, { taskFields: list.filter((f) => f.id.startsWith('f_')) }, { label: '修改欄位' }), open: (t, how) => openTask(id, t.id, how) });
  if (!s.projectId) { const own = s.updateField; Object.assign(s, { projectId: id, optionable: (f) => f?.id === 'status', updateField: (fid, patch, o) => (fid === 'status' ? patch.options && setColumns(id, patch.options, o) : own(fid, patch, o)), again: () => projectSource(id) }); }
  s.name = titleOf(p); s.icon = iconOf(p); return s;
}
export const defaultViews = (source) => [defaultView(source, 'board', { id: 'v_board', show: ['due', 'priority', 'assignee', 'tags'] }), defaultView(source, 'list', { id: 'v_list' }), defaultView(source, 'gantt', { id: 'v_gantt' })];

// 每一欄最多放幾件是欄本身的設定，不管在哪個看板看都一樣，所以存在專案上
const byStatus = (v) => v.type === 'board' && v.group === 'status', limitsOf = (p) => Object.fromEntries(columnsOf(p).filter((c) => c.limit).map((c) => [c.id, c.limit]));
export const viewsOf = (p, source) => (p.views?.length ? p.views : defaultViews(source)).map((v) => (byStatus(v) ? { ...v, opts: { ...v.opts, limits: limitsOf(p) } } : v));
export function saveViews(id, list, opts) {
  const p = store.peek(id), now = JSON.stringify(limitsOf(p)), changed = list.find((v) => byStatus(v) && JSON.stringify(v.opts?.limits || {}) !== now), bare = list.map((v) => { if (!byStatus(v) || !v.opts?.limits) return v; const { limits, ...rest } = v.opts; return { ...v, opts: rest }; });
  if (changed) { const l = changed.opts?.limits || {}; store.update(id, { columns: columnsOf(p).map(({ limit, ...c }) => (l[c.id] ? { ...c, limit: l[c.id] } : c)) }, { label: '設定上限' }); }
  if (JSON.stringify(bare) !== JSON.stringify(p.views || [])) store.update(id, { views: bare }, opts);
}
