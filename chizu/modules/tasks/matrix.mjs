// 四象限：重要在上、緊急在左。沒特別指定時，兩天內到期算緊急、重要性高算重要；拖到別格就照你放的。
import { html, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today, diffDays } from '../../core/time.mjs';
import { useSort, moveIn, toast } from '../../core/ui.mjs';
import * as L from './logic.mjs';
import { MiniRow, Cap } from './list.mjs';

const Q = [{ id: '11', name: '先做', sub: '重要又緊急', none: '沒有火燒眉毛的事。' }, { id: '10', name: '排時間', sub: '重要，不急', none: '真正重要的事常常在這裡。' }, { id: '01', name: '快速處理', sub: '緊急，沒那麼重要', none: '能交給別人的也放這裡。' }, { id: '00', name: '之後再說', sub: '不急也不重要', none: '' }];
export const quadOf = (t) => `${(t.matrix?.important ?? ['high', 'critical'].includes(t.priority)) ? 1 : 0}${(t.matrix?.urgent ?? (!!t.due && diffDays(today(), t.due) <= 2)) ? 1 : 0}`;
// 重要性跟著格子改，清單和四象限才不會講不一樣的話
export function putQuad(id, q) { const t = store.peek(id), important = q[0] === '1', high = ['high', 'critical'].includes(t.priority); return store.update(id, { matrix: { important, urgent: q[1] === '1' }, ...(important !== high && { priority: important ? 'high' : 'normal' }) }, { label: `放到「${Q.find((x) => x.id === q).name}」` }); }
export default function Matrix({ list, onOpen }) {
  const box = useRef(), sort = L.sorter(), all = L.tasksIn(list === 'done' ? 'all' : list).sort(sort), by = Object.fromEntries(Q.map((q) => [q.id, all.filter((t) => quadOf(t) === q.id)]));
  useSort(box, { skip: 'input,textarea,[data-nodrag]', onSort: ({ id, from, to, index }) => { if (from === to) { L.reorder(moveIn(by[from], id, index).map((t) => t.id)); return; } putQuad(id, to); toast(`放到「${Q.find((x) => x.id === to).name}」`, { undo: true }); } });
  return html`<div class="tk-mx" ref=${box}>${Q.map((q) => html`<section key=${q.id}><header><h2>${q.name}</h2><small>${q.sub}</small></header><div class="tk-drop" data-list=${q.id}><${Cap} items=${by[q.id]} n=${40}>${(t) => html`<${MiniRow} key=${t.id} t=${t} onOpen=${onOpen} move=${Q.filter((x) => x.id !== q.id).map((x) => ({ label: x.name, run: () => putQuad(t.id, x.id) }))} />`}</${Cap}>${!by[q.id].length && q.none && html`<p class="tk-none">${q.none}</p>`}</div></section>`)}</div>`;
}
