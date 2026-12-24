// 頁面快照：所有頁面快照，或只看某一則筆記的。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Empty, IconBtn, Page, loadCSS, menu, toast, useMore } from '../../core/ui.mjs';
import { isSealed, nameOf } from '../notes/data.mjs';
import { snapsOf, sumOf, takePage } from './page-snaps.mjs';
import { snapMenu, snapWhen } from './snap.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 留一份，說留了什麼，給一顆「看」 */
export async function keepPage(id, label) {
  try { const s = await takePage(id, label), sum = sumOf(s); toast(`留好了${sum ? `，連同${sum}` : ''}`, { action: { label: '看', run: async () => (await import('../../core/router.mjs')).go('#/brain/snap/' + s.id) } }); return s; } catch (e) { toast(e.message || '沒有留成，再試一次', { tone: 'warn' }); return null; }
}
export function SnapRows({ list }) {
  const pane = usePane(), [n, mark] = useMore(list.length, 40);
  return html`<ul class="br-rows">${list.slice(0, n).map((s) => html`<li key=${s.id}><button type="button" onClick=${() => pane.go('#/brain/snap/' + s.id)}><span><b>${s.title}</b><small>${[snapWhen(s.at), sumOf(s) || '只有這一頁'].join('・')}</small></span></button><${IconBtn} n="dots-three" label=${`「${s.title}」更多`} onClick=${(e) => menu(e.currentTarget, snapMenu(s))} /></li>`)}${mark}</ul>`;
}
export default function Pages({ route }) {
  const pane = usePane(), note = route.query.note ? store.get(route.query.note) : null, list = snapsOf(note?.id), can = note && !note.deletedAt && !isSealed(note);
  return html`<${Page} class="br-page" title="頁面快照" sub=${note ? `「${nameOf(note)}」的快照` : ''} back=${() => pane.go(note ? '#/notes/' + note.id : '#/brain')} actions=${can && html`<${Btn} icon="camera" onClick=${() => keepPage(note.id)}>留一份</${Btn}>`}>
    ${list.length ? html`<${SnapRows} list=${list} />` : html`<${Empty} icon="camera" title="還沒有留過" text=${note ? '按「留一份」，這一頁和它連到的待辦、日程、附件會照現在的樣子留下來。' : '在筆記右上角的「更多」選「留一份快照」，那一頁和它連到的東西會照當時的樣子留下來。'} />`}
    ${note && html`<p class="br-dim br-all"><a href="#/brain/pages">看所有筆記的快照</a></p>`}</${Page}>`;
}
