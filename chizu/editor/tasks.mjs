// 筆記裡的一行 ↔ 真的待辦：轉成待辦、勾選同步（surface.toggleCheck）、改字時待辦的名稱和時間跟著改。
// 認得的說法和待辦裡「打一句話」一樣：「交設計稿 明天下午三點」→ 名稱「交設計稿」、明天 15:00。筆記那一行的字不動。
import { store } from '../core/store.mjs';
import { toast } from '../core/ui/overlay.mjs';
import { nowISO } from '../core/time.mjs';
import { parseLine } from '../modules/tasks/quick.mjs';
import * as M from './model.mjs';
import { isTextType } from './registry.mjs';
import { readableOf } from './inline.mjs';

const textIn = (b) => readableOf(M.runsOf(b)).replace(/\s+/g, ' ').trim().slice(0, 200);
const WHEN = ['due', 'dueTime', 'start', 'plannedAt'], when = (x) => WHEN.map((k) => x?.[k] || '').join(' ');
const read = (text) => { try { const p = parseLine(text); return { title: p.title || text, data: p.data }; } catch { return { title: text, data: {} }; } };
export function toTasks(s, ids) {
  const set = new Set(ids), note = s.opts.noteId && store.peek(s.opts.noteId);
  let n = 0, last, order = store.all('task').reduce((m, t) => Math.max(m, t.order || 0), 0);
  store.tx('轉成待辦', () => {
    const next = s.doc.map((b) => {
      if (!set.has(b.id) || b.taskId || !isTextType(b.type) || M.isBlank(b)) return b;
      const { title, data } = read(textIn(b));
      last = store.create('task', { ...data, title, order: ++order, ...(b.checked && { status: 'done', doneAt: nowISO() }), ...(b.due && b.due !== data.due && { due: b.due, dueTime: null, start: null, plannedAt: null }), links: note ? [{ to: note.id, rel: '來自' }] : [], source: note ? { kind: 'note', id: note.id, blockId: b.id } : undefined }, { label: '轉成待辦' });
      n++;
      return M.patchBlock(M.turnBlock(b, 'checkbox', {}), { taskId: last.id, checked: !!b.checked });
    });
    if (n) s.apply(next, { ...(s.picked.peek() ? { pick: ids } : { sel: s.sel }), label: '轉成待辦' });
  });
  if (n) toast(n > 1 ? `已放進待辦，共 ${n} 件` : '已放進待辦', { icon: 'circle-check-big', action: n === 1 && s.opts.openObject ? { label: '看看', run: () => s.opts.openObject(last) } : undefined });
}

// 這一行改了字，待辦的名稱和時間也跟著改；在別的地方改過的就不動它
export function followTitles(s) {
  const known = new Map();
  let timer = 0;
  const sync = () => {
    for (const [id, task] of s.tasks.peek()) {
      const b = s.block(id), text = b && textIn(b), was = known.get(task);
      if (!text || was?.text === text) continue;
      const now = { text, ...read(text) }, t = was && store.peek(task), patch = {};
      if (t && now.title !== was.title && t.title === was.title) patch.title = now.title;
      if (t && when(now.data).trim() && when(now.data) !== when(was.data) && when(t) === when(was.data)) for (const k of WHEN) patch[k] = now.data[k] || null;
      if (Object.keys(patch).length) store.update(task, patch, { label: '修改待辦', undo: false });
      known.set(task, now);
    }
  };
  const off = s.tick.subscribe(() => { if (!s.tasks.peek().length) return; clearTimeout(timer); timer = setTimeout(sync, known.size ? 700 : 0); });
  sync();
  return () => { off(); clearTimeout(timer); sync(); };
}
