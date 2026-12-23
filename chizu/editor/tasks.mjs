// 筆記裡的一行 ↔ 真的待辦：轉成待辦、勾選同步（surface.toggleCheck）、改字時待辦的名稱跟著改。
import { store } from '../core/store.mjs';
import { toast } from '../core/ui/overlay.mjs';
import { parseWhen } from '../nl/index.mjs';
import { nowISO, localTz } from '../core/time.mjs';
import * as M from './model.mjs';
import { isTextType } from './registry.mjs';
import { readableOf } from './inline.mjs';

const titleIn = (b) => readableOf(M.runsOf(b)).replace(/\s+/g, ' ').trim().slice(0, 200);
export function toTasks(s, ids) {
  const set = new Set(ids), note = s.opts.noteId && store.peek(s.opts.noteId);
  let n = 0, last;
  store.tx('轉成待辦', () => {
    const next = s.doc.map((b) => {
      if (!set.has(b.id) || b.taskId || !isTextType(b.type) || M.isBlank(b)) return b;
      const title = titleIn(b), when = whenIn(title);
      last = store.create('task', { title, status: b.checked ? 'done' : 'todo', ...(b.due || when ? { due: b.due || when } : {}), links: note ? [{ to: note.id, rel: '來自' }] : [], source: note ? { kind: 'note', id: note.id, blockId: b.id } : undefined }, { label: '轉成待辦' });
      n++;
      return M.patchBlock(M.turnBlock(b, 'checkbox', {}), { taskId: last.id, checked: !!b.checked });
    });
    if (n) s.apply(next, { ...(s.picked.peek() ? { pick: ids } : { sel: s.sel }), label: '轉成待辦' });
  });
  if (n) toast(n > 1 ? `已放進待辦，共 ${n} 件` : '已放進待辦', { icon: 'circle-check-big', action: n === 1 && s.opts.openObject ? { label: '看看', run: () => s.opts.openObject(last) } : undefined });
}
const whenIn = (text) => { try { return parseWhen(text, { now: nowISO(), tz: localTz() })?.date || null; } catch { return null; } };

// 這一行改了字，待辦的名稱也跟著改；名稱在別的地方改過就不動它
export function followTitles(s) {
  const known = new Map();
  let timer = 0;
  const sync = () => {
    for (const [id, task] of s.tasks.peek()) {
      const b = s.block(id), now = b && titleIn(b), was = known.get(task);
      if (!now) continue;
      if (was !== undefined && now !== was && store.peek(task)?.title === was) store.update(task, { title: now }, { label: '修改待辦名稱', undo: false });
      known.set(task, now);
    }
  };
  const off = s.tick.subscribe(() => { if (!s.tasks.peek().length) return; clearTimeout(timer); timer = setTimeout(sync, known.size ? 700 : 0); });
  sync();
  return () => { off(); clearTimeout(timer); sync(); };
}
