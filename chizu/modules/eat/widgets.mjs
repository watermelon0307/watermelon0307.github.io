// 首頁的吃什麼：先幫忙想一個，不喜歡就換。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Btn, loadCSS } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { all, choose, filterNow, mealNow } from './data.mjs';
import { done, openIdeas } from './view.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function pick() {
  const n = all().length, meal = mealNow(), [id, set] = useState(() => choose({ ...filterNow(), meal }).dish?.id), d = (id && store.get(id)) || null, next = () => set(choose({ ...filterNow(), meal }, { not: [id] }).dish?.id);
  return html`<${Box} title="吃什麼" to="#/eat">${n && d && !d.deletedAt ? html`<div class="et-w"><strong>${d.title}</strong><small>${meal}${d.price != null ? `・$${d.price}` : ''}</small><p><${Btn} size="s" onClick=${next}>換一個</${Btn}><${Btn} size="s" kind="primary" onClick=${() => { done(d, meal); next(); }}>就吃這個</${Btn}></p></div>` : html`<p class="td-quiet">放幾個想吃的，猶豫時幫你選。</p><${Btn} size="s" onClick=${openIdeas}>從常見的挑</${Btn}>`}</${Box}>`;
}
pick.line = () => { const n = all().length; return { text: n ? `${n} 個想吃的` : '還沒有想吃的', to: '#/eat', blank: !n, act: { label: '加入', run: openIdeas } }; };
