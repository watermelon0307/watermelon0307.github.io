import { html } from '../../core/lib.mjs';
import { loadCSS } from '../../core/ui.mjs';
import { showOf, shows } from './data.mjs';
import { Poster } from './poster.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
for (const f of ['./style.css', '../album/style.css', '../collection/style.css']) loadCSS(new URL(f, import.meta.url).href);
export function OnShow() { const ex = shows()[0]; return ex ? html`<a class="gy-wd" href=${'#/gallery/' + ex.id} aria-label=${ex.title}><${Poster} show=${showOf(ex)} /></a>` : html`<a class="gy-wn" href="#/gallery/new"><b>還沒有展覽</b><small>挑一份收藏，馬上掛起來。</small></a>`; }
