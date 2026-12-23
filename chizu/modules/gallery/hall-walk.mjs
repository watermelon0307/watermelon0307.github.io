// 白牆美術館、展台：往右走的兩種展場
import { html, useRef } from '../../core/lib.mjs';
import { cx, loadCSS } from '../../core/ui.mjs';
import { Hung, Intro, Label, Outro, Piece, hash, toneOf } from './piece.mjs';
import { useWalk } from './walk.mjs';

loadCSS(new URL('./halls.css', import.meta.url).href);
const TALL = { s: 23, m: 34, l: 45, xl: 55 }, WOOD = ['#2b2521', '#f9f5ec', '#a98358', '#2b2521', '#bf9b5a'], pairs = (works) => { const out = []; for (let i = 0; i < works.length; i++) { const a = works[i], b = works[i + 1]; if (a.size === 's' && b?.size === 's') { out.push([a, b]); i++; } else out.push([a]); } return out; };
export function White({ show, look, ends, ...nav }) {
  const box = useRef(); useWalk(box, nav);
  return html`<div class="gy-wh" ref=${box}><div class="gy-wh-t"><section class="gy-wh-in" data-stop data-sec=""><${Intro} show=${show} /></section>${show.sections.map((s, i) => [s.title && html`<header key=${s.id} class="gy-wh-h" data-stop data-sec=${s.id}><i>${i + 1}</i><h2>${s.title}</h2>${s.text && html`<p>${s.text}</p>`}</header>`, ...pairs(s.works).map((c) => html`<div key=${c[0].id} class="gy-wh-c" data-stop data-sec=${s.id}>${c.map((w) => html`<figure key=${w.id}><${Hung} w=${w} look=${look} style=${{ '--h': TALL[w.size], '--fr': WOOD[hash(w.id) % WOOD.length] }} /><${Label} w=${w} /></figure>`)}</div>`)])}<section class="gy-wh-out" data-stop data-sec="end"><${Outro} show=${show} ...${ends} /></section></div></div>`;
}

const BOX = { s: 25, m: 30, l: 35, xl: 40 }, STAND = { s: 30, m: 26, l: 22, xl: 18 };
export function Plinth({ show, look, ends, ...nav }) {
  const box = useRef(); useWalk(box, { ...nav, snap: true });
  return html`<div class="gy-pl" ref=${box}><section class="gy-pl-in" data-stop data-sec=""><${Intro} show=${show} /></section>${show.sections.map((s, i) => [s.title && html`<header key=${s.id} class="gy-pl-h" data-stop data-sec=${s.id}><i>${i + 1}</i><h2>${s.title}</h2>${s.text && html`<p>${s.text}</p>`}</header>`, ...s.works.map((w) => html`<figure key=${w.id} class=${cx('gy-pl-i', 'is-' + w.kind)} data-stop data-sec=${s.id} style=${{ '--k': w.ratio, '--h': BOX[w.size], '--st': STAND[w.size], '--tone': toneOf(w) }}><button type="button" class="gy-box" aria-label=${`靠近看${w.title ? `「${w.title}」` : '這一件'}`} onClick=${() => look(w)}><span class="is-f"><${Piece} w=${w} /></span><span class="is-l">${w.kind === 'cover' && html`<b>${w.title}</b>`}</span><span class="is-t" /></button><div class="gy-st"><${Label} w=${{ ...w, text: '' }} /></div></figure>`)])}<section class="gy-pl-in" data-stop data-sec="end"><${Outro} show=${show} ...${ends} /></section></div>`;
}
