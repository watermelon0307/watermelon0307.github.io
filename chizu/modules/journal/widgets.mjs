// 今日頁的小工具：今天這一頁長什麼樣子。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addDays } from '../../core/time.mjs';
import { Btn } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { pageOf, isBlank } from './data.mjs';
import { Paper } from './page.mjs';

export function page({ size }) {
  const pane = usePane(), T = today(), l = (size === 's' ? [T] : [addDays(T, -1), T]).map((d) => [d, pageOf(d)]), k = { s: 0.42, m: 0.36, l: 0.48 }[size];
  return html`<${Box} title="手帳" to="#/journal"><div class="jr-w">${l.map(([d, j]) => !isBlank(j) && html`<button type="button" key=${d} aria-label=${`打開 ${d}`} onClick=${() => pane.go('#/journal/' + d)}><${Paper} date=${d} j=${j} k=${k} /></button>`)}</div>${isBlank(l[l.length - 1][1]) && html`<p class="td-quiet">今天還沒寫。</p><${Btn} size="s" onClick=${() => pane.go('#/journal')}>翻開手帳</${Btn}>`}</${Box}>`;
}
page.line = () => { const b = isBlank(pageOf(today())); return { text: b ? '今天還沒寫' : '今天寫過了', to: '#/journal' }; };
