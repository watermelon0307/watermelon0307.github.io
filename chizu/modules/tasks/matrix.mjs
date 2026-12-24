// 四象限：重要在上、緊急在左。沒特別指定時，兩天內到期算緊急、重要性高算重要；拖到別格就照你放的。
import { html, useRef } from '../../core/lib.mjs';
import { useSort, moveIn, toast } from '../../core/ui.mjs';
import * as L from './logic.mjs';
import { QUADS, putQuad, quadOf } from './quad.mjs';
import { MiniRow, Cap } from './list.mjs';

export { quadOf, putQuad };
export default function Matrix({ list, onOpen }) {
  const box = useRef(), sort = L.sorter(), all = L.tasksIn(list === 'done' ? 'all' : list).sort(sort), by = Object.fromEntries(QUADS.map((q) => [q.id, all.filter((t) => quadOf(t) === q.id)]));
  useSort(box, { skip: 'input,textarea,[data-nodrag]', onSort: ({ id, from, to, index }) => { if (from === to) { L.reorder(moveIn(by[from], id, index).map((t) => t.id)); return; } putQuad(id, to); toast(`放到「${QUADS.find((x) => x.id === to).name}」`, { undo: true }); } });
  return html`<div class="tk-mx" ref=${box}>${QUADS.map((q) => html`<section key=${q.id}><header><h2>${q.name}</h2><small>${q.sub}</small></header><div class="tk-drop" data-list=${q.id}><${Cap} items=${by[q.id]} n=${40}>${(t) => html`<${MiniRow} key=${t.id} t=${t} onOpen=${onOpen} move=${QUADS.filter((x) => x.id !== q.id).map((x) => ({ label: x.name, run: () => putQuad(t.id, x.id) }))} />`}</${Cap}>${!by[q.id].length && q.none && html`<p class="tk-none">${q.none}</p>`}</div></section>`)}</div>`;
}
