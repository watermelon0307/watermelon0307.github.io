import { html } from '../../core/lib.mjs';
import { today,diffDays } from '../../core/time.mjs';
import { Box,Go } from '../today/widgets.mjs';
import { trips,path } from './data.mjs';

export default function TravelWidget(){
  const T=today(),t=trips().find(x=>x.to>=T);
  return html`<${Box} title="接下來的旅行" to="#/travel">
    ${t?html`<div class="td-ls">
      <${Go} to=${path(t)}><b>${t.title}</b><small>${t.from>T?'還有 '+diffDays(T,t.from)+' 天':'旅途中'}</small></${Go}>
      <${Go} to=${path(t,'pack')}><b>整理行李</b><small>${t.pack.filter(x=>x.done).length} / ${t.pack.length}</small></${Go}>
    </div>`:html`<p class="td-quiet"><${Go} to="#/travel?new=1">規劃下一趟旅行</${Go}></p>`}
  </${Box}>`;
}
