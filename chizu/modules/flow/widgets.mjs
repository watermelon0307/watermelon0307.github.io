// 今日頁的兩個小工具：自動化狀態、快速執行。外框由今日頁負責。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Icon, loadCSS } from '../../core/ui.mjs';
import { runStats } from '../../flow/index.mjs';
import { Box, Go } from '../today/widgets.mjs';
import { flows, upcoming, dayAt, quickFlows, useSoon } from './parts.mjs';
import { waiting, working } from './live.mjs';
import { DayBars, totalsOf } from './daybars.mjs';
import { masterOn } from './master.mjs';
import { QuickButton } from './quick.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const NEXT = { s: 1, m: 3, l: 4 };
export function status({ size }) {
  const soon = useSoon(), [stats, set] = useState(null), days = size === 'l' ? 7 : 1, list = flows();
  useEffect(() => { let on = true; runStats({ days: days + 1 }).then((v) => on && set(v), () => {}); return () => { on = false; }; }, [soon, days]);
  const t = totalsOf(stats, 1), next = list.filter((f) => f.enabled).map((f) => ({ f, at: upcoming(f)[0] })).filter((x) => x.at).sort((a, b) => a.at.localeCompare(b.at)).slice(0, NEXT[size]);
  if (!list.length) return html`<${Box} title="自動化" to="#/flow"><p class="td-quiet">固定要做的事，交給芝芝按時間做。</p><${Go} to="#/flow/new" class="cz-btn is-soft sz-s"><${Icon} n="plus" /><span>建立第一條</span></${Go}></${Box}>`;
  return html`<${Box} title="自動化" to="#/flow" note=${working.value ? `${working.value} 個正在跑` : ''}><div class=${`fs-w sz-${size}`}>
    <p class="fs-w-sum"><b>${stats ? t.ok : '–'}</b><span>今天做好了${t.failed ? html`，<${Go} to="#/flow/runs?status=bad&days=1" class="is-bad">${t.failed} 個沒成功</${Go}>` : ''}</span></p>
    ${waiting.value > 0 && html`<${Go} to="#/flow" class="fs-w-ask"><${Icon} n="shield-check" />${waiting.value} 件等你確認<${Icon} n="caret-right" /></${Go}>`}
    ${size === 'l' && html`<${DayBars} stats=${stats} days=${7} height=${56} />`}
    ${!masterOn() ? html`<p class="td-quiet">自動執行目前關著。<${Go} to="#/flow/settings" class="fs-lk">打開</${Go}></p>` : next.length ? html`<ul>${next.map(({ f, at }) => html`<li key=${f.id}><${Go} to=${'#/flow/edit/' + f.id}><time>${dayAt(at)}</time><span>${f.title}</span></${Go}></li>`)}</ul>` : html`<p class="td-quiet">接下來沒有排定的執行。</p>`}</div></${Box}>`;
}
export function buttons({ size }) {
  const pane = usePane(), list = quickFlows().slice(0, { s: 2, m: 4, l: 6 }[size]);
  return html`<${Box} title="快速執行" to="#/flow/quick">${list.length ? html`<div class=${`fs-wq sz-${size}`}>${list.map((f) => html`<${QuickButton} key=${f.id} flow=${f} pane=${pane} small />`)}</div>` : html`<p class="td-quiet">建立自動化之後，常用的會放在這裡，按一下就跑。</p>`}</${Box}>`;
}
