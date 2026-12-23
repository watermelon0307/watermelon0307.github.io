// 今日頁的小工具：第一塊儀表板的答案，一行一個問題
import { html } from '../../core/lib.mjs';
import { loadCSS } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { boards, titleOf } from './data.mjs';
import { metricOf } from './metrics.mjs';
import { useBoard, answer } from './board.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
function Lines({ b, n }) { const [r, d] = useBoard(b), l = b.blocks.filter((x) => !metricOf(x.metric)?.private).map((x) => ({ x, a: answer(x, r, d) })).filter(({ a }) => a.say?.[0] && !a.blank).slice(0, n); return l.length ? html`<dl class="da-lines">${l.map(({ x, a }) => html`<div key=${x.id}><dt>${titleOf(x, d, r)}</dt><dd>${a.say[0]}</dd></div>`)}</dl>` : html`<p class="da-none">有了紀錄，這裡就會有數字。</p>`; }
export function Numbers({ size }) { const b = boards()[0]; return html`<${Box} title=${b?.title || '我的數字'} to=${b ? '#/dashboards/' + b.id : '#/dashboards'}>${b ? html`<${Lines} key=${b.id} b=${b} n=${size === 's' ? 2 : 5} />` : html`<p class="da-none">還沒有儀表板，點標題組一個。</p>`}</${Box}>`; }
