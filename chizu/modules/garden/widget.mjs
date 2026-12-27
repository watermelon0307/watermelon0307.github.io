import { html } from '../../core/lib.mjs';
import { Icon,IconBtn } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { Box,Go } from '../today/widgets.mjs';
import { status,dueText } from './data.mjs';

export default function GardenWidget({size}){
  const pane=usePane(), plants=status(), list=plants.filter(x=>x.due).slice(0,({s:2,m:4,l:6})[size]||2);
  const add=html`<${IconBtn} n="plus" size="s" label="新增植物" onClick=${()=>pane.go('#/garden?new=1')}/>`;
  return html`<${Box} title="花園照護" to="#/garden" action=${add}>
    ${list.length?html`<div class="td-ls">${list.map(x=>html`<${Go} key=${x.p.id} to=${'#/garden/'+x.p.id}>
      <${Icon} n=${x.ready?'drop':'plant'}/><b>${x.p.title}</b><small>${dueText(x)}</small></${Go}>`)}</div>`:
      html`<p class="td-quiet"><${Go} to="#/garden">${plants.length?'目前沒有待檢查的植物。':'登記第一盆植物'}</${Go}></p>`}
  </${Box}>`;
}
