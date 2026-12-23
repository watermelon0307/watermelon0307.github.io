// 便利貼：一張有顏色的小紙，寫兩三句。可以排期限，也能貼到便利貼牆。
import { html, useRef } from '../../../core/lib.mjs';
import { ColorDots, Btn } from '../../../core/ui.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { modules } from '../../../core/registry.mjs';
import { go } from '../../../core/router.mjs';
import { PlanChip } from '../ai/plan.mjs';
import { createNote, nameOf, wordsOf } from '../data.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { Text } from './kit.mjs';

export const PAPERS = [['#FFD66B', '黃'], ['#FFB3A7', '粉'], ['#FFC38A', '橘'], ['#B9DDA0', '綠'], ['#A9D3EE', '藍'], ['#CDBBEA', '紫'], ['#E5E0D8', '灰']];
// 牆還沒開張之前不放「貼到牆上」，免得按了到一個空的地方
const wallReady = () => !!modules.get('sticky')?.kinds?.length;
export default function Sticky({ note, save, apiRef, readOnly }) {
  const color = note.color || PAPERS[0][0], n = (note.blocks || []).reduce((s, b) => s + (b.content || '').length, 0), wall = store.where?.('sticky', (o) => o.noteId === note.id)?.[0], own = useRef(null);
  const another = async () => { const x = await createNote({ type: 'sticky', color, folderId: note.folderId, tags: note.tags, blocks: [newBlock('paragraph')] }, { open: true }); go('#/notes/' + x.id); };
  const post = () => { const o = wall || store.create('sticky', { title: nameOf(note), content: wordsOf(note), color, noteId: note.id, taskId: note.taskId || null, links: [{ to: note.id, rel: '便利貼' }] }); go('#/sticky?at=' + o.id); };
  return html`<div class="ntty-st"><div class=${'ntty-paper' + (n < 40 ? ' is-big' : n < 120 ? ' is-mid' : '')} style=${{ '--p': color }} ref=${own} onClick=${(e) => { if (e.target === e.currentTarget) apiRef.current?.focus(undefined, 'end'); }}>
      <${Text} note=${note} blocks=${note.blocks} apiRef=${apiRef} readOnly=${readOnly} toolbar="none" autoFocus=${!n} placeholder="寫一句就好" onChange=${(blocks, i) => save({ blocks }, i)} /></div>
    ${!readOnly && html`<div class="ntty-st-b"><${ColorDots} value=${color} colors=${PAPERS} custom=${false} label="紙的顏色" onChange=${(c) => { save({ color: c }, { label: '換顏色' }); settings.set('notes.type.sticky', c); }} />
      <div>${store.has(note.id) && html`<${PlanChip} id=${note.id} />`}${wallReady() && html`<${Btn} size="s" kind="plain" icon="pin" onClick=${post}>${wall ? '在牆上看' : '貼到牆上'}</${Btn}>`}<${Btn} size="s" kind="plain" icon="plus" onClick=${another}>再寫一張</${Btn}></div></div>`}</div>`;
}
