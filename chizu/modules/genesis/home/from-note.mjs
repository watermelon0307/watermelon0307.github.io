// 「從筆記開始」：挑要做成什麼，再帶著這則筆記去做。網址只帶筆記的編號，內容不離開這台裝置。
import { html, useState } from '../../../core/lib.mjs';
import { go } from '../../../core/router.mjs';
import { Btn, Icon, Input, List, Row, loadCSS, pickObject, sheet, toast } from '../../../core/ui.mjs';
import { nameOf } from '../../notes/data.mjs';
import { AS, bestFor, foundOf, openNote, readNote } from '../generate/from-note.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
function Choose({ read, close }) {
  const [own, setOwn] = useState(false), [say, setSay] = useState(''), send = () => say.trim() && close({ as: 'other', say: say.trim() });
  return html`<div class="ge-from"><${List}>${bestFor(read).map((x) => html`<${Row} key=${x.v} icon=${x.icon} title=${x.label} sub=${foundOf(read, x) || x.none} aria-expanded=${x.v === 'other' ? own : undefined} onClick=${() => (x.v === 'other' ? setOwn(!own) : close({ as: x.v }))} end=${html`<${Icon} n=${x.v === 'other' && own ? 'chevron-down' : 'chevron-right'} size=${18} />`} />`)}</${List}>
    ${own && html`<form onSubmit=${(e) => { e.preventDefault(); send(); }}><${Input} auto value=${say} onInput=${setSay} onEnter=${send} placeholder="例如：讀書進度，可以記頁數" aria-label="要做成什麼" /><${Btn} kind="primary" type="submit" disabled=${!say.trim()}>開始做</${Btn}></form>`}
    <p>先在這台裝置上整理，不會送出去。做之前還能改。</p></div>`;
}
/** 筆記的選單「做成小應用」 */
export async function fromNote(id) {
  let o; try { o = await openNote(id); } catch (e) { return toast(e.message, { tone: 'warn' }); }
  const pick = await sheet(({ close }) => html`<${Choose} read=${readNote(o.blocks)} close=${close} />`, { title: '做成什麼', sub: nameOf(o.note), size: 's' }).done; if (pick) go(`#/genesis/make?note=${o.note.id}&as=${pick.as}${pick.say ? '&say=' + encodeURIComponent(pick.say) : ''}`);
}
/** 造物首頁「從筆記開始」 */
export async function pickNote(anchor) { const o = await pickObject(anchor, { title: '用哪一則筆記', kinds: ['note'] }); if (o) return fromNote(o.id); }
