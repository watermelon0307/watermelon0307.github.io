// 首頁的兩個小工具：目標、這週三件。外框由首頁負責。
import { html } from '../../core/lib.mjs';
import { loadCSS, Btn } from '../../core/ui.mjs';
import { today } from '../../core/time.mjs';
import { Box } from '../today/widgets.mjs';
import { goalsIn } from './goals.mjs';
import { periodOf } from './periods.mjs';
import { GoalLine } from './parts.mjs';
import { WeekFocus } from './picks.mjs';
import { usePane } from '../../core/router.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function goals({ size }) {
  const pane = usePane(), list = [...goalsIn('month', periodOf('month', today())), ...goalsIn('quarter', periodOf('quarter', today()))].filter((g) => g.status === 'active'), max = size === 's' ? 2 : size === 'm' ? 3 : 6;
  return html`<${Box} title="目標" to="#/planner/quarter">${list.length ? html`<div class="pl pl-in">${list.slice(0, max).map((g) => html`<${GoalLine} key=${g.id} g=${g} />`)}</div>` : html`<p class="td-quiet">這一季最想做到什麼？</p><${Btn} size="s" class="td-more" icon="plus" kind="plain" onClick=${() => pane.go('#/planner/new')}>寫一個目標</${Btn}>`}</${Box}>`;
}
export function focus() { return html`<${Box} title="這週三件" to="#/planner/week"><div class="pl pl-in is-focus"><${WeekFocus} week=${periodOf('week', today())} /></div></${Box}>`; }
