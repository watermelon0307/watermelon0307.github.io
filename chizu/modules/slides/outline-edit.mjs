// 整份簡報用大綱改：一次看到所有標題和重點，改完只動到有改的那幾張。
import { html, useState } from '../../core/lib.mjs';
import { sheet, Btn, toast } from '../../core/ui.mjs';
import { BlockEditor } from '../../editor/index.mjs';
import { deckOf, saveSlides } from './deck.mjs';
import { deckToBlocks, blocksToDeck } from './outline.mjs';
import { newSlide } from './model.mjs';

function Body({ id, close }) {
  const [blocks, set] = useState(() => deckToBlocks(deckOf(id).slides)), save = () => { const now = deckOf(id).slides, next = blocksToDeck(blocks, now), list = next.length ? next.flat() : [newSlide('cover')]; if (list.length !== now.length || list.some((s, i) => s !== now[i])) { saveSlides(id, list, { label: '改大綱' }); toast('已照大綱更新', { undo: true }); } close(); };
  return html`<div class="sl-ol-one"><${BlockEditor} blocks=${blocks} onChange=${set} toolbar="none" placeholder="小標題＝一張投影片，條列＝重點" label="大綱" /></div><footer class="sl-foot"><${Btn} kind="primary" size="l" block onClick=${save}>照這樣更新</${Btn}></footer>`;
}
export const editOutline = (id) => sheet(({ close }) => html`<${Body} id=${id} close=${close} />`, { title: '大綱', sub: '大標題是章節，小標題是一張投影片，條列是重點。圖片、版型和備註都會留著。', size: 'l' });
