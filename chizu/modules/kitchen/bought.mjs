// 買過的：每一次採買一張，看得到花了多少、買了什麼，點一下可以整張再買一次。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Empty, IconBtn, Page, menu } from '../../core/ui.mjs';
import { attempt, groupBy, money, relDate, sum } from '../home/life/kit.mjs';
import { buys, wantMore } from './data.mjs';
import { Food } from './art.mjs';

export function Bought() {
  const pane = usePane(), list = [...buys.all()].sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1)), months = groupBy(list, (b) => (b.date || today()).slice(0, 7));
  const more = (b) => (e) => menu(e.currentTarget, [{ label: '整張再買一次', icon: 'repeat', run: () => attempt(() => wantMore((b.items || []).map((i) => ({ name: i.name, amount: i.amount, aisle: i.aisle }))), `${(b.items || []).length} 樣加到要買的`) }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => attempt(() => buys.drop(b.id, '刪除購買紀錄'), '刪掉了') }]);
  return html`<${Page} title="買過的" back=${() => pane.go('#/kitchen/shop')} more=${() => [{ label: '用表格看', icon: 'table', run: () => pane.go(buys.table()) }]} class="kt">${list.length ? [...months].map(([m, l]) => { const total = sum(l, (b) => b.total); return html`<section class="kt-sec" key=${m}><h2>${+m.slice(5)} 月<small>${[`${l.length} 次`, total > 0 && money(total)].filter(Boolean).join('・')}</small></h2><div class="kt-slips">${l.map((b) => html`<article key=${b.id}><header><div><h3>${b.title}</h3><p>${relDate(b.date)}</p></div>${b.total > 0 && html`<b>${money(b.total)}</b>`}<${IconBtn} n="dots-three" size="s" label="更多" onClick=${more(b)} /></header><p class="kt-slip-a">${(b.items || []).slice(0, 8).map((i, k) => html`<${Food} key=${k} name=${i.name} size=${28} />`)}</p><p>${b.things}</p></article>`)}</div></section>`; }) : html`<${Empty} icon="receipt-text" title="還沒有買過的紀錄" text="在「要買的」按「買好了」，就會留一張在這裡。" />`}</${Page}>`;
}
