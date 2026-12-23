import { html } from '../../core/lib.mjs';
import { loadCSS } from '../../core/ui.mjs';
import { onPad } from './slips.mjs';
import { Pad as Sheet } from './view.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);
export function Pad({ size }) { const list = onPad().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, size === 's' ? 1 : 3); return html`<div class="memo-wd"><${Sheet} small />${list.length > 0 && html`<ul>${list.map((m) => html`<li key=${m.id} class=${'t-' + m.color}><a href=${'#/memo/' + m.id}>${m.content}</a></li>`)}</ul>`}</div>`; }
