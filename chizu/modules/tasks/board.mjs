// 看板：用共用的視圖畫，照狀態分欄。欄位、分組、要顯示什麼改了會記住。
import { html, useMemo } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { addDays, today, dateOf } from '../../core/time.mjs';
import { DataView, kindSource, defaultView } from '../../views/index.mjs';
import * as L from './logic.mjs';
import { defaultsFor, saveTasks } from './add.mjs';

export default function Board({ list, onOpen }) {
  const key = list === 'done' ? 'all' : list, since = addDays(today(), -7), open = new Set(L.tasksIn(key).map((t) => t.id)), info = L.listInfo(key);
  // 做完的留一週，不然「完成」那欄永遠是空的
  const recent = (t) => t.status === 'done' && t.doneAt && dateOf(t.doneAt) >= since && (key === 'all' || key === 'week' || (key === 'today' && dateOf(t.doneAt) === today()) || (info?.project && t.projectId === info.project) || (info?.tag && t.tags?.includes(info.tag)));
  const source = kindSource('task', { filter: (t) => !t.parentId && (open.has(t.id) || recent(t)), create: (patch) => ({ ...defaultsFor(key), ...patch }) }), base = useMemo(() => defaultView(source, 'board', { id: 'tasks-board', group: 'status', show: ['due', 'projectId', 'assignee'].filter((f) => source.field(f)) }), []), view = { ...base, ...settings.get('tasks.board', null) };
  return html`<${DataView} source=${source} view=${view} onView=${(patch) => settings.set('tasks.board', { ...settings.peek('tasks.board', null), ...patch })} onOpen=${(o) => onOpen(o?.id || o)} />`;
}
