// 專案各頁共用的小零件：進度條（上面的直線是照時間該到的位置）、狀況、動作選單。
import { html } from '../../core/lib.mjs';
import { Icon, toast, menu, cx } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { STATES, tasksOf } from './data.mjs';

export const Track = ({ s, label = '進度' }) => { const n = Math.round(s.percent * 100), mark = s.elapsed > 0 && s.elapsed < 1; return html`<span class="pj-track" role="progressbar" aria-label=${label} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${n} aria-valuetext=${`${n}%${mark ? `，時間過了 ${Math.round(s.elapsed * 100)}%` : ''}`} style=${{ '--p': s.percent, '--e': s.elapsed || 0 }}><i />${mark && html`<b title=${`時間過了 ${Math.round(s.elapsed * 100)}%`} />`}</span>`; };
export const Health = ({ h, class: c }) => html`<span class=${cx('pj-h', 'is-' + h.level, c)}><${Icon} n=${h.icon} /><span>${h.text}</span></span>`;

export function setState(p, status) { store.update(p.id, { status, doneAt: status === 'done' ? new Date().toISOString() : null }, { label: STATES.find((x) => x.id === status).name }); toast({ active: '回到進行中', paused: '先擱著了', done: '這個專案做完了' }[status], { undo: true }); }
export function archive(p, on = true) { store.update(p.id, { archived: on }, { label: on ? '封存專案' : '取消封存' }); toast(on ? `「${titleOf(p)}」封存了` : '放回來了', { undo: true }); }
/** 刪專案時，裡面的任務可以留在待辦 */
export function removeProject(p, withTasks, after) {
  const list = store.all('task').filter((t) => t.projectId === p.id); after?.();
  store.tx(`刪除專案「${titleOf(p)}」`, () => { if (withTasks) store.remove([p.id, ...list.map((t) => t.id)]); else { for (const t of list) store.update(t.id, { projectId: null, columnId: null }); store.remove([p.id]); } }); toast(`刪掉「${titleOf(p)}」了`, { undo: true });
}
export function stateItems(p, { after } = {}) {
  const n = tasksOf(p.id).length;
  return [{ label: '進行狀態', icon: 'circle-half', sub: STATES.map((s) => ({ label: s.name, checked: p.status === s.id, run: () => setState(p, s.id) })) }, { label: p.pinned ? '取消釘選' : '釘在最上面', icon: 'push-pin', run: () => store.update(p.id, { pinned: !p.pinned }, { label: '釘選' }) }, { label: p.archived ? '取消封存' : '封存', icon: 'archive', run: () => { archive(p, !p.archived); if (!p.archived) after?.(); } }, '-',
    n ? { label: '刪除專案', icon: 'trash', danger: true, sub: [{ label: `連 ${n} 件任務一起刪`, danger: true, run: () => removeProject(p, true, after) }, { label: '只刪專案，任務留在待辦', run: () => removeProject(p, false, after) }] } : { label: '刪除專案', icon: 'trash', danger: true, run: () => removeProject(p, true, after) }];
}
export const more = (e, items, title) => menu(e.currentTarget, items, { title });
