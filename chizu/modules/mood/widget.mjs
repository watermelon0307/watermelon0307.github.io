import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today } from '../../core/time.mjs';
import { loadCSS, toast } from '../../core/ui.mjs';
import { addMood, allMoods } from './data.mjs';
import { Faces } from './faces.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);
export function Tap() {
  const last = allMoods().filter((o) => o.date === today()).at(-1), [id, setId] = useState(last?.id), o = id && store.get(id), live = o && !o.deletedAt ? o : null;
  return html`<div class="mo-wd"><p>${live ? html`今天記好了 <a class="cz-link" href="#/mood">想多說一點</a>` : '現在心情怎麼樣'}</p><${Faces} small value=${live?.value} onPick=${(v) => { if (live) store.update(id, { value: v }, { undo: false }); else { setId(addMood(v).id); toast('放進盒子了', { undo: true }); } }} /></div>`;
}
