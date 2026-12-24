// 今日頁的小工具：這一段的目標，數字直接加。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Btn, Seg } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { goalsIn, progressOf, pct } from './data.mjs';
import { LEVELS, periodOf, sayOf } from './period.mjs';
import { Bar, Kr, tint } from './parts.mjs';

export function goals({ size, cfg, setCfg, edit }) {
  const pane = usePane(), p = periodOf(cfg?.level || 'month'), l = goalsIn(p).filter((g) => g.status === 'active').slice(0, { s: 1, m: 3, l: 5 }[size]);
  return html`<${Box} title=${sayOf(p) + '的目標'} to=${'#/planner/' + p}>${edit && html`<${Seg} size="s" value=${cfg?.level || 'month'} options=${LEVELS} label="看哪一段" onChange=${(level) => setCfg({ level })} />`}<div class="pl-w">${l.map((g) => { const r = progressOf(g), k = g.keyResults?.length === 1 && g.keyResults[0]; return html`<div key=${g.id} style=${tint(g)}><p><a href=${'#/planner/goal/' + g.id} onClick=${(e) => { e.preventDefault(); pane.go('#/planner/goal/' + g.id); }}>${titleOf(g)}</a>${k ? html`<${Kr} g=${g} k=${k} title="" />` : r.by !== 'none' && html`<b>${pct(r.v)}</b>`}</p>${r.by !== 'none' && html`<${Bar} g=${g} v=${r.v} />`}</div>`; })}${!l.length && html`<p class="td-quiet">還沒有目標。</p><${Btn} size="s" onClick=${() => pane.go('#/planner/' + p)}>訂一個</${Btn}>`}</div></${Box}>`;
}
