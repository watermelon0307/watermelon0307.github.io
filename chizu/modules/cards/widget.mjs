import { html } from '../../core/lib.mjs';
import { IconBtn,useNow } from '../../core/ui.mjs';
import { toISO } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Box,Go } from '../today/widgets.mjs';
import { shelf,url } from './data.mjs';

export default function StudyWidget({size}){
  const pane=usePane(),plans=shelf(toISO(useNow())),queue=plans.filter(p=>p.due.length>0);
  const action=html`<${IconBtn} n="plus" size="s" label="建立卡組" onClick=${()=>pane.go('#/cards?new=1')}/>`;
  return html`<${Box} title="今日複習" to="#/cards" action=${action}>
    ${queue.length?html`<div class="td-ls">${queue.slice(0,({s:2,m:4,l:6})[size]||2).map(p=>html`
      <${Go} key=${p.deck.id} to=${url(p.deck)+'?mode=review'}>
        <b translate="no">${p.deck.title}</b><small>待複習 ${p.due.length} 張</small>
      </${Go}>`)}</div>`:html`<p class="td-quiet"><${Go} to="#/cards">${plans.length?'目前沒有待複習的卡片':'建立第一個卡組'}</${Go}></p>`}
  </${Box}>`;
}
