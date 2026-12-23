// 首頁的兩個小工具：行動模式的下一步、今天的 1-3-5
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Icon, loadCSS } from '../../core/ui.mjs';
import { play } from '../../core/sound.mjs';
import { Box } from '../today/widgets.mjs';
import * as S from './steps.mjs';
import * as P from './plan.mjs';
import { currentGo, touch } from './state.mjs';
import { autoFill, pickFor } from './five.mjs';
import { MiniRow } from './list.mjs';
import { openTask } from './detail.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function Next({ size }) {
  const pane = usePane(), g = currentGo(), t = g ? store.get(g.taskId) : P.candidates()[0], s = t && S.stepOf(t), go = () => pane.go('#/tasks/go' + (g ? '/' + t.id : ''));
  if (!t) return html`<${Box} title="下一步" to="#/tasks/go"><p class="td-quiet">今天沒有要做的事。</p></${Box}>`;
  return html`<${Box} title="下一步" to="#/tasks/go"><div class="tk-w-n"><small>${s ? t.title : g ? '做到一半' : '可以先做這件'}</small><b>${s ? s.title : t.title}</b><div>${g && s ? html`<${Btn} icon="check" onClick=${() => { S.markStep(t.id, s.id, 'done'); touch(); play('check'); }}>做完了</${Btn}><${Btn} kind="plain" onClick=${go}>打開</${Btn}>` : html`<${Btn} icon="footprints" onClick=${go}>${size === 's' ? '開始' : '幫我開始'}</${Btn}>`}</div></div></${Box}>`;
}
export function Five({ size }) {
  const slots = P.slotsOf(), all = Object.values(slots).flat(), done = all.filter((t) => P.doneFor(t)).length;
  return html`<${Box} title="今天的 1-3-5" to="#/tasks?as=five" note=${all.length ? `${done}／${all.length}` : ''}>${all.length ? html`<div class="tk-w-5">${P.SIZES.map((z) => html`<div key=${z.id}>${slots[z.id].slice(0, size === 'm' && z.id === 'small' ? 3 : z.max).map((t) => html`<${MiniRow} key=${t.id} t=${t} done=${P.doneFor(t)} big=${z.id === 'big' ? 'mid' : ''} onOpen=${openTask} meta=${[]} end=${html`<span />`} />`)}${z.id === 'big' && !slots.big.length && html`<button type="button" class="tk-slot" onClick=${(e) => pickFor(e.currentTarget, 'big')}><i />挑一件大事</button>`}</div>`)}</div>` : html`<div class="tk-w-0"><p class="td-quiet">挑一件大事、三件中的、五件小的。</p><${Btn} icon="magic-wand" onClick=${autoFill}>幫我排</${Btn}></div>`}</${Box}>`;
}
