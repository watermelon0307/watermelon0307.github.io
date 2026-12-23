// 一塊（或選起來的好幾塊）能做的事：把手點一下、⌘/、觸控工具列的「⋯」都開這一個選單。
import { menu, toast, popover } from '../core/ui/overlay.mjs';
import { html } from '../core/lib.mjs';
import { cx, copyText, isTouch } from '../core/ui/hooks.mjs';
import { store } from '../core/store.mjs';
import { openObject } from '../core/ui/object.mjs';
import { whole } from './model.mjs';
import { plainOf } from './inline.mjs';
import { TYPES, COLORS, typeOf } from './types.mjs';
import { askItems } from './ai.mjs';

const key = (k) => (isTouch.peek() ? undefined : k);
export async function copyBlocks(ed, ids) {
  const set = new Set(whole(ed.blocks, ids)), d = ed.pack(ed.blocks.filter((b) => set.has(b.id)));
  try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([d.html], { type: 'text/html' }), 'text/plain': new Blob([d.text], { type: 'text/plain' }) })]); } catch { await copyText(d.text); }
  toast('已複製', { icon: 'check' });
}
function colors(ed, ids, anchor) {
  const b = ed.get(ids[0]), set = (k, v) => ed.together(() => ids.forEach((id) => ed.update(id, { [k]: v || undefined }, { label: '改顏色' })));
  popover(anchor, ({ close }) => html`<div class="ed-cp"><h6>文字</h6><div>${[['', '原本的顏色'], ...COLORS].map(([v, l]) => html`<button type="button" key=${l} class=${cx('is-t', v && 'c-' + v, (b.color || '') === v && 'is-on')} aria-label=${l} title=${l} onClick=${() => { set('color', v); close(); }}>字</button>`)}</div><h6>底色</h6><div>${[['', '沒有底色'], ...COLORS].map(([v, l]) => html`<button type="button" key=${l} class=${cx('is-b', v && 'c-' + v, (b.bg || '') === v && 'is-on')} aria-label=${l} title=${l} onClick=${() => { set('bg', v); close(); }}>字</button>`)}</div></div>`, { width: 268 });
}
// 勾選的一行 → 真的待辦（會出現在待辦、日程裡），兩邊一起勾
export function toTask(ed, ids) {
  const list = ids.map((id) => ed.get(id)).filter((b) => b?.type === 'checkbox' && !b.taskId && plainOf(b.content).trim()); if (!list.length) return;
  const noteId = ed.top.props.noteId; store.tx(`變成 ${list.length} 個待辦`, () => ed.together(() => list.forEach((b) => { const t = store.create('task', { title: plainOf(b.content).trim(), status: b.checked ? 'done' : 'todo', due: b.due || null, ...(noteId ? { links: [{ to: noteId, rel: '來源' }] } : {}) }); ed.update(b.id, { taskId: t.id, due: undefined }); })));
  toast(list.length > 1 ? `已加進待辦：${list.length} 項` : '已加進待辦', { icon: 'list-checks' });
}
export function blockMenu(ed, id, anchor) {
  const p = ed.picked.peek(), ids = p.has(id) ? ed.order(p) : [id], b = ed.get(id); if (!b) return; if (!p.has(id)) ed.pick([id]);
  const at = anchor || ed.wrap.querySelector(`[data-id="${id}"]`), many = ids.length > 1, list = ids.map((x) => ed.get(x)), text = list.every((x) => typeOf(x).turn), t = typeOf(b), note = ed.top.props.noteId, todo = list.filter((x) => x.type === 'checkbox' && !x.taskId), task = !many && b.taskId && store.get(b.taskId);
  return menu(at, [
    { label: '請芝芝', icon: 'sparkles', sub: askItems(ed, ids) },
    text && { label: '換成', icon: 'repeat', sub: TYPES.filter((x) => x.turn).map((x) => ({ label: x.name, icon: x.icon, checked: !many && t === x, run: () => ed.turn(x.type, x.fields, ids) })) },
    text && { label: '顏色', icon: 'palette', run: () => colors(ed, ids, at) },
    text && !many && { label: '對齊', icon: 'align-center', sub: [['', '靠左', 'align-left'], ['center', '置中', 'align-center'], ['right', '靠右', 'align-right']].map(([v, label, icon]) => ({ label, icon, checked: (b.align || '') === v, run: () => ed.update(id, { align: v || undefined }) })) },
    todo.length > 0 && { label: '加進待辦', icon: 'list-checks', run: () => toTask(ed, ids) }, task && { label: '打開這個待辦', icon: 'list-checks', run: () => openObject(task) }, task && { label: '和待辦分開', icon: 'unlink', run: () => ed.update(id, { taskId: undefined, due: task.due || undefined }) },
    '-',
    { label: '複製', icon: 'copy', keys: key('mod+c'), run: () => copyBlocks(ed, ids) }, { label: '再做一份', icon: 'copy-plus', keys: key('mod+d'), run: () => ed.dupe(ids) },
    { label: '往上搬', icon: 'arrow-up', keys: key('mod+shift+↑'), run: () => ed.nudge(-1, null, ids) }, { label: '往下搬', icon: 'arrow-down', keys: key('mod+shift+↓'), run: () => ed.nudge(1, null, ids) },
    !many && note && { label: '複製這一段的連結', icon: 'link-2', run: async () => { const o = store.peek(note); if (await copyText(`[[${o?.title || ''}#^${id}]]`)) toast('已複製，貼到別的筆記就能連回這一段', { icon: 'check' }); } },
    !many && { label: '在這一篇引用這一段', icon: 'corner-down-right', run: async () => { if (await copyText(`((${id}))`)) toast('已複製引用，貼在這一篇的任何地方', { icon: 'check' }); } },
    { label: list.every((x) => x.locked) ? '解鎖' : '鎖起來', icon: list.every((x) => x.locked) ? 'lock-open' : 'lock', run: () => { const on = !list.every((x) => x.locked); ed.together(() => ids.forEach((x) => ed.update(x, { locked: on || undefined }, { label: on ? '鎖起來' : '解鎖' }))); } },
    '-', { label: many ? `刪除 ${ids.length} 塊` : '刪除', icon: 'trash-2', danger: true, keys: key('Delete'), run: () => ed.remove(ids) }
  ], { title: many ? `選了 ${ids.length} 塊` : t.name, width: 248 });
}
export const askMenu = (e, ed) => menu(e, askItems(ed, ed.targets()), { title: '請芝芝', width: 248 });
