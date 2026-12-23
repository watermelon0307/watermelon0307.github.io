// 今日頁的小工具「東西放哪」：打幾個字，下面直接寫在哪裡。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Search, loadCSS } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { findThings, lent, things } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function WhereBox({ size }) {
  const [q, set] = useState(''), pane = usePane(), all = things.all(), n = size === 's' ? 2 : size === 'l' ? 6 : 3, list = q.trim() ? findThings(q).slice(0, n) : [], out = lent().filter((t) => t.lentWay !== 'in');
  return html`<${Box} title="東西放哪" to="#/things"><div class="bx-w"><${Search} value=${q} onInput=${set} placeholder="護照、延長線" onEnter=${() => q.trim() && pane.go('#/things?q=' + encodeURIComponent(q.trim()))} />
    ${q.trim() ? (list.length ? list.map((t) => html`<a key=${t.id} href=${'#/things/' + t.id}><b>${t.title}</b><small>${t.lentTo ? `${t.lentTo}借走了` : t.where || '還沒寫放在哪'}</small></a>`) : html`<p class="td-quiet">沒有記過這樣東西</p>`)
      : html`<p class="td-quiet">${!all.length ? '記一次，以後不用找' : out.length ? `${out.length} 樣借出去還沒還` : `記了 ${all.length} 樣`}</p>`}</div></${Box}>`;
}
