// 今日頁的小工具：接著看上次那一支。
import { html } from '../../core/lib.mjs';
import { Icon, loadCSS } from '../../core/ui.mjs';
import { goingOn, seen } from './data.mjs';
import { clock } from './logic.mjs';
import { Cover } from './player.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);
export default function Going() {
  const l = goingOn().slice(0, 1);
  if (!l.length) return html`<a class="mda-empty" href="#/media">沒有看到一半的影音</a>`;
  return l.map(
    (o) =>
      html`<a key=${o.id} class="mda-tile" href=${'#/media/' + o.id}><span class="mda-tile-c"><${Cover} o=${o} /><i style=${{ '--k': seen(o) }} /></span><b>${o.title}</b><small><${Icon} n="play" size=${12} /> 還有 ${clock(o.duration - (o.position || 0))}</small></a>`
  );
}
