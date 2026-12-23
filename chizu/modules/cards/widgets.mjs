// 小工具：今天要複習
import { html } from '../../core/lib.mjs';
import { Btn, loadCSS, useNow } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { todayQueue, ahead, cards, countByDeck, decks } from './data.mjs';
import { countOf } from './plan.mjs';
import { openReview } from './session.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);
export function DueWidget({ size }) {
  useNow(60000); if (!cards().length) return html`<${Box} title="今天要複習" to="#/cards"><p class="td-quiet">還沒有卡片。</p></${Box}>`;
  const q = todayQueue(), n = countOf(q), by = countByDeck(q), top = decks().filter((d) => !d.parentId && by.get(d.id)).slice(0, 4), next = n ? null : ahead({ days: 2 })[1];
  return html`<${Box} title="今天要複習" to="#/cards">${n ? html`<div class="kw-due"><p><b>${n}</b> 張</p>${size !== 's' && top.length > 1 && html`<ul>${top.map((d) => html`<li key=${d.id}><i style=${{ background: `var(--${d.color || 'taro'})` }} /><span>${d.title}</span><em>${by.get(d.id)}</em></li>`)}</ul>`}<${Btn} onClick=${() => openReview()}>${q.done ? '繼續' : '開始'}</${Btn}></div>` : html`<p class="td-quiet">今天的看完了。${next.due + next.fresh ? `明天有 ${next.due + next.fresh} 張。` : ''}</p>`}</${Box}>`;
}
