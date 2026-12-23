// 今日頁的小工具「窗台」：今天要喝水的站在前面，點水滴就澆。
import { html } from '../../core/lib.mjs';
import { Icon, cx } from '../../core/ui.mjs';
import { attempt } from '../home/life/kit.mjs';
import { Box } from '../today/widgets.mjs';
import { Plant } from './art.mjs';
import { dryNow, plants, upNext, waterAll, wet } from './data.mjs';
import { whenText } from './view.mjs';

export function SillBox({ size }) {
  const dry = dryNow(), n = size === 's' ? 2 : size === 'l' ? 5 : 4, list = upNext().slice(0, n);
  return html`<${Box} title="窗台" to="#/garden" note=${dry.length ? `${dry.length} 盆要喝水` : ''}>${plants.all().length ? html`<div class="gd-row gd-wg" style=${{ '--cols': Math.max(2, list.length) }}>${list.map(({ p, date }) => html`<div class="gd-cell" key=${p.id}><a href=${'#/garden/' + p.id}><${Plant} p=${p} size=${size === 's' ? 58 : 66} /><b>${p.title}</b><small class=${cx(whenText(date) === '今天喝水' && 'is-dry')}>${wet.value.has(p.id) ? '喝飽了' : whenText(date)}</small></a>${whenText(date) === '今天喝水' && html`<button type="button" class="gd-drop" aria-label=${`幫${p.title}澆水`} onClick=${() => attempt(() => waterAll([p.id]), `${p.title}喝飽了`)}><span><${Icon} n="droplet" /></span></button>`}</div>`)}</div>` : html`<p class="td-quiet">還沒有植物，記一盆就會站上來</p>`}</${Box}>`;
}
