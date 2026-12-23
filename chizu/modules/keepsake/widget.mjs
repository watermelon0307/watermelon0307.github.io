import { html } from '../../core/lib.mjs';
import { loadCSS } from '../../core/ui.mjs';
import { allDays } from './data.mjs';
import { Face } from './face.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function Day({ size }) { const list = allDays().slice(0, size === 'l' ? 2 : 1); return list.length ? html`<div class=${'ks-w is-' + size}>${list.map((a) => html`<a key=${a.id} href=${'#/keepsake/' + a.id}><${Face} a=${a} /></a>`)}</div>` : html`<a class="ks-w-none" href="#/keepsake?add=1"><b>放一個重要的日子</b><small>生日、在一起、毛孩來的那天</small></a>`; }
