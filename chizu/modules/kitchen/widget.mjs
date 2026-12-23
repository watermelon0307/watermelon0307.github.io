// 今日頁的小工具「先吃這些」：冰箱裡這幾天要吃掉的，點一下打開那一樣。
import { html } from '../../core/lib.mjs';
import { loadCSS } from '../../core/ui.mjs';
import { Box, Go } from '../today/widgets.mjs';
import { shelf, soonFoods } from './data.mjs';
import { Food } from './art.mjs';
import { Due } from './view.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function SoonBox({ size }) {
  const soon = soonFoods(4), n = size === 's' ? 2 : size === 'l' ? 8 : 4, all = shelf().length;
  return html`<${Box} title="冰箱先吃" to="#/kitchen" note=${soon.length > n ? `還有 ${soon.length - n} 樣` : ''} action=${size !== 's' && soon.length > 0 && html`<${Go} to="#/kitchen/recipe" label="能煮什麼" />`}>${soon.length ? html`<div class=${'kt-wg is-' + size}>${soon.slice(0, n).map((f) => html`<a key=${f.id} href=${'#/kitchen/' + f.id}><${Food} item=${f} size=${size === 's' ? 40 : 46} /><span><b>${f.title}</b><${Due} f=${f} /></span></a>`)}</div>` : html`<p class="td-quiet">${all ? '這幾天沒有要過期的' : '冰箱還沒有記東西'}</p>`}</${Box}>`;
}
