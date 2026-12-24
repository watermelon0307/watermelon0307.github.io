// 首頁小工具：自動化狀態（今天跑了什麼、接下來是什麼）、快速執行。
import { html } from '../../core/lib.mjs';
import { today, dateOf, timeOf } from '../../core/time.mjs';
import { Btn, Icon, loadCSS } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { Box, Go } from '../today/widgets.mjs';
import { flows, useRuns, State } from './parts.mjs';
import { todayAhead } from './dayline.mjs';
import { waiting } from './live.mjs';
import { quickFlows, QuickBtn } from './quick.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const None = () => { const pane = usePane(); return html`<p class="td-quiet">還沒有自動化。</p><${Btn} size="s" onClick=${() => pane.go('#/flow/new')}>建立一條</${Btn}>`; };
export function status({ size }) {
  const [runs] = useRuns({ days: 1, limit: 60 }), done = (runs || []).filter((r) => r.mode === 'live' && dateOf(r.startedAt) === today()), next = todayAhead(new Date()), max = { s: 2, m: 4, l: 8 }[size] || 3, bad = done.filter((r) => ['failed', 'timed_out'].includes(r.status)).length;
  if (!flows().length) return html`<${Box} title="自動化" to="#/flow"><${None} /></${Box}>`;
  return html`<${Box} title="自動化" to="#/flow" note=${done.length ? `今天跑了 ${done.length} 次${bad ? `，${bad} 次失敗` : ''}` : ''}>${waiting.value > 0 && html`<${Go} to="#/flow/runs?show=wait" class="fs-wt"><${Icon} n="shield-check" /><span>${waiting.value} 個等你確認</span><${Icon} n="caret-right" /></${Go}>`}
    <ul class="fs-wl">${next.slice(0, Math.ceil(max / 2)).map((x) => html`<li key=${'n' + x.flow.id + x.at}><time>${timeOf(x.at)}</time><${Go} to=${'#/flow/edit/' + x.flow.id}>${x.flow.title}</${Go}><small>接下來</small></li>`)}${done.slice(0, max - Math.min(next.length, Math.ceil(max / 2))).map((r) => html`<li key=${r.id}><time>${timeOf(r.startedAt)}</time><${Go} to=${'#/flow/run/' + r.id}>${r.name}</${Go}><${State} s=${r.status} /></li>`)}</ul>${!next.length && !done.length && !waiting.value && html`<p class="td-quiet">今天沒有排程。</p>`}</${Box}>`;
}
export function buttons({ size }) {
  const list = quickFlows({ s: 2, m: 4, l: 8 }[size] || 4).slice(0, { s: 2, m: 4, l: 8 }[size] || 4);
  return html`<${Box} title="快速執行" to="#/flow/quick">${list.length ? html`<div class="fs-qg is-w">${list.map((f) => html`<${QuickBtn} key=${f.id} f=${f} small />`)}</div>` : html`<${None} />`}</${Box}>`;
}
